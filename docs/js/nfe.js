/* ==========================================================
   nfe.js — tudo sobre Nota Fiscal Eletrônica
   • ler a CHAVE DE ACESSO (44 números do código de barras do DANFE)
   • ler o ARQUIVO XML da nota do fornecedor (traz os produtos)
   • gerar o XML da venda no layout NF-e/NFC-e 4.00
     (PRÉVIA SEM VALOR FISCAL: não é assinada nem enviada à SEFAZ)
   ========================================================== */
'use strict';

const NFe = {};

NFe.UF = {
  11: 'RO', 12: 'AC', 13: 'AM', 14: 'RR', 15: 'PA', 16: 'AP', 17: 'TO', 21: 'MA', 22: 'PI', 23: 'CE', 24: 'RN',
  25: 'PB', 26: 'PE', 27: 'AL', 28: 'SE', 29: 'BA', 31: 'MG', 32: 'ES', 33: 'RJ', 35: 'SP', 41: 'PR', 42: 'SC',
  43: 'RS', 50: 'MS', 51: 'MT', 52: 'GO', 53: 'DF'
};
NFe.codUF = sigla => { for (const k in NFe.UF) if (NFe.UF[k] === sigla) return k; return '32'; };

/* ---------- Chave de acesso ---------- */
/** Dígito verificador da chave (módulo 11) */
NFe.dvChave = function (chave43) {
  let soma = 0, peso = 2;
  for (let i = chave43.length - 1; i >= 0; i--) {
    soma += Number(chave43[i]) * peso;
    peso = peso === 9 ? 2 : peso + 1;
  }
  const resto = soma % 11;
  return resto < 2 ? 0 : 11 - resto;
};
NFe.chaveValida = function (ch) {
  ch = U.digitos(ch);
  return ch.length === 44 && NFe.dvChave(ch.slice(0, 43)) === Number(ch[43]);
};
/** Separa as informações que existem dentro da chave */
NFe.infoChave = function (ch) {
  ch = U.digitos(ch);
  if (ch.length !== 44) return null;
  return {
    chave: ch,
    valida: NFe.chaveValida(ch),
    uf: NFe.UF[ch.slice(0, 2)] || ch.slice(0, 2),
    ano: 2000 + Number(ch.slice(2, 4)),
    mes: Number(ch.slice(4, 6)),
    cnpj: ch.slice(6, 20),
    modelo: ch.slice(20, 22),
    serie: String(Number(ch.slice(22, 25))),
    numero: String(Number(ch.slice(25, 34))),
    tpEmis: ch.slice(34, 35),
  };
};
/** Pega a chave de dentro de qualquer texto lido (código de barras, QR Code da NFC-e, etc.) */
NFe.extrairChave = function (texto) {
  const s = String(texto || '');
  const m = s.match(/(?:chNFe=|p=)?(\d{44})/);
  if (m) return m[1];
  const d = U.digitos(s);
  return d.length === 44 ? d : '';
};

/* ---------- Ler XML de nota de fornecedor ---------- */
NFe.lerXML = function (texto) {
  const doc = new DOMParser().parseFromString(texto, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length) throw new Error('O arquivo não é um XML válido.');
  const inf = doc.getElementsByTagName('infNFe')[0];
  if (!inf) {
    if (doc.getElementsByTagName('resNFe').length) throw new Error('Este XML é só um RESUMO da nota. Peça ao fornecedor o XML completo.');
    if (doc.getElementsByTagName('infCte').length) throw new Error('Este XML é de um CT-e (frete), não de uma NF-e.');
    throw new Error('Não encontrei uma NF-e neste arquivo.');
  }
  const filho = (el, tag) => { if (!el) return null; const r = el.getElementsByTagName(tag); return r.length ? r[0] : null; };
  const txt = (el, tag) => { const e = filho(el, tag); return e ? e.textContent.trim() : ''; };
  const num = (el, tag) => U.lerNum(txt(el, tag));

  const ide = filho(inf, 'ide'), emit = filho(inf, 'emit'), ender = filho(emit, 'enderEmit');
  const tot = filho(inf, 'ICMSTot');
  const chave = (inf.getAttribute('Id') || '').replace(/^NFe/, '') || txt(doc.documentElement, 'chNFe');
  const prot = doc.getElementsByTagName('protNFe')[0];

  const nota = {
    chave,
    numero: txt(ide, 'nNF'),
    serie: txt(ide, 'serie'),
    modelo: txt(ide, 'mod'),
    naturezaOperacao: txt(ide, 'natOp'),
    dataEmissao: txt(ide, 'dhEmi') || txt(ide, 'dEmi'),
    tipoOperacao: txt(ide, 'tpNF'), // 0 = entrada, 1 = saída
    autorizada: prot ? txt(prot, 'cStat') === '100' : null,
    destinatario: { cnpj: txt(filho(inf, 'dest'), 'CNPJ') || txt(filho(inf, 'dest'), 'CPF'), nome: txt(filho(inf, 'dest'), 'xNome') },
    fornecedor: {
      cnpj: txt(emit, 'CNPJ') || txt(emit, 'CPF'),
      nome: txt(emit, 'xNome'),
      fantasia: txt(emit, 'xFant'),
      ie: txt(emit, 'IE'),
      cidade: txt(ender, 'xMun'),
      uf: txt(ender, 'UF'),
      telefone: txt(ender, 'fone'),
    },
    totais: {
      produtos: num(tot, 'vProd'), frete: num(tot, 'vFrete'), seguro: num(tot, 'vSeg'), desconto: num(tot, 'vDesc'),
      ipi: num(tot, 'vIPI'), st: num(tot, 'vST'), outras: num(tot, 'vOutro'), total: num(tot, 'vNF'),
    },
    itens: [],
  };

  Array.from(inf.getElementsByTagName('det')).forEach((det, i) => {
    const prod = filho(det, 'prod'), imp = filho(det, 'imposto');
    const ipi = filho(imp, 'IPITrib');
    const icms = filho(imp, 'ICMS');
    const vProd = num(prod, 'vProd');
    const vFrete = num(prod, 'vFrete'), vSeg = num(prod, 'vSeg'), vDesc = num(prod, 'vDesc'), vOutro = num(prod, 'vOutro');
    const vIPI = ipi ? num(ipi, 'vIPI') : 0;
    const vST = icms ? num(icms, 'vICMSST') : 0;
    const cean = txt(prod, 'cEAN'), ceanTrib = txt(prod, 'cEANTrib');
    const item = {
      idx: Number(det.getAttribute('nItem')) || i + 1,
      cProd: txt(prod, 'cProd'),
      cEAN: U.gtinValido(cean) ? U.digitos(cean) : (U.gtinValido(ceanTrib) ? U.digitos(ceanTrib) : ''),
      xProd: txt(prod, 'xProd'),
      ncm: txt(prod, 'NCM'),
      cest: txt(prod, 'CEST'),
      cfop: txt(prod, 'CFOP'),
      uCom: (txt(prod, 'uCom') || 'UN').toUpperCase(),
      qCom: num(prod, 'qCom'),
      vUnCom: num(prod, 'vUnCom'),
      vProd,
      uTrib: (txt(prod, 'uTrib') || '').toUpperCase(),
      qTrib: num(prod, 'qTrib'),
      vFrete, vSeg, vDesc, vOutro, vIPI, vST,
    };
    // Custo real do item = produto + frete + seguro + outras + IPI + ST − desconto
    item.custoTotal = U.arred(vProd + vFrete + vSeg + vOutro + vIPI + vST - vDesc, 2);
    nota.itens.push(item);
  });
  if (!nota.itens.length) throw new Error('A nota não tem produtos.');
  return nota;
};

/* ---------- Gerar XML da venda (prévia) ---------- */
const xesc = s => String(s === null || s === undefined ? '' : s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
const tag = (nome, valor) => (valor === '' || valor === null || valor === undefined) ? '' : `<${nome}>${xesc(valor)}</${nome}>`;
const f2 = v => U.arred(v, 2).toFixed(2);
const f4 = v => U.arred(v, 4).toFixed(4);

NFe.TPAG = { dinheiro: '01', credito: '03', debito: '04', pix: '17', outro: '99' };

/** Monta a chave de acesso de uma venda (usa o número e a série da venda) */
NFe.chaveDaVenda = function (venda, loja) {
  const d = new Date(venda.data);
  const cUF = NFe.codUF(loja.uf || 'ES');
  const aamm = String(d.getFullYear()).slice(2) + U.pad(d.getMonth() + 1);
  const cnpj = U.digitos(loja.cnpj).padStart(14, '0').slice(-14);
  const mod = loja.modeloDoc === '55' ? '55' : '65';
  // código numérico: 8 dígitos tirados do id da venda (sempre o mesmo para a mesma venda)
  let h = 0; for (const c of venda.id) h = (h * 31 + c.charCodeAt(0)) % 100000000;
  const cNF = U.pad(h, 8);
  const sem = cUF + aamm + cnpj + mod + U.pad(venda.serie, 3) + U.pad(venda.numero, 9) + '1' + cNF;
  return { chave: sem + NFe.dvChave(sem), cNF, cUF, mod };
};

NFe.gerarXMLVenda = function (venda, loja) {
  const { chave, cNF, cUF, mod } = NFe.chaveDaVenda(venda, loja);
  const crt = loja.regime === 'mei' ? '4' : loja.regime === 'normal' ? '3' : '1';
  const cnpj = U.digitos(loja.cnpj);
  const itens = venda.itens;
  const totalProd = itens.reduce((s, it) => s + U.arred(it.qtd * it.preco, 2), 0);

  // Rateio do desconto geral entre os itens (a NF-e exige desconto por item)
  const descGeral = U.arred(venda.descontoGeral || 0, 2);
  let restante = descGeral;
  const descItem = itens.map((it, i) => {
    const bruto = U.arred(it.qtd * it.preco, 2);
    let d = U.arred(it.desconto || 0, 2);
    if (descGeral > 0) {
      const parte = i === itens.length - 1 ? restante : U.arred(descGeral * bruto / (totalProd || 1), 2);
      restante = U.arred(restante - parte, 2);
      d += parte;
    }
    return U.arred(d, 2);
  });
  const vDescTotal = U.arred(descItem.reduce((s, v) => s + v, 0), 2);
  let vICMS = 0, vBC = 0;

  const dets = itens.map((it, i) => {
    const p = it.produtoId ? (DB.getMesmoApagado('produtos', it.produtoId) || {}) : {};
    const vProd = U.arred(it.qtd * it.preco, 2);
    const ean = U.gtinValido(p.ean) ? p.ean : 'SEM GTIN';
    const un = (it.unidade || p.unidade || 'UN').toUpperCase().slice(0, 6);
    let icms;
    if (crt === '3') {
      const bc = U.arred(vProd - descItem[i], 2), aliq = Number(loja.aliqICMS) || 0, v = U.arred(bc * aliq / 100, 2);
      vBC += bc; vICMS += v;
      icms = `<ICMS00><orig>0</orig><CST>00</CST><modBC>3</modBC><vBC>${f2(bc)}</vBC><pICMS>${f4(aliq)}</pICMS><vICMS>${f2(v)}</vICMS></ICMS00>`;
    } else {
      icms = `<ICMSSN102><orig>0</orig><CSOSN>102</CSOSN></ICMSSN102>`;
    }
    return `<det nItem="${i + 1}"><prod>` +
      tag('cProd', p.codigo || (it.produtoId ? it.produtoId.slice(0, 8).toUpperCase() : 'AVULSO' + (i + 1))) +
      tag('cEAN', ean) + tag('xProd', it.nome.slice(0, 120)) + tag('NCM', U.digitos(p.ncm) || '00000000') +
      tag('CFOP', '5102') + tag('uCom', un) + tag('qCom', f4(it.qtd)) + tag('vUnCom', U.arred(it.preco, 4).toFixed(4)) +
      tag('vProd', f2(vProd)) + tag('cEANTrib', ean) + tag('uTrib', un) + tag('qTrib', f4(it.qtd)) +
      tag('vUnTrib', U.arred(it.preco, 4).toFixed(4)) + (descItem[i] > 0 ? tag('vDesc', f2(descItem[i])) : '') +
      tag('indTot', '1') + `</prod><imposto><ICMS>${icms}</ICMS>` +
      `<PIS><PISOutr><CST>99</CST><vBC>0.00</vBC><pPIS>0.0000</pPIS><vPIS>0.00</vPIS></PISOutr></PIS>` +
      `<COFINS><COFINSOutr><CST>99</CST><vBC>0.00</vBC><pCOFINS>0.0000</pCOFINS><vCOFINS>0.00</vCOFINS></COFINSOutr></COFINS>` +
      `</imposto></det>`;
  }).join('');

  const vNF = U.arred(totalProd - vDescTotal, 2);
  const cli = venda.cliente || {};
  const docCli = U.digitos(cli.doc);
  let dest = '';
  if (docCli.length === 11 || docCli.length === 14 || (mod === '55' && cli.nome)) {
    dest = '<dest>' + (docCli.length === 14 ? tag('CNPJ', docCli) : docCli.length === 11 ? tag('CPF', docCli) : '') +
      tag('xNome', cli.nome ? cli.nome.slice(0, 60) : '') + tag('indIEDest', '9') + '</dest>';
  }
  const pags = (venda.pagamentos || []).map(pg =>
    `<detPag><tPag>${NFe.TPAG[pg.forma] || '99'}</tPag>` + (pg.forma === 'outro' ? tag('xPag', 'Outros') : '') +
    `<vPag>${f2(pg.forma === 'dinheiro' ? pg.valor + (venda.troco || 0) : pg.valor)}</vPag></detPag>`).join('');

  const avisoTexto = 'DOCUMENTO GERADO PELO SISTEMA DE VENDAS - PREVIA SEM VALOR FISCAL - NAO ASSINADO E NAO TRANSMITIDO A SEFAZ';
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<!-- ${avisoTexto}. Para ter validade, a nota precisa ser assinada com certificado digital e autorizada pela SEFAZ. -->
<NFe xmlns="http://www.portalfiscal.inf.br/nfe"><infNFe versao="4.00" Id="NFe${chave}">` +
    `<ide>${tag('cUF', cUF)}${tag('cNF', cNF)}${tag('natOp', 'VENDA DE MERCADORIA')}${tag('mod', mod)}${tag('serie', venda.serie)}` +
    `${tag('nNF', venda.numero)}${tag('dhEmi', U.dataHoraFuso(venda.data))}${tag('tpNF', '1')}${tag('idDest', '1')}` +
    `${tag('cMunFG', U.digitos(loja.codMunicipio) || '0000000')}${tag('tpImp', mod === '65' ? '4' : '1')}${tag('tpEmis', '1')}` +
    `${tag('cDV', chave.slice(-1))}${tag('tpAmb', '2')}${tag('finNFe', '1')}${tag('indFinal', '1')}${tag('indPres', '1')}` +
    `${tag('procEmi', '0')}${tag('verProc', 'SistemaVendas 1.0')}</ide>` +
    `<emit>${cnpj.length === 11 ? tag('CPF', cnpj) : tag('CNPJ', cnpj || '00000000000000')}${tag('xNome', loja.nome || loja.fantasia || 'MINHA LOJA')}` +
    `${tag('xFant', loja.fantasia)}<enderEmit>${tag('xLgr', loja.logradouro || 'NAO INFORMADO')}${tag('nro', loja.numero || 'SN')}` +
    `${tag('xBairro', loja.bairro || 'NAO INFORMADO')}${tag('cMun', U.digitos(loja.codMunicipio) || '0000000')}${tag('xMun', loja.cidade || 'NAO INFORMADO')}` +
    `${tag('UF', loja.uf || 'ES')}${tag('CEP', U.digitos(loja.cep))}${tag('cPais', '1058')}${tag('xPais', 'BRASIL')}${tag('fone', U.digitos(loja.telefone))}</enderEmit>` +
    `${tag('IE', U.digitos(loja.ie) || 'ISENTO')}${tag('CRT', crt)}</emit>` + dest + dets +
    `<total><ICMSTot><vBC>${f2(vBC)}</vBC><vICMS>${f2(vICMS)}</vICMS><vICMSDeson>0.00</vICMSDeson><vFCP>0.00</vFCP>` +
    `<vBCST>0.00</vBCST><vST>0.00</vST><vFCPST>0.00</vFCPST><vFCPSTRet>0.00</vFCPSTRet><vProd>${f2(totalProd)}</vProd>` +
    `<vFrete>0.00</vFrete><vSeg>0.00</vSeg><vDesc>${f2(vDescTotal)}</vDesc><vII>0.00</vII><vIPI>0.00</vIPI>` +
    `<vIPIDevol>0.00</vIPIDevol><vPIS>0.00</vPIS><vCOFINS>0.00</vCOFINS><vOutro>0.00</vOutro><vNF>${f2(vNF)}</vNF></ICMSTot></total>` +
    `<transp><modFrete>9</modFrete></transp>` +
    `<pag>${pags}${venda.troco > 0 ? tag('vTroco', f2(venda.troco)) : ''}</pag>` +
    `<infAdic>${tag('infCpl', avisoTexto + (loja.mensagemRecibo ? ' | ' + loja.mensagemRecibo : ''))}</infAdic>` +
    `</infNFe></NFe>`;
  return { xml, chave, vNF, vDesc: vDescTotal, vProd: totalProd };
};
