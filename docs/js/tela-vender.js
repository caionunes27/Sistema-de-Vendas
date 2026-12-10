/* ==========================================================
   tela-vender.js — a tela de venda (o "caixa")
   ========================================================== */
'use strict';

const PDV = {
  carrinho: [],
  carregar() { try { PDV.carrinho = JSON.parse(localStorage.getItem('sv_carrinho') || '[]'); } catch (e) { PDV.carrinho = []; } },
  guardar() { localStorage.setItem('sv_carrinho', JSON.stringify(PDV.carrinho)); },
  totalItem: it => U.arred(it.qtd * it.preco - (it.desconto || 0), 2),
  subtotal: () => U.arred(PDV.carrinho.reduce((s, it) => s + PDV.totalItem(it), 0), 2),
  FRACIONADAS: ['KG', 'G', 'L', 'ML', 'M', 'MT', 'M2', 'M3'],
};
PDV.carregar();

Telas.vender = {
  titulo: 'Vender',
  render(el) {
    el.innerHTML = `
      <div class="pdv">
        <div>
          <div class="cartao pdv-busca">
            <div class="input-com-botao">
              <input id="buscaPDV" class="busca-grande" placeholder="Nome ou código do produto" autocomplete="off" autocapitalize="off">
              <button class="btn btn-azul btn-icone" id="btnCamPDV" title="Ler código de barras com a câmera">📷</button>
            </div>
            <div class="sugestoes oculto" id="sugPDV"></div>
            <div class="linha mt">
              <button class="btn btn-contorno btn-pequeno" id="btnAvulso">+ Item sem cadastro</button>
              <span class="suave pequeno" id="dicaTeclado">Dica: no computador, F2 = buscar, F9 = finalizar. Leitor de código USB também funciona aqui.</span>
            </div>
          </div>
          <div id="carrinho"></div>
        </div>
        <div class="pdv-lateral">
          <div class="total-venda">
            <div class="rotulo">TOTAL DA VENDA</div>
            <div class="valor" id="totalPDV">R$ 0,00</div>
            <div class="rotulo" id="qtdItensPDV">nenhum item</div>
          </div>
          <button class="btn btn-verde btn-grande btn-bloco mt" id="btnFinalizar">✔ FINALIZAR VENDA</button>
          <button class="btn btn-contorno btn-bloco mt" id="btnLimpar">🗑 Limpar venda</button>
        </div>
      </div>`;
    if (U.ehCelular()) U.$('#dicaTeclado', el).classList.add('oculto');

    const busca = U.$('#buscaPDV', el), sug = U.$('#sugPDV', el);
    let resultados = [], foco = -1;

    const mostrarSugestoes = () => {
      const t = busca.value.trim();
      if (!t) { sug.classList.add('oculto'); resultados = []; return; }
      resultados = DB.buscarProdutos(t, 8);
      foco = resultados.length ? 0 : -1;
      sug.innerHTML = resultados.length ? resultados.map((p, i) => `
        <button data-i="${i}" class="${i === foco ? 'foco' : ''}">
          <span><b>${U.esc(p.nome)}</b><br><small class="suave">${U.esc(p.ean || p.codigo || '')} • estoque: ${U.qtd(DB.estoque(p.id))} ${U.esc(p.unidade || 'UN')}</small></span>
          <b>${U.dinheiro(p.precoVenda)}</b></button>`).join('')
        : `<div class="vazio pequeno">Nenhum produto encontrado.<br>
           <button class="btn btn-azul btn-pequeno mt" id="btnCadastrarRapido">+ Cadastrar "${U.esc(t)}"</button></div>`;
      sug.classList.remove('oculto');
      U.$$('button[data-i]', sug).forEach(b => b.onclick = () => escolher(resultados[+b.dataset.i]));
      const bc = U.$('#btnCadastrarRapido', sug);
      if (bc) bc.onclick = () => cadastroRapido(t);
    };
    const escolher = p => { busca.value = ''; sug.classList.add('oculto'); PDV.adicionar(p); busca.focus(); };

    busca.addEventListener('input', U.debounce(mostrarSugestoes, 120));
    busca.addEventListener('keydown', e => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        if (!resultados.length) return;
        foco = (foco + (e.key === 'ArrowDown' ? 1 : -1) + resultados.length) % resultados.length;
        U.$$('button[data-i]', sug).forEach((b, i) => b.classList.toggle('foco', i === foco));
      } else if (e.key === 'Enter') {
        e.preventDefault();
        const t = busca.value.trim();
        if (!t) return;
        const exato = DB.produtoPorCodigo(t);
        if (exato) return escolher(exato);
        resultados = DB.buscarProdutos(t, 8);
        if (resultados.length === 1) return escolher(resultados[0]);
        if (resultados.length && foco >= 0 && resultados[foco]) return escolher(resultados[foco]);
        if (/^\d{8,14}$/.test(t)) { codigoNaoEncontrado(t); busca.value = ''; return; }
        mostrarSugestoes();
      } else if (e.key === 'Escape') { sug.classList.add('oculto'); }
    });
    document.addEventListener('click', function fora(ev) {
      if (!document.body.contains(sug)) return document.removeEventListener('click', fora);
      if (!ev.target.closest('.pdv-busca')) sug.classList.add('oculto');
    });

    U.$('#btnCamPDV', el).onclick = () => Scanner.abrir({
      titulo: '📷 Ler produtos', continuo: true,
      dica: 'Pode ler um produto atrás do outro. Feche quando terminar.',
      aoLer: codigo => {
        const p = DB.produtoPorCodigo(codigo);
        if (p) { PDV.adicionar(p, { semPerguntar: false }); U.toast('+1 ' + p.nome, 'ok', 1500); return false; }
        U.toast('Código ' + codigo + ' não cadastrado', 'erro');
        setTimeout(() => codigoNaoEncontrado(codigo), 300);
        return true;
      }
    });
    U.$('#btnAvulso', el).onclick = itemAvulso;
    U.$('#btnFinalizar', el).onclick = () => PDV.finalizar();
    U.$('#btnLimpar', el).onclick = async () => {
      if (!PDV.carrinho.length) return;
      if (await U.confirmar('Limpar venda', 'Tirar todos os itens desta venda?', { ok: 'Sim, limpar', perigo: true })) {
        PDV.carrinho = []; PDV.guardar(); PDV.desenhar();
      }
    };

    async function codigoNaoEncontrado(codigo) {
      if (await U.confirmar('Produto não cadastrado', `O código <b>${U.esc(codigo)}</b> não está cadastrado.<br>Quer cadastrar agora?`, { ok: 'Cadastrar', cancelar: 'Agora não' }))
        cadastroRapido(codigo);
    }
    function cadastroRapido(texto) {
      const ehCodigo = /^\d{6,14}$/.test(texto.trim());
      Estoque.formProduto(null, {
        nome: ehCodigo ? '' : texto, ean: ehCodigo ? texto.trim() : '',
        aoSalvar: p => { busca.value = ''; sug.classList.add('oculto'); PDV.adicionar(p); }
      });
    }
    function itemAvulso() {
      U.modal({
        titulo: 'Item sem cadastro',
        html: `<p class="suave">Para vender algo que não está cadastrado (não mexe no estoque).</p>
          <label class="campo"><span>Descrição</span><input id="avNome" autofocus placeholder="Ex.: Sacola, serviço..."></label>
          <div class="grade grade-2">
            <label class="campo"><span>Preço (R$)</span><input id="avPreco" inputmode="decimal" placeholder="0,00"></label>
            <label class="campo"><span>Quantidade</span><input id="avQtd" inputmode="decimal" value="1"></label>
          </div>
          <label class="campo"><span>Quanto custou para a loja? (opcional)</span><input id="avCusto" inputmode="decimal" placeholder="0,00">
            <small>Usado só para calcular o lucro.</small></label>`,
        botoes: [{ texto: 'Cancelar', classe: 'btn-contorno' }, {
          texto: 'Adicionar', classe: 'btn-verde', acao: (f, m) => {
            const nome = U.$('#avNome', m).value.trim(), preco = U.lerNum(U.$('#avPreco', m).value), qtd = U.lerNum(U.$('#avQtd', m).value) || 1;
            if (!nome || preco <= 0) { U.toast('Preencha a descrição e o preço', 'erro'); return false; }
            PDV.carrinho.push({ chave: U.uuid(), produtoId: null, nome, unidade: 'UN', preco, qtd, desconto: 0, custo: U.lerNum(U.$('#avCusto', m).value) });
            PDV.guardar(); PDV.desenhar();
          }
        }]
      });
    }
    PDV.desenhar();
    if (!U.ehCelular()) setTimeout(() => busca.focus(), 50);
  },
  teclas(e) {
    if (e.key === 'F2') { e.preventDefault(); const b = U.$('#buscaPDV'); if (b) b.focus(); }
    if (e.key === 'F9') { e.preventDefault(); PDV.finalizar(); }
  }
};

/** Coloca um produto no carrinho */
PDV.adicionar = async function (p, op = {}) {
  let qtd = 1;
  const un = (p.unidade || 'UN').toUpperCase();
  if (PDV.FRACIONADAS.includes(un)) {
    const r = await U.perguntar(p.nome, `Quantidade (${un})`, { valor: '', modoTeclado: 'decimal', dica: 'Ex.: 0,350 para 350 gramas' });
    if (r === null) return;
    qtd = U.lerNum(r);
    if (qtd <= 0) return;
  }
  const existente = PDV.carrinho.find(it => it.produtoId === p.id && it.preco === p.precoVenda && !PDV.FRACIONADAS.includes(un));
  if (existente) existente.qtd = U.arred(existente.qtd + qtd, 3);
  else PDV.carrinho.push({ chave: U.uuid(), produtoId: p.id, nome: p.nome, unidade: un, preco: Number(p.precoVenda) || 0, qtd, desconto: 0 });
  if (!(Number(p.precoVenda) > 0)) U.toast('Atenção: "' + p.nome + '" está sem preço. Toque no item para colocar o preço.', 'alerta', 5000);
  PDV.guardar(); PDV.desenhar();
};

PDV.desenhar = function () {
  const area = U.$('#carrinho');
  if (!area) return;
  if (!PDV.carrinho.length) {
    area.innerHTML = `<div class="cartao vazio"><span>🛒</span>Nenhum produto ainda.<br>Digite o nome, leia o código de barras ou toque em 📷.</div>`;
  } else {
    area.innerHTML = `<div class="lista-caixa">${PDV.carrinho.map((it, i) => {
      const est = it.produtoId ? DB.estoque(it.produtoId) : null;
      const falta = est !== null && it.qtd > est;
      return `<div class="carrinho-item" data-i="${i}">
        <div><div class="nome" data-editar="${i}" style="cursor:pointer">${i + 1}. ${U.esc(it.nome)} ✏️</div>
          <div class="suave pequeno">${U.dinheiro(it.preco)} / ${U.esc(it.unidade)}${it.desconto > 0 ? ' • desconto ' + U.dinheiro(it.desconto) : ''}
          ${falta ? `<span class="etiqueta laranja">estoque: ${U.qtd(est)}</span>` : ''}</div></div>
        <div class="total">${U.dinheiro(PDV.totalItem(it))}</div>
        <div class="qtd-ctrl">
          <button data-menos="${i}" aria-label="Diminuir">−</button>
          <span class="qtd" data-qtd="${i}">${U.qtd(it.qtd)}</span>
          <button data-mais="${i}" aria-label="Aumentar">+</button>
        </div>
        <div class="direita"><button class="btn btn-contorno btn-pequeno" data-tirar="${i}">✕ Tirar</button></div>
      </div>`;
    }).join('')}</div>`;
    U.$$('[data-mais]', area).forEach(b => b.onclick = () => { const it = PDV.carrinho[+b.dataset.mais]; it.qtd = U.arred(it.qtd + 1, 3); PDV.guardar(); PDV.desenhar(); });
    U.$$('[data-menos]', area).forEach(b => b.onclick = () => {
      const i = +b.dataset.menos, it = PDV.carrinho[i];
      if (it.qtd > 1) it.qtd = U.arred(it.qtd - 1, 3); else PDV.carrinho.splice(i, 1);
      PDV.guardar(); PDV.desenhar();
    });
    U.$$('[data-tirar]', area).forEach(b => b.onclick = () => { PDV.carrinho.splice(+b.dataset.tirar, 1); PDV.guardar(); PDV.desenhar(); });
    U.$$('[data-editar],[data-qtd]', area).forEach(b => b.onclick = () => PDV.editarItem(+(b.dataset.editar || b.dataset.qtd)));
  }
  const tot = PDV.subtotal();
  const t = U.$('#totalPDV'); if (t) t.textContent = U.dinheiro(tot);
  const q = U.$('#qtdItensPDV'); if (q) q.textContent = PDV.carrinho.length ? `${PDV.carrinho.length} ${PDV.carrinho.length === 1 ? 'item' : 'itens'}` : 'nenhum item';
};

PDV.editarItem = function (i) {
  const it = PDV.carrinho[i];
  if (!it) return;
  U.modal({
    titulo: U.esc(it.nome),
    html: `<div class="grade grade-2">
      <label class="campo"><span>Quantidade (${U.esc(it.unidade)})</span><input id="eiQtd" inputmode="decimal" value="${U.esc(String(it.qtd).replace('.', ','))}" autofocus></label>
      <label class="campo"><span>Preço unitário (R$)</span><input id="eiPreco" inputmode="decimal" value="${U.paraCampo(it.preco)}"></label>
      <label class="campo"><span>Desconto neste item (R$)</span><input id="eiDesc" inputmode="decimal" value="${U.paraCampo(it.desconto || 0)}"></label>
    </div>
    <p class="suave pequeno">Mudar o preço aqui vale só para esta venda. Para mudar o preço do produto, vá em Estoque.</p>`,
    botoes: [
      { texto: '🗑 Tirar item', classe: 'btn-vermelho', acao: () => { PDV.carrinho.splice(i, 1); PDV.guardar(); PDV.desenhar(); } },
      {
        texto: 'Salvar', classe: 'btn-verde', acao: (f, m) => {
          const qtd = U.lerNum(U.$('#eiQtd', m).value), preco = U.lerNum(U.$('#eiPreco', m).value), desc = U.lerNum(U.$('#eiDesc', m).value);
          if (qtd <= 0) { U.toast('Quantidade inválida', 'erro'); return false; }
          if (desc > qtd * preco) { U.toast('Desconto maior que o valor do item', 'erro'); return false; }
          Object.assign(it, { qtd: U.arred(qtd, 3), preco: U.arred(preco, 2), desconto: U.arred(desc, 2) });
          PDV.guardar(); PDV.desenhar();
        }
      }
    ]
  });
};

/* ---------- Pagamento ---------- */
PDV.FORMAS = [['dinheiro', '💵', 'Dinheiro'], ['pix', '📱', 'PIX'], ['debito', '💳', 'Débito'], ['credito', '💳', 'Crédito'], ['outro', '➕', 'Outro']];

PDV.finalizar = function () {
  if (!PDV.carrinho.length) { U.toast('Adicione pelo menos um produto', 'alerta'); return; }
  if (U.$('.modal-fundo')) return;
  const subtotal = PDV.subtotal();
  let forma = 'dinheiro', dividir = false;
  const opcoesForma = sel => PDV.FORMAS.map(f => `<option value="${f[0]}" ${f[0] === sel ? 'selected' : ''}>${f[2]}</option>`).join('');

  const janela = U.modal({
    titulo: 'Finalizar venda',
    html: `
      <div class="total-venda centro"><div class="rotulo">TOTAL A PAGAR</div><div class="valor" id="fTotal"></div>
        <div class="rotulo" id="fSub"></div></div>
      <label class="campo mt"><span>Desconto na venda (R$)</span>
        <div class="input-com-botao"><input id="fDesc" inputmode="decimal" placeholder="0,00">
        <button class="btn btn-contorno" id="fDescPct" type="button">em %</button></div></label>
      <div id="fUma">
        <h3>Como o cliente vai pagar?</h3>
        <div class="formas">${PDV.FORMAS.map(f => `<button class="forma ${f[0] === forma ? 'ativa' : ''}" data-forma="${f[0]}" type="button"><span>${f[1]}</span>${f[2]}</button>`).join('')}</div>
        <div id="fDinheiro" class="mt">
          <label class="campo"><span>Quanto o cliente entregou? (R$)</span><input id="fRecebido" inputmode="decimal" placeholder="Deixe vazio se for o valor exato"></label>
          <div class="notas-rapidas" id="fNotas"></div>
          <div class="troco mt oculto" id="fTroco"><div>TROCO</div><div class="valor" id="fTrocoValor"></div></div>
        </div>
      </div>
      <div id="fDuas" class="oculto">
        <h3>Pagamento em duas formas</h3>
        <div class="grade grade-2">
          <label class="campo"><span>1ª forma</span><select id="fF1">${opcoesForma('dinheiro')}</select></label>
          <label class="campo"><span>Valor (R$)</span><input id="fV1" inputmode="decimal"></label>
          <label class="campo"><span>2ª forma</span><select id="fF2">${opcoesForma('pix')}</select></label>
          <label class="campo"><span>Valor (R$)</span><input id="fV2" inputmode="decimal" readonly></label>
        </div>
      </div>
      <div id="fParcelasBox" class="oculto">
        <label class="campo"><span>Parcelas no cartão de crédito</span><select id="fParcelas">
          ${Array.from({ length: 12 }, (_, i) => `<option value="${i + 1}">${i === 0 ? '1x (à vista)' : (i + 1) + 'x'}</option>`).join('')}</select></label>
      </div>
      <div id="fTaxa" class="aviso info oculto"></div>
      <p><a href="#" id="fAlternar">Pagar com duas formas (ex.: parte em dinheiro, parte no PIX)</a></p>
      <details class="mt"><summary class="negrito" style="cursor:pointer">👤 Informar cliente (opcional)</summary>
        <div class="grade grade-2 mt">
          <label class="campo"><span>Nome</span><input id="fCliNome"></label>
          <label class="campo"><span>CPF ou CNPJ</span><input id="fCliDoc" inputmode="numeric"></label>
        </div></details>`,
    botoes: [
      { texto: '← Voltar', classe: 'btn-contorno' },
      { texto: '✔ Confirmar venda', classe: 'btn-verde btn-grande', acao: () => confirmar() }
    ]
  });
  const m = janela.el;
  const desc = () => Math.min(U.lerNum(U.$('#fDesc', m).value), subtotal);
  const total = () => U.arred(subtotal - desc(), 2);
  const tabelaTaxas = Taxas.tabela();
  /** Lista de pagamentos com parcelas e taxa de cada um */
  const montarPagamentos = () => {
    const t = total(), parcelas = Number(U.$('#fParcelas', m).value) || 1;
    let lista;
    if (!dividir) lista = [{ forma, valor: t }];
    else {
      const v1 = U.arred(U.lerNum(U.$('#fV1', m).value), 2), v2 = U.arred(t - v1, 2);
      const f1 = U.$('#fF1', m).value, f2 = U.$('#fF2', m).value;
      lista = f1 === f2 ? [{ forma: f1, valor: t }] : [{ forma: f1, valor: v1 }, { forma: f2, valor: v2 }];
    }
    return lista.map(pg => {
      if (pg.forma === 'credito') pg.parcelas = parcelas;
      pg.taxa = Taxas.calcular(pg.forma, pg.parcelas, pg.valor, tabelaTaxas);
      return pg;
    });
  };

  const atualizar = () => {
    U.$('#fTotal', m).textContent = U.dinheiro(total());
    U.$('#fSub', m).textContent = desc() > 0 ? `${U.dinheiro(subtotal)} − desconto ${U.dinheiro(desc())}` : '';
    U.$('#fDinheiro', m).classList.toggle('oculto', forma !== 'dinheiro');
    const rec = U.lerNum(U.$('#fRecebido', m).value);
    const tr = U.$('#fTroco', m);
    if (forma === 'dinheiro' && rec > 0) {
      tr.classList.remove('oculto');
      const troco = U.arred(rec - total(), 2);
      U.$('#fTrocoValor', m).textContent = troco >= 0 ? U.dinheiro(troco) : 'faltam ' + U.dinheiro(-troco);
      tr.style.background = troco >= 0 ? '' : 'var(--vermelho-claro)';
    } else tr.classList.add('oculto');
    // atalhos de notas
    const t = total();
    const notas = [t, ...[5, 10, 20, 50, 100, 200].filter(n => n > t)].slice(0, 5);
    U.$('#fNotas', m).innerHTML = notas.map((n, i) => `<button class="btn btn-contorno btn-pequeno" data-nota="${n}" type="button">${i === 0 ? 'Valor exato' : U.dinheiro(n)}</button>`).join('');
    U.$$('[data-nota]', m).forEach(b => b.onclick = () => { U.$('#fRecebido', m).value = U.paraCampo(+b.dataset.nota); atualizar(); });
    if (dividir) { const v1 = U.lerNum(U.$('#fV1', m).value); U.$('#fV2', m).value = U.paraCampo(Math.max(0, total() - v1)); }
    // parcelas (só no crédito) e quanto a maquininha vai cobrar
    const temCredito = dividir ? [U.$('#fF1', m).value, U.$('#fF2', m).value].includes('credito') : forma === 'credito';
    U.$('#fParcelasBox', m).classList.toggle('oculto', !temCredito);
    const pags = montarPagamentos();
    const taxa = U.arred(pags.reduce((s, pg) => s + pg.taxa, 0), 2);
    const caixaTaxa = U.$('#fTaxa', m);
    caixaTaxa.classList.toggle('oculto', !(taxa > 0));
    if (taxa > 0) caixaTaxa.innerHTML = `💳 Taxa da maquininha: <b>${U.dinheiro(taxa)}</b> — a loja recebe <b>${U.dinheiro(t - taxa)}</b>`;
  };
  U.$$('[data-forma]', m).forEach(b => b.onclick = () => {
    forma = b.dataset.forma;
    U.$$('[data-forma]', m).forEach(x => x.classList.toggle('ativa', x === b));
    atualizar();
    if (forma === 'dinheiro') U.$('#fRecebido', m).focus();
  });
  U.$('#fDesc', m).addEventListener('input', atualizar);
  U.$('#fRecebido', m).addEventListener('input', atualizar);
  U.$('#fV1', m).addEventListener('input', atualizar);
  ['#fF1', '#fF2', '#fParcelas'].forEach(s => U.$(s, m).addEventListener('change', atualizar));
  U.$('#fRecebido', m).addEventListener('keydown', e => { if (e.key === 'Enter') confirmar().then(ok => { if (ok !== false) janela.fechar(); }); });
  U.$('#fDescPct', m).onclick = async () => {
    const r = await U.perguntar('Desconto em %', 'Porcentagem de desconto', { modoTeclado: 'decimal', dica: 'Ex.: 10 para 10%' });
    if (r === null) return;
    U.$('#fDesc', m).value = U.paraCampo(subtotal * Math.min(100, U.lerNum(r)) / 100);
    atualizar();
  };
  U.$('#fAlternar', m).onclick = e => {
    e.preventDefault();
    dividir = !dividir;
    U.$('#fUma', m).classList.toggle('oculto', dividir);
    U.$('#fDuas', m).classList.toggle('oculto', !dividir);
    e.target.textContent = dividir ? 'Voltar para uma forma de pagamento' : 'Pagar com duas formas (ex.: parte em dinheiro, parte no PIX)';
    if (dividir) { U.$('#fV1', m).value = ''; setTimeout(() => U.$('#fV1', m).focus(), 50); }
    atualizar();
  };
  atualizar();
  if (!U.ehCelular()) setTimeout(() => U.$('#fRecebido', m).focus(), 80);

  async function confirmar() {
    const t = total();
    let troco = 0, recebido = null;
    if (!dividir) {
      recebido = U.lerNum(U.$('#fRecebido', m).value);
      if (forma === 'dinheiro' && recebido > 0) {
        if (recebido + 0.001 < t) { U.toast('O valor entregue é menor que o total', 'erro'); return false; }
        troco = U.arred(recebido - t, 2);
      } else recebido = null;
    } else {
      const v1 = U.arred(U.lerNum(U.$('#fV1', m).value), 2);
      if (v1 <= 0 || v1 >= t) { U.toast('Digite o valor da 1ª forma (menor que o total)', 'erro'); return false; }
    }
    const pagamentos = montarPagamentos();
    const cliente = { nome: U.$('#fCliNome', m).value.trim(), doc: U.digitos(U.$('#fCliDoc', m).value) };
    const venda = await PDV.registrar({ descontoGeral: desc(), pagamentos, troco, recebido, cliente });
    janela.fechar();
    Vendas.telaSucesso(venda);
    return false;
  }
};

/** Grava a venda, baixa o estoque e registra no histórico */
PDV.registrar = async function ({ descontoGeral, pagamentos, troco, recebido, cliente }) {
  const itens = PDV.carrinho.map(it => ({
    produtoId: it.produtoId, nome: it.nome, unidade: it.unidade, qtd: it.qtd, preco: it.preco,
    desconto: it.desconto || 0, total: PDV.totalItem(it),
    custoUnit: it.produtoId ? DB.custo(it.produtoId) : (it.custo || 0),
  }));
  const subtotal = U.arred(itens.reduce((s, it) => s + it.total, 0), 2);
  const venda = {
    id: U.uuid(), numero: DB.proximoNumeroVenda(), serie: Number(DB.dispositivo.serie) || 1, data: U.agora(),
    itens, subtotal, descontoGeral: U.arred(descontoGeral, 2), total: U.arred(subtotal - descontoGeral, 2),
    pagamentos, troco, recebido, cliente, status: 'concluida', dispositivo: DB.dispositivo.nome,
  };
  venda.pagamentos.forEach(p => { if (p.taxa === undefined || p.taxa === null) p.taxa = Taxas.calcular(p.forma, p.parcelas, p.valor); });
  venda.taxas = Taxas.daVenda(venda); // taxas de maquininha/PIX desta venda (R$)
  const lista = [['vendas', venda]];
  itens.forEach(it => {
    if (it.produtoId) lista.push(['movimentos', {
      id: U.uuid(), data: venda.data, produtoId: it.produtoId, qtd: -it.qtd, tipo: 'venda',
      custoUnit: null, ref: { tipo: 'venda', id: venda.id }, obs: `Venda ${venda.serie}-${venda.numero}`
    }]);
  });
  const formas = pagamentos.map(Taxas.nomePagamento).join(' + ');
  lista.push(DB.hist('venda', `Venda nº ${venda.serie}-${venda.numero}: ${itens.length} ${itens.length === 1 ? 'item' : 'itens'}, ${U.dinheiro(venda.total)} (${formas})`, { tipo: 'venda', id: venda.id }));
  await DB.salvarVarios(lista);
  PDV.carrinho = []; PDV.guardar(); PDV.desenhar();
  return venda;
};
