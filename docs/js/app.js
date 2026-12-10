/* ==========================================================
   app.js — liga tudo: navegação entre telas e inicialização
   As telas são escolhidas pelo endereço depois do "#":
     #/inicio, #/vender, #/estoque, #/produto/ID, #/compras,
     #/compras/nova, #/nota/ID, #/vendas, #/venda/ID,
     #/relatorios, #/despesas, #/historico, #/config, #/mais
   ========================================================== */
'use strict';

const App = { VERSAO: '1.2.0', telaAtual: null, params: [] };
App.PRINCIPAIS = ['inicio', 'vender', 'compras', 'estoque', 'mais', 'vendas', 'relatorios', 'despesas', 'historico', 'config'];

App.lerRota = function () {
  const partes = (location.hash || '#/inicio').replace(/^#\/?/, '').split('/').filter(Boolean);
  return { nome: partes[0] || 'inicio', params: partes.slice(1).map(decodeURIComponent) };
};

App.renderizar = function () {
  const { nome, params } = App.lerRota();
  const tela = Telas[nome] || Telas.inicio;
  App.telaAtual = Telas[nome] ? nome : 'inicio';
  App.params = params;
  const el = document.getElementById('conteudo');
  // Fecha janelas abertas ao trocar de tela
  U.$$('.modal-fundo').forEach(m => { const b = m.querySelector('.modal-fechar'); if (b) b.click(); else m.remove(); });
  try {
    tela.render(el, params);
  } catch (e) {
    console.error(e);
    el.innerHTML = `<div class="aviso perigo">Ocorreu um erro nesta tela: ${U.esc(e.message)}</div>`;
  }
  let titulo = typeof tela.titulo === 'function' ? tela.titulo(params) : tela.titulo;
  if (nome === 'compras' && params[0] === 'nova') titulo = 'Nova entrada de nota';
  document.getElementById('tituloTela').textContent = titulo || 'Sistema de Vendas';
  document.title = (titulo ? titulo + ' • ' : '') + 'Sistema de Vendas';
  const raiz = App.PRINCIPAIS.includes(nome) && !params.length;
  document.getElementById('btnVoltar').style.visibility = raiz && nome === 'inicio' ? 'hidden' : 'visible';
  const ativo = { produto: 'estoque', nota: 'compras', venda: 'vendas' }[nome] || nome;
  U.$$('[data-rota]').forEach(a => {
    const r = a.dataset.rota;
    const naBaixo = a.closest('#menuBaixo');
    const marca = r === ativo || (naBaixo && r === 'mais' && ['vendas', 'relatorios', 'despesas', 'historico', 'config'].includes(ativo));
    a.classList.toggle('ativo', !!marca);
  });
  document.body.classList.toggle('tela-cheia', nome === 'vender');
};

App.aplicarFonte = function () {
  const f = Number(DB.dispositivo.fonte) || 1;
  document.documentElement.classList.remove('fonte-2', 'fonte-3');
  if (f > 1) document.documentElement.classList.add('fonte-' + f);
};
App.atualizarNomeLoja = function () {
  const l = DB.loja();
  document.getElementById('menuNomeLoja').textContent = l.fantasia || l.nome || 'Minha Loja';
};

/** Quando chegam dados do outro aparelho, atualiza a tela (se não estiver digitando) */
App.aoMudarDados = U.debounce(function (ev) {
  App.atualizarNomeLoja();
  Sync.atualizarIndicador();
  if (!ev.remoto) { if (Telas[App.telaAtual] && Telas[App.telaAtual].autoAtualizar && !U.$('.modal-fundo')) App.renderizar(); return; }
  const t = Telas[App.telaAtual];
  if (App.telaAtual === 'vender') { PDV.desenhar(); return; }
  if (!t || !t.autoAtualizar) return;
  if (U.$('.modal-fundo')) return;
  const ativo = document.activeElement;
  if (ativo && ['INPUT', 'TEXTAREA', 'SELECT'].includes(ativo.tagName) && ativo.value) return;
  const y = window.scrollY;
  App.renderizar();
  window.scrollTo(0, y);
}, 250);

App.boasVindas = function () {
  U.modal({
    titulo: '👋 Bem-vindo ao Sistema de Vendas',
    fecharFora: false,
    html: `<p class="grande">Vamos começar com o básico. Tudo isso pode ser mudado depois em <b>Configurações</b>.</p>
      <label class="campo"><span>Nome da loja</span><input id="bvNome" placeholder="Ex.: Mercearia do Zé" autofocus></label>
      <h3>Tamanho da letra</h3>
      <div class="formas">${[[1, 'Normal'], [2, 'Grande'], [3, 'Muito grande']].map(f => `<button class="forma ${Number(DB.dispositivo.fonte) === f[0] ? 'ativa' : ''}" data-bvfonte="${f[0]}" type="button"><span style="font-size:${0.9 + f[0] * 0.35}rem">A</span>${f[1]}</button>`).join('')}</div>`,
    aoAbrir: el => U.$$('[data-bvfonte]', el).forEach(b => b.onclick = () => {
      DB.salvarDispositivo({ fonte: Number(b.dataset.bvfonte) }); App.aplicarFonte();
      U.$$('[data-bvfonte]', el).forEach(x => x.classList.toggle('ativa', x === b));
    }),
    botoes: [{
      texto: 'Começar ✔', classe: 'btn-verde btn-grande', acao: async (f, el) => {
        const nome = U.$('#bvNome', el).value.trim();
        localStorage.setItem('sv_boasvindas', '1');
        if (nome) {
          const loja = Object.assign(DB.get('config', 'loja') || { id: 'loja' }, { fantasia: nome });
          await DB.salvar('config', loja);
          App.atualizarNomeLoja();
        }
      }
    }]
  });
};

App.iniciar = async function () {
  await DB.iniciar();
  App.aplicarFonte();
  App.atualizarNomeLoja();
  DB.ouvir(App.aoMudarDados);

  window.addEventListener('hashchange', () => { App.renderizar(); window.scrollTo(0, 0); });
  document.getElementById('btnVoltar').onclick = () => {
    if (history.length > 1) history.back(); else location.hash = '#/inicio';
  };
  document.getElementById('syncStatus').onclick = () => { location.hash = '#/config'; setTimeout(() => { const s = U.$('#cartaoSync'); if (s) s.scrollIntoView({ behavior: 'smooth' }); }, 100); };
  document.addEventListener('click', e => { const a = e.target.closest('[data-ajuda]'); if (a) { e.preventDefault(); e.stopPropagation(); Rel.mostrarAjuda(a.dataset.ajuda); } });
  document.addEventListener('keydown', e => { const t = Telas[App.telaAtual]; if (t && t.teclas) t.teclas(e); });

  App.renderizar();
  Sync.atualizarIndicador();
  Sync.iniciar();

  if (!localStorage.getItem('sv_boasvindas') && !DB.lista('produtos').length && !DB.get('config', 'loja')) App.boasVindas();

  // Funciona sem internet e pode ser "instalado" como aplicativo
  if (U.nativo()) document.body.classList.add('app-android');
  else if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    navigator.serviceWorker.register('sw.js').then(reg => {
      reg.addEventListener('updatefound', () => {
        const novo = reg.installing;
        novo.addEventListener('statechange', () => {
          if (novo.state === 'installed' && navigator.serviceWorker.controller) {
            U.toast('Nova versão do sistema baixada. Feche e abra de novo para usar.', 'ok', 8000);
          }
        });
      });
    }).catch(e => console.warn('Service worker:', e));
  }
};

App.iniciar();
