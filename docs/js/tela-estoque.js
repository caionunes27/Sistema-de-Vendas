/* ==========================================================
   tela-estoque.js — produtos, estoque e ajustes
   ========================================================== */
'use strict';

const Estoque = { filtro: 'todos', busca: '', limite: 150 };
Estoque.UNIDADES = ['UN', 'KG', 'G', 'L', 'ML', 'M', 'CX', 'PCT', 'FD', 'DZ', 'PAR', 'SC', 'LT', 'GL', 'RL', 'KIT'];

Telas.estoque = {
  titulo: 'Estoque',
  autoAtualizar: true,
  render(el, params) {
    if (params[0] === 'baixo') Estoque.filtro = 'baixo';
    const todos = DB.lista('produtos');
    const baixo = Rel.estoqueBaixo();
    const zerados = todos.filter(p => DB.estoque(p.id) <= 0);
    const semPreco = todos.filter(p => !(Number(p.precoVenda) > 0));
    let valorCusto = 0, valorVenda = 0;
    todos.forEach(p => { const e = Math.max(0, DB.estoque(p.id)); valorCusto += e * DB.custo(p.id); valorVenda += e * (Number(p.precoVenda) || 0); });

    el.innerHTML = `
      <div class="linha mb">
        <div class="input-com-botao cresce" style="min-width:220px">
          <input id="buscaEst" placeholder="🔍 Buscar por nome ou código" value="${U.esc(Estoque.busca)}" autocomplete="off">
          <button class="btn btn-azul btn-icone" id="camEst" title="Ler código de barras">📷</button>
        </div>
        <button class="btn btn-verde" id="novoProd">+ Novo produto</button>
      </div>
      <div class="filtros">
        ${[['todos', 'Todos', todos.length], ['baixo', '⚠️ Acabando', baixo.length], ['zerado', 'Sem estoque', zerados.length], ['sempreco', 'Sem preço', semPreco.length]]
        .map(f => `<button class="filtro ${Estoque.filtro === f[0] ? 'ativo' : ''}" data-f="${f[0]}">${f[1]} (${f[2]})</button>`).join('')}
      </div>
      <div class="grade grade-3 mb">
        <div class="indicador"><div class="rotulo">Produtos cadastrados</div><div class="valor">${todos.length}</div></div>
        <div class="indicador"><div class="rotulo">Estoque pelo custo ${Rel.botaoAjuda('estoqueCusto')}</div><div class="valor">${U.dinheiro(valorCusto)}</div></div>
        <div class="indicador"><div class="rotulo">Estoque pelo preço de venda</div><div class="valor">${U.dinheiro(valorVenda)}</div></div>
      </div>
      <div id="listaEst"></div>`;

    const desenharLista = () => {
      let lista = Estoque.busca ? DB.buscarProdutos(Estoque.busca, 100000) : todos.slice().sort((a, b) => a.nome.localeCompare(b.nome));
      if (Estoque.filtro === 'baixo') { const ids = new Set(baixo.map(p => p.id)); lista = lista.filter(p => ids.has(p.id)); }
      if (Estoque.filtro === 'zerado') lista = lista.filter(p => DB.estoque(p.id) <= 0);
      if (Estoque.filtro === 'sempreco') lista = lista.filter(p => !(Number(p.precoVenda) > 0));
      const area = U.$('#listaEst', el);
      if (!lista.length) { area.innerHTML = `<div class="cartao vazio"><span>📦</span>Nenhum produto aqui.</div>`; return; }
      area.innerHTML = `<ul class="lista lista-caixa">${lista.slice(0, Estoque.limite).map(p => {
        const est = DB.estoque(p.id), custo = DB.custo(p.id), preco = Number(p.precoVenda) || 0;
        const min = Number(p.estoqueMin) || 0;
        const cls = est <= 0 ? 'vermelha' : (min > 0 && est <= min) ? 'laranja' : 'verde';
        return `<li data-id="${p.id}">
          <div class="cresce"><div class="titulo">${U.esc(p.nome)}</div>
            <div class="sub">${U.esc(p.ean || p.codigo || 'sem código')} • custo ${U.dinheiro(custo)}${preco && custo ? ' • margem ' + U.pct((preco - custo) / preco) : ''}</div></div>
          <div class="direita"><div class="negrito">${preco ? U.dinheiro(preco) : '<span class="vermelho">sem preço</span>'}</div>
            <span class="etiqueta ${cls}">${U.qtd(est)} ${U.esc(p.unidade || 'UN')}</span></div></li>`;
      }).join('')}</ul>
      ${lista.length > Estoque.limite ? `<button class="btn btn-contorno btn-bloco mt" id="maisEst">Mostrar mais (${lista.length - Estoque.limite} restantes)</button>` : ''}`;
      U.$$('li[data-id]', area).forEach(li => li.onclick = () => { location.hash = '#/produto/' + li.dataset.id; });
      const mais = U.$('#maisEst', area);
      if (mais) mais.onclick = () => { Estoque.limite += 300; desenharLista(); };
    };
    const busca = U.$('#buscaEst', el);
    busca.addEventListener('input', U.debounce(() => { Estoque.busca = busca.value.trim(); Estoque.limite = 150; desenharLista(); }, 150));
    U.$$('[data-f]', el).forEach(b => b.onclick = () => { Estoque.filtro = b.dataset.f; Telas.estoque.render(el, []); });
    U.$('#novoProd', el).onclick = () => Estoque.formProduto(null, { aoSalvar: p => { location.hash = '#/produto/' + p.id; } });
    U.$('#camEst', el).onclick = () => Scanner.abrir({
      aoLer: c => {
        const p = DB.produtoPorCodigo(c);
        if (p) location.hash = '#/produto/' + p.id;
        else Estoque.formProduto(null, { ean: c, aoSalvar: np => { location.hash = '#/produto/' + np.id; } });
      }
    });
    desenharLista();
  }
};

/* ---------- Página de um produto ---------- */
Telas.produto = {
  titulo: 'Produto',
  autoAtualizar: true,
  render(el, params) {
    const p = DB.get('produtos', params[0]);
    if (!p) { el.innerHTML = `<div class="cartao vazio"><span>❓</span>Produto não encontrado (pode ter sido excluído).<br><a href="#/estoque">Voltar ao estoque</a></div>`; return; }
    const est = DB.estoque(p.id), custo = DB.custo(p.id), preco = Number(p.precoVenda) || 0;
    const lucroUn = preco - custo;
    // saldo após cada movimento
    const movsAsc = DB.movimentosDoProduto(p.id).slice().reverse();
    let saldo = 0;
    const comSaldo = movsAsc.map(m => { saldo = U.arred(saldo + Number(m.qtd), 3); return Object.assign({}, m, { saldo }); }).reverse();
    const nomeTipo = { entrada: '📥 Entrada de nota', venda: '🛒 Venda', ajuste: '✋ Ajuste' };

    el.innerHTML = `
      <div class="cartao">
        <div class="linha entre">
          <div><h2>${U.esc(p.nome)}</h2>
            <div class="suave">${p.ean ? 'Código de barras: ' + U.esc(p.ean) : 'Sem código de barras'}${p.codigo ? ' • Código: ' + U.esc(p.codigo) : ''}${p.categoria ? ' • ' + U.esc(p.categoria) : ''}${p.ncm ? ' • NCM ' + U.esc(p.ncm) : ''}</div></div>
          <div class="linha">
            <button class="btn btn-azul" id="pEditar">✏️ Editar</button>
            <button class="btn btn-laranja" id="pAjustar">± Ajustar estoque</button>
          </div>
        </div>
      </div>
      <div class="grade grade-3 mb">
        <div class="indicador ${est <= 0 ? 'ruim' : 'destaque'}"><div class="rotulo">Estoque</div><div class="valor">${U.qtd(est)} ${U.esc(p.unidade || 'UN')}</div>
          <div class="extra">mínimo desejado: ${U.qtd(p.estoqueMin || 0)}</div></div>
        <div class="indicador"><div class="rotulo">Preço de venda</div><div class="valor">${U.dinheiro(preco)}</div></div>
        <div class="indicador"><div class="rotulo">Custo médio ${Rel.botaoAjuda('custoMedio')}</div><div class="valor">${U.dinheiro(custo)}</div></div>
        <div class="indicador"><div class="rotulo">Lucro por unidade</div><div class="valor ${lucroUn < 0 ? 'vermelho' : ''}">${U.dinheiro(lucroUn)}</div>
          <div class="extra">margem ${preco ? U.pct(lucroUn / preco) : '—'} • markup ${custo ? U.pct(lucroUn / custo) : '—'}</div></div>
      </div>
      ${(p.fornecedores || []).length ? `<div class="cartao"><h3>Vínculos com fornecedores</h3>
        <p class="suave pequeno">Nas próximas notas destes fornecedores, este produto será reconhecido sozinho.</p>
        <ul class="lista">${p.fornecedores.map((f, i) => `<li style="cursor:default"><div class="cresce">${U.esc(f.nome || U.fmtCNPJ(f.cnpj))}<div class="sub">código do fornecedor: ${U.esc(f.cProd)} • cada ${U.esc(f.unidade || 'unidade')} da nota = ${U.qtd(f.fator || 1)} ${U.esc(p.unidade || 'UN')}</div></div>
          <button class="btn btn-contorno btn-pequeno" data-desvincular="${i}">Desvincular</button></li>`).join('')}</ul></div>` : ''}
      <div class="cartao">
        <h3>Movimentações do estoque</h3>
        ${comSaldo.length ? `<div class="rolagem-x"><table class="tabela"><thead><tr><th>Data</th><th>Tipo</th><th class="num">Qtd</th><th class="num">Custo un.</th><th class="num">Saldo</th><th>Obs.</th></tr></thead><tbody>
          ${comSaldo.slice(0, 300).map(m => `<tr><td>${U.dataHora(m.data)}</td><td>${nomeTipo[m.tipo] || m.tipo}</td>
            <td class="num ${m.qtd < 0 ? 'vermelho' : 'verde'}">${m.qtd > 0 ? '+' : ''}${U.qtd(m.qtd)}</td>
            <td class="num">${m.custoUnit !== null && m.custoUnit !== undefined ? U.dinheiro(m.custoUnit) : ''}</td>
            <td class="num">${U.qtd(m.saldo)}</td><td>${m.ref && m.ref.tipo === 'nota' ? `<a href="#/nota/${m.ref.id}">${U.esc(m.obs || 'ver nota')}</a>` : m.ref && m.ref.tipo === 'venda' ? `<a href="#/venda/${m.ref.id}">${U.esc(m.obs || 'ver venda')}</a>` : U.esc(m.obs || '')}</td></tr>`).join('')}
          </tbody></table></div>` : '<p class="suave">Nenhuma movimentação ainda.</p>'}
      </div>
      <button class="btn btn-contorno" id="pExcluir">🗑 Excluir produto</button>`;

    U.$('#pEditar', el).onclick = () => Estoque.formProduto(p);
    U.$('#pAjustar', el).onclick = () => Estoque.ajustar(p);
    U.$$('[data-desvincular]', el).forEach(b => b.onclick = async () => {
      p.fornecedores.splice(+b.dataset.desvincular, 1);
      await DB.salvar('produtos', p);
    });
    U.$('#pExcluir', el).onclick = async () => {
      if (!await U.confirmar('Excluir produto', `Excluir <b>${U.esc(p.nome)}</b>?<br><small>O histórico de vendas continua guardado.</small>`, { ok: 'Excluir', perigo: true })) return;
      p._del = true;
      await DB.salvarVarios([['produtos', p], DB.hist('produto', `Produto excluído: ${p.nome}`, { tipo: 'produto', id: p.id })]);
      U.toast('Produto excluído', 'ok');
      location.hash = '#/estoque';
    };
  }
};

/* ---------- Formulário de produto (novo ou editar) ---------- */
Estoque.formProduto = function (prod, op = {}) {
  const novo = !prod;
  const p = prod ? Object.assign({}, prod) : { nome: op.nome || '', ean: op.ean || '', unidade: 'UN', precoVenda: '', custo: '', estoqueMin: '' };
  const custoAtual = novo ? '' : DB.custo(p.id);
  const loja = DB.loja();
  const janela = U.modal({
    titulo: novo ? 'Novo produto' : 'Editar produto',
    html: `
      <label class="campo"><span>Nome do produto *</span><input id="fpNome" value="${U.esc(p.nome)}" ${!p.nome ? 'autofocus' : ''}></label>
      <label class="campo"><span>Código de barras</span>
        <div class="input-com-botao"><input id="fpEan" inputmode="numeric" value="${U.esc(p.ean || '')}" placeholder="Leia ou digite">
        <button class="btn btn-azul btn-icone" id="fpCam" type="button">📷</button></div></label>
      <div class="grade grade-2">
        <label class="campo"><span>Unidade de venda</span><select id="fpUn">${Estoque.UNIDADES.concat(Estoque.UNIDADES.includes(p.unidade) ? [] : [p.unidade]).map(u => `<option ${u === p.unidade ? 'selected' : ''}>${U.esc(u)}</option>`).join('')}</select></label>
        <label class="campo"><span>Código interno (opcional)</span><input id="fpCod" value="${U.esc(p.codigo || '')}"></label>
        <label class="campo"><span>Custo por unidade (R$)</span><input id="fpCusto" inputmode="decimal" value="${U.paraCampo(novo ? p.custo : custoAtual)}" placeholder="0,00">
          <small>${novo ? 'Quanto a loja paga por unidade.' : 'Calculado pelas notas de entrada. Só mude se estiver errado.'}</small></label>
        <label class="campo"><span>Acréscimo sobre o custo (%)</span>
          <div class="input-com-botao"><input id="fpMarkup" inputmode="decimal" placeholder="${U.esc(String(loja.margemPadrao))}">
          <button class="btn btn-contorno" id="fpCalc" type="button">Calcular preço</button></div>
          <small>Ex.: 40% em cima do custo.</small></label>
        <label class="campo"><span>Preço de venda (R$) *</span><input id="fpPreco" inputmode="decimal" value="${U.paraCampo(p.precoVenda)}" placeholder="0,00" ${p.nome ? 'autofocus' : ''}>
          <small id="fpLucro"></small></label>
        <label class="campo"><span>Estoque mínimo (aviso)</span><input id="fpMin" inputmode="decimal" value="${U.esc(p.estoqueMin === '' || p.estoqueMin === undefined ? '' : String(p.estoqueMin).replace('.', ','))}" placeholder="Ex.: 5">
          <small>Avisa quando o estoque chegar nesse número.</small></label>
        ${novo ? `<label class="campo"><span>Estoque inicial (quantidade que já tem na loja)</span><input id="fpEstIni" inputmode="decimal" placeholder="0"></label>` : ''}
        <label class="campo"><span>Categoria (opcional)</span><input id="fpCat" value="${U.esc(p.categoria || '')}" list="listaCategorias">
          <datalist id="listaCategorias">${[...new Set(DB.lista('produtos').map(x => x.categoria).filter(Boolean))].map(c => `<option value="${U.esc(c)}">`).join('')}</datalist></label>
        <label class="campo"><span>NCM (opcional, para nota fiscal)</span><input id="fpNcm" inputmode="numeric" value="${U.esc(p.ncm || '')}" placeholder="8 números"></label>
      </div>`,
    botoes: [{ texto: 'Cancelar', classe: 'btn-contorno' }, { texto: '💾 Salvar', classe: 'btn-verde', acao: () => salvar() }]
  });
  const m = janela.el;
  const atualizarLucro = () => {
    const c = U.lerNum(U.$('#fpCusto', m).value), pr = U.lerNum(U.$('#fpPreco', m).value);
    U.$('#fpLucro', m).innerHTML = pr > 0 && c > 0 ? `Lucro: <b class="${pr - c < 0 ? 'vermelho' : 'verde'}">${U.dinheiro(pr - c)}</b> por unidade (margem ${U.pct((pr - c) / pr)})` : '';
  };
  U.$('#fpCusto', m).addEventListener('input', atualizarLucro);
  U.$('#fpPreco', m).addEventListener('input', atualizarLucro);
  U.$('#fpCalc', m).onclick = () => {
    const c = U.lerNum(U.$('#fpCusto', m).value);
    const mk = U.$('#fpMarkup', m).value.trim() ? U.lerNum(U.$('#fpMarkup', m).value) : Number(loja.margemPadrao) || 0;
    if (!c) { U.toast('Preencha o custo primeiro', 'alerta'); return; }
    U.$('#fpPreco', m).value = U.paraCampo(c * (1 + mk / 100));
    atualizarLucro();
  };
  U.$('#fpCam', m).onclick = () => Scanner.abrir({ aoLer: c => { U.$('#fpEan', m).value = c; } });
  atualizarLucro();

  async function salvar() {
    const nome = U.$('#fpNome', m).value.trim();
    if (!nome) { U.toast('Digite o nome do produto', 'erro'); return false; }
    const ean = U.digitos(U.$('#fpEan', m).value);
    if (ean) {
      const outro = DB.lista('produtos').find(x => x.ean === ean && x.id !== p.id);
      if (outro) { U.toast(`Esse código de barras já é do produto "${outro.nome}"`, 'erro', 5000); return false; }
    }
    const custoDigitado = U.lerNum(U.$('#fpCusto', m).value);
    const r = Object.assign(prod || { id: U.uuid(), criadoEm: U.agora(), fornecedores: [] }, {
      nome, ean, unidade: U.$('#fpUn', m).value, codigo: U.$('#fpCod', m).value.trim(),
      precoVenda: U.arred(U.lerNum(U.$('#fpPreco', m).value), 2),
      estoqueMin: U.lerNum(U.$('#fpMin', m).value), categoria: U.$('#fpCat', m).value.trim(), ncm: U.digitos(U.$('#fpNcm', m).value),
    });
    const lista = [];
    if (novo) {
      r.custo = custoDigitado;
      const ini = U.lerNum(U.$('#fpEstIni', m).value);
      lista.push(['produtos', r]);
      if (ini) lista.push(['movimentos', { id: U.uuid(), data: U.agora(), produtoId: r.id, qtd: ini, tipo: 'ajuste', custoUnit: custoDigitado || null, obs: 'Estoque inicial' }]);
      lista.push(DB.hist('produto', `Produto cadastrado: ${nome}${ini ? ' (estoque inicial ' + U.qtd(ini) + ')' : ''}`, { tipo: 'produto', id: r.id }));
    } else {
      if (Math.abs(custoDigitado - custoAtual) > 0.0001) { r.custo = custoDigitado; r.custoManualEm = U.agora(); }
      lista.push(['produtos', r]);
      lista.push(DB.hist('produto', `Produto alterado: ${nome}`, { tipo: 'produto', id: r.id }));
    }
    await DB.salvarVarios(lista);
    U.toast('Produto salvo', 'ok');
    if (op.aoSalvar) op.aoSalvar(r);
  }
};

/* ---------- Ajuste manual de estoque ---------- */
Estoque.ajustar = function (p) {
  const atual = DB.estoque(p.id);
  let tipo = 'contagem';
  const janela = U.modal({
    titulo: 'Ajustar estoque — ' + U.esc(p.nome),
    html: `<p>Estoque atual no sistema: <b>${U.qtd(atual)} ${U.esc(p.unidade || 'UN')}</b></p>
      <div class="formas mb">
        <button class="forma ativa" data-t="contagem" type="button"><span>🔢</span>Contei e o certo é...</button>
        <button class="forma" data-t="entrada" type="button"><span>➕</span>Chegou (sem nota)</button>
        <button class="forma" data-t="saida" type="button"><span>➖</span>Perda / quebra / vencido</button>
      </div>
      <label class="campo"><span id="ajRot">Quantidade que existe de verdade</span><input id="ajQtd" inputmode="decimal" autofocus></label>
      <label class="campo oculto" id="ajCustoCampo"><span>Custo por unidade (R$, opcional)</span><input id="ajCusto" inputmode="decimal" value="${U.paraCampo(DB.custo(p.id))}"></label>
      <label class="campo"><span>Motivo (opcional)</span><input id="ajObs" placeholder="Ex.: contagem do mês"></label>`,
    botoes: [{ texto: 'Cancelar', classe: 'btn-contorno' }, {
      texto: 'Confirmar', classe: 'btn-verde', acao: async (f, m) => {
        const v = U.lerNum(U.$('#ajQtd', m).value);
        if (U.$('#ajQtd', m).value.trim() === '') { U.toast('Digite a quantidade', 'erro'); return false; }
        let qtd = tipo === 'contagem' ? U.arred(v - atual, 3) : tipo === 'entrada' ? v : -v;
        if (!qtd) { U.toast('Nada mudou', 'alerta'); return; }
        const obs = U.$('#ajObs', m).value.trim() || { contagem: 'Contagem de estoque', entrada: 'Entrada sem nota', saida: 'Perda / quebra' }[tipo];
        const custo = tipo === 'entrada' && U.$('#ajCusto', m).value.trim() ? U.lerNum(U.$('#ajCusto', m).value) : null;
        await DB.salvarVarios([
          ['movimentos', { id: U.uuid(), data: U.agora(), produtoId: p.id, qtd, tipo: 'ajuste', custoUnit: custo, obs }],
          DB.hist('ajuste', `Ajuste de estoque: ${p.nome} ${qtd > 0 ? '+' : ''}${U.qtd(qtd)} (${obs})`, { tipo: 'produto', id: p.id })
        ]);
        U.toast('Estoque ajustado', 'ok');
      }
    }]
  });
  const m = janela.el;
  U.$$('[data-t]', m).forEach(b => b.onclick = () => {
    tipo = b.dataset.t;
    U.$$('[data-t]', m).forEach(x => x.classList.toggle('ativa', x === b));
    U.$('#ajRot', m).textContent = { contagem: 'Quantidade que existe de verdade', entrada: 'Quantidade que chegou', saida: 'Quantidade perdida' }[tipo];
    U.$('#ajCustoCampo', m).classList.toggle('oculto', tipo !== 'entrada');
    U.$('#ajQtd', m).focus();
  });
};
