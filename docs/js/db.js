/* ==========================================================
   db.js — onde os dados ficam guardados
   ----------------------------------------------------------
   • Tudo é salvo no próprio aparelho (IndexedDB do navegador),
     então o sistema funciona mesmo sem internet.
   • Cada registro tem: id, _upd (quando mudou), _dev (qual aparelho
     mudou) e _del (apagado). Isso permite sincronizar PC e celular.
   • O ESTOQUE e o CUSTO MÉDIO de cada produto não são digitados:
     são calculados a partir dos "movimentos" (entradas de nota,
     vendas, ajustes). Assim, desfazer uma nota ou cancelar uma venda
     corrige o estoque e o custo automaticamente.
   ========================================================== */
'use strict';

const DB = {
  COLECOES: ['produtos', 'movimentos', 'notas', 'vendas', 'despesas', 'historico', 'config'],
  dados: {},                 // colecao -> Map(id -> registro)
  movPorProduto: new Map(),  // produtoId -> Map(movId -> movimento)
  derivados: new Map(),      // produtoId -> { estoque, custo }
  pendentes: new Map(),      // chave 'colecao|id' -> _upd ainda não enviado para a nuvem
  ouvintes: [],
  idb: null,
  dispositivo: null,
};

/* ---------- Este aparelho (não sincroniza) ---------- */
DB.carregarDispositivo = function () {
  let d = null;
  try { d = JSON.parse(localStorage.getItem('sv_dispositivo') || 'null'); } catch (e) { }
  if (!d || !d.id) {
    const cel = U.ehCelular();
    d = { id: U.uuid(), nome: cel ? 'Celular' : 'Computador', serie: cel ? 2 : 1, fonte: cel ? 2 : 1 };
    localStorage.setItem('sv_dispositivo', JSON.stringify(d));
  }
  DB.dispositivo = d;
  return d;
};
DB.salvarDispositivo = function (mud) {
  Object.assign(DB.dispositivo, mud);
  localStorage.setItem('sv_dispositivo', JSON.stringify(DB.dispositivo));
};

/* ---------- Abrir o banco do navegador ---------- */
DB.abrirIDB = function () {
  return new Promise((res, rej) => {
    if (!window.indexedDB) return rej(new Error('Este navegador não tem IndexedDB'));
    const req = indexedDB.open('sistema-vendas', 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('registros')) db.createObjectStore('registros', { keyPath: 'k' });
      if (!db.objectStoreNames.contains('outbox')) db.createObjectStore('outbox', { keyPath: 'k' });
      if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'k' });
    };
    req.onsuccess = () => res(req.result);
    req.onerror = () => rej(req.error);
  });
};

const idbTodos = (idb, store) => new Promise((res, rej) => {
  const r = idb.transaction(store).objectStore(store).getAll();
  r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
});
const idbTx = (idb, stores, fn) => new Promise((res, rej) => {
  const tx = idb.transaction(stores, 'readwrite');
  fn(tx);
  tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error);
});

DB.iniciar = async function () {
  DB.carregarDispositivo();
  DB.COLECOES.forEach(c => { DB.dados[c] = new Map(); });
  try {
    DB.idb = await DB.abrirIDB();
    const regs = await idbTodos(DB.idb, 'registros');
    regs.forEach(r => { if (DB.dados[r.coll]) DB.dados[r.coll].set(r.rec.id, r.rec); });
    const pend = await idbTodos(DB.idb, 'outbox');
    pend.forEach(p => DB.pendentes.set(p.k, p.upd));
  } catch (e) {
    console.error(e);
    DB.idb = null;
    setTimeout(() => U.toast('Atenção: este navegador não está guardando os dados (modo anônimo?).', 'erro', 8000), 500);
  }
  DB.reindexarTudo();
};

/* ---------- Leitura ---------- */
DB.get = (coll, id) => { const r = DB.dados[coll] && DB.dados[coll].get(id); return r && !r._del ? r : null; };
DB.getMesmoApagado = (coll, id) => DB.dados[coll] && DB.dados[coll].get(id) || null;
DB.lista = coll => Array.from(DB.dados[coll].values()).filter(r => !r._del);
DB.todos = coll => Array.from(DB.dados[coll].values());

/* ---------- Gravação ---------- */
/**
 * Salva vários registros de uma vez (tudo ou nada).
 * lista = [['produtos', {...}], ['movimentos', {...}], ...]
 */
DB.salvarVarios = async function (lista) {
  const agora = Date.now();
  const afetados = new Set(), colls = new Set();
  lista.forEach(([coll, rec], i) => {
    if (!rec.id) rec.id = U.uuid();
    if (!rec.criadoEm) rec.criadoEm = U.agora();
    rec._upd = agora + i * 0.001; // mantém a ordem dentro do mesmo salvamento
    rec._dev = DB.dispositivo.id;
    DB._colocarNaMemoria(coll, rec, afetados);
    colls.add(coll);
    DB.pendentes.set(coll + '|' + rec.id, rec._upd);
  });
  DB._recalcularVarios(afetados);
  if (DB.idb) {
    await idbTx(DB.idb, ['registros', 'outbox'], tx => {
      const reg = tx.objectStore('registros'), out = tx.objectStore('outbox');
      lista.forEach(([coll, rec]) => {
        const k = coll + '|' + rec.id;
        reg.put({ k, coll, rec });
        out.put({ k, upd: rec._upd });
      });
    });
  }
  DB.emitir({ colls, remoto: false });
  if (window.Sync) Sync.agendar();
  return lista.map(x => x[1]);
};
DB.salvar = async (coll, rec) => (await DB.salvarVarios([[coll, rec]]))[0];
DB.remover = async (coll, id) => {
  const r = DB.getMesmoApagado(coll, id);
  if (!r) return;
  r._del = true;
  return DB.salvar(coll, r);
};

/** Registro do histórico (para usar junto em salvarVarios) */
DB.hist = (acao, descricao, ref) => ['historico', {
  id: U.uuid(), data: U.agora(), acao, descricao, ref: ref || null, dispositivo: DB.dispositivo.nome
}];

DB._colocarNaMemoria = function (coll, rec, afetados) {
  if (coll === 'movimentos') {
    const antigo = DB.dados.movimentos.get(rec.id);
    if (antigo && antigo.produtoId !== rec.produtoId) {
      const m = DB.movPorProduto.get(antigo.produtoId);
      if (m) m.delete(rec.id);
      afetados.add(antigo.produtoId);
    }
    if (rec.produtoId) {
      if (!DB.movPorProduto.has(rec.produtoId)) DB.movPorProduto.set(rec.produtoId, new Map());
      DB.movPorProduto.get(rec.produtoId).set(rec.id, rec);
      afetados.add(rec.produtoId);
    }
  }
  if (coll === 'produtos') afetados.add(rec.id);
  DB.dados[coll].set(rec.id, rec);
};

/* ---------- Registros que chegam da nuvem ---------- */
DB.aplicarRemotos = async function (lista) {
  const afetados = new Set(), colls = new Set(), gravar = [];
  lista.forEach(({ coll, rec }) => {
    if (!DB.dados[coll] || !rec || !rec.id) return;
    const k = coll + '|' + rec.id;
    if (DB.pendentes.has(k)) return; // tem mudança local ainda não enviada: a local vence
    const atual = DB.dados[coll].get(rec.id);
    if (atual && atual._upd === rec._upd && atual._dev === rec._dev) return; // já é igual
    DB._colocarNaMemoria(coll, rec, afetados);
    colls.add(coll);
    gravar.push({ k, coll, rec });
  });
  if (!gravar.length) return 0;
  DB._recalcularVarios(afetados);
  if (DB.idb) await idbTx(DB.idb, ['registros'], tx => { const s = tx.objectStore('registros'); gravar.forEach(g => s.put(g)); });
  DB.emitir({ colls, remoto: true });
  return gravar.length;
};

/* ---------- Fila de envio para a nuvem ---------- */
DB.outboxLista = () => Array.from(DB.pendentes.entries()).map(([k, upd]) => ({ k, upd }));
DB.registroPorChave = function (k) {
  const i = k.indexOf('|');
  const coll = k.slice(0, i), id = k.slice(i + 1);
  return { coll, rec: DB.dados[coll] ? DB.dados[coll].get(id) : null };
};
DB.outboxRemover = async function (entradas) {
  const remover = entradas.filter(e => DB.pendentes.get(e.k) === e.upd);
  remover.forEach(e => DB.pendentes.delete(e.k));
  if (DB.idb && remover.length) await idbTx(DB.idb, ['outbox'], tx => { const s = tx.objectStore('outbox'); remover.forEach(e => s.delete(e.k)); });
};

/* ---------- Pequenos valores de controle ---------- */
DB.getMeta = function (k) {
  return new Promise(res => {
    if (!DB.idb) return res(DB['_meta_' + k] || null);
    const r = DB.idb.transaction('meta').objectStore('meta').get(k);
    r.onsuccess = () => res(r.result ? r.result.v : null); r.onerror = () => res(null);
  });
};
DB.setMeta = function (k, v) {
  if (!DB.idb) { DB['_meta_' + k] = v; return Promise.resolve(); }
  return idbTx(DB.idb, ['meta'], tx => tx.objectStore('meta').put({ k, v }));
};

/* ---------- Avisar as telas quando algo muda ---------- */
DB.ouvir = fn => DB.ouvintes.push(fn);
DB.emitir = ev => DB.ouvintes.forEach(fn => { try { fn(ev); } catch (e) { console.error(e); } });

/* ==========================================================
   ESTOQUE e CUSTO MÉDIO (calculados)
   ========================================================== */
DB.reindexarTudo = function () {
  DB.movPorProduto.clear();
  DB.dados.movimentos.forEach(m => {
    if (!m.produtoId) return;
    if (!DB.movPorProduto.has(m.produtoId)) DB.movPorProduto.set(m.produtoId, new Map());
    DB.movPorProduto.get(m.produtoId).set(m.id, m);
  });
  DB.derivados.clear();
  const ids = new Set([...DB.dados.produtos.keys(), ...DB.movPorProduto.keys()]);
  DB._recalcularVarios(ids);
};
DB._recalcularVarios = ids => ids.forEach(id => DB.recalcularProduto(id));

/**
 * Refaz a conta do produto, movimento por movimento, em ordem de data.
 * Custo médio ponderado: a cada entrada com custo,
 *   novo custo = (estoque × custo atual + qtd × custo da entrada) ÷ (estoque + qtd)
 */
DB.recalcularProduto = function (id) {
  const p = DB.dados.produtos.get(id);
  const movs = Array.from((DB.movPorProduto.get(id) || new Map()).values())
    .filter(m => !m._del)
    .sort((a, b) => (a.data < b.data ? -1 : a.data > b.data ? 1 : 0));
  let est = 0, custo = p ? (Number(p.custo) || 0) : 0;
  const marco = p && p.custoManualEm ? p.custoManualEm : null;
  for (const m of movs) {
    const q = Number(m.qtd) || 0;
    if (q > 0 && m.custoUnit !== null && m.custoUnit !== undefined && m.custoUnit !== '' && (!marco || m.data > marco)) {
      const base = Math.max(est, 0);
      custo = (base + q) > 0 ? (base * custo + q * Number(m.custoUnit)) / (base + q) : Number(m.custoUnit);
    }
    est += q;
  }
  DB.derivados.set(id, { estoque: U.arred(est, 3), custo: U.arred(custo, 4) });
};
DB.estoque = id => (DB.derivados.get(id) || { estoque: 0 }).estoque;
DB.custo = id => {
  const d = DB.derivados.get(id);
  if (d) return d.custo;
  const p = DB.dados.produtos.get(id);
  return p ? Number(p.custo) || 0 : 0;
};
DB.movimentosDoProduto = id => Array.from((DB.movPorProduto.get(id) || new Map()).values())
  .filter(m => !m._del).sort((a, b) => (a.data < b.data ? 1 : -1));

/* ---------- Dados da loja ---------- */
DB.LOJA_PADRAO = {
  id: 'loja', nome: '', fantasia: '', cnpj: '', ie: '', telefone: '',
  logradouro: '', numero: '', bairro: '', cidade: '', uf: 'ES', cep: '', codMunicipio: '',
  regime: 'mei', impostoPct: 0, limiteMEI: 81000, margemPadrao: 40, modeloDoc: '65', aliqICMS: 17,
  mensagemRecibo: 'Obrigado pela preferência! Volte sempre.'
};
DB.loja = () => Object.assign({}, DB.LOJA_PADRAO, DB.get('config', 'loja') || {});

/* ---------- Busca automática da nota pela chave ---------- */
DB.integracao = () => Object.assign({ modo: '', ponteUrl: '', ponteSenha: '' }, DB.get('config', 'integracao') || {});

/* ---------- Numeração das vendas ---------- */
DB.proximoNumeroVenda = function () {
  const serie = Number(DB.dispositivo.serie) || 1;
  let max = 0;
  DB.dados.vendas.forEach(v => { if (Number(v.serie) === serie && v.numero > max) max = v.numero; });
  return max + 1;
};

/* ---------- Busca de produtos ---------- */
DB.buscarProdutos = function (termo, limite = 30) {
  const t = U.normalizar(termo);
  const prods = DB.lista('produtos');
  if (!t) return prods.sort((a, b) => a.nome.localeCompare(b.nome)).slice(0, limite);
  const dig = U.digitos(termo);
  const palavras = t.split(/\s+/).filter(Boolean);
  const res = [];
  for (const p of prods) {
    let pts = 0;
    if (dig && dig.length >= 3 && (p.ean === dig || p.codigo === termo.trim())) pts = 100;
    else if (dig && dig.length >= 3 && ((p.ean || '').startsWith(dig) || (p.codigo || '').startsWith(termo.trim()))) pts = 50;
    else {
      const nome = U.normalizar(p.nome + ' ' + (p.codigo || '') + ' ' + (p.categoria || ''));
      if (palavras.every(w => nome.includes(w))) pts = nome.startsWith(palavras[0]) ? 30 : 10;
    }
    if (pts) res.push([pts, p]);
  }
  return res.sort((a, b) => b[0] - a[0] || a[1].nome.localeCompare(b[1].nome)).slice(0, limite).map(x => x[1]);
};
DB.produtoPorCodigo = function (codigo) {
  const c = String(codigo || '').trim(), d = U.digitos(c);
  if (!c) return null;
  return DB.lista('produtos').find(p => (d && p.ean === d) || (p.codigo && p.codigo === c)) || null;
};

/* ---------- Cópia de segurança ---------- */
DB.exportar = function () {
  const registros = {};
  DB.COLECOES.forEach(c => { registros[c] = DB.todos(c); });
  return JSON.stringify({ app: 'sistema-vendas', versao: 1, exportadoEm: U.agora(), registros });
};
DB.importar = async function (texto) {
  const obj = JSON.parse(texto);
  if (!obj || obj.app !== 'sistema-vendas' || !obj.registros) throw new Error('Arquivo não é um backup deste sistema.');
  const lista = [];
  DB.COLECOES.forEach(c => (obj.registros[c] || []).forEach(r => lista.push([c, r])));
  for (let i = 0; i < lista.length; i += 500) await DB.salvarVarios(lista.slice(i, i + 500));
  return lista.length;
};
DB.apagarTudo = async function () {
  DB.COLECOES.forEach(c => DB.dados[c].clear());
  DB.pendentes.clear();
  DB.reindexarTudo();
  if (DB.idb) await idbTx(DB.idb, ['registros', 'outbox', 'meta'], tx => {
    tx.objectStore('registros').clear(); tx.objectStore('outbox').clear(); tx.objectStore('meta').clear();
  });
  DB.emitir({ colls: new Set(DB.COLECOES), remoto: false });
};
