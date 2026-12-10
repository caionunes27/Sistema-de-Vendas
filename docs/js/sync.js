/* ==========================================================
   sync.js — sincronização entre PC e celular (Firebase)
   ----------------------------------------------------------
   Como funciona:
   1. Cada aparelho guarda tudo localmente (funciona sem internet).
   2. Toda mudança entra numa "fila de envio".
   3. Quando há internet, o aparelho ENVIA a fila para a nuvem
      e depois BUSCA o que os outros aparelhos mudaram.
   Os dados ficam em: lojas/{id do usuário}/registros/{colecao__id}
   ========================================================== */
'use strict';

const Sync = {
  estado: 'desligado',   // desligado | sem_login | offline | trabalhando | ok | erro
  mensagemErro: '',
  ultimaSync: null,
  usuario: null,
  fb: null, app: null, auth: null, db: null,
  _rodando: false, _deNovo: false, _timer: null, _intervalo: null,
};

Sync.lerConfig = function () {
  try { return JSON.parse(localStorage.getItem('sv_sync') || 'null'); } catch (e) { return null; }
};

/** Aceita o trecho "const firebaseConfig = {...}" copiado do site do Firebase */
Sync.interpretarConfig = function (texto) {
  const pega = chave => {
    const m = String(texto).match(new RegExp('["\']?' + chave + '["\']?\\s*:\\s*["\']([^"\']+)["\']'));
    return m ? m[1] : '';
  };
  const cfg = {
    apiKey: pega('apiKey'), authDomain: pega('authDomain'), projectId: pega('projectId'),
    storageBucket: pega('storageBucket'), messagingSenderId: pega('messagingSenderId'), appId: pega('appId')
  };
  if (!cfg.apiKey || !cfg.projectId) throw new Error('Não encontrei "apiKey" e "projectId" no texto colado.');
  if (!cfg.authDomain) cfg.authDomain = cfg.projectId + '.firebaseapp.com';
  return cfg;
};

Sync.salvarConfig = function (cfg) {
  if (cfg) localStorage.setItem('sv_sync', JSON.stringify({ config: cfg }));
  else localStorage.removeItem('sv_sync');
};

/** Carrega o arquivo do Firebase só quando necessário */
Sync.carregarBiblioteca = function () {
  if (window.FB) return Promise.resolve(window.FB);
  return new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = 'vendor/firebase-bundle.js';
    s.onload = () => res(window.FB);
    s.onerror = () => rej(new Error('Não consegui carregar a biblioteca do Firebase.'));
    document.head.appendChild(s);
  });
};

Sync.iniciar = async function () {
  const conf = Sync.lerConfig();
  if (!conf || !conf.config) { Sync.mudarEstado('desligado'); return; }
  try {
    const FB = Sync.fb = await Sync.carregarBiblioteca();
    Sync.app = FB.getApps().length ? FB.getApps()[0] : FB.initializeApp(conf.config);
    Sync.auth = FB.getAuth(Sync.app);
    Sync.db = FB.getFirestore(Sync.app);
    Sync.mudarEstado('sem_login');
    FB.onAuthStateChanged(Sync.auth, usuario => {
      Sync.usuario = usuario;
      if (usuario) { Sync.mudarEstado('trabalhando'); Sync.sincronizar(); }
      else Sync.mudarEstado('sem_login');
    });
    if (!Sync._intervalo) {
      Sync._intervalo = setInterval(() => Sync.sincronizar(), 60000);
      window.addEventListener('online', () => Sync.sincronizar());
      window.addEventListener('offline', () => Sync.mudarEstado('offline'));
      document.addEventListener('visibilitychange', () => { if (!document.hidden) Sync.sincronizar(); });
    }
  } catch (e) {
    console.error(e);
    Sync.mensagemErro = e.message;
    Sync.mudarEstado('erro');
  }
};

/** Desliga a sincronização (mantém os dados no aparelho) */
Sync.desligar = async function () {
  try { if (Sync.auth) await Sync.fb.signOut(Sync.auth); } catch (e) { }
  try { if (Sync.app) await Sync.fb.deleteApp(Sync.app); } catch (e) { }
  Sync.app = Sync.auth = Sync.db = Sync.usuario = null;
  Sync.salvarConfig(null);
  await DB.setMeta('cursorPull', null);
  Sync.mudarEstado('desligado');
};

Sync.traduzirErro = function (e) {
  const c = (e && e.code) || '';
  const mapa = {
    'auth/invalid-email': 'E-mail inválido.',
    'auth/missing-password': 'Digite a senha.',
    'auth/weak-password': 'A senha precisa ter pelo menos 6 caracteres.',
    'auth/email-already-in-use': 'Já existe uma conta com esse e-mail. Use "Entrar".',
    'auth/invalid-credential': 'E-mail ou senha incorretos.',
    'auth/wrong-password': 'Senha incorreta.',
    'auth/user-not-found': 'Não existe conta com esse e-mail. Use "Criar conta".',
    'auth/network-request-failed': 'Sem internet no momento.',
    'auth/too-many-requests': 'Muitas tentativas. Espere alguns minutos.',
    'auth/operation-not-allowed': 'No Firebase, ative o login por "E-mail/senha" (Authentication).',
    'auth/api-key-not-valid.-please-pass-a-valid-api-key.': 'A configuração colada está errada (apiKey inválida).',
    'permission-denied': 'O Firebase recusou o acesso. Confira as "Regras" do Firestore (veja o guia).',
    'not-found': 'Banco Firestore não encontrado. Crie o "Firestore Database" no Firebase.',
    'unavailable': 'Sem conexão com a nuvem no momento.',
  };
  return mapa[c] || (e && e.message) || 'Erro desconhecido';
};

Sync.entrar = async (email, senha) => { await Sync.fb.signInWithEmailAndPassword(Sync.auth, email, senha); };
Sync.criarConta = async (email, senha) => { await Sync.fb.createUserWithEmailAndPassword(Sync.auth, email, senha); };
Sync.sair = async () => { await Sync.fb.signOut(Sync.auth); await DB.setMeta('cursorPull', null); };
Sync.esqueciSenha = async email => { await Sync.fb.sendPasswordResetEmail(Sync.auth, email); };

/** Pede uma sincronização daqui a pouco (junta várias mudanças seguidas) */
Sync.agendar = function () {
  if (!Sync.usuario) { Sync.atualizarIndicador(); return; }
  clearTimeout(Sync._timer);
  Sync._timer = setTimeout(() => Sync.sincronizar(), 1500);
  Sync.atualizarIndicador();
};

Sync.sincronizar = async function () {
  if (!Sync.usuario || !Sync.db) return;
  if (Sync._rodando) { Sync._deNovo = true; return; }
  if (!navigator.onLine) { Sync.mudarEstado('offline'); return; }
  Sync._rodando = true;
  Sync.mudarEstado('trabalhando');
  try {
    await Sync.enviar();
    await Sync.receber();
    Sync.ultimaSync = new Date();
    Sync.mensagemErro = '';
    Sync.mudarEstado('ok');
  } catch (e) {
    console.error('Sincronização:', e);
    Sync.mensagemErro = Sync.traduzirErro(e);
    Sync.mudarEstado(navigator.onLine ? 'erro' : 'offline');
  } finally {
    Sync._rodando = false;
    if (Sync._deNovo) { Sync._deNovo = false; setTimeout(() => Sync.sincronizar(), 300); }
  }
};

Sync._colecaoNuvem = function () {
  const F = Sync.fb;
  return F.collection(Sync.db, 'lojas', Sync.usuario.uid, 'registros');
};

/** ENVIA as mudanças deste aparelho */
Sync.enviar = async function () {
  const F = Sync.fb;
  const fila = DB.outboxLista();
  for (let i = 0; i < fila.length; i += 400) {
    const pedaco = fila.slice(i, i + 400);
    const lote = F.writeBatch(Sync.db);
    const enviados = [];
    pedaco.forEach(e => {
      const { coll, rec } = DB.registroPorChave(e.k);
      if (!rec) { enviados.push(e); return; }
      let json = JSON.stringify(rec);
      if (json.length > 900000 && rec.xml) { // limite de 1 MB por documento no Firestore
        const copia = Object.assign({}, rec); delete copia.xml; json = JSON.stringify(copia);
      }
      const docRef = F.doc(Sync._colecaoNuvem(), coll + '__' + rec.id);
      lote.set(docRef, { coll, json, upd: F.serverTimestamp(), dev: DB.dispositivo.id, del: !!rec._del });
      enviados.push(e);
    });
    await lote.commit();
    await DB.outboxRemover(enviados);
  }
};

/** BUSCA o que mudou na nuvem desde a última vez */
Sync.receber = async function () {
  const F = Sync.fb;
  let cursor = await DB.getMeta('cursorPull'); // { s, ns, id }
  for (let volta = 0; volta < 200; volta++) {
    const partes = [Sync._colecaoNuvem(), F.orderBy('upd'), F.orderBy(F.documentId())];
    if (cursor) partes.push(F.startAfter(new F.Timestamp(cursor.s, cursor.ns), cursor.id));
    partes.push(F.limit(500));
    const snap = await F.getDocs(F.query.apply(null, partes));
    if (snap.empty) break;
    const lista = [];
    let ultimo = null;
    snap.forEach(d => {
      const v = d.data();
      ultimo = { s: v.upd.seconds, ns: v.upd.nanoseconds, id: d.id };
      try { lista.push({ coll: v.coll, rec: JSON.parse(v.json) }); } catch (e) { console.warn('registro inválido', d.id); }
    });
    await DB.aplicarRemotos(lista);
    cursor = ultimo;
    await DB.setMeta('cursorPull', cursor);
    if (snap.size < 500) break;
  }
};

/* ---------- Indicador no topo da tela ---------- */
Sync.mudarEstado = function (e) { Sync.estado = e; Sync.atualizarIndicador(); };
Sync.atualizarIndicador = function () {
  const el = document.getElementById('syncStatus');
  if (!el) return;
  const pend = DB.pendentes.size;
  let txt = '', cls = '';
  switch (Sync.estado) {
    case 'desligado': txt = 'Só neste aparelho'; cls = ''; break;
    case 'sem_login': txt = 'Entrar para sincronizar'; cls = 'erro'; break;
    case 'offline': txt = 'Sem internet' + (pend ? ` (${pend} a enviar)` : ''); cls = 'offline'; break;
    case 'trabalhando': txt = 'Sincronizando…'; cls = 'trabalhando'; break;
    case 'ok': txt = pend ? `${pend} a enviar` : 'Sincronizado'; cls = pend ? 'trabalhando' : 'ok'; break;
    case 'erro': txt = 'Erro na sincronização'; cls = 'erro'; break;
  }
  el.className = 'sync-status ' + cls;
  el.innerHTML = `<span class="bolinha"></span>${txt}`;
  el.title = Sync.mensagemErro || (Sync.ultimaSync ? 'Última sincronização: ' + Sync.ultimaSync.toLocaleTimeString('pt-BR') : '');
};
