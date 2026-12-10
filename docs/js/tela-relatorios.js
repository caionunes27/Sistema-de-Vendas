/* ==========================================================
   tela-relatorios.js — relatórios e cálculos financeiros
   Todos os números são explicados com o botão "?".
   ========================================================== */
'use strict';

const Rel = { periodo: 'mes', de: '', ate: '' };

Rel.AJUDA = {
  faturamento: ['Faturamento', 'É tudo o que entrou de dinheiro com vendas no período (já tirando os descontos). Vendas canceladas não contam.'],
  cmv: ['Custo das mercadorias vendidas (CMV)', 'Quanto a loja pagou ao fornecedor pelos produtos que foram vendidos. É calculado com o custo médio de cada produto no momento da venda (inclui frete e impostos da nota de compra).'],
  lucroBruto: ['Lucro bruto', 'Faturamento − custo das mercadorias vendidas. É o que sobra das vendas depois de "repor" o que foi pago pelos produtos, antes de pagar as contas da loja.'],
  margemBruta: ['Margem bruta', 'Quanto do preço de venda vira lucro bruto. Ex.: margem de 30% = de cada R$ 100 vendidos, R$ 30 são lucro bruto.'],
  markup: ['Markup', 'Quanto, em média, o preço de venda está acima do custo. Ex.: markup de 50% = produto que custou R$ 10 foi vendido por R$ 15.'],
  lucroLiquido: ['Lucro líquido estimado', 'Lucro bruto − taxas das maquininhas − despesas da loja (aluguel, luz, etc.) − impostos estimados. É uma estimativa do que realmente sobrou. Confirme com seu contador.'],
  taxas: ['Taxas de pagamento', 'O que as maquininhas de cartão e o PIX descontaram das vendas, conforme as taxas cadastradas em Configurações → Taxas das formas de pagamento. Cada venda guarda a taxa do dia em que foi feita.'],
  despesas: ['Despesas', 'Contas da loja lançadas na tela Despesas (aluguel, energia, água, funcionários, DAS, etc.) com data dentro do período.'],
  impostos: ['Impostos estimados', 'Faturamento × a porcentagem de imposto configurada (Configurações → Dados da loja). Se for MEI, deixe 0% e lance o DAS como despesa.'],
  ticket: ['Ticket médio', 'Valor médio de cada venda: faturamento ÷ número de vendas.'],
  compras: ['Compras', 'Soma das notas de fornecedor lançadas no período (só os itens que não foram desfeitos).'],
  equilibrio: ['Ponto de equilíbrio', 'Quanto a loja precisa vender no período, com a margem atual, só para pagar as despesas, as taxas das maquininhas e os impostos. Acima disso é lucro.'],
  estoqueCusto: ['Valor do estoque', 'Quanto vale tudo o que está parado na prateleira, pelo preço que a loja pagou. Dinheiro "empatado" em mercadoria.'],
  custoMedio: ['Custo médio', 'Média do que a loja pagou por unidade, pesando cada compra pela quantidade. Atualiza sozinho a cada nota lançada (e volta ao valor anterior se a nota for desfeita).'],
  descontos: ['Descontos', 'Total de descontos dados nas vendas do período.'],
  limiteMEI: ['Limite do MEI', 'O MEI pode faturar até um limite por ano (configurável em Configurações → Dados da loja). A barra soma todas as vendas do ano. Passar do limite pode tirar a loja do MEI — por isso o sistema avisa antes. Confirme os valores com o contador.'],
  parados: ['Produtos parados', 'Produtos com estoque que não venderam nada no período. É dinheiro parado — pense em promoção.'],
};
Rel.botaoAjuda = chave => `<button class="ajuda" data-ajuda="${chave}" title="O que é isso?" type="button">?</button>`;
Rel.mostrarAjuda = chave => { const a = Rel.AJUDA[chave]; if (a) U.modal({ titulo: a[0], html: `<p class="grande">${a[1]}</p>`, botoes: [{ texto: 'Entendi', classe: 'btn-azul' }] }); };

/** Faturamento do ano contra o limite do MEI (sempre o ano atual, qualquer que seja o período escolhido) */
Rel.limiteMEI = function () {
  const loja = DB.loja();
  if (loja.regime !== 'mei') return null;
  const hoje = new Date(), ano = hoje.getFullYear();
  const per = { ini: new Date(ano, 0, 1), fim: new Date(ano + 1, 0, 1) };
  const faturado = DB.lista('vendas').filter(v => v.status !== 'cancelada' && U.noPeriodo(v.data, per)).reduce((s, v) => s + v.total, 0);
  const limite = Number(loja.limiteMEI) || DB.LOJA_PADRAO.limiteMEI;
  const diasPassados = Math.max(1, Math.ceil((hoje - per.ini) / 86400000));
  const diasAno = Math.round((per.fim - per.ini) / 86400000);
  return { ano, faturado, limite, pct: faturado / limite, projecao: faturado / diasPassados * diasAno };
};
Rel.htmlLimiteMEI = function (lm) {
  if (!lm) return '';
  const cor = lm.pct >= 1 ? 'var(--vermelho)' : lm.pct >= 0.8 ? 'var(--laranja)' : 'var(--verde)';
  const alerta = lm.pct >= 1 ? '<div class="aviso perigo mt">⚠️ O faturamento passou do limite do MEI. Fale com o contador o quanto antes.</div>'
    : lm.projecao > lm.limite ? `<div class="aviso alerta mt">⚠️ No ritmo atual, o ano fecha em cerca de <b>${U.dinheiro(lm.projecao)}</b>, acima do limite. Converse com o contador.</div>` : '';
  return `<div class="cartao"><h3>📏 Limite do MEI em ${lm.ano} ${Rel.botaoAjuda('limiteMEI')}</h3>
    <div class="linha entre"><span>Vendido no ano: <b>${U.dinheiro(lm.faturado)}</b> de ${U.dinheiro(lm.limite)}</span><b style="color:${cor}">${U.pct(lm.pct)}</b></div>
    <div class="barras-h mt"><div class="trilho" style="height:1.1rem"><div class="enchimento" style="width:${Math.min(100, lm.pct * 100)}%;background:${cor}"></div></div></div>
    <div class="suave pequeno mt">No ritmo atual, o ano deve fechar em cerca de ${U.dinheiro(lm.projecao)}.</div>${alerta}</div>`;
};

/** Produtos com estoque no mínimo ou abaixo */
Rel.estoqueBaixo = () => DB.lista('produtos').filter(p => {
  const e = DB.estoque(p.id), min = Number(p.estoqueMin) || 0;
  return min > 0 ? e <= min : e < 0;
}).sort((a, b) => DB.estoque(a.id) - DB.estoque(b.id));

/* ---------- O CÁLCULO ---------- */
Rel.calcular = function (per, op = {}) {
  const loja = DB.loja();
  const vendas = DB.lista('vendas').filter(v => v.status !== 'cancelada' && U.noPeriodo(v.data, per));
  let faturamento = 0, cmv = 0, descontos = 0, itensVendidos = 0;
  const formas = {}, dias = {}, prods = {};
  let taxas = 0;
  const dia = 86400000;
  const nDias = Math.round((per.fim - per.ini) / dia);
  const porMes = nDias > 92;
  const chaveTempo = d => porMes ? U.diaChave(d).slice(0, 7) : U.diaChave(d);
  if (!op.semAnterior && nDias <= 400) {
    for (let t = +per.ini; t < +per.fim; t += dia) { const k = chaveTempo(new Date(t)); if (!dias[k]) dias[k] = { dia: k, n: 0, faturamento: 0, lucro: 0 }; }
  }
  vendas.forEach(v => {
    faturamento += v.total;
    descontos += (v.descontoGeral || 0) + v.itens.reduce((s, it) => s + (it.desconto || 0), 0);
    let custoV = 0;
    v.itens.forEach(it => {
      const custoIt = it.qtd * (Number(it.custoUnit) || 0);
      custoV += custoIt; itensVendidos += it.qtd;
      const parteDesc = v.subtotal > 0 ? (it.total / v.subtotal) * (v.descontoGeral || 0) : 0;
      const receita = it.total - parteDesc;
      const k = it.produtoId || 'avulso:' + it.nome;
      if (!prods[k]) prods[k] = { id: it.produtoId, nome: it.nome, qtd: 0, faturamento: 0, lucro: 0 };
      prods[k].qtd += it.qtd; prods[k].faturamento += receita; prods[k].lucro += receita - custoIt;
    });
    cmv += custoV;
    (v.pagamentos || []).forEach(p => {
      const fx = Taxas.faixa(p.forma, p.parcelas), tx = Taxas.doPagamento(p);
      if (!formas[fx]) formas[fx] = { forma: fx, valor: 0, taxa: 0, n: 0 };
      formas[fx].valor += p.valor; formas[fx].taxa += tx; formas[fx].n++;
      taxas += tx;
    });
    const k = chaveTempo(v.data);
    if (!dias[k]) dias[k] = { dia: k, n: 0, faturamento: 0, lucro: 0 };
    dias[k].n++; dias[k].faturamento += v.total; dias[k].lucro += v.total - custoV;
  });
  const despesasL = DB.lista('despesas').filter(d => U.noPeriodo(U.dataDeDia(d.data), per));
  const despesas = despesasL.reduce((s, d) => s + (Number(d.valor) || 0), 0);
  const despCat = {};
  despesasL.forEach(d => { despCat[d.categoria || 'Outros'] = (despCat[d.categoria || 'Outros'] || 0) + Number(d.valor || 0); });
  const notas = DB.lista('notas').filter(n => n.status !== 'desfeita' && U.noPeriodo(n.dataEntrada, per));
  let compras = 0; const fornec = {};
  notas.forEach(n => {
    const v = Compras.valorAtivo(n);
    compras += v;
    const k = (n.fornecedor && (n.fornecedor.cnpj || n.fornecedor.nome)) || '?';
    if (!fornec[k]) fornec[k] = { nome: (n.fornecedor && n.fornecedor.nome) || 'Não informado', n: 0, valor: 0 };
    fornec[k].n++; fornec[k].valor += v;
  });
  const impostoPct = (Number(loja.impostoPct) || 0) / 100;
  const lucroBruto = faturamento - cmv;
  const impostos = faturamento * impostoPct;
  const margemBruta = faturamento ? lucroBruto / faturamento : 0;
  const taxaPct = faturamento ? taxas / faturamento : 0;
  const lucroLiquido = lucroBruto - taxas - despesas - impostos;
  const r = {
    faturamento, cmv, lucroBruto, descontos, itensVendidos, nVendas: vendas.length,
    ticketMedio: vendas.length ? faturamento / vendas.length : 0,
    margemBruta, markup: cmv ? faturamento / cmv - 1 : NaN,
    despesas, impostos, taxas, taxaPct, lucroLiquido,
    margemLiquida: faturamento ? lucroLiquido / faturamento : 0,
    compras,
    pontoEquilibrio: despesas > 0 && margemBruta - impostoPct - taxaPct > 0 ? despesas / (margemBruta - impostoPct - taxaPct) : 0,
    porForma: Object.values(formas).map(f => Object.assign(f, { liquido: f.valor - f.taxa })).sort((a, b) => b.valor - a.valor),
    porDia: Object.values(dias).sort((a, b) => (a.dia < b.dia ? -1 : 1)), porMes,
    topProdutos: Object.values(prods).sort((a, b) => b.faturamento - a.faturamento),
    despesasPorCategoria: Object.entries(despCat).map(([categoria, valor]) => ({ categoria, valor })).sort((a, b) => b.valor - a.valor),
    comprasPorFornecedor: Object.values(fornec).sort((a, b) => b.valor - a.valor),
  };
  if (!op.semAnterior) {
    let estoqueCusto = 0, estoqueVenda = 0;
    const vendidos = new Set(Object.values(prods).map(p => p.id).filter(Boolean));
    r.parados = [];
    DB.lista('produtos').forEach(p => {
      const e = Math.max(0, DB.estoque(p.id));
      estoqueCusto += e * DB.custo(p.id); estoqueVenda += e * (Number(p.precoVenda) || 0);
      if (e > 0 && !vendidos.has(p.id)) r.parados.push({ p, valor: e * DB.custo(p.id), estoque: e });
    });
    r.parados.sort((a, b) => b.valor - a.valor);
    r.estoqueCusto = estoqueCusto; r.estoqueVenda = estoqueVenda;
    const dur = per.fim - per.ini;
    r.anterior = Rel.calcular({ ini: new Date(+per.ini - dur), fim: per.ini }, { semAnterior: true });
  }
  return r;
};

/* ---------- Seletor de período (usado em várias telas) ---------- */
Rel.OPCOES_PERIODO = [['hoje', 'Hoje'], ['ontem', 'Ontem'], ['7dias', '7 dias'], ['mes', 'Este mês'], ['mesPassado', 'Mês passado'], ['ano', 'Este ano'], ['personalizado', 'Escolher datas']];
Rel.seletorPeriodo = est => `
  <div class="filtros">${Rel.OPCOES_PERIODO.map(o => `<button class="filtro ${est.periodo === o[0] ? 'ativo' : ''}" data-periodo="${o[0]}">${o[1]}</button>`).join('')}</div>
  <div class="linha mb ${est.periodo === 'personalizado' ? '' : 'oculto'}" id="datasPers">
    <label>De <input type="date" id="perDe" value="${est.de || U.hojeISO()}" style="width:auto"></label>
    <label>Até <input type="date" id="perAte" value="${est.ate || U.hojeISO()}" style="width:auto"></label>
    <button class="btn btn-azul btn-pequeno" id="perOk">Ver</button>
  </div>`;
Rel.ligarSeletor = function (el, est, redesenhar) {
  U.$$('[data-periodo]', el).forEach(b => b.onclick = () => {
    est.periodo = b.dataset.periodo;
    if (est.periodo === 'personalizado') { est.de = est.de || U.hojeISO(); est.ate = est.ate || U.hojeISO(); }
    redesenhar();
  });
  const ok = U.$('#perOk', el);
  if (ok) ok.onclick = () => { est.de = U.$('#perDe', el).value; est.ate = U.$('#perAte', el).value; redesenhar(); };
};
Rel.tituloPeriodo = est => {
  if (est.periodo === 'personalizado') return `${U.data(U.dataDeDia(est.de))} a ${U.data(U.dataDeDia(est.ate))}`;
  const o = Rel.OPCOES_PERIODO.find(x => x[0] === est.periodo);
  const p = U.periodo(est.periodo);
  return (o ? o[1] : '') + ` (${U.data(p.ini)} a ${U.data(new Date(+p.fim - 1))})`;
};

/* ---------- Gráfico de barras simples (SVG) ---------- */
Rel.grafico = function (dados, porMes) {
  if (!dados.length) return '<p class="suave">Sem dados.</p>';
  const max = Math.max(...dados.map(d => d.faturamento), 1);
  const largBarra = 26, esp = 8, alt = 200, base = 175;
  const larg = Math.max(dados.length * (largBarra + esp) + 50, 300);
  const passo = Math.ceil(dados.length / 16);
  const barras = dados.map((d, i) => {
    const x = 45 + i * (largBarra + esp);
    const h = (d.faturamento / max) * 150, hl = Math.max(0, (d.lucro / max) * 150);
    const rot = porMes ? d.dia.slice(5, 7) + '/' + d.dia.slice(2, 4) : d.dia.slice(8, 10) + '/' + d.dia.slice(5, 7);
    return `<g><title>${rot}: ${U.dinheiro(d.faturamento)} (${d.n} vendas, lucro bruto ${U.dinheiro(d.lucro)})</title>
      <rect class="barra" x="${x}" y="${base - h}" width="${largBarra}" height="${Math.max(h, d.faturamento ? 1 : 0)}" rx="3" fill-opacity="0.45"></rect>
      <rect x="${x}" y="${base - hl}" width="${largBarra}" height="${hl}" rx="3" fill="var(--verde-escuro)"></rect>
      ${i % passo === 0 ? `<text x="${x + largBarra / 2}" y="${base + 15}" text-anchor="middle">${rot}</text>` : ''}</g>`;
  }).join('');
  return `<div class="grafico"><svg viewBox="0 0 ${larg} ${alt}" width="${larg}" height="${alt}">
    <text x="0" y="${base - 150 + 4}">${U.num(max, 0)}</text><text x="0" y="${base + 4}">0</text>
    <line x1="42" x2="${larg}" y1="${base}" y2="${base}" stroke="#ccc"></line>${barras}</svg></div>
    <div class="pequeno suave"><span style="color:var(--verde)">■</span> faturamento &nbsp; <span style="color:var(--verde-escuro)">■</span> lucro bruto</div>`;
};
Rel.barrasH = (itens, total, rotulo) => `<div class="barras-h">${itens.map(i => `<div class="linha-b"><span>${U.esc(rotulo(i))}</span>
  <div class="trilho"><div class="enchimento" style="width:${total ? Math.max(1, i.valor / total * 100) : 0}%"></div></div><b>${U.dinheiro(i.valor)}</b></div>`).join('')}</div>`;

Rel.variacao = function (atual, ant, inverso) {
  if (!ant) return '';
  const v = (atual - ant) / Math.abs(ant);
  if (!isFinite(v) || Math.abs(v) < 0.0005) return '<span class="suave">= período anterior</span>';
  const bom = inverso ? v < 0 : v > 0;
  return `<span class="${bom ? 'verde' : 'vermelho'}">${v > 0 ? '▲' : '▼'} ${U.pct(Math.abs(v))}</span> vs. período anterior`;
};

/* ---------- A TELA ---------- */
Telas.relatorios = {
  titulo: 'Relatórios',
  autoAtualizar: true,
  render(el) {
    const per = U.periodo(Rel.periodo, Rel.de, Rel.ate);
    const r = Rel.calcular(per);
    const a = r.anterior;
    const ind = (chave, rotulo, valor, extra, cls = '') => `<div class="indicador ${cls}"><div class="rotulo">${rotulo} ${Rel.botaoAjuda(chave)}</div>
      <div class="valor">${valor}</div><div class="extra">${extra || ''}</div></div>`;
    el.innerHTML = `
      ${Rel.seletorPeriodo(Rel)}
      <div class="cartao" style="background:var(--verde-claro)">
        <h3>📝 Resumo de ${U.esc(Rel.tituloPeriodo(Rel))}</h3>
        <p class="grande" style="margin:0">Você fez <b>${r.nVendas} venda${r.nVendas === 1 ? '' : 's'}</b> e faturou <b>${U.dinheiro(r.faturamento)}</b>.
        Os produtos vendidos custaram <b>${U.dinheiro(r.cmv)}</b>, então o <b>lucro bruto foi ${U.dinheiro(r.lucroBruto)}</b> (${U.pct(r.margemBruta)} do que vendeu).
        ${r.despesas || r.impostos || r.taxas ? `Tirando ${[r.taxas ? `<b>${U.dinheiro(r.taxas)}</b> de taxas das maquininhas` : '', r.despesas ? `<b>${U.dinheiro(r.despesas)}</b> de despesas` : '', r.impostos ? `<b>${U.dinheiro(r.impostos)}</b> de impostos estimados` : ''].filter(Boolean).join(', ').replace(/, ([^,]*)$/, ' e $1')},
        sobrou <b class="${r.lucroLiquido < 0 ? 'vermelho' : ''}">${U.dinheiro(r.lucroLiquido)}</b> de lucro líquido estimado.` : 'Lance as despesas da loja na tela Despesas para ver o lucro líquido.'}</p>
      </div>
      <div class="grade grade-3 mb">
        ${ind('faturamento', '💰 Faturamento', U.dinheiro(r.faturamento), Rel.variacao(r.faturamento, a.faturamento), 'destaque')}
        ${ind('lucroBruto', '📈 Lucro bruto', U.dinheiro(r.lucroBruto), 'margem ' + U.pct(r.margemBruta) + ' • ' + Rel.variacao(r.lucroBruto, a.lucroBruto), r.lucroBruto < 0 ? 'ruim' : 'destaque')}
        ${ind('lucroLiquido', '✅ Lucro líquido estimado', U.dinheiro(r.lucroLiquido), 'margem ' + U.pct(r.margemLiquida), r.lucroLiquido < 0 ? 'ruim' : '')}
        ${ind('ticket', '🧾 Número de vendas', String(r.nVendas), Rel.variacao(r.nVendas, a.nVendas))}
        ${ind('ticket', '🧮 Ticket médio', U.dinheiro(r.ticketMedio), Rel.variacao(r.ticketMedio, a.ticketMedio))}
        ${ind('cmv', '📦 Custo das mercadorias vendidas', U.dinheiro(r.cmv), U.qtd(r.itensVendidos) + ' itens vendidos')}
        ${ind('markup', '🏷️ Markup médio', U.pct(r.markup), 'preço acima do custo')}
        ${ind('taxas', '💳 Taxas das maquininhas', U.dinheiro(r.taxas), U.pct(r.taxaPct) + ' do faturamento')}
        ${ind('despesas', '💸 Despesas', U.dinheiro(r.despesas), Rel.variacao(r.despesas, a.despesas, true))}
        ${ind('impostos', '🏛️ Impostos estimados', U.dinheiro(r.impostos), (DB.loja().impostoPct || 0) + '% do faturamento')}
        ${ind('compras', '📥 Compras de fornecedores', U.dinheiro(r.compras), Rel.variacao(r.compras, a.compras, true))}
        ${ind('descontos', '🎁 Descontos dados', U.dinheiro(r.descontos), '')}
        ${ind('equilibrio', '⚖️ Ponto de equilíbrio', r.pontoEquilibrio ? U.dinheiro(r.pontoEquilibrio) : '—', r.pontoEquilibrio ? (r.faturamento >= r.pontoEquilibrio ? '<span class="verde">já atingido ✔</span>' : 'faltam ' + U.dinheiro(r.pontoEquilibrio - r.faturamento)) : 'lance despesas para calcular')}
        ${ind('estoqueCusto', '🏬 Estoque hoje (custo / venda)', U.dinheiro(r.estoqueCusto), 'a preço de venda: ' + U.dinheiro(r.estoqueVenda))}
      </div>
      ${Rel.htmlLimiteMEI(Rel.limiteMEI())}
      <div class="cartao"><h3>Vendas por ${r.porMes ? 'mês' : 'dia'}</h3>${Rel.grafico(r.porDia, r.porMes)}</div>
      <div class="grade grade-2">
        <div class="cartao"><h3>Formas de pagamento ${Rel.botaoAjuda('taxas')}</h3>${r.porForma.length ? `<div class="rolagem-x" style="box-shadow:none"><table class="tabela">
          <thead><tr><th>Forma</th><th class="num">Vendido</th><th class="num">Taxa</th><th class="num">Loja recebe</th></tr></thead><tbody>
          ${r.porForma.map(f => `<tr><td>${U.esc(Taxas.NOMES[f.forma] || f.forma)}<div class="pequeno suave">${f.n} pagamento${f.n > 1 ? 's' : ''} • ${U.pct(r.faturamento ? f.valor / r.faturamento : 0)} das vendas</div></td>
            <td class="num">${U.dinheiro(f.valor)}</td><td class="num ${f.taxa > 0 ? 'vermelho' : ''}">${f.taxa > 0 ? '− ' + U.dinheiro(f.taxa) : '—'}</td><td class="num negrito">${U.dinheiro(f.liquido)}</td></tr>`).join('')}
          <tr><td class="negrito">Total</td><td class="num negrito">${U.dinheiro(r.faturamento)}</td><td class="num negrito ${r.taxas > 0 ? 'vermelho' : ''}">${r.taxas > 0 ? '− ' + U.dinheiro(r.taxas) : '—'}</td><td class="num negrito">${U.dinheiro(r.faturamento - r.taxas)}</td></tr>
          </tbody></table></div>${!r.taxas ? '<p class="suave pequeno">Cadastre as taxas da maquininha em <a href="#/config">Configurações</a> para o lucro ficar certo.</p>' : ''}` : '<p class="suave">Sem vendas.</p>'}</div>
        <div class="cartao"><h3>Despesas por categoria</h3>${r.despesasPorCategoria.length ? Rel.barrasH(r.despesasPorCategoria, r.despesas, d => d.categoria) : '<p class="suave">Nenhuma despesa lançada. <a href="#/despesas">Lançar despesas</a></p>'}</div>
      </div>
      <div class="cartao"><h3>🏆 Produtos que mais venderam</h3>
        ${r.topProdutos.length ? `<div class="rolagem-x"><table class="tabela"><thead><tr><th>Produto</th><th class="num">Qtd</th><th class="num">Faturamento</th><th class="num">Lucro</th><th class="num">Margem</th></tr></thead><tbody>
          ${r.topProdutos.slice(0, 20).map(p => `<tr><td>${p.id ? `<a href="#/produto/${p.id}">${U.esc(p.nome)}</a>` : U.esc(p.nome)}</td><td class="num">${U.qtd(p.qtd)}</td>
          <td class="num">${U.dinheiro(p.faturamento)}</td><td class="num ${p.lucro < 0 ? 'vermelho' : ''}">${U.dinheiro(p.lucro)}</td><td class="num">${U.pct(p.faturamento ? p.lucro / p.faturamento : 0)}</td></tr>`).join('')}
          </tbody></table></div>` : '<p class="suave">Sem vendas no período.</p>'}</div>
      ${r.parados.length ? `<div class="cartao"><h3>😴 Produtos parados (sem venda no período) ${Rel.botaoAjuda('parados')}</h3>
        <div class="rolagem-x"><table class="tabela"><thead><tr><th>Produto</th><th class="num">Estoque</th><th class="num">Valor parado (custo)</th></tr></thead><tbody>
        ${r.parados.slice(0, 15).map(x => `<tr><td><a href="#/produto/${x.p.id}">${U.esc(x.p.nome)}</a></td><td class="num">${U.qtd(x.estoque)} ${U.esc(x.p.unidade || 'UN')}</td><td class="num">${U.dinheiro(x.valor)}</td></tr>`).join('')}
        </tbody></table></div></div>` : ''}
      ${r.comprasPorFornecedor.length ? `<div class="cartao"><h3>Compras por fornecedor</h3>${Rel.barrasH(r.comprasPorFornecedor, r.compras, f => f.nome + ' (' + f.n + ' nota' + (f.n > 1 ? 's' : '') + ')')}</div>` : ''}
      <div class="linha mt">
        <button class="btn btn-azul" id="relPDF">⬇ Baixar relatório em PDF</button>
        <button class="btn btn-contorno" id="relCSV">⬇ Vendas em planilha (CSV)</button>
        <button class="btn btn-contorno" id="relProdCSV">⬇ Estoque em planilha (CSV)</button>
      </div>
      <p class="suave pequeno mt">Valores estimados para ajudar na gestão. Para impostos e contabilidade oficial, confirme com seu contador.</p>`;
    Rel.ligarSeletor(el, Rel, () => Telas.relatorios.render(el));
    U.$('#relPDF', el).onclick = () => {
      try { U.abrirPDF(PDF.blob(PDF.relatorio(r, DB.loja(), Rel.tituloPeriodo(Rel))), 'relatorio.pdf'); }
      catch (e) { console.error(e); U.toast('Erro ao gerar PDF: ' + e.message, 'erro'); }
    };
    U.$('#relCSV', el).onclick = () => {
      const linhas = [['Data', 'Hora', 'Venda', 'Situação', 'Produto', 'Qtd', 'Unidade', 'Preço unit.', 'Desconto item', 'Total item', 'Custo unit.', 'Lucro item', 'Desconto venda', 'Total venda', 'Pagamento', 'Taxa maquininha (rateada no item)', 'Cliente', 'Aparelho']];
      DB.lista('vendas').filter(v => U.noPeriodo(v.data, per)).sort((a, b) => (a.data < b.data ? -1 : 1)).forEach(v => v.itens.forEach(it => linhas.push([
        U.data(v.data), U.hora(v.data), v.serie + '-' + v.numero, v.status, it.nome, it.qtd, it.unidade, it.preco, it.desconto || 0, it.total,
        it.custoUnit || 0, it.total - it.qtd * (it.custoUnit || 0), v.descontoGeral || 0, v.total,
        (v.pagamentos || []).map(Taxas.nomePagamento).join(' + '), v.subtotal ? U.arred(Taxas.daVenda(v) * it.total / v.subtotal, 2) : 0,
        v.cliente && v.cliente.nome || '', v.dispositivo || ''])));
      U.baixar(U.csv(linhas), 'vendas.csv', 'text/csv;charset=utf-8');
    };
    U.$('#relProdCSV', el).onclick = () => {
      const linhas = [['Produto', 'Código de barras', 'Código', 'Categoria', 'Unidade', 'Estoque', 'Estoque mínimo', 'Custo médio', 'Preço de venda', 'Margem', 'Valor em estoque (custo)']];
      DB.lista('produtos').sort((a, b) => a.nome.localeCompare(b.nome)).forEach(p => {
        const e = DB.estoque(p.id), c = DB.custo(p.id), pr = Number(p.precoVenda) || 0;
        linhas.push([p.nome, p.ean || '', p.codigo || '', p.categoria || '', p.unidade || 'UN', e, p.estoqueMin || 0, c, pr, pr ? (pr - c) / pr : 0, Math.max(0, e) * c]);
      });
      U.baixar(U.csv(linhas), 'estoque.csv', 'text/csv;charset=utf-8');
    };
  }
};
