/* ==========================================================
   taxas.js — taxas das formas de pagamento (maquininha, PIX...)
   ----------------------------------------------------------
   Cada forma tem uma taxa em % e/ou um valor fixo por venda.
   O crédito tem três faixas: à vista, 2x a 6x e 7x a 12x.
   A taxa de cada pagamento é GRAVADA NA VENDA no momento em que
   ela é feita: se a taxa mudar depois, as vendas antigas não mudam.
   ========================================================== */
'use strict';

const Taxas = {};

Taxas.FAIXAS = ['dinheiro', 'pix', 'debito', 'credito', 'credito2a6', 'credito7a12', 'outro'];
Taxas.NOMES = {
  dinheiro: 'Dinheiro', pix: 'PIX', debito: 'Cartão de débito', credito: 'Crédito à vista',
  credito2a6: 'Crédito parcelado (2x a 6x)', credito7a12: 'Crédito parcelado (7x a 12x)', outro: 'Outro',
};

/** Tabela de taxas configurada (com zeros onde não foi preenchido) */
Taxas.tabela = function () {
  const salvo = DB.get('config', 'taxas') || {};
  const t = {};
  Taxas.FAIXAS.forEach(k => { t[k] = Object.assign({ pct: 0, fixo: 0 }, salvo[k] || {}); });
  return t;
};

/** Em qual linha da tabela cai um pagamento */
Taxas.faixa = function (forma, parcelas) {
  if (forma !== 'credito') return forma;
  const n = Number(parcelas) || 1;
  return n <= 1 ? 'credito' : n <= 6 ? 'credito2a6' : 'credito7a12';
};

/** Taxa em R$ de um pagamento */
Taxas.calcular = function (forma, parcelas, valor, tabela) {
  if (!(valor > 0)) return 0;
  const t = (tabela || Taxas.tabela())[Taxas.faixa(forma, parcelas)] || { pct: 0, fixo: 0 };
  return U.arred(valor * (Number(t.pct) || 0) / 100 + (Number(t.fixo) || 0), 2);
};

/** Taxa de um pagamento já feito (usa a gravada; vendas antigas sem taxa usam a tabela atual) */
Taxas.doPagamento = p => (p.taxa !== undefined && p.taxa !== null) ? Number(p.taxa) || 0 : Taxas.calcular(p.forma, p.parcelas, p.valor);
Taxas.daVenda = v => U.arred((v.pagamentos || []).reduce((s, p) => s + Taxas.doPagamento(p), 0), 2);

/** Nome para mostrar: "Cartão de crédito (3x)" */
Taxas.nomePagamento = p => (PDF.NOMES_FORMA[p.forma] || p.forma) + (p.forma === 'credito' && Number(p.parcelas) > 1 ? ` (${p.parcelas}x)` : '');
