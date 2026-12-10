/* ==========================================================
   pdf.js — gera os PDFs: recibo, DANFE (prévia) e relatórios
   Usa a biblioteca jsPDF (pasta vendor).
   ========================================================== */
'use strict';

const PDF = {};

const m$ = v => U.dinheiro(v).replace(/[  ]/g, ' ');
const limpa = s => String(s === null || s === undefined ? '' : s).replace(/[  ]/g, ' ');
PDF.NOMES_FORMA = { dinheiro: 'Dinheiro', pix: 'PIX', debito: 'Cartão de débito', credito: 'Cartão de crédito', outro: 'Outro' };

PDF._novo = function (formato, orientacao = 'p') {
  const { jsPDF } = window.jspdf;
  return new jsPDF({ unit: 'mm', format: formato, orientation: orientacao, compress: true });
};
PDF._tabela = function (doc, opcoes) {
  if (typeof window.autoTable === 'function') return window.autoTable(doc, opcoes);
  if (doc.autoTable) return doc.autoTable(opcoes);
  throw new Error('Biblioteca de tabelas do PDF não carregou.');
};

/* ==========================================================
   Cupom em bobina de 80 mm (recibo e DANFE NFC-e)
   Desenha duas vezes: a 1ª só para medir a altura do papel.
   ========================================================== */
PDF._bobina = function (desenhar) {
  const medir = PDF._novo([80, 1500]);
  const altura = Math.max(desenhar(medir), 60) + 6;
  // jsPDF troca largura e altura quando a página é mais larga que alta: por isso a orientação
  const doc = PDF._novo([80, altura], altura < 80 ? 'l' : 'p');
  desenhar(doc);
  return doc;
};

/** Ferramentas de escrita para a bobina */
PDF._escritor = function (doc) {
  const L = 4, R = 76, W = 72;
  const w = { y: 6 };
  w.fonte = (tam, estilo = 'normal') => { doc.setFont('helvetica', estilo); doc.setFontSize(tam); };
  w.centro = (txt, tam = 8, estilo = 'normal') => {
    w.fonte(tam, estilo);
    doc.splitTextToSize(limpa(txt), W).forEach(l => { doc.text(l, 40, w.y, { align: 'center' }); w.y += tam * 0.42; });
  };
  w.texto = (txt, tam = 8, estilo = 'normal') => {
    w.fonte(tam, estilo);
    doc.splitTextToSize(limpa(txt), W).forEach(l => { doc.text(l, L, w.y); w.y += tam * 0.42; });
  };
  w.par = (esq, dir, tam = 8, estilo = 'normal') => {
    w.fonte(tam, estilo);
    const larguraDir = doc.getTextWidth(limpa(dir));
    const linhas = doc.splitTextToSize(limpa(esq), W - larguraDir - 2);
    linhas.forEach((l, i) => { doc.text(l, L, w.y); if (i === 0) doc.text(limpa(dir), R, w.y, { align: 'right' }); w.y += tam * 0.42; });
  };
  w.traco = () => { doc.setLineDashPattern([0.6, 0.6], 0); doc.setLineWidth(0.2); doc.line(L, w.y - 1.2, R, w.y - 1.2); doc.setLineDashPattern([], 0); w.y += 3.2; };
  w.espaco = (mm = 2) => { w.y += mm; };
  w.caixa = (txt, tam = 8) => {
    w.fonte(tam, 'bold');
    const linhas = doc.splitTextToSize(limpa(txt), W - 4);
    const h = linhas.length * tam * 0.42 + 3;
    doc.setLineWidth(0.4); doc.rect(L, w.y - 3.2, W, h);
    linhas.forEach(l => { doc.text(l, 40, w.y, { align: 'center' }); w.y += tam * 0.42; });
    w.y += 3;
  };
  return w;
};

PDF._cabecalhoLoja = function (w, loja) {
  w.centro(loja.fantasia || loja.nome || 'Minha Loja', 11, 'bold');
  if (loja.fantasia && loja.nome) w.centro(loja.nome, 7.5);
  const docs = [loja.cnpj ? 'CNPJ: ' + U.fmtDoc(loja.cnpj) : '', loja.ie ? 'IE: ' + loja.ie : ''].filter(Boolean).join('   ');
  if (docs) w.centro(docs, 7.5);
  const end = [loja.logradouro, loja.numero, loja.bairro].filter(Boolean).join(', ');
  if (end) w.centro(end, 7.5);
  const cid = [loja.cidade && (loja.cidade + (loja.uf ? '/' + loja.uf : '')), loja.telefone ? 'Tel: ' + loja.telefone : ''].filter(Boolean).join(' - ');
  if (cid) w.centro(cid, 7.5);
  w.espaco(1); w.traco();
};

PDF._pagamentos = function (w, venda) {
  (venda.pagamentos || []).forEach(p => w.par(Taxas.nomePagamento(p), m$(p.forma === 'dinheiro' ? p.valor + (venda.troco || 0) : p.valor)));
  if (venda.troco > 0) w.par('Troco', m$(venda.troco), 9, 'bold');
};

/* ---------- RECIBO ---------- */
PDF.recibo = function (venda, loja) {
  return PDF._bobina(doc => {
    const w = PDF._escritor(doc);
    PDF._cabecalhoLoja(w, loja);
    w.centro('RECIBO DE VENDA', 10, 'bold');
    w.centro(`Nº ${venda.serie}-${U.pad(venda.numero, 6)}   ${U.dataHora(venda.data)}`, 8);
    if (venda.status === 'cancelada') { w.espaco(1); w.caixa('VENDA CANCELADA em ' + U.dataHora(venda.canceladaEm)); }
    w.traco();
    w.par('Produto', 'Total', 7.5, 'bold');
    venda.itens.forEach((it, i) => {
      w.texto(`${i + 1}. ${it.nome}`, 8, 'bold');
      w.par(`   ${U.qtd(it.qtd)} ${it.unidade || 'UN'} x ${m$(it.preco)}${it.desconto > 0 ? '  (desc. ' + m$(it.desconto) + ')' : ''}`, m$(it.total), 8);
    });
    w.traco();
    w.par('Subtotal', m$(venda.subtotal));
    if (venda.descontoGeral > 0) w.par('Desconto', '- ' + m$(venda.descontoGeral));
    w.espaco(1.8);
    w.par('TOTAL', m$(venda.total), 12, 'bold');
    w.espaco(1);
    PDF._pagamentos(w, venda);
    if (venda.cliente && (venda.cliente.nome || venda.cliente.doc)) {
      w.traco();
      w.texto('Cliente: ' + [venda.cliente.nome, venda.cliente.doc ? U.fmtDoc(venda.cliente.doc) : ''].filter(Boolean).join(' - '), 8);
    }
    w.traco();
    if (loja.mensagemRecibo) w.centro(loja.mensagemRecibo, 8, 'bold');
    w.espaco(1);
    w.centro('Este recibo não é documento fiscal.', 7);
    w.centro('Vendedor: ' + (venda.dispositivo || ''), 6.5);
    return w.y;
  });
};

/* ---------- DANFE NFC-e (bobina 80 mm) ---------- */
PDF.danfeNFCe = function (venda, loja) {
  const { chave } = NFe.chaveDaVenda(venda, loja);
  return PDF._bobina(doc => {
    const w = PDF._escritor(doc);
    PDF._cabecalhoLoja(w, loja);
    w.centro('DANFE NFC-e - Documento Auxiliar da Nota Fiscal de Consumidor Eletrônica', 7.5, 'bold');
    w.espaco(1);
    w.caixa('EMITIDA EM AMBIENTE DE HOMOLOGAÇÃO - SEM VALOR FISCAL (prévia não transmitida à SEFAZ)', 7.5);
    if (venda.status === 'cancelada') w.caixa('VENDA CANCELADA', 9);
    w.par('Cód  Descrição', 'Vl Total', 7, 'bold');
    venda.itens.forEach((it, i) => {
      const p = it.produtoId ? (DB.getMesmoApagado('produtos', it.produtoId) || {}) : {};
      w.texto(`${U.pad(i + 1, 3)} ${p.codigo || p.ean || ''} ${it.nome}`, 7.5);
      w.par(`      ${U.qtd(it.qtd)} ${it.unidade || 'UN'} x ${m$(it.preco)}`, m$(it.total), 7.5);
    });
    w.traco();
    w.par('Qtde. total de itens', String(venda.itens.length), 8);
    w.par('Valor total R$', m$(venda.subtotal), 8);
    if (venda.descontoGeral > 0) w.par('Desconto R$', m$(venda.descontoGeral), 8);
    w.par('Valor a pagar R$', m$(venda.total), 9, 'bold');
    w.par('FORMA PAGAMENTO', 'VALOR PAGO R$', 7, 'bold');
    PDF._pagamentos(w, venda);
    w.traco();
    w.centro('Consulte pela Chave de Acesso (somente após autorização):', 7, 'bold');
    w.centro(U.fmtChave(chave), 7.5);
    w.traco();
    const cli = venda.cliente || {};
    w.centro(U.digitos(cli.doc) ? 'CONSUMIDOR - ' + U.fmtDoc(cli.doc) + (cli.nome ? ' - ' + cli.nome : '') : 'CONSUMIDOR NÃO IDENTIFICADO', 7.5, 'bold');
    w.espaco(1);
    w.centro(`NFC-e nº ${U.pad(venda.numero, 9)}  Série ${U.pad(venda.serie, 3)}  ${U.dataHora(venda.data)}`, 7.5, 'bold');
    w.centro('Protocolo de autorização: NÃO AUTORIZADA (prévia)', 7);
    w.espaco(2);
    doc.setLineDashPattern([1, 1], 0); doc.rect(25, w.y - 2, 30, 30); doc.setLineDashPattern([], 0);
    w.fonte(6.5); doc.text(['QR Code só existe', 'em nota autorizada', 'pela SEFAZ'], 40, w.y + 10, { align: 'center' });
    w.y += 32;
    if (loja.mensagemRecibo) w.centro(loja.mensagemRecibo, 7.5);
    return w.y;
  });
};

/* ---------- DANFE NF-e (folha A4) ---------- */
PDF.danfeNFe = function (venda, loja) {
  const gerado = NFe.gerarXMLVenda(venda, loja);
  const chave = gerado.chave;
  const doc = PDF._novo('a4');
  const M = 8, LARG = 194;
  const caixa = (x, y, w, h, rotulo, valor, opc = {}) => {
    doc.setLineWidth(0.25); doc.rect(x, y, w, h);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(5.5); doc.text(limpa(rotulo).toUpperCase(), x + 1, y + 2.3);
    doc.setFont('helvetica', opc.negrito ? 'bold' : 'normal'); doc.setFontSize(opc.tam || 8);
    const linhas = doc.splitTextToSize(limpa(valor), w - 2);
    doc.text(linhas.slice(0, Math.max(1, Math.floor((h - 3) / 3.2))), opc.direita ? x + w - 1 : x + 1, y + 5.6, { align: opc.direita ? 'right' : 'left' });
  };

  // Marca d'água
  doc.setTextColor(225); doc.setFont('helvetica', 'bold'); doc.setFontSize(46);
  doc.text('SEM VALOR FISCAL', 105, 190, { align: 'center', angle: 35 });
  doc.setTextColor(0);

  let y = M;
  // Canhoto
  caixa(M, y, 150, 9, 'Recebemos de ' + (loja.nome || loja.fantasia || 'Minha Loja') + ' os produtos constantes da nota fiscal indicada ao lado', 'Data de recebimento: ____/____/______    Identificação e assinatura do recebedor: _______________________', { tam: 6.5 });
  caixa(M + 150, y, 44, 9, 'NF-e', `Nº ${U.pad(venda.numero, 9)}  Série ${U.pad(venda.serie, 3)}`, { negrito: true, tam: 7.5 });
  y += 11;
  doc.setLineDashPattern([1, 1], 0); doc.line(M, y - 1, M + LARG, y - 1); doc.setLineDashPattern([], 0);

  // Emitente | DANFE | Chave
  doc.rect(M, y, 80, 30);
  doc.setFont('helvetica', 'bold'); doc.setFontSize(10);
  doc.text(doc.splitTextToSize(limpa(loja.fantasia || loja.nome || 'Minha Loja'), 76).slice(0, 2), M + 40, y + 6, { align: 'center' });
  doc.setFont('helvetica', 'normal'); doc.setFontSize(7);
  const endLoja = [[loja.logradouro, loja.numero].filter(Boolean).join(', '), loja.bairro, [loja.cidade, loja.uf].filter(Boolean).join(' - '), loja.cep ? 'CEP ' + loja.cep : '', loja.telefone ? 'Fone ' + loja.telefone : ''].filter(Boolean).join(' • ');
  doc.text(doc.splitTextToSize(limpa(endLoja || 'Endereço não informado'), 76).slice(0, 4), M + 40, y + 15, { align: 'center' });

  doc.rect(M + 80, y, 34, 30);
  doc.setFont('helvetica', 'bold'); doc.setFontSize(13); doc.text('DANFE', M + 97, y + 6, { align: 'center' });
  doc.setFont('helvetica', 'normal'); doc.setFontSize(6);
  doc.text(['Documento Auxiliar da', 'Nota Fiscal Eletrônica'], M + 97, y + 9.5, { align: 'center' });
  doc.setFontSize(7); doc.text('0 - Entrada', M + 83, y + 16); doc.text('1 - Saída', M + 83, y + 19);
  doc.rect(M + 104, y + 14, 6, 6); doc.setFont('helvetica', 'bold'); doc.text('1', M + 107, y + 18.3, { align: 'center' });
  doc.setFontSize(8); doc.text(`Nº ${U.pad(venda.numero, 9)}`, M + 97, y + 24, { align: 'center' });
  doc.text(`Série ${U.pad(venda.serie, 3)}  Folha 1/1`, M + 97, y + 28, { align: 'center' });

  doc.rect(M + 114, y, 80, 30);
  try {
    const cv = document.createElement('canvas');
    JsBarcode(cv, chave, { format: 'CODE128C', displayValue: false, height: 60, margin: 0, width: 2 });
    doc.addImage(cv.toDataURL('image/png'), 'PNG', M + 117, y + 2, 74, 11);
  } catch (e) { console.warn('código de barras', e); }
  doc.setFont('helvetica', 'normal'); doc.setFontSize(5.5); doc.text('CHAVE DE ACESSO', M + 115, y + 16);
  doc.setFont('helvetica', 'bold'); doc.setFontSize(7.5); doc.text(U.fmtChave(chave), M + 154, y + 19.5, { align: 'center' });
  doc.setFont('helvetica', 'normal'); doc.setFontSize(6.5);
  doc.text(['PRÉVIA SEM VALOR FISCAL - não assinada e', 'não transmitida à SEFAZ (sem protocolo)'], M + 154, y + 24, { align: 'center' });
  y += 31;

  caixa(M, y, 114, 8, 'Natureza da operação', 'VENDA DE MERCADORIA');
  caixa(M + 114, y, 80, 8, 'Protocolo de autorização de uso', 'NÃO AUTORIZADA - PRÉVIA', { negrito: true });
  y += 8;
  caixa(M, y, 65, 8, 'Inscrição estadual', loja.ie || 'ISENTO');
  caixa(M + 65, y, 65, 8, 'Insc. estadual do subst. trib.', '');
  caixa(M + 130, y, 64, 8, 'CNPJ', U.fmtDoc(loja.cnpj) || 'NÃO INFORMADO');
  y += 10;

  // Destinatário
  doc.setFont('helvetica', 'bold'); doc.setFontSize(7); doc.text('DESTINATÁRIO / REMETENTE', M, y + 2); y += 3;
  const cli = venda.cliente || {};
  caixa(M, y, 120, 8, 'Nome / razão social', cli.nome || 'CONSUMIDOR NÃO IDENTIFICADO');
  caixa(M + 120, y, 44, 8, 'CNPJ / CPF', U.fmtDoc(cli.doc) || '');
  caixa(M + 164, y, 30, 8, 'Data da emissão', U.data(venda.data));
  y += 8;
  caixa(M, y, 164, 8, 'Endereço', '');
  caixa(M + 164, y, 30, 8, 'Hora da saída', U.hora(venda.data));
  y += 10;

  // Cálculo do imposto
  doc.setFont('helvetica', 'bold'); doc.setFontSize(7); doc.text('CÁLCULO DO IMPOSTO', M, y + 2); y += 3;
  const cw = LARG / 6;
  const linha1 = [['Base de cálc. do ICMS', 0], ['Valor do ICMS', 0], ['Base cálc. ICMS ST', 0], ['Valor do ICMS ST', 0], ['Valor do IPI', 0], ['Valor total dos produtos', gerado.vProd]];
  linha1.forEach((c, i) => caixa(M + i * cw, y, cw, 8, c[0], U.num(c[1]), { direita: true }));
  y += 8;
  const linha2 = [['Valor do frete', 0], ['Valor do seguro', 0], ['Desconto', gerado.vDesc], ['Outras despesas', 0], ['Valor aprox. tributos', 0], ['Valor total da nota', gerado.vNF]];
  linha2.forEach((c, i) => caixa(M + i * cw, y, cw, 8, c[0], U.num(c[1]), { direita: true, negrito: i === 5 }));
  y += 10;

  doc.setFont('helvetica', 'bold'); doc.setFontSize(7); doc.text('TRANSPORTADOR / VOLUMES TRANSPORTADOS', M, y + 2); y += 3;
  caixa(M, y, 120, 8, 'Razão social', '');
  caixa(M + 120, y, 74, 8, 'Frete por conta', '9 - Sem ocorrência de transporte');
  y += 10;

  doc.setFont('helvetica', 'bold'); doc.setFontSize(7); doc.text('DADOS DOS PRODUTOS / SERVIÇOS', M, y + 2); y += 3;
  const cst = loja.regime === 'normal' ? '000' : '0102';
  PDF._tabela(doc, {
    startY: y, margin: { left: M, right: M },
    head: [['CÓDIGO', 'DESCRIÇÃO', 'NCM', 'CST', 'CFOP', 'UN', 'QTD', 'V. UNIT', 'DESC', 'V. TOTAL']],
    body: venda.itens.map((it, i) => {
      const p = it.produtoId ? (DB.getMesmoApagado('produtos', it.produtoId) || {}) : {};
      return [p.codigo || p.ean || 'AVULSO' + (i + 1), limpa(it.nome), U.digitos(p.ncm) || '00000000', cst, '5102', it.unidade || 'UN',
      U.qtd(it.qtd), U.num(it.preco), U.num(it.desconto || 0), U.num(it.total)];
    }),
    styles: { fontSize: 7, cellPadding: 1, lineColor: 120, lineWidth: 0.1 },
    headStyles: { fillColor: [235, 235, 235], textColor: 0, fontStyle: 'bold', fontSize: 6 },
    columnStyles: { 1: { cellWidth: 62 }, 6: { halign: 'right' }, 7: { halign: 'right' }, 8: { halign: 'right' }, 9: { halign: 'right' } },
    theme: 'grid',
  });
  y = (doc.lastAutoTable ? doc.lastAutoTable.finalY : y + 20) + 3;
  if (y > 255) { doc.addPage(); y = M; }
  doc.setFont('helvetica', 'bold'); doc.setFontSize(7); doc.text('DADOS ADICIONAIS', M, y + 2); y += 3;
  const pagTxt = (venda.pagamentos || []).map(p => Taxas.nomePagamento(p) + ' ' + m$(p.valor)).join('; ');
  caixa(M, y, LARG, 22, 'Informações complementares',
    'DOCUMENTO GERADO PELO SISTEMA DE VENDAS - PRÉVIA SEM VALOR FISCAL - NÃO ASSINADO E NÃO TRANSMITIDO À SEFAZ. ' +
    'Pagamento: ' + pagTxt + (venda.troco > 0 ? '; troco ' + m$(venda.troco) : '') + '. ' +
    (venda.status === 'cancelada' ? 'VENDA CANCELADA. ' : '') + (loja.mensagemRecibo || ''), { tam: 7 });
  return doc;
};

PDF.danfe = (venda, loja) => (loja.modeloDoc === '55' ? PDF.danfeNFe(venda, loja) : PDF.danfeNFCe(venda, loja));

/* ---------- RELATÓRIO ---------- */
PDF.relatorio = function (r, loja, tituloPeriodo) {
  const doc = PDF._novo('a4');
  const M = 14;
  doc.setFont('helvetica', 'bold'); doc.setFontSize(15);
  doc.text(limpa(loja.fantasia || loja.nome || 'Minha Loja'), M, 18);
  doc.setFontSize(11); doc.text('Relatório financeiro - ' + limpa(tituloPeriodo), M, 25);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(8);
  doc.text('Gerado em ' + U.dataHora(U.agora()), M, 30);

  const lm = Rel.limiteMEI();
  const comp = (a, b) => (b ? ((a - b) / Math.abs(b) * 100).toFixed(1).replace('.', ',') + '%' : '—');
  PDF._tabela(doc, {
    startY: 35, margin: { left: M, right: M },
    head: [['Indicador', 'Valor', 'Período anterior', 'Variação']],
    body: [
      ['Faturamento (vendas)', m$(r.faturamento), m$(r.anterior.faturamento), comp(r.faturamento, r.anterior.faturamento)],
      ['Número de vendas', String(r.nVendas), String(r.anterior.nVendas), comp(r.nVendas, r.anterior.nVendas)],
      ['Ticket médio', m$(r.ticketMedio), m$(r.anterior.ticketMedio), comp(r.ticketMedio, r.anterior.ticketMedio)],
      ['Descontos dados', m$(r.descontos), '', ''],
      ['Custo das mercadorias vendidas (CMV)', m$(r.cmv), m$(r.anterior.cmv), comp(r.cmv, r.anterior.cmv)],
      ['Lucro bruto', m$(r.lucroBruto), m$(r.anterior.lucroBruto), comp(r.lucroBruto, r.anterior.lucroBruto)],
      ['Margem bruta', U.pct(r.margemBruta), U.pct(r.anterior.margemBruta), ''],
      ['Markup médio', U.pct(r.markup), '', ''],
      ['Taxas das maquininhas / PIX', m$(r.taxas), m$(r.anterior.taxas), comp(r.taxas, r.anterior.taxas)],
      ['Despesas', m$(r.despesas), m$(r.anterior.despesas), comp(r.despesas, r.anterior.despesas)],
      ['Impostos estimados', m$(r.impostos), '', ''],
      ['Lucro líquido estimado', m$(r.lucroLiquido), m$(r.anterior.lucroLiquido), comp(r.lucroLiquido, r.anterior.lucroLiquido)],
      ['Margem líquida', U.pct(r.margemLiquida), '', ''],
      ['Compras de fornecedores (notas lançadas)', m$(r.compras), m$(r.anterior.compras), comp(r.compras, r.anterior.compras)],
      ['Ponto de equilíbrio (vendas para cobrir despesas e taxas)', r.pontoEquilibrio ? m$(r.pontoEquilibrio) : '—', '', ''],
      ['Estoque atual a preço de custo', m$(r.estoqueCusto), '', ''],
      ['Estoque atual a preço de venda', m$(r.estoqueVenda), '', ''],
      ...(lm ? [[`Faturamento do MEI em ${lm.ano} (limite ${m$(lm.limite)})`, m$(lm.faturado), U.pct(lm.pct) + ' do limite', '']] : []),
    ],
    styles: { fontSize: 9 }, headStyles: { fillColor: [20, 83, 45] },
    columnStyles: { 1: { halign: 'right' }, 2: { halign: 'right' }, 3: { halign: 'right' } },
  });
  let y = doc.lastAutoTable.finalY + 8;
  const secao = (titulo, head, body) => {
    if (!body.length) return;
    if (y > 250) { doc.addPage(); y = 18; }
    doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.text(titulo, M, y);
    PDF._tabela(doc, { startY: y + 2, margin: { left: M, right: M }, head: [head], body, styles: { fontSize: 8.5 }, headStyles: { fillColor: [29, 78, 216] } });
    y = doc.lastAutoTable.finalY + 8;
  };
  secao('Produtos que mais venderam', ['Produto', 'Qtd', 'Faturamento', 'Lucro', 'Margem'],
    r.topProdutos.slice(0, 25).map(p => [limpa(p.nome), U.qtd(p.qtd), m$(p.faturamento), m$(p.lucro), U.pct(p.faturamento ? p.lucro / p.faturamento : 0)]));
  secao('Formas de pagamento', ['Forma', 'Vendido', '%', 'Taxa', 'Loja recebe'],
    r.porForma.map(f => [Taxas.NOMES[f.forma] || f.forma, m$(f.valor), U.pct(r.faturamento ? f.valor / r.faturamento : 0), m$(f.taxa), m$(f.liquido)]));
  secao('Vendas por dia', ['Dia', 'Vendas', 'Faturamento', 'Lucro bruto'],
    r.porDia.filter(d => d.n > 0).map(d => [U.data(U.dataDeDia(d.dia)), String(d.n), m$(d.faturamento), m$(d.lucro)]));
  secao('Despesas por categoria', ['Categoria', 'Valor'], r.despesasPorCategoria.map(d => [d.categoria, m$(d.valor)]));
  secao('Compras por fornecedor', ['Fornecedor', 'Notas', 'Valor'], r.comprasPorFornecedor.map(f => [limpa(f.nome), String(f.n), m$(f.valor)]));
  const pags = doc.getNumberOfPages();
  for (let i = 1; i <= pags; i++) {
    doc.setPage(i); doc.setFont('helvetica', 'normal'); doc.setFontSize(7);
    doc.text(`Página ${i} de ${pags} - valores estimados, confirme com seu contador`, M, 290);
  }
  return doc;
};

/** Converte o PDF em arquivo (Blob) */
PDF.blob = doc => doc.output('blob');
