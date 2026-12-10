/* ==========================================================
   tela-vendas.js — vendas feitas: ver, reimprimir, cancelar
   ========================================================== */
'use strict';

const Vendas = { periodo: 'hoje', de: '', ate: '' };

Telas.vendas = {
  titulo: 'Vendas feitas',
  autoAtualizar: true,
  render(el) {
    const per = U.periodo(Vendas.periodo, Vendas.de, Vendas.ate);
    const vendas = DB.lista('vendas').filter(v => U.noPeriodo(v.data, per)).sort((a, b) => (a.data < b.data ? 1 : -1));
    const ok = vendas.filter(v => v.status !== 'cancelada');
    const total = ok.reduce((s, v) => s + v.total, 0);
    el.innerHTML = `
      ${Rel.seletorPeriodo(Vendas)}
      <div class="grade grade-3 mb">
        <div class="indicador destaque"><div class="rotulo">Total vendido</div><div class="valor">${U.dinheiro(total)}</div></div>
        <div class="indicador"><div class="rotulo">Vendas</div><div class="valor">${ok.length}</div>
          <div class="extra">${vendas.length - ok.length ? (vendas.length - ok.length) + ' cancelada(s)' : ''}</div></div>
        <div class="indicador"><div class="rotulo">Ticket médio</div><div class="valor">${U.dinheiro(ok.length ? total / ok.length : 0)}</div></div>
      </div>
      ${vendas.length ? `<ul class="lista lista-caixa">${vendas.slice(0, 500).map(v => `
        <li data-id="${v.id}">
          <div style="min-width:3.3rem" class="centro"><div class="negrito">${U.hora(v.data)}</div><div class="pequeno suave">${U.data(v.data).slice(0, 5)}</div></div>
          <div class="cresce"><div class="titulo">Venda ${v.serie}-${v.numero} ${v.status === 'cancelada' ? '<span class="etiqueta vermelha">cancelada</span>' : ''}</div>
            <div class="sub">${v.itens.length} ${v.itens.length === 1 ? 'item' : 'itens'} • ${(v.pagamentos || []).map(Taxas.nomePagamento).join(' + ')}${v.cliente && v.cliente.nome ? ' • ' + U.esc(v.cliente.nome) : ''}</div></div>
          <div class="negrito ${v.status === 'cancelada' ? 'suave' : ''}" style="${v.status === 'cancelada' ? 'text-decoration:line-through' : ''}">${U.dinheiro(v.total)}</div>
        </li>`).join('')}</ul>` : `<div class="cartao vazio"><span>🧾</span>Nenhuma venda neste período.</div>`}`;
    Rel.ligarSeletor(el, Vendas, () => Telas.vendas.render(el));
    U.$$('li[data-id]', el).forEach(li => li.onclick = () => { location.hash = '#/venda/' + li.dataset.id; });
  }
};

Telas.venda = {
  titulo: 'Venda',
  autoAtualizar: true,
  render(el, params) {
    const v = DB.get('vendas', params[0]);
    if (!v) { el.innerHTML = `<div class="cartao vazio"><span>❓</span>Venda não encontrada.<br><a href="#/vendas">Voltar</a></div>`; return; }
    const cmv = v.itens.reduce((s, it) => s + it.qtd * (it.custoUnit || 0), 0);
    const taxa = Taxas.daVenda(v);
    el.innerHTML = `
      <div class="cartao">
        <div class="linha entre"><h2 style="margin:0">Venda ${v.serie}-${v.numero}</h2>
          ${v.status === 'cancelada' ? '<span class="etiqueta vermelha">CANCELADA</span>' : '<span class="etiqueta verde">concluída</span>'}</div>
        <div class="suave">${U.dataHora(v.data)} • ${U.esc(v.dispositivo || '')}${v.cliente && (v.cliente.nome || v.cliente.doc) ? ' • Cliente: ' + U.esc([v.cliente.nome, U.fmtDoc(v.cliente.doc)].filter(Boolean).join(' - ')) : ''}</div>
        ${v.status === 'cancelada' ? `<div class="aviso perigo mt">Cancelada em ${U.dataHora(v.canceladaEm)}${v.motivoCancelamento ? ' — motivo: ' + U.esc(v.motivoCancelamento) : ''}. Os produtos voltaram para o estoque.</div>` : ''}
      </div>
      <div class="rolagem-x mb"><table class="tabela"><thead><tr><th>Produto</th><th class="num">Qtd</th><th class="num">Preço</th><th class="num">Desc.</th><th class="num">Total</th></tr></thead><tbody>
        ${v.itens.map(it => `<tr><td>${it.produtoId && DB.get('produtos', it.produtoId) ? `<a href="#/produto/${it.produtoId}">${U.esc(it.nome)}</a>` : U.esc(it.nome)}</td>
          <td class="num">${U.qtd(it.qtd)} ${U.esc(it.unidade || '')}</td><td class="num">${U.dinheiro(it.preco)}</td><td class="num">${it.desconto ? U.dinheiro(it.desconto) : ''}</td><td class="num">${U.dinheiro(it.total)}</td></tr>`).join('')}
        <tr><td colspan="4" class="num">Subtotal</td><td class="num">${U.dinheiro(v.subtotal)}</td></tr>
        ${v.descontoGeral ? `<tr><td colspan="4" class="num">Desconto</td><td class="num">− ${U.dinheiro(v.descontoGeral)}</td></tr>` : ''}
        <tr><td colspan="4" class="num negrito">TOTAL</td><td class="num negrito">${U.dinheiro(v.total)}</td></tr>
      </tbody></table></div>
      <div class="grade grade-3 mb">
        <div class="indicador"><div class="rotulo">Pagamento</div><div class="valor" style="font-size:1.1rem">${(v.pagamentos || []).map(p => U.esc(Taxas.nomePagamento(p)) + ' ' + U.dinheiro(p.valor)).join('<br>')}</div>
          <div class="extra">${[v.troco ? 'Troco: ' + U.dinheiro(v.troco) : '', taxa ? 'Taxa da maquininha: ' + U.dinheiro(taxa) : ''].filter(Boolean).join(' • ')}</div></div>
        <div class="indicador"><div class="rotulo">Custo dos produtos ${Rel.botaoAjuda('cmv')}</div><div class="valor">${U.dinheiro(cmv)}</div></div>
        <div class="indicador"><div class="rotulo">Lucro da venda${taxa ? ' (já sem a taxa)' : ''}</div><div class="valor">${U.dinheiro(v.total - cmv - taxa)}</div>
          <div class="extra">${taxa ? 'antes da taxa: ' + U.dinheiro(v.total - cmv) : ''}</div></div>
      </div>
      <h3>Documentos</h3>
      ${Vendas.htmlBotoesDocs()}
      ${v.status !== 'cancelada' ? `<button class="btn btn-vermelho mt" id="vCancelar">↩ Cancelar esta venda (devolve ao estoque)</button>` : ''}`;
    Vendas.ligarBotoesDocs(el, v);
    const c = U.$('#vCancelar', el);
    if (c) c.onclick = () => Vendas.cancelar(v);
  }
};

/* ---------- Botões de documentos (recibo, nota, XML) ---------- */
Vendas.htmlBotoesDocs = () => `
  <div class="grade grade-2">
    <button class="btn btn-azul" data-doc="recibo">🧾 Recibo (PDF)</button>
    <button class="btn btn-azul" data-doc="danfe">📄 Nota / DANFE (PDF)</button>
    <button class="btn btn-contorno" data-doc="xml">📦 Arquivo XML da nota</button>
    <button class="btn btn-verde" data-doc="enviar">📤 Enviar recibo (WhatsApp, e-mail…)</button>
  </div>
  <p class="suave pequeno">A nota (DANFE/XML) é uma <b>prévia sem valor fiscal</b>. Para valer como nota de verdade ela precisa ser autorizada pela SEFAZ (veja Configurações → Nota fiscal).</p>`;

Vendas.ligarBotoesDocs = function (el, venda) {
  const loja = DB.loja();
  const nome = t => `${t}-${venda.serie}-${U.pad(venda.numero, 6)}`;
  U.$$('[data-doc]', el).forEach(b => b.onclick = async () => {
    try {
      const t = b.dataset.doc;
      if (t === 'recibo') U.abrirPDF(PDF.blob(PDF.recibo(venda, loja)), nome('recibo') + '.pdf');
      if (t === 'danfe') U.abrirPDF(PDF.blob(PDF.danfe(venda, loja)), nome('danfe') + '.pdf');
      if (t === 'xml') { const g = NFe.gerarXMLVenda(venda, loja); U.baixar(g.xml, nome('nfe') + '.xml', 'application/xml'); }
      if (t === 'enviar') await U.compartilhar(PDF.blob(PDF.recibo(venda, loja)), nome('recibo') + '.pdf', 'Recibo de compra - ' + (loja.fantasia || loja.nome || ''));
    } catch (e) { console.error(e); U.toast('Erro ao gerar o documento: ' + e.message, 'erro', 6000); }
  });
};

/** Janela que aparece logo depois de vender */
Vendas.telaSucesso = function (venda) {
  const janela = U.modal({
    titulo: '✅ Venda concluída!',
    html: `<div class="centro mb"><div class="suave">Venda ${venda.serie}-${venda.numero}</div>
        <div style="font-size:2rem;font-weight:900">${U.dinheiro(venda.total)}</div></div>
      ${venda.troco > 0 ? `<div class="troco mb"><div>TROCO</div><div class="valor">${U.dinheiro(venda.troco)}</div></div>` : ''}
      ${Vendas.htmlBotoesDocs()}`,
    botoes: [{ texto: '🛒 Nova venda', classe: 'btn-verde btn-grande' }],
    aoFechar: () => { const b = U.$('#buscaPDV'); if (b && !U.ehCelular()) b.focus(); }
  });
  Vendas.ligarBotoesDocs(janela.el, venda);
};

/** Cancela a venda: devolve os produtos ao estoque */
Vendas.cancelar = async function (v) {
  const motivo = await U.perguntar('Cancelar venda', 'Motivo do cancelamento (opcional)', { dica: 'Os produtos voltam para o estoque. A venda continua aparecendo como cancelada.' });
  if (motivo === null) return;
  if (!await U.confirmar('Cancelar venda', `Cancelar a venda <b>${v.serie}-${v.numero}</b> de <b>${U.dinheiro(v.total)}</b>?`, { ok: 'Sim, cancelar', perigo: true })) return;
  const lista = [];
  DB.lista('movimentos').filter(m => m.ref && m.ref.tipo === 'venda' && m.ref.id === v.id).forEach(m => { m._del = true; lista.push(['movimentos', m]); });
  v.status = 'cancelada'; v.canceladaEm = U.agora(); v.motivoCancelamento = motivo.trim();
  lista.push(['vendas', v]);
  lista.push(DB.hist('cancelamento', `Venda ${v.serie}-${v.numero} cancelada (${U.dinheiro(v.total)})${v.motivoCancelamento ? ': ' + v.motivoCancelamento : ''}`, { tipo: 'venda', id: v.id }));
  await DB.salvarVarios(lista);
  U.toast('Venda cancelada e estoque devolvido', 'ok');
};
