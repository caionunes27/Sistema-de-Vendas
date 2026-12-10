/* ==========================================================
   tela-compras.js — ENTRADA DE NOTAS DE FORNECEDOR
   Caminhos:
     1. ler o código de barras do DANFE (chave de acesso)
     2. abrir o arquivo XML da nota (traz todos os produtos)
     3. digitar a chave de acesso
     4. lançar os produtos à mão (sem XML)
   Depois de lançada, dá para DESFAZER a nota inteira ou só alguns itens.
   ========================================================== */
'use strict';

const Compras = { entrada: null, busca: '' };
Compras.PORTAL = 'https://www.nfe.fazenda.gov.br/portal/principal.aspx';

Compras.carregar = function () { try { Compras.entrada = JSON.parse(localStorage.getItem('sv_entrada') || 'null'); } catch (e) { Compras.entrada = null; } };
Compras.guardar = function () {
  try { localStorage.setItem('sv_entrada', JSON.stringify(Compras.entrada)); }
  catch (e) { // XML muito grande para o localStorage: guarda sem o XML
    const c = Object.assign({}, Compras.entrada); delete c.xml;
    try { localStorage.setItem('sv_entrada', JSON.stringify(c)); } catch (e2) { }
  }
};
Compras.descartar = function () { Compras.entrada = null; localStorage.removeItem('sv_entrada'); };
Compras.carregar();

Compras.nomeFornecedor = function (cnpj) {
  const n = DB.lista('notas').find(x => x.fornecedor && x.fornecedor.cnpj === cnpj && x.fornecedor.nome);
  return n ? n.fornecedor.nome : '';
};
Compras.notaPorChave = chave => DB.lista('notas').find(n => n.chave === chave && n.status !== 'desfeita');

/* ==========================================================
   LISTA DE NOTAS
   ========================================================== */
Telas.compras = {
  titulo: 'Entrada de notas',
  autoAtualizar: true,
  render(el, params) {
    if (params[0] === 'nova') return Compras.telaNova(el);
    const notas = DB.lista('notas').sort((a, b) => (a.dataEntrada < b.dataEntrada ? 1 : -1));
    const mes = U.periodo('mes');
    const totalMes = notas.filter(n => U.noPeriodo(n.dataEntrada, mes) && n.status !== 'desfeita').reduce((s, n) => s + Compras.valorAtivo(n), 0);
    el.innerHTML = `
      ${Compras.entrada ? `<div class="aviso alerta linha entre"><span>Você tem uma entrada de nota que ainda não foi confirmada.</span>
        <a class="btn btn-laranja btn-pequeno" href="#/compras/nova">Continuar</a></div>` : ''}
      <a class="btn btn-azul btn-grande btn-bloco" href="#/compras/nova">📥 Nova entrada de nota</a>
      <div class="grade grade-2 mt mb">
        <div class="indicador"><div class="rotulo">Compras lançadas este mês</div><div class="valor">${U.dinheiro(totalMes)}</div></div>
        <div class="indicador"><div class="rotulo">Notas lançadas (total)</div><div class="valor">${notas.length}</div></div>
      </div>
      <input id="buscaNotas" placeholder="🔍 Buscar por fornecedor ou número da nota" value="${U.esc(Compras.busca)}" class="mb">
      <div id="listaNotas"></div>`;
    const desenhar = () => {
      const t = U.normalizar(Compras.busca);
      const lista = t ? notas.filter(n => U.normalizar([n.fornecedor && n.fornecedor.nome, n.numero, n.chave, n.fornecedor && n.fornecedor.cnpj].join(' ')).includes(t)) : notas;
      U.$('#listaNotas', el).innerHTML = lista.length ? `<ul class="lista lista-caixa">${lista.slice(0, 300).map(n => `
        <li data-id="${n.id}"><span style="font-size:1.6rem">🧾</span>
          <div class="cresce"><div class="titulo">${U.esc(n.fornecedor && n.fornecedor.nome || 'Fornecedor não informado')}</div>
          <div class="sub">Nota nº ${U.esc(n.numero || '—')} • ${n.itens.filter(i => i.status !== 'ignorado').length} itens • lançada em ${U.dataHora(n.dataEntrada)}</div></div>
          <div class="direita"><div class="negrito">${U.dinheiro(Compras.valorAtivo(n))}</div>${Compras.etiquetaStatus(n)}</div></li>`).join('')}</ul>`
        : `<div class="cartao vazio"><span>📥</span>Nenhuma nota lançada ainda.</div>`;
      U.$$('li[data-id]', el).forEach(li => li.onclick = () => { location.hash = '#/nota/' + li.dataset.id; });
    };
    U.$('#buscaNotas', el).addEventListener('input', U.debounce(e => { Compras.busca = e.target.value; desenhar(); }, 150));
    desenhar();
  }
};
Compras.valorAtivo = n => U.arred((n.itens || []).filter(i => i.status === 'ativo').reduce((s, i) => s + (i.custoTotal || 0), 0), 2);
Compras.etiquetaStatus = n => n.status === 'desfeita' ? '<span class="etiqueta vermelha">desfeita</span>'
  : n.status === 'parcial' ? '<span class="etiqueta laranja">parcialmente desfeita</span>' : '<span class="etiqueta verde">lançada</span>';

/* ==========================================================
   NOVA ENTRADA — escolha do caminho
   ========================================================== */
Compras.telaNova = function (el) {
  if (Compras.entrada) return Compras.telaConferencia(el);
  el.innerHTML = `
    <h2>Como você quer dar entrada na nota?</h2>
    <div class="opcoes-entrada">
      <button class="opcao-entrada" data-op="cam"><span class="ic">📷</span><span><b>Ler o código de barras da nota</b>
        Aponte a câmera para o código de barras comprido do DANFE (papel da nota).</span></button>
      <button class="opcao-entrada" data-op="xml"><span class="ic">📄</span><span><b>Abrir o arquivo XML da nota</b>
        O arquivo que o fornecedor manda por e-mail. Traz todos os produtos sozinho.</span></button>
      <button class="opcao-entrada" data-op="chave"><span class="ic">⌨️</span><span><b>Digitar a chave de acesso</b>
        Os 44 números que ficam embaixo do código de barras.</span></button>
      <button class="opcao-entrada" data-op="manual"><span class="ic">✍️</span><span><b>Lançar sem nota / à mão</b>
        Digite ou leia os produtos que chegaram, um por um.</span></button>
    </div>
    <div class="aviso info mt"><b>Por que o XML?</b> O código de barras da nota só tem a "chave" (número, fornecedor, data).
      A lista de produtos vem no <b>arquivo XML</b>, que o fornecedor é obrigado a mandar. Peça para ele enviar sempre
      por e-mail ou WhatsApp. Sem o XML, você lê a chave e digita os produtos.</div>`;
  U.$$('[data-op]', el).forEach(b => b.onclick = () => {
    const op = b.dataset.op;
    if (op === 'cam') Scanner.abrir({
      titulo: '📷 Ler código de barras da nota',
      dica: 'Use o código de barras COMPRIDO do DANFE. Deixe ele deitado e ocupando a largura da tela.',
      aoLer: txt => {
        const ch = NFe.extrairChave(txt);
        if (!ch) { U.toast('Isso não parece a chave de uma nota (precisa ter 44 números).', 'erro', 5000); return false; }
        setTimeout(() => Compras.tratarChave(ch), 200);
        return true;
      }
    });
    if (op === 'xml') Compras.abrirXML();
    if (op === 'chave') Compras.digitarChave();
    if (op === 'manual') Compras.iniciarManual({});
  });
};

Compras.digitarChave = async function () {
  const r = await U.perguntar('Chave de acesso', 'Digite os 44 números da chave de acesso', { modoTeclado: 'numeric', dica: 'Pode digitar com ou sem espaços.' });
  if (r === null) return;
  const ch = U.digitos(r);
  if (ch.length !== 44) { U.toast(`A chave tem 44 números. Você digitou ${ch.length}.`, 'erro', 5000); return; }
  Compras.tratarChave(ch);
};

/** Recebe uma chave lida ou digitada.
    Com a busca automática ligada, já vai buscar a nota completa; se der errado, mostra as outras opções. */
Compras.tratarChave = function (chave, op = {}) {
  const info = NFe.infoChave(chave);
  if (!info || !info.valida) {
    U.modal({ titulo: '❌ Chave inválida', html: `<p class="grande">A chave <span class="chave-box">${U.fmtChave(chave)}</span> não confere (algum número errado).</p><p>Tente ler de novo ou digite com atenção.</p>`, botoes: [{ texto: 'OK', classe: 'btn-azul' }] });
    return;
  }
  const ja = Compras.notaPorChave(info.chave);
  if (ja) {
    U.modal({
      titulo: '⚠️ Nota já lançada', html: `<p class="grande">Esta nota (nº ${U.esc(ja.numero)}) já foi lançada em <b>${U.dataHora(ja.dataEntrada)}</b>.</p>`,
      botoes: [{ texto: 'Fechar', classe: 'btn-contorno' }, { texto: 'Ver a nota', classe: 'btn-azul', acao: () => { location.hash = '#/nota/' + ja.id; } }]
    });
    return;
  }
  const nomeConhecido = Compras.nomeFornecedor(info.cnpj);
  const buscaLigada = !!DB.integracao().modo;
  if (buscaLigada && !op.erroBusca) return Compras.buscarAutomatico(info);
  const janela = U.modal({
    titulo: '✅ Nota identificada',
    html: `
      ${op.erroBusca ? `<div class="aviso alerta"><b>A busca automática não funcionou:</b> ${U.esc(op.erroBusca)}</div>` : ''}
      <div class="grade grade-2">
        <div><div class="suave pequeno">Fornecedor</div><b>${U.esc(nomeConhecido || 'CNPJ ' + U.fmtCNPJ(info.cnpj))}</b>${nomeConhecido ? '<div class="pequeno suave">' + U.fmtCNPJ(info.cnpj) + '</div>' : ''}</div>
        <div><div class="suave pequeno">Nota</div><b>nº ${U.esc(info.numero)}</b> série ${U.esc(info.serie)} • ${U.pad(info.mes)}/${info.ano} • ${U.esc(info.uf)}</div>
      </div>
      <div class="chave-box mt">${U.fmtChave(info.chave)}</div>
      <h3 class="mt">Agora preciso dos produtos da nota:</h3>
      <div class="grade" style="gap:.5rem">
        ${buscaLigada ? `<button class="btn btn-verde btn-grande" id="tcBuscar">🔎 Tentar buscar de novo</button>` : ''}
        <button class="btn btn-azul btn-grande" id="tcXml">📄 Abrir o arquivo XML desta nota</button>
        <button class="btn btn-contorno" id="tcManual">✍️ Digitar os produtos desta nota</button>
        <button class="btn btn-contorno" id="tcPortal">🌐 Baixar o XML no Portal da NF-e</button>
      </div>
      <p class="suave pequeno mt">No Portal da NF-e o download completo do XML pede certificado digital da loja.
        Normalmente é mais fácil pedir o XML ao fornecedor.
        ${!buscaLigada ? 'Para o sistema buscar a nota sozinho, veja <b>Configurações → Buscar a nota do fornecedor pela chave</b>.' : ''}</p>`
  });
  const m = janela.el;
  const bb = U.$('#tcBuscar', m);
  if (bb) bb.onclick = () => { janela.fechar(); Compras.buscarAutomatico(info); };
  U.$('#tcXml', m).onclick = () => { janela.fechar(); Compras.abrirXML(info.chave); };
  U.$('#tcManual', m).onclick = () => {
    janela.fechar();
    Compras.iniciarManual({ chave: info.chave, numero: info.numero, serie: info.serie, fornecedor: { cnpj: info.cnpj, nome: nomeConhecido } });
  };
  U.$('#tcPortal', m).onclick = async () => {
    try { await navigator.clipboard.writeText(info.chave); U.toast('Chave copiada! Cole no site do Portal.', 'ok', 5000); } catch (e) { }
    U.abrirLink(Compras.PORTAL);
  };
};

Compras.FONTES = { consultadanfe: 'Consulta DANFE (grátis)' };
/** Mensagens claras para os códigos de erro do serviço */
Compras.ERROS_BUSCA = {
  data_fora_da_janela: 'A busca grátis só encontra notas emitidas neste mês (até o dia 14, também as do mês passado). Para esta nota, use o arquivo XML.',
  nao_encontrada: 'A nota não foi encontrada. Se ela foi emitida há pouco tempo, tente mais tarde — ou use o arquivo XML.',
  pendente: 'A SEFAZ ainda está processando esta nota. Tente de novo em alguns minutos.',
  tipo_nao_suportado: 'A busca só funciona para NF-e (modelo 55), que é a nota de fornecedor. Use o arquivo XML.',
  limite_minuto: 'Muitas consultas seguidas. Espere um minuto e tente de novo.',
  cota_404_ip: 'Limite diário de consultas grátis atingido. Tente amanhã ou use o arquivo XML.',
  cota_404_cnpj: 'Limite diário de consultas desse fornecedor atingido. Tente amanhã ou use o arquivo XML.',
  servico_indisponivel: 'O serviço de consulta (ou a SEFAZ) está fora do ar agora. Tente mais tarde.',
  senha_incorreta: 'A senha da ponte está diferente da configurada no sistema (Configurações).',
  sem_configuracao: 'A ponte está sem configuração (veja o GUIA.md, seção 11).',
  sem_xml: 'O serviço respondeu, mas sem o XML da nota. Tente mais tarde ou use o arquivo XML.',
};
Compras.erroBusca = function (status, codigo, texto) {
  if (Compras.ERROS_BUSCA[codigo]) return new Error(Compras.ERROS_BUSCA[codigo]);
  const porStatus = { 202: 'pendente', 401: 'senha_incorreta', 404: 'nao_encontrada', 429: 'limite_minuto', 503: 'servico_indisponivel' };
  if (porStatus[status]) return new Error(Compras.ERROS_BUSCA[porStatus[status]]);
  return new Error(`O serviço respondeu com erro ${status}${texto && texto.length < 200 ? ': ' + texto : ''}. Tente de novo em alguns minutos.`);
};
Compras.API_CONSULTA = 'https://consultadanfe.com/api/v1/consulta';

/* ---------- Busca automática pela chave (grátis, ver Configurações) ----------
   • No aplicativo Android: fala direto com o Consulta DANFE.
   • No navegador (PC): o Consulta DANFE não aceita chamadas de outros sites,
     então passa pela "ponte" (Cloudflare Worker, grátis). */
Compras.buscarXMLPelaChave = async function (chave) {
  const ig = DB.integracao();
  if (!ig.modo) throw new Error('A busca automática está desligada (Configurações).');
  if (!NFe.chaveValida(chave)) throw new Error('Chave de acesso inválida.');
  const guardado = await DB.getMeta('xml_' + chave); // já buscada antes: não consulta de novo
  if (guardado) return guardado;
  let txt;
  if (U.nativo()) {
    let r;
    try {
      r = await U.nativoChamar('CapacitorHttp', 'request', {
        url: Compras.API_CONSULTA, method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, data: { chave },
      });
    } catch (e) {
      throw new Error(navigator.onLine ? 'Não consegui falar com o Consulta DANFE. Tente mais tarde.' : 'Sem internet no momento.');
    }
    let dados = r.data;
    if (typeof dados === 'string') { try { dados = JSON.parse(dados); } catch (e) { /* texto */ } }
    const cab = r.headers || {};
    const chaveCab = Object.keys(cab).find(k => k.toLowerCase() === 'x-error-code');
    const codigo = (chaveCab && cab[chaveCab]) || (dados && dados.error) || '';
    if (r.status !== 200) throw Compras.erroBusca(r.status, codigo, dados && dados.message);
    if (!dados || !dados.xml_base64) throw new Error(Compras.ERROS_BUSCA.sem_xml);
    txt = U.base64ParaTexto(dados.xml_base64);
  } else {
    if (!ig.ponteUrl) throw new Error('No computador, a busca precisa da "ponte" (GUIA.md, seção 11). No aplicativo do celular ela funciona sem ponte.');
    let resp;
    try { resp = await fetch(ig.ponteUrl + '/nfe/' + chave, { headers: { 'X-Senha': ig.ponteSenha } }); }
    catch (e) {
      throw new Error(navigator.onLine ? 'Não consegui falar com a ponte. Confira o endereço em Configurações.' : 'Sem internet no momento.');
    }
    txt = await resp.text();
    if (resp.status !== 200) throw Compras.erroBusca(resp.status, resp.headers.get('X-Error-Code') || '', txt);
  }
  if (!/<infNFe/.test(txt)) throw new Error('A resposta não veio no formato de nota fiscal (XML).');
  await DB.setMeta('xml_' + chave, txt);
  return txt;
};

Compras.buscarAutomatico = async function (info) {
  let desistiu = false, terminou = false;
  const espera = U.modal({
    titulo: '🔎 Buscando a nota…',
    html: `<p class="grande centro">Buscando os produtos da nota nº <b>${U.esc(info.numero)}</b>.<br><span class="suave">Isso leva alguns segundos.</span></p>`,
    fecharFora: false, aoFechar: () => { if (!terminou) desistiu = true; },
  });
  try {
    const xml = await Compras.buscarXMLPelaChave(info.chave);
    const nota = NFe.lerXML(xml);
    if (nota.chave && nota.chave !== info.chave) throw new Error('O serviço devolveu uma nota diferente da chave lida.');
    terminou = true; espera.fechar();
    if (desistiu) return;
    Compras.iniciarConferencia(nota, 'busca', xml.length < 900000 ? xml : null, DB.integracao().modo);
    U.toast('Nota encontrada! Confira os produtos.', 'ok', 4000);
  } catch (e) {
    terminou = true; espera.fechar();
    if (!desistiu) Compras.tratarChave(info.chave, { erroBusca: e.message });
  }
};

/** Abre o arquivo XML (opcionalmente conferindo se é da chave lida) */
Compras.abrirXML = async function (chaveEsperada) {
  const arq = await U.escolherArquivo('.xml,text/xml,application/xml');
  if (!arq) return;
  let nota, texto;
  try {
    texto = await U.lerArquivoTexto(arq);
    nota = NFe.lerXML(texto);
  } catch (e) {
    U.modal({ titulo: '❌ Não consegui ler o arquivo', html: `<p class="grande">${U.esc(e.message)}</p>`, botoes: [{ texto: 'OK', classe: 'btn-azul' }] });
    return;
  }
  if (chaveEsperada && nota.chave && nota.chave !== chaveEsperada) {
    const ok = await U.confirmar('Arquivo de outra nota', `O XML escolhido é da nota nº <b>${U.esc(nota.numero)}</b> de ${U.esc(nota.fornecedor.nome)}, e não da nota que você leu.<br>Usar este XML mesmo assim?`, { ok: 'Usar este XML', cancelar: 'Escolher outro' });
    if (!ok) return;
  }
  const ja = nota.chave && Compras.notaPorChave(nota.chave);
  if (ja) {
    U.modal({
      titulo: '⚠️ Nota já lançada', html: `<p class="grande">A nota nº ${U.esc(nota.numero)} de ${U.esc(nota.fornecedor.nome)} já foi lançada em <b>${U.dataHora(ja.dataEntrada)}</b>.</p>`,
      botoes: [{ texto: 'Fechar', classe: 'btn-contorno' }, { texto: 'Ver a nota', classe: 'btn-azul', acao: () => { location.hash = '#/nota/' + ja.id; } }]
    });
    return;
  }
  Compras.iniciarConferencia(nota, 'xml', texto.length < 900000 ? texto : null);
};

/* ==========================================================
   CONFERÊNCIA — ligar cada item da nota a um produto
   ========================================================== */
Compras.iniciarConferencia = function (nota, origem, xml, fonte) {
  const loja = DB.loja();
  const prods = DB.lista('produtos');
  const cnpj = nota.fornecedor.cnpj;
  Compras.entrada = {
    origem, fonte: fonte || null, xml: xml || null,
    chave: nota.chave || '', numero: nota.numero || '', serie: nota.serie || '', dataEmissao: nota.dataEmissao || '',
    fornecedor: nota.fornecedor, destinatario: nota.destinatario || null, totais: nota.totais || null,
    autorizada: nota.autorizada, tipoOperacao: nota.tipoOperacao,
    itens: nota.itens.map(it => {
      let prod = null, fator = 1;
      for (const p of prods) {
        const v = (p.fornecedores || []).find(f => f.cnpj === cnpj && f.cProd === it.cProd);
        if (v) { prod = p; fator = Number(v.fator) || 1; break; }
      }
      if (!prod && it.cEAN) prod = prods.find(p => p.ean === it.cEAN) || null;
      const custoUn = it.custoTotal / ((it.qCom * fator) || 1);
      return Object.assign({}, it, {
        vinculo: prod ? 'existente' : 'novo',
        produtoId: prod ? prod.id : null,
        nomeNovo: it.xProd,
        // a maioria das lojas vende por unidade; produtos a granel (KG, L...) continuam na unidade da nota
        unidadeVenda: prod ? prod.unidade : (PDV.FRACIONADAS.includes(it.uCom) ? it.uCom : 'UN'),
        precoManual: false,
        fator,
        precoVenda: prod && prod.precoVenda ? prod.precoVenda : U.arred(custoUn * (1 + (Number(loja.margemPadrao) || 0) / 100), 2),
        ignorar: false,
      });
    }),
  };
  Compras.guardar();
  if (location.hash === '#/compras/nova') App.renderizar(); else location.hash = '#/compras/nova';
};

Compras.iniciarManual = function (dados) {
  Compras.entrada = {
    origem: 'manual', xml: null, chave: dados.chave || '', numero: dados.numero || '', serie: dados.serie || '',
    dataEmissao: U.hojeISO(), fornecedor: dados.fornecedor || { cnpj: '', nome: '' }, itens: [],
  };
  Compras.guardar();
  if (location.hash === '#/compras/nova') App.renderizar(); else location.hash = '#/compras/nova';
};

/** Quantidade que entra no estoque e custo por unidade de venda */
Compras.calcItem = function (it) {
  const qtd = U.arred((Number(it.qCom) || 0) * (Number(it.fator) || 1), 3);
  const custoUn = qtd > 0 ? U.arred((Number(it.custoTotal) || 0) / qtd, 4) : 0;
  return { qtd, custoUn };
};

Compras.telaConferencia = function (el) {
  const E = Compras.entrada;
  const loja = DB.loja();
  const manual = E.origem === 'manual';
  const avisos = [];
  if (E.autorizada === false) avisos.push('O XML não traz a autorização da SEFAZ (protocolo). Confira se a nota é válida.');
  if (E.origem === 'busca' && E.fonte === 'consultadanfe')
    avisos.push('Nota encontrada pelo Consulta DANFE: serve para dar entrada no estoque, mas <b>não substitui o XML original</b> do fornecedor — guarde o original para a contabilidade.');
  if (E.tipoOperacao === '0') avisos.push('Esta é uma nota de ENTRADA emitida pelo fornecedor (pode ser devolução). Confira antes de lançar.');
  if (E.destinatario && E.destinatario.cnpj && U.digitos(loja.cnpj) && E.destinatario.cnpj !== U.digitos(loja.cnpj))
    avisos.push(`Esta nota foi emitida para ${U.esc(E.destinatario.nome || U.fmtDoc(E.destinatario.cnpj))}, que não é o CNPJ da loja.`);

  el.innerHTML = `
    <div class="cartao">
      <div class="linha entre">
        <h2 style="margin:0">${manual ? '✍️ Entrada manual' : '📄 Conferir a nota'}</h2>
        <button class="btn btn-contorno btn-pequeno" id="cDescartar">✕ Cancelar esta entrada</button>
      </div>
      ${manual ? `
        <div class="grade grade-2 mt">
          <label class="campo"><span>Fornecedor</span><input id="mForn" value="${U.esc(E.fornecedor.nome || '')}" placeholder="Nome do fornecedor"></label>
          <label class="campo"><span>CNPJ do fornecedor (opcional)</span><input id="mCnpj" inputmode="numeric" value="${U.esc(U.fmtCNPJ(E.fornecedor.cnpj || ''))}"></label>
          <label class="campo"><span>Número da nota (opcional)</span><input id="mNum" value="${U.esc(E.numero || '')}"></label>
          <label class="campo"><span>Data</span><input id="mData" type="date" value="${U.esc((E.dataEmissao || U.hojeISO()).slice(0, 10))}"></label>
        </div>${E.chave ? `<div class="chave-box">${U.fmtChave(E.chave)}</div>` : ''}`
      : `<div class="grade grade-2 mt">
          <div><div class="suave pequeno">Fornecedor</div><b>${U.esc(E.fornecedor.nome)}</b><div class="pequeno suave">${U.fmtDoc(E.fornecedor.cnpj)} ${E.fornecedor.cidade ? '• ' + U.esc(E.fornecedor.cidade) + '/' + U.esc(E.fornecedor.uf) : ''}</div></div>
          <div><div class="suave pequeno">Nota</div><b>nº ${U.esc(E.numero)}</b> série ${U.esc(E.serie)} • emitida ${U.data(E.dataEmissao)}
            <div class="pequeno suave">Valor total da nota: <b>${U.dinheiro(E.totais ? E.totais.total : 0)}</b></div></div>
        </div>`}
    </div>
    ${avisos.map(a => `<div class="aviso alerta">⚠️ ${a}</div>`).join('')}
    ${!manual ? `<div class="aviso info">Confira cada produto: o sistema já tentou reconhecer os que você tem cadastrados
      (<span class="verde negrito">verde</span> = já existe; <span style="color:var(--azul)" class="negrito">azul</span> = produto novo).
      Se o fornecedor vende em <b>caixa</b> e você vende por <b>unidade</b>, preencha quantas unidades vêm na caixa.</div>` : ''}
    <div id="itensEntrada"></div>
    ${manual ? `<button class="btn btn-azul btn-bloco btn-grande" id="mAdd">+ Adicionar produto</button>` : ''}
    <div class="cartao mt" style="position:sticky;bottom:calc(var(--menu-baixo-alt) + .5rem);z-index:5;border:2px solid var(--verde)">
      <div class="linha entre">
        <div id="cResumo" class="negrito"></div>
        <button class="btn btn-verde btn-grande" id="cConfirmar">✔ Confirmar entrada no estoque</button>
      </div>
    </div>`;

  if (manual) {
    const sync = () => {
      E.fornecedor.nome = U.$('#mForn', el).value.trim();
      E.fornecedor.cnpj = U.digitos(U.$('#mCnpj', el).value);
      E.numero = U.$('#mNum', el).value.trim();
      E.dataEmissao = U.$('#mData', el).value;
      Compras.guardar();
    };
    ['#mForn', '#mCnpj', '#mNum', '#mData'].forEach(s => U.$(s, el).addEventListener('input', sync));
    U.$('#mAdd', el).onclick = () => Compras.adicionarItemManual(() => Compras.desenharItens(el));
  }
  U.$('#cDescartar', el).onclick = async () => {
    if (await U.confirmar('Cancelar entrada', 'Descartar esta entrada? Nada será lançado no estoque.', { ok: 'Descartar', perigo: true })) {
      Compras.descartar(); location.hash = '#/compras';
    }
  };
  U.$('#cConfirmar', el).onclick = () => Compras.confirmar();
  Compras.desenharItens(el);
};

Compras.desenharItens = function (el) {
  const E = Compras.entrada;
  const area = U.$('#itensEntrada', el);
  const manual = E.origem === 'manual';
  if (!E.itens.length) area.innerHTML = `<div class="cartao vazio"><span>📦</span>Nenhum produto ainda. Toque em "Adicionar produto".</div>`;
  else area.innerHTML = E.itens.map((it, i) => {
    const prod = it.produtoId ? DB.get('produtos', it.produtoId) : null;
    if (it.vinculo === 'existente' && !prod) { it.vinculo = 'novo'; it.produtoId = null; }
    const unVenda = it.vinculo === 'existente' ? (prod.unidade || 'UN') : it.unidadeVenda;
    return `<div class="item-nota ${it.ignorar ? 'ignorado' : it.vinculo === 'existente' ? 'existente' : ''}" data-i="${i}">
      <div class="cab">
        <div><b>${i + 1}. ${U.esc(it.xProd)}</b>
          <div class="pequeno suave">${[it.cProd ? 'Cód. fornecedor: ' + U.esc(it.cProd) : '', it.cEAN ? 'Cód. barras: ' + U.esc(it.cEAN) : '', it.ncm ? 'NCM ' + U.esc(it.ncm) : ''].filter(Boolean).join(' • ')}</div></div>
        ${manual ? `<button class="btn btn-contorno btn-pequeno" data-remover="${i}">✕ Tirar</button>`
        : `<label class="check pequeno"><input type="checkbox" data-ign ${it.ignorar ? 'checked' : ''}> Não lançar</label>`}
      </div>
      ${it.ignorar ? '' : `
      ${manual ? `<div class="grade grade-2 mt">
          <label class="campo"><span>Quantidade que chegou (${U.esc(unVenda)})</span><input data-campo="qCom" inputmode="decimal" value="${U.esc(String(it.qCom).replace('.', ','))}"></label>
          <label class="campo"><span>Custo por unidade (R$)</span><input data-campo="custoUnManual" inputmode="decimal" value="${U.paraCampo(it.qCom ? it.custoTotal / it.qCom : 0)}"></label>
        </div>`
          : `<div class="mt">Na nota: <b>${U.qtd(it.qCom)} ${U.esc(it.uCom)}</b> × ${U.dinheiro(it.vUnCom)} = ${U.dinheiro(it.vProd)}
          ${Math.abs(it.custoTotal - it.vProd) > 0.009 ? `<br><span class="suave pequeno">Custo real com frete/impostos/descontos: <b>${U.dinheiro(it.custoTotal)}</b></span>` : ''}</div>`}
      <div class="vinculo">
        ${it.vinculo === 'existente'
          ? `✅ Vai somar no produto <b>${U.esc(prod.nome)}</b> <span class="suave pequeno">(estoque atual: ${U.qtd(DB.estoque(prod.id))} ${U.esc(prod.unidade || 'UN')})</span>
             <div class="linha mt"><button class="btn btn-contorno btn-pequeno" data-trocar>🔄 É outro produto</button>
             <button class="btn btn-contorno btn-pequeno" data-novo>🆕 Cadastrar como produto novo</button></div>`
          : `<label class="campo" style="margin:0"><span>🆕 Produto novo — nome:</span><input data-campo="nomeNovo" value="${U.esc(it.nomeNovo)}"></label>
             <div class="linha mt"><button class="btn btn-contorno btn-pequeno" data-trocar>🔎 Já tenho este produto cadastrado</button></div>`}
      </div>
      <div class="grade grade-3">
        ${!manual && (it.uCom !== unVenda || Number(it.fator) !== 1 || it.mostrarFator)
          ? `<label class="campo"><span>Cada ${U.esc(it.uCom)} da nota tem quantas ${U.esc(unVenda)}?</span><input data-campo="fator" inputmode="decimal" value="${U.esc(String(it.fator).replace('.', ','))}"></label>`
          : !manual ? `<div class="campo"><button class="btn btn-contorno btn-pequeno" data-mostrar-fator type="button">📦 Vem em pacote com várias unidades?</button></div>` : ''}
        ${it.vinculo === 'novo' ? `<label class="campo"><span>Vender por</span><select data-campo="unidadeVenda">${Estoque.UNIDADES.map(u => `<option ${u === it.unidadeVenda ? 'selected' : ''}>${u}</option>`).join('')}</select></label>` : ''}
        <label class="campo"><span>Preço de venda (R$ por ${U.esc(unVenda)})</span><input data-campo="precoVenda" inputmode="decimal" value="${U.paraCampo(it.precoVenda)}"></label>
      </div>
      <div class="aviso ok" data-resumo style="margin:0"></div>`}
    </div>`;
  }).join('');

  const atualizarResumo = (card, it) => {
    const r = U.$('[data-resumo]', card);
    if (!r) return;
    const { qtd, custoUn } = Compras.calcItem(it);
    const prod = it.produtoId ? DB.get('produtos', it.produtoId) : null;
    const un = it.vinculo === 'existente' && prod ? prod.unidade || 'UN' : it.unidadeVenda;
    const lucro = (Number(it.precoVenda) || 0) - custoUn;
    r.innerHTML = `➜ Entram <b>${U.qtd(qtd)} ${U.esc(un)}</b> no estoque • custo <b>${U.dinheiro(custoUn)}</b> por ${U.esc(un)} •
      lucro <b class="${lucro < 0 ? 'vermelho' : ''}">${U.dinheiro(lucro)}</b>${it.precoVenda > 0 ? ' (margem ' + U.pct(lucro / it.precoVenda) + ')' : ''}`;
    r.className = 'aviso ' + (lucro < 0 ? 'perigo' : 'ok');
  };

  U.$$('.item-nota', area).forEach(card => {
    const i = +card.dataset.i, it = E.itens[i];
    atualizarResumo(card, it);
    const ign = U.$('[data-ign]', card);
    if (ign) ign.onchange = () => { it.ignorar = ign.checked; Compras.guardar(); Compras.desenharItens(el); };
    const rem = U.$('[data-remover]', card);
    if (rem) rem.onclick = () => { E.itens.splice(i, 1); Compras.guardar(); Compras.desenharItens(el); };
    U.$$('[data-campo]', card).forEach(inp => {
      const ev = inp.tagName === 'SELECT' ? 'change' : 'input';
      inp.addEventListener(ev, () => {
        const c = inp.dataset.campo;
        if (c === 'nomeNovo' || c === 'unidadeVenda') it[c] = inp.value;
        else if (c === 'custoUnManual') it.custoTotal = U.arred(U.lerNum(inp.value) * (Number(it.qCom) || 0), 4);
        else if (c === 'qCom') { const cu = it.qCom ? it.custoTotal / it.qCom : 0; it.qCom = U.lerNum(inp.value); it.custoTotal = U.arred(cu * it.qCom, 4); }
        else it[c] = U.lerNum(inp.value);
        if (c === 'precoVenda') it.precoManual = true;
        // Mudou a quantidade por caixa ou o custo: recalcula o preço sugerido (se o preço ainda não foi digitado à mão)
        if ((c === 'fator' || c === 'custoUnManual') && it.vinculo === 'novo' && !it.precoManual) {
          const { custoUn } = Compras.calcItem(it);
          it.precoVenda = U.arred(custoUn * (1 + (Number(DB.loja().margemPadrao) || 0) / 100), 2);
          const campoPreco = U.$('[data-campo=precoVenda]', card);
          if (campoPreco) campoPreco.value = U.paraCampo(it.precoVenda);
        }
        Compras.guardar();
        if (c === 'unidadeVenda') Compras.desenharItens(el); else atualizarResumo(card, it);
        Compras.atualizarTotal(el);
      });
    });
    const tr = U.$('[data-trocar]', card);
    if (tr) tr.onclick = async () => {
      const p = await Compras.escolherProduto('Qual produto é este?', it.xProd);
      if (!p) return;
      it.vinculo = 'existente'; it.produtoId = p.id;
      if (p.precoVenda) it.precoVenda = p.precoVenda;
      Compras.guardar(); Compras.desenharItens(el);
    };
    const mf = U.$('[data-mostrar-fator]', card);
    if (mf) mf.onclick = () => { it.mostrarFator = true; Compras.guardar(); Compras.desenharItens(el); };
    const nv = U.$('[data-novo]', card);
    if (nv) nv.onclick = () => { it.vinculo = 'novo'; it.produtoId = null; Compras.guardar(); Compras.desenharItens(el); };
  });
  Compras.atualizarTotal(el);
};

Compras.atualizarTotal = function (el) {
  const E = Compras.entrada;
  const ativos = E.itens.filter(i => !i.ignorar);
  const total = ativos.reduce((s, i) => s + (Number(i.custoTotal) || 0), 0);
  const r = U.$('#cResumo', el);
  if (r) r.innerHTML = `${ativos.length} ${ativos.length === 1 ? 'produto' : 'produtos'} • ${U.dinheiro(total)}`;
};

/** Janela para escolher um produto já cadastrado (busca ou câmera) */
Compras.escolherProduto = function (titulo, sugestao) {
  return new Promise(res => {
    let escolhido = null;
    const janela = U.modal({
      titulo: titulo || 'Escolher produto',
      html: `<div class="input-com-botao"><input id="epBusca" placeholder="Nome ou código" value="${U.esc((sugestao || '').split(' ')[0] || '')}" autofocus>
        <button class="btn btn-azul btn-icone" id="epCam">📷</button></div>
        <div id="epLista" class="mt"></div>`,
      aoFechar: () => res(escolhido)
    });
    const m = janela.el;
    const desenhar = () => {
      const lista = DB.buscarProdutos(U.$('#epBusca', m).value, 40);
      U.$('#epLista', m).innerHTML = lista.length ? `<ul class="lista lista-caixa">${lista.map(p => `<li data-id="${p.id}"><div class="cresce"><div class="titulo">${U.esc(p.nome)}</div>
        <div class="sub">${U.esc(p.ean || p.codigo || '')} • estoque ${U.qtd(DB.estoque(p.id))} ${U.esc(p.unidade || 'UN')}</div></div><b>${U.dinheiro(p.precoVenda)}</b></li>`).join('')}</ul>`
        : '<div class="vazio">Nenhum produto encontrado.</div>';
      U.$$('li[data-id]', m).forEach(li => li.onclick = () => { escolhido = DB.get('produtos', li.dataset.id); janela.fechar(); });
    };
    U.$('#epBusca', m).addEventListener('input', U.debounce(desenhar, 120));
    U.$('#epCam', m).onclick = () => Scanner.abrir({
      aoLer: c => {
        const p = DB.produtoPorCodigo(c);
        if (p) { escolhido = p; janela.fechar(); } else U.toast('Código não cadastrado', 'erro');
      }
    });
    desenhar();
  });
};

/** Entrada manual: adicionar um produto */
Compras.adicionarItemManual = function (depois) {
  const loja = DB.loja();
  let produto = null;
  const janela = U.modal({
    titulo: 'Adicionar produto à entrada',
    html: `<label class="campo"><span>Produto (busque, leia o código ou digite um nome novo)</span>
        <div class="input-com-botao"><input id="amBusca" placeholder="Nome ou código de barras" autofocus autocomplete="off">
        <button class="btn btn-azul btn-icone" id="amCam">📷</button></div></label>
      <div id="amSug"></div>
      <div id="amEscolhido" class="aviso info oculto"></div>
      <div class="grade grade-2">
        <label class="campo"><span>Quantidade que chegou</span><input id="amQtd" inputmode="decimal" placeholder="Ex.: 12"></label>
        <label class="campo"><span>Custo por unidade (R$)</span><input id="amCusto" inputmode="decimal" placeholder="0,00"></label>
        <label class="campo"><span>Preço de venda (R$)</span><input id="amPreco" inputmode="decimal" placeholder="automático"></label>
        <label class="campo"><span>Unidade (produto novo)</span><select id="amUn">${Estoque.UNIDADES.map(u => `<option>${u}</option>`).join('')}</select></label>
      </div>`,
    botoes: [{ texto: 'Cancelar', classe: 'btn-contorno' }, {
      texto: '+ Adicionar', classe: 'btn-verde', acao: (f, m) => {
        const nome = produto ? produto.nome : U.$('#amBusca', m).value.trim();
        const qtd = U.lerNum(U.$('#amQtd', m).value), custo = U.lerNum(U.$('#amCusto', m).value);
        if (!nome) { U.toast('Escolha ou digite o produto', 'erro'); return false; }
        if (qtd <= 0) { U.toast('Digite a quantidade', 'erro'); return false; }
        const ean = !produto && /^\d{8,14}$/.test(U.$('#amBusca', m).dataset.codigo || '') ? U.$('#amBusca', m).dataset.codigo : '';
        let preco = U.lerNum(U.$('#amPreco', m).value);
        if (!preco) preco = produto && produto.precoVenda ? produto.precoVenda : U.arred(custo * (1 + (Number(loja.margemPadrao) || 0) / 100), 2);
        Compras.entrada.itens.push({
          idx: Compras.entrada.itens.length + 1, cProd: '', cEAN: produto ? (produto.ean || '') : ean, xProd: nome, ncm: produto ? produto.ncm || '' : '',
          uCom: produto ? produto.unidade || 'UN' : U.$('#amUn', m).value, qCom: qtd, vUnCom: custo, vProd: U.arred(qtd * custo, 2),
          custoTotal: U.arred(qtd * custo, 4), vinculo: produto ? 'existente' : 'novo', produtoId: produto ? produto.id : null,
          nomeNovo: nome, unidadeVenda: produto ? produto.unidade || 'UN' : U.$('#amUn', m).value, fator: 1, precoVenda: preco, ignorar: false,
        });
        Compras.guardar();
        depois();
      }
    }]
  });
  const m = janela.el;
  const busca = U.$('#amBusca', m);
  const escolher = p => {
    produto = p;
    busca.value = p.nome;
    U.$('#amSug', m).innerHTML = '';
    const box = U.$('#amEscolhido', m);
    box.classList.remove('oculto');
    box.innerHTML = `✅ <b>${U.esc(p.nome)}</b> — estoque atual ${U.qtd(DB.estoque(p.id))} ${U.esc(p.unidade || 'UN')}, custo ${U.dinheiro(DB.custo(p.id))}`;
    U.$('#amCusto', m).value = U.paraCampo(DB.custo(p.id));
    U.$('#amPreco', m).value = U.paraCampo(p.precoVenda);
    U.$('#amQtd', m).focus();
  };
  busca.addEventListener('input', U.debounce(() => {
    produto = null; U.$('#amEscolhido', m).classList.add('oculto');
    const t = busca.value.trim();
    busca.dataset.codigo = /^\d{8,14}$/.test(t) ? t : '';
    if (!t) { U.$('#amSug', m).innerHTML = ''; return; }
    const ex = DB.produtoPorCodigo(t);
    if (ex) return escolher(ex);
    const lista = DB.buscarProdutos(t, 6);
    U.$('#amSug', m).innerHTML = lista.length ? `<ul class="lista lista-caixa mb">${lista.map(p => `<li data-id="${p.id}"><div class="cresce titulo">${U.esc(p.nome)}</div><span class="suave">${U.qtd(DB.estoque(p.id))} ${U.esc(p.unidade || 'UN')}</span></li>`).join('')}</ul>`
      : `<p class="suave pequeno">Nenhum cadastrado com esse nome — será criado como <b>produto novo</b>.</p>`;
    U.$$('li[data-id]', m).forEach(li => li.onclick = () => escolher(DB.get('produtos', li.dataset.id)));
  }, 150));
  U.$('#amCam', m).onclick = () => Scanner.abrir({
    aoLer: c => {
      const p = DB.produtoPorCodigo(c);
      if (p) escolher(p);
      else { busca.value = ''; busca.dataset.codigo = U.digitos(c); busca.placeholder = 'Digite o nome do produto novo'; U.$('#amSug', m).innerHTML = `<p class="aviso alerta">Código ${U.esc(c)} não cadastrado. Digite o nome para criar o produto novo.</p>`; busca.focus(); }
    }
  });
};

/* ---------- CONFIRMAR: lança tudo no estoque ---------- */
Compras.confirmar = async function () {
  const E = Compras.entrada;
  const ativos = E.itens.filter(i => !i.ignorar);
  if (!ativos.length) { U.toast('Nenhum produto para lançar', 'erro'); return; }
  for (const it of ativos) {
    const { qtd } = Compras.calcItem(it);
    if (qtd <= 0) { U.toast(`Quantidade inválida em "${it.xProd}"`, 'erro', 5000); return; }
    if (it.vinculo === 'novo' && !String(it.nomeNovo || '').trim()) { U.toast(`Dê um nome ao produto "${it.xProd}"`, 'erro', 5000); return; }
  }
  if (E.origem === 'manual' && !E.fornecedor.nome) {
    if (!await U.confirmar('Sem fornecedor', 'Você não preencheu o nome do fornecedor. Continuar assim mesmo?', { ok: 'Continuar' })) return;
  }
  const total = ativos.reduce((s, i) => s + i.custoTotal, 0);
  if (!await U.confirmar('Confirmar entrada', `Lançar <b>${ativos.length}</b> ${ativos.length === 1 ? 'produto' : 'produtos'} no estoque, total <b>${U.dinheiro(total)}</b>?`, { ok: '✔ Lançar no estoque' })) return;

  const notaId = U.uuid(), agora = U.agora();
  const forn = E.fornecedor || {};
  const lista = [], produtosAlterados = new Map();
  const eansUsados = new Set(DB.lista('produtos').map(p => p.ean).filter(Boolean));
  const itensNota = E.itens.map(it => {
    const base = {
      idx: it.idx, cProd: it.cProd, cEAN: it.cEAN, xProd: it.xProd, ncm: it.ncm, uCom: it.uCom, qCom: it.qCom,
      vUnCom: it.vUnCom, vProd: it.vProd, custoTotal: U.arred(it.custoTotal, 2), fator: it.fator,
    };
    if (it.ignorar) return Object.assign(base, { status: 'ignorado' });
    const { qtd, custoUn } = Compras.calcItem(it);
    let prod, criado = false;
    if (it.vinculo === 'existente') {
      prod = produtosAlterados.get(it.produtoId) || DB.get('produtos', it.produtoId);
      if (it.precoVenda > 0) prod.precoVenda = U.arred(it.precoVenda, 2);
      if (!prod.ncm && it.ncm) prod.ncm = it.ncm;
      if (!prod.ean && it.cEAN && !eansUsados.has(it.cEAN)) { prod.ean = it.cEAN; eansUsados.add(it.cEAN); }
    } else {
      criado = true;
      const ean = it.cEAN && !eansUsados.has(it.cEAN) ? it.cEAN : '';
      if (ean) eansUsados.add(ean);
      prod = {
        id: U.uuid(), nome: it.nomeNovo.trim(), ean, codigo: '', unidade: it.unidadeVenda || 'UN', precoVenda: U.arred(it.precoVenda, 2),
        custo: custoUn, estoqueMin: 0, ncm: it.ncm || '', categoria: '', fornecedores: [], criadoPorNota: notaId, criadoEm: agora,
      };
    }
    if (forn.cnpj && it.cProd) {
      prod.fornecedores = prod.fornecedores || [];
      const v = prod.fornecedores.find(f => f.cnpj === forn.cnpj && f.cProd === it.cProd);
      if (v) { v.fator = it.fator; v.unidade = it.uCom; }
      else prod.fornecedores.push({ cnpj: forn.cnpj, nome: forn.nome, cProd: it.cProd, fator: it.fator, unidade: it.uCom });
    }
    produtosAlterados.set(prod.id, prod);
    lista.push(['movimentos', {
      id: U.uuid(), data: agora, produtoId: prod.id, qtd, tipo: 'entrada', custoUnit: custoUn,
      ref: { tipo: 'nota', id: notaId, item: it.idx }, obs: `Nota ${E.numero || 's/n'} - ${forn.nome || 'fornecedor'}`
    }]);
    return Object.assign(base, { status: 'ativo', produtoId: prod.id, produtoNome: prod.nome, qtdEstoque: qtd, custoUnitEstoque: custoUn, unidadeEstoque: prod.unidade, precoVenda: it.precoVenda, produtoCriado: criado });
  });
  produtosAlterados.forEach(p => lista.unshift(['produtos', p]));
  const nota = {
    id: notaId, chave: E.chave, numero: E.numero, serie: E.serie, dataEmissao: E.dataEmissao, fornecedor: forn,
    totais: E.totais || null, origem: E.origem, fonte: E.fonte || null, dataEntrada: agora, status: 'lancada', itens: itensNota, xml: E.xml || null,
  };
  lista.push(['notas', nota]);
  lista.push(DB.hist('entrada', `Entrada da nota ${E.numero || 's/n'} de ${forn.nome || 'fornecedor'}: ${ativos.length} produtos, ${U.dinheiro(total)}`, { tipo: 'nota', id: notaId }));
  await DB.salvarVarios(lista);
  Compras.descartar();
  U.toast('Nota lançada no estoque!', 'ok');
  location.hash = '#/nota/' + notaId;
};

/* ==========================================================
   DETALHE DA NOTA + DESFAZER
   ========================================================== */
Telas.nota = {
  titulo: 'Nota de entrada',
  autoAtualizar: true,
  render(el, params) {
    const n = DB.get('notas', params[0]);
    if (!n) { el.innerHTML = `<div class="cartao vazio"><span>❓</span>Nota não encontrada.<br><a href="#/compras">Voltar</a></div>`; return; }
    const ativos = n.itens.filter(i => i.status === 'ativo');
    el.innerHTML = `
      <div class="cartao">
        <div class="linha entre"><h2 style="margin:0">${U.esc(n.fornecedor && n.fornecedor.nome || 'Fornecedor não informado')}</h2>${Compras.etiquetaStatus(n)}</div>
        <div class="grade grade-3 mt">
          <div><div class="suave pequeno">Nota</div><b>nº ${U.esc(n.numero || '—')}</b>${n.serie ? ' série ' + U.esc(n.serie) : ''}</div>
          <div><div class="suave pequeno">Emissão</div><b>${U.data(n.dataEmissao) || '—'}</b></div>
          <div><div class="suave pequeno">Lançada em</div><b>${U.dataHora(n.dataEntrada)}</b></div>
          <div><div class="suave pequeno">CNPJ</div><b>${U.fmtDoc(n.fornecedor && n.fornecedor.cnpj) || '—'}</b></div>
          <div><div class="suave pequeno">Valor no estoque (itens ativos)</div><b>${U.dinheiro(Compras.valorAtivo(n))}</b></div>
          <div><div class="suave pequeno">Origem</div><b>${n.origem === 'xml' ? 'Arquivo XML' : n.origem === 'busca' ? 'Busca automática pela chave' : 'Lançamento manual'}</b></div>
        </div>
        ${n.chave ? `<div class="chave-box mt">${U.fmtChave(n.chave)}</div>` : ''}
        <div class="linha mt">
          ${ativos.length ? `<button class="btn btn-vermelho" id="nDesfazerTudo">↩ Desfazer a nota inteira</button>` : ''}
          ${n.xml ? `<button class="btn btn-contorno" id="nXml">⬇ Baixar XML</button>` : ''}
        </div>
      </div>
      <h3>Produtos da nota</h3>
      ${n.itens.map(it => `
        <div class="item-nota ${it.status === 'desfeito' ? 'desfeito' : it.status === 'ignorado' ? 'ignorado' : 'existente'}">
          <div class="cab"><div><b>${U.esc(it.xProd)}</b>
            <div class="pequeno suave">${it.cProd ? 'Cód. fornecedor ' + U.esc(it.cProd) + ' • ' : ''}na nota: ${U.qtd(it.qCom)} ${U.esc(it.uCom)} • ${U.dinheiro(it.custoTotal)}</div></div>
            ${it.status === 'ativo' ? `<button class="btn btn-contorno btn-pequeno" data-desfazer="${it.idx}">↩ Desfazer este item</button>`
          : it.status === 'desfeito' ? `<span class="etiqueta vermelha">desfeito ${U.data(it.desfeitoEm)}</span>` : '<span class="etiqueta">não lançado</span>'}
          </div>
          ${it.status !== 'ignorado' ? `<div class="mt">${it.status === 'ativo' ? '➜ Entrou' : 'Tinha entrado'}: <b>${U.qtd(it.qtdEstoque)} ${U.esc(it.unidadeEstoque || 'UN')}</b> em
            ${DB.get('produtos', it.produtoId) ? `<a href="#/produto/${it.produtoId}">${U.esc(it.produtoNome)}</a>` : U.esc(it.produtoNome || '')}
            ${it.produtoCriado ? '<span class="etiqueta azul">produto criado por esta nota</span>' : ''}
            • custo ${U.dinheiro(it.custoUnitEstoque)} por ${U.esc(it.unidadeEstoque || 'UN')}</div>` : ''}
        </div>`).join('')}`;
    const bt = U.$('#nDesfazerTudo', el);
    if (bt) bt.onclick = () => Compras.desfazer(n, ativos.map(i => i.idx));
    U.$$('[data-desfazer]', el).forEach(b => b.onclick = () => Compras.desfazer(n, [Number(b.dataset.desfazer)]));
    const bx = U.$('#nXml', el);
    if (bx) bx.onclick = () => U.baixar(n.xml, `NFe-${n.chave || n.numero}.xml`, 'application/xml');
  }
};

/** Desfaz itens de uma nota: tira do estoque e recalcula o custo médio */
Compras.desfazer = async function (nota, idxs) {
  const itens = nota.itens.filter(i => idxs.includes(i.idx) && i.status === 'ativo');
  if (!itens.length) return;
  const movsTodos = DB.lista('movimentos').filter(m => m.ref && m.ref.tipo === 'nota' && m.ref.id === nota.id);
  const avisos = itens.filter(it => DB.estoque(it.produtoId) - it.qtdEstoque < 0)
    .map(it => `<li><b>${U.esc(it.produtoNome)}</b>: estoque atual ${U.qtd(DB.estoque(it.produtoId))}, vai ficar ${U.qtd(DB.estoque(it.produtoId) - it.qtdEstoque)}</li>`);
  const texto = (itens.length === nota.itens.filter(i => i.status === 'ativo').length ? 'Desfazer a <b>nota inteira</b>?' : `Desfazer <b>${U.esc(itens.map(i => i.produtoNome).join(', '))}</b>?`) +
    `<br><small>As quantidades saem do estoque e o custo médio é recalculado.</small>` +
    (avisos.length ? `<div class="aviso alerta mt pequeno">Parte disso já foi vendida — o estoque vai ficar negativo:<ul>${avisos.join('')}</ul></div>` : '');
  if (!await U.confirmar('Desfazer entrada', texto, { ok: '↩ Desfazer', perigo: true })) return;

  const agora = U.agora(), lista = [], idsMovs = new Set();
  itens.forEach(it => {
    movsTodos.filter(m => m.ref.item === it.idx).forEach(m => { m._del = true; idsMovs.add(m.id); lista.push(['movimentos', m]); });
    it.status = 'desfeito'; it.desfeitoEm = agora;
  });
  // Produtos que foram criados por esta nota e ficaram sem nenhum movimento: são removidos
  itens.filter(it => it.produtoCriado).forEach(it => {
    const restantes = DB.movimentosDoProduto(it.produtoId).filter(m => !idsMovs.has(m.id));
    const p = DB.get('produtos', it.produtoId);
    if (p && !restantes.length && !lista.some(x => x[0] === 'produtos' && x[1].id === p.id)) { p._del = true; lista.push(['produtos', p]); }
  });
  const restAtivos = nota.itens.filter(i => i.status === 'ativo').length;
  nota.status = restAtivos ? 'parcial' : 'desfeita';
  lista.push(['notas', nota]);
  lista.push(DB.hist('desfazer', `Desfeito ${restAtivos ? itens.length + ' item(ns) da' : 'toda a'} nota ${nota.numero || 's/n'} de ${nota.fornecedor && nota.fornecedor.nome || 'fornecedor'}: ${itens.map(i => i.produtoNome).join(', ')}`, { tipo: 'nota', id: nota.id }));
  await DB.salvarVarios(lista);
  U.toast('Entrada desfeita', 'ok');
};
