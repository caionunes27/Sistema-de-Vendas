/* ==========================================================
   tela-outras.js — Despesas, Histórico e Configurações
   ========================================================== */
'use strict';

/* ==========================================================
   DESPESAS
   ========================================================== */
const Despesas = { mes: null };
Despesas.CATEGORIAS = ['Aluguel', 'Energia', 'Água', 'Internet / telefone', 'Funcionários', 'Impostos (DAS)', 'Contador', 'Transporte / combustível', 'Manutenção', 'Embalagens', 'Taxas de cartão', 'Outros'];

Telas.despesas = {
  titulo: 'Despesas',
  autoAtualizar: true,
  render(el) {
    if (!Despesas.mes) { const d = new Date(); Despesas.mes = [d.getFullYear(), d.getMonth()]; }
    const [ano, mes] = Despesas.mes;
    const chave = ano + '-' + U.pad(mes + 1);
    const lista = DB.lista('despesas').filter(d => (d.data || '').startsWith(chave)).sort((a, b) => (a.data < b.data ? -1 : 1));
    const total = lista.reduce((s, d) => s + Number(d.valor || 0), 0);
    el.innerHTML = `
      <div class="linha entre mb">
        <div class="linha">
          <button class="btn btn-contorno btn-icone" id="dAnt">◀</button>
          <h2 style="margin:0;min-width:11rem;text-align:center">${U.MESES[mes]} ${ano}</h2>
          <button class="btn btn-contorno btn-icone" id="dProx">▶</button>
        </div>
        <button class="btn btn-verde" id="dNova">+ Nova despesa</button>
      </div>
      <div class="indicador mb"><div class="rotulo">Total de despesas no mês</div><div class="valor">${U.dinheiro(total)}</div></div>
      ${lista.length ? `<ul class="lista lista-caixa">${lista.map(d => `<li data-id="${d.id}">
          <div style="min-width:3rem" class="centro negrito">${d.data.slice(8, 10)}/${d.data.slice(5, 7)}</div>
          <div class="cresce"><div class="titulo">${U.esc(d.descricao || d.categoria)}</div><div class="sub">${U.esc(d.categoria || '')}</div></div>
          <b>${U.dinheiro(d.valor)}</b></li>`).join('')}</ul>`
        : `<div class="cartao vazio"><span>💸</span>Nenhuma despesa neste mês.<br><small>Lance aluguel, luz, água, funcionários, DAS… para o relatório mostrar o lucro de verdade.</small></div>`}`;
    U.$('#dAnt', el).onclick = () => { Despesas.mes = mes === 0 ? [ano - 1, 11] : [ano, mes - 1]; Telas.despesas.render(el); };
    U.$('#dProx', el).onclick = () => { Despesas.mes = mes === 11 ? [ano + 1, 0] : [ano, mes + 1]; Telas.despesas.render(el); };
    U.$('#dNova', el).onclick = () => Despesas.form(null);
    U.$$('li[data-id]', el).forEach(li => li.onclick = () => Despesas.form(DB.get('despesas', li.dataset.id)));
  }
};

Despesas.form = function (d) {
  const nova = !d;
  const [ano, mes] = Despesas.mes;
  const hoje = new Date();
  const dataPadrao = (hoje.getFullYear() === ano && hoje.getMonth() === mes) ? U.hojeISO() : ano + '-' + U.pad(mes + 1) + '-01';
  d = d || { data: dataPadrao, descricao: '', categoria: 'Aluguel', valor: '' };
  U.modal({
    titulo: nova ? 'Nova despesa' : 'Editar despesa',
    html: `<div class="grade grade-2">
        <label class="campo"><span>Data</span><input type="date" id="dfData" value="${U.esc(d.data)}"></label>
        <label class="campo"><span>Valor (R$)</span><input id="dfValor" inputmode="decimal" value="${U.paraCampo(d.valor)}" autofocus></label>
      </div>
      <label class="campo"><span>Categoria</span><select id="dfCat">${Despesas.CATEGORIAS.concat(Despesas.CATEGORIAS.includes(d.categoria) ? [] : [d.categoria]).map(c => `<option ${c === d.categoria ? 'selected' : ''}>${U.esc(c)}</option>`).join('')}</select></label>
      <label class="campo"><span>Descrição (opcional)</span><input id="dfDesc" value="${U.esc(d.descricao || '')}" placeholder="Ex.: conta de luz de novembro"></label>
      ${nova ? `<label class="campo"><span>Repetir nos próximos meses?</span><select id="dfRep">
        <option value="0">Não, só este mês</option>${[1, 2, 3, 5, 11].map(n => `<option value="${n}">Sim, mais ${n} ${n === 1 ? 'mês' : 'meses'}</option>`).join('')}</select>
        <small>Bom para aluguel e outras contas fixas.</small></label>` : ''}`,
    botoes: [
      ...(nova ? [] : [{
        texto: '🗑 Excluir', classe: 'btn-vermelho', acao: async () => {
          if (!await U.confirmar('Excluir despesa', 'Excluir esta despesa?', { ok: 'Excluir', perigo: true })) return false;
          d._del = true;
          await DB.salvarVarios([['despesas', d], DB.hist('despesa', `Despesa excluída: ${d.categoria} ${U.dinheiro(d.valor)}`)]);
        }
      }]),
      {
        texto: '💾 Salvar', classe: 'btn-verde', acao: async (f, m) => {
          const valor = U.lerNum(U.$('#dfValor', m).value), data = U.$('#dfData', m).value;
          if (valor <= 0 || !data) { U.toast('Preencha a data e o valor', 'erro'); return false; }
          const base = { categoria: U.$('#dfCat', m).value, descricao: U.$('#dfDesc', m).value.trim(), valor: U.arred(valor, 2) };
          const lista = [['despesas', Object.assign(d, base, { data })]];
          const rep = nova ? Number(U.$('#dfRep', m).value) : 0;
          for (let i = 1; i <= rep; i++) {
            const dt = U.dataDeDia(data);
            const alvo = new Date(dt.getFullYear(), dt.getMonth() + i, 1);
            const ultimoDia = new Date(alvo.getFullYear(), alvo.getMonth() + 1, 0).getDate();
            alvo.setDate(Math.min(dt.getDate(), ultimoDia));
            lista.push(['despesas', Object.assign({ id: U.uuid() }, base, { data: U.diaChave(alvo) })]);
          }
          lista.push(DB.hist('despesa', `Despesa ${nova ? 'lançada' : 'alterada'}: ${base.categoria} ${U.dinheiro(base.valor)}${rep ? ` (repetida por mais ${rep} meses)` : ''}`));
          await DB.salvarVarios(lista);
          U.toast('Despesa salva', 'ok');
        }
      }]
  });
};

/* ==========================================================
   HISTÓRICO
   ========================================================== */
const Historico = { filtro: 'todos', busca: '', limite: 200 };
Historico.TIPOS = [['todos', 'Tudo'], ['venda', '🛒 Vendas'], ['cancelamento', '↩ Cancelamentos'], ['entrada', '📥 Notas'], ['desfazer', '↩ Desfeitos'], ['ajuste', '✋ Ajustes'], ['produto', '📦 Produtos'], ['despesa', '💸 Despesas'], ['sistema', '⚙️ Sistema']];
Historico.ICONE = { venda: '🛒', cancelamento: '❌', entrada: '📥', desfazer: '↩️', ajuste: '✋', produto: '📦', despesa: '💸', sistema: '⚙️' };

Telas.historico = {
  titulo: 'Histórico',
  autoAtualizar: true,
  render(el) {
    el.innerHTML = `
      <div class="filtros">${Historico.TIPOS.map(t => `<button class="filtro ${Historico.filtro === t[0] ? 'ativo' : ''}" data-t="${t[0]}">${t[1]}</button>`).join('')}</div>
      <input id="hBusca" placeholder="🔍 Procurar no histórico" value="${U.esc(Historico.busca)}" class="mb">
      <div id="hLista"></div>`;
    const desenhar = () => {
      const t = U.normalizar(Historico.busca);
      let lista = DB.lista('historico').sort((a, b) => (a.data < b.data ? 1 : -1));
      if (Historico.filtro !== 'todos') lista = lista.filter(h => h.acao === Historico.filtro);
      if (t) lista = lista.filter(h => U.normalizar(h.descricao + ' ' + (h.dispositivo || '')).includes(t));
      let diaAtual = '';
      const html = lista.slice(0, Historico.limite).map(h => {
        const dia = U.data(h.data);
        const cab = dia !== diaAtual ? `<li style="background:var(--fundo);cursor:default" class="negrito">${dia}</li>` : '';
        diaAtual = dia;
        const link = h.ref ? (h.ref.tipo === 'venda' ? '#/venda/' : h.ref.tipo === 'nota' ? '#/nota/' : h.ref.tipo === 'produto' ? '#/produto/' : '') + h.ref.id : '';
        return cab + `<li ${link ? `data-link="${link}"` : 'style="cursor:default"'}><span style="font-size:1.3rem">${Historico.ICONE[h.acao] || '•'}</span>
          <div class="cresce"><div>${U.esc(h.descricao)}</div><div class="sub">${U.hora(h.data)} • ${U.esc(h.dispositivo || '')}</div></div>${link ? '<span>›</span>' : ''}</li>`;
      }).join('');
      U.$('#hLista', el).innerHTML = lista.length ? `<ul class="lista lista-caixa">${html}</ul>
        ${lista.length > Historico.limite ? `<button class="btn btn-contorno btn-bloco mt" id="hMais">Mostrar mais</button>` : ''}`
        : `<div class="cartao vazio"><span>🕘</span>Nada por aqui.</div>`;
      U.$$('li[data-link]', el).forEach(li => li.onclick = () => { location.hash = li.dataset.link; });
      const mais = U.$('#hMais', el);
      if (mais) mais.onclick = () => { Historico.limite += 300; desenhar(); };
    };
    U.$$('[data-t]', el).forEach(b => b.onclick = () => { Historico.filtro = b.dataset.t; Historico.limite = 200; Telas.historico.render(el); });
    U.$('#hBusca', el).addEventListener('input', U.debounce(e => { Historico.busca = e.target.value; desenhar(); }, 150));
    desenhar();
  }
};

/* ==========================================================
   CONFIGURAÇÕES
   ========================================================== */
Telas.config = {
  titulo: 'Configurações',
  render(el) {
    const l = DB.loja();
    const dsp = DB.dispositivo;
    const tx = Taxas.tabela();
    const campo = (id, rot, val, extra = '') => `<label class="campo"><span>${rot}</span><input id="${id}" value="${U.esc(val || '')}" ${extra}></label>`;
    el.innerHTML = `
      <div class="cartao">
        <h2>🔠 Tamanho da letra</h2>
        <div class="formas">${[[1, 'Normal'], [2, 'Grande'], [3, 'Muito grande']].map(f => `<button class="forma ${Number(dsp.fonte) === f[0] ? 'ativa' : ''}" data-fonte="${f[0]}"><span style="font-size:${0.9 + f[0] * 0.35}rem">A</span>${f[1]}</button>`).join('')}</div>
      </div>

      <div class="cartao">
        <h2>🏪 Dados da loja</h2>
        <p class="suave pequeno">Aparecem no recibo e na nota. Valem para o PC e o celular.</p>
        <div class="grade grade-2">
          ${campo('cfNome', 'Razão social / nome', l.nome)}
          ${campo('cfFant', 'Nome fantasia (nome da loja)', l.fantasia)}
          ${campo('cfCnpj', 'CNPJ', U.fmtDoc(l.cnpj), 'inputmode="numeric"')}
          ${campo('cfIe', 'Inscrição estadual', l.ie)}
          ${campo('cfTel', 'Telefone', l.telefone, 'inputmode="tel"')}
          ${campo('cfLog', 'Endereço (rua)', l.logradouro)}
          ${campo('cfNum', 'Número', l.numero)}
          ${campo('cfBairro', 'Bairro', l.bairro)}
          ${campo('cfCidade', 'Cidade', l.cidade)}
          ${campo('cfUf', 'UF', l.uf, 'maxlength="2" style="text-transform:uppercase"')}
          ${campo('cfCep', 'CEP', l.cep, 'inputmode="numeric"')}
          ${campo('cfIbge', 'Código IBGE do município', l.codMunicipio, 'inputmode="numeric" placeholder="ex.: 3204906 (São Mateus)"')}
        </div>
        <div class="grade grade-2">
          <label class="campo"><span>Regime de impostos</span><select id="cfRegime">
            <option value="mei" ${l.regime === 'mei' ? 'selected' : ''}>MEI</option>
            <option value="simples" ${l.regime === 'simples' ? 'selected' : ''}>Simples Nacional</option>
            <option value="normal" ${l.regime === 'normal' ? 'selected' : ''}>Lucro presumido / real</option></select></label>
          <label class="campo"><span>Imposto estimado (% do faturamento)</span><input id="cfImp" inputmode="decimal" value="${U.esc(String(l.impostoPct).replace('.', ','))}">
            <small>MEI: deixe 0 e lance o DAS mensal em Despesas (dá para repetir nos próximos meses). Simples Nacional (ME) no comércio começa em 4%.</small></label>
          <label class="campo" id="cfLimiteCampo"><span>Limite de faturamento anual do MEI (R$)</span><input id="cfLimite" inputmode="decimal" value="${U.paraCampo(l.limiteMEI, 0)}">
            <small>O sistema avisa quando a loja chegar perto do limite. Confira o valor em vigor com o contador.</small></label>
          <label class="campo"><span>Acréscimo padrão sobre o custo (%)</span><input id="cfMarg" inputmode="decimal" value="${U.esc(String(l.margemPadrao).replace('.', ','))}">
            <small>Usado para sugerir o preço de venda de produtos novos.</small></label>
          <label class="campo"><span>Modelo da nota da venda</span><select id="cfModelo">
            <option value="65" ${l.modeloDoc !== '55' ? 'selected' : ''}>NFC-e (modelo 65) — cupom de consumidor</option>
            <option value="55" ${l.modeloDoc === '55' ? 'selected' : ''}>NF-e (modelo 55) — folha A4</option></select></label>
        </div>
        ${campo('cfMsg', 'Mensagem no rodapé do recibo', l.mensagemRecibo)}
        <button class="btn btn-verde" id="cfSalvarLoja">💾 Salvar dados da loja</button>
      </div>

      <div class="cartao" id="cartaoTaxas">
        <h2>💳 Taxas das formas de pagamento</h2>
        <p class="suave">Quanto a maquininha (ou o banco, no PIX) desconta de cada venda. Veja os valores no aplicativo
          ou no contrato da sua maquininha. Deixe 0 onde não há taxa. As taxas entram no cálculo do lucro.</p>
        <div class="rolagem-x" style="box-shadow:none"><table class="tabela">
          <thead><tr><th>Forma de pagamento</th><th class="num">Taxa (%)</th><th class="num">Valor fixo por venda (R$)</th></tr></thead>
          <tbody>${Taxas.FAIXAS.map(k => `<tr><td class="negrito">${Taxas.NOMES[k]}</td>
            <td class="num"><input data-taxa-pct="${k}" inputmode="decimal" value="${U.esc(String(tx[k].pct).replace('.', ','))}" style="max-width:7rem;text-align:right"></td>
            <td class="num"><input data-taxa-fixo="${k}" inputmode="decimal" value="${U.paraCampo(tx[k].fixo)}" style="max-width:7rem;text-align:right"></td></tr>`).join('')}</tbody>
        </table></div>
        <div class="aviso info mt pequeno" id="txExemplo"></div>
        <button class="btn btn-verde" id="cfSalvarTaxas">💾 Salvar taxas</button>
      </div>

      <div class="cartao">
        <h2>📱 Este aparelho</h2>
        <div class="grade grade-2">
          ${campo('cfDisp', 'Nome deste aparelho', dsp.nome, 'placeholder="Ex.: Computador do balcão"')}
          <label class="campo"><span>Série das vendas deste aparelho</span><input id="cfSerie" inputmode="numeric" value="${U.esc(dsp.serie)}">
            <small>Use um número diferente em cada aparelho (ex.: PC = 1, celular = 2) para a numeração das vendas não repetir.</small></label>
        </div>
        <button class="btn btn-verde" id="cfSalvarDisp">💾 Salvar</button>
      </div>

      <div class="cartao" id="cartaoSync"></div>

      <div class="cartao" id="cartaoIntegracao"></div>

      <div class="cartao">
        <h2>🧾 Nota fiscal de verdade</h2>
        <p>O recibo, o DANFE e o XML gerados pelo sistema são <b>prévias sem valor fiscal</b>. Para a nota valer,
        ela precisa ser <b>assinada digitalmente e autorizada pela SEFAZ</b>.</p>
        ${l.regime === 'mei' ? `<div class="aviso info"><b>Para MEI:</b> nas vendas a <b>consumidor pessoa física</b> a nota não é obrigatória
          (só se o cliente pedir) — e as regras publicadas para 2027 mantêm essa dispensa, usando a declaração anual (DASN-SIMEI).
          Nas vendas para <b>empresas (CNPJ)</b> a nota é obrigatória. Confirme com o contador.</div>` : ''}
        <p>Caminhos possíveis no Espírito Santo:</p>
        <ul>
          <li><b>Nota Fiscal Fácil (NFF)</b> — aplicativo gratuito da SEFAZ-ES para MEI e Simples Nacional com inscrição estadual, emite NFC-e pelo celular sem certificado digital.</li>
          <li><b>Emissor com certificado digital A1</b> — com credenciamento na SEFAZ-ES e o código CSC; dá para ligar este sistema a um serviço de emissão (API) no futuro.</li>
        </ul>
        <p class="suave pequeno">Converse com o contador da loja para escolher o melhor caminho.</p>
      </div>

      <div class="cartao">
        <h2>💾 Cópia de segurança</h2>
        <p class="suave">Guarde uma cópia de vez em quando (ex.: no Google Drive ou pendrive), mesmo com a sincronização ligada.</p>
        <div class="linha">
          <button class="btn btn-azul" id="cfExportar">⬇ Baixar cópia de segurança</button>
          <button class="btn btn-contorno" id="cfImportar">⬆ Restaurar cópia</button>
        </div>
        <hr style="margin:1.2rem 0;border:0;border-top:1px solid var(--borda)">
        <div class="linha">
          <button class="btn btn-contorno" id="cfExemplo">🧪 Carregar dados de exemplo</button>
          <button class="btn btn-vermelho" id="cfApagar">🗑 Apagar todos os dados deste aparelho</button>
        </div>
      </div>
      <p class="suave pequeno centro">Sistema de Vendas • versão ${App.VERSAO}</p>`;

    const regime = U.$('#cfRegime', el);
    const mostrarLimite = () => U.$('#cfLimiteCampo', el).classList.toggle('oculto', regime.value !== 'mei');
    regime.addEventListener('change', mostrarLimite); mostrarLimite();
    U.$$('[data-fonte]', el).forEach(b => b.onclick = () => { DB.salvarDispositivo({ fonte: Number(b.dataset.fonte) }); App.aplicarFonte(); Telas.config.render(el); });
    U.$('#cfSalvarLoja', el).onclick = async () => {
      const v = s => U.$(s, el).value.trim();
      const loja = Object.assign(DB.get('config', 'loja') || { id: 'loja' }, {
        nome: v('#cfNome'), fantasia: v('#cfFant'), cnpj: U.digitos(v('#cfCnpj')), ie: v('#cfIe'), telefone: v('#cfTel'),
        logradouro: v('#cfLog'), numero: v('#cfNum'), bairro: v('#cfBairro'), cidade: v('#cfCidade'), uf: v('#cfUf').toUpperCase() || 'ES',
        cep: v('#cfCep'), codMunicipio: U.digitos(v('#cfIbge')), regime: v('#cfRegime'), impostoPct: U.lerNum(v('#cfImp')),
        margemPadrao: U.lerNum(v('#cfMarg')), modeloDoc: v('#cfModelo'), mensagemRecibo: v('#cfMsg'),
        limiteMEI: U.lerNum(v('#cfLimite')) || DB.LOJA_PADRAO.limiteMEI,
      });
      await DB.salvarVarios([['config', loja], DB.hist('sistema', 'Dados da loja alterados')]);
      App.atualizarNomeLoja();
      U.toast('Dados da loja salvos', 'ok');
    };
    U.$('#cfSalvarDisp', el).onclick = () => {
      DB.salvarDispositivo({ nome: U.$('#cfDisp', el).value.trim() || 'Aparelho', serie: Math.max(1, Math.min(999, parseInt(U.$('#cfSerie', el).value, 10) || 1)) });
      U.toast('Salvo', 'ok');
    };
    U.$('#cfExportar', el).onclick = () => { U.baixar(DB.exportar(), `backup-sistema-vendas-${U.hojeISO()}.json`, 'application/json'); };
    U.$('#cfImportar', el).onclick = async () => {
      const arq = await U.escolherArquivo('.json,application/json');
      if (!arq) return;
      if (!await U.confirmar('Restaurar cópia', 'Os dados da cópia serão juntados aos dados atuais (registros iguais são substituídos). Continuar?', { ok: 'Restaurar' })) return;
      try { const n = await DB.importar(await U.lerArquivoTexto(arq)); U.toast(`${n} registros restaurados`, 'ok'); }
      catch (e) { U.toast('Erro: ' + e.message, 'erro', 6000); }
    };
    U.$('#cfExemplo', el).onclick = async () => {
      if (!await U.confirmar('Dados de exemplo', 'Vou criar alguns produtos, uma nota de entrada, vendas e despesas de exemplo para você testar. Eles se misturam com seus dados. Continuar?', { ok: 'Criar exemplo' })) return;
      await Exemplo.carregar();
      U.toast('Dados de exemplo criados!', 'ok');
      location.hash = '#/inicio';
    };
    U.$('#cfApagar', el).onclick = async () => {
      const r = await U.perguntar('⚠️ Apagar tudo', 'Isso apaga TODOS os dados deste aparelho. Para confirmar, digite APAGAR', { dica: Sync.usuario ? 'A sincronização está ligada: os dados da nuvem NÃO são apagados e voltarão na próxima sincronização.' : 'Baixe uma cópia de segurança antes, se quiser guardar.' });
      if (r === null) return;
      if (r.trim().toUpperCase() !== 'APAGAR') { U.toast('Nada foi apagado', 'alerta'); return; }
      await DB.apagarTudo();
      U.toast('Dados apagados', 'ok');
      if (Sync.usuario) Sync.sincronizar();
      location.hash = '#/inicio';
    };
    // Taxas: exemplo ao vivo e salvar
    const exemploTaxas = () => {
      const tab = {};
      Taxas.FAIXAS.forEach(k => { tab[k] = { pct: U.lerNum(U.$(`[data-taxa-pct="${k}"]`, el).value), fixo: U.lerNum(U.$(`[data-taxa-fixo="${k}"]`, el).value) }; });
      const partes = [['debito', 1], ['credito', 1], ['credito', 3], ['pix', 1]].map(([f, n]) => {
        const t = Taxas.calcular(f, n, 100, tab);
        return `${Taxas.NOMES[Taxas.faixa(f, n)]}${n > 1 ? ' em ' + n + 'x' : ''}: loja recebe <b>${U.dinheiro(100 - t)}</b>`;
      });
      U.$('#txExemplo', el).innerHTML = 'Numa venda de R$ 100,00 → ' + partes.join(' • ');
      return tab;
    };
    U.$$('[data-taxa-pct],[data-taxa-fixo]', el).forEach(i => i.addEventListener('input', exemploTaxas));
    exemploTaxas();
    U.$('#cfSalvarTaxas', el).onclick = async () => {
      const tab = exemploTaxas();
      if (Object.values(tab).some(t => t.pct < 0 || t.pct > 50 || t.fixo < 0)) { U.toast('Confira os valores: taxa entre 0% e 50%', 'erro'); return; }
      const rec = Object.assign(DB.get('config', 'taxas') || { id: 'taxas' }, tab);
      await DB.salvarVarios([['config', rec], DB.hist('sistema', 'Taxas das formas de pagamento alteradas')]);
      U.toast('Taxas salvas. Valem para as próximas vendas.', 'ok', 4500);
    };
    Telas.config.renderSync(U.$('#cartaoSync', el));
    Telas.config.renderIntegracao(U.$('#cartaoIntegracao', el));
  },

  /* ---------- Busca automática da nota do fornecedor pela chave ---------- */
  renderIntegracao(box) {
    const ig = DB.integracao();
    const noApp = U.nativo();
    box.innerHTML = `
      <h2>🔎 Buscar a nota do fornecedor pela chave (grátis)</h2>
      <p>Com isso ligado, ao <b>ler o código de barras do DANFE</b> o sistema busca a nota completa (com os produtos)
        no <b>Consulta DANFE</b> — gratuito e sem cadastro — e já abre a conferência, sem precisar do arquivo XML.</p>
      <div class="aviso info pequeno">Encontra <b>notas de fornecedor (NF-e) emitidas neste mês</b> (até o dia 14, também as do mês anterior).
        O XML que ele monta serve para dar entrada no estoque, mas não substitui o XML original do fornecedor para a contabilidade.</div>
      <label class="check mb"><input type="checkbox" id="igLigado" ${ig.modo ? 'checked' : ''}> Ligar a busca automática</label>
      <div class="aviso ${noApp ? 'ok' : 'alerta'} pequeno">${noApp
        ? '📱 Você está no <b>aplicativo do celular</b>: aqui a busca funciona direto, sem ponte.'
        : '💻 No <b>computador</b> (navegador), a busca precisa da "ponte" grátis da Cloudflare (GUIA.md, seção 11). No aplicativo do celular ela não é necessária.'}</div>
      <div class="grade grade-2">
        <label class="campo"><span>Endereço da ponte ${noApp ? '(opcional)' : ''}</span><input id="igUrl" placeholder="https://notas.seu-nome.workers.dev" value="${U.esc(ig.ponteUrl)}"></label>
        <label class="campo"><span>Senha da ponte</span><input id="igSenha" type="password" autocomplete="off" value="${U.esc(ig.ponteSenha)}"></label>
      </div>
      <div class="linha">
        <button class="btn btn-verde" id="igSalvar">💾 Salvar</button>
        <button class="btn btn-contorno" id="igTestar">🧪 Testar com uma chave</button>
      </div>`;
    const salvar = async () => {
      const rec = Object.assign(DB.get('config', 'integracao') || { id: 'integracao' }, {
        modo: U.$('#igLigado', box).checked ? 'consultadanfe' : '',
        ponteUrl: U.$('#igUrl', box).value.trim().replace(/\/+$/, ''), ponteSenha: U.$('#igSenha', box).value,
      });
      if (rec.ponteUrl && !/^https:\/\//.test(rec.ponteUrl)) { U.toast('O endereço da ponte deve começar com https://', 'erro'); return false; }
      await DB.salvarVarios([['config', rec], DB.hist('sistema', 'Busca automática de notas: ' + (rec.modo ? 'ligada' : 'desligada'))]);
      return true;
    };
    U.$('#igSalvar', box).onclick = async () => { if (await salvar()) U.toast('Salvo', 'ok'); };
    U.$('#igTestar', box).onclick = async () => {
      if (!await salvar()) return;
      if (!DB.integracao().modo) { U.toast('Marque "Ligar a busca automática" primeiro', 'alerta'); return; }
      const r = await U.perguntar('Testar busca', 'Chave de acesso de uma nota recebida pela loja (44 números)', { modoTeclado: 'numeric', dica: 'Use uma nota de fornecedor emitida neste mês.' });
      if (r === null) return;
      U.toast('Buscando…', '', 2000);
      try {
        const nota = NFe.lerXML(await Compras.buscarXMLPelaChave(U.digitos(r)));
        U.modal({ titulo: '✅ Funcionou!', html: `<p class="grande">Nota nº <b>${U.esc(nota.numero)}</b> de <b>${U.esc(nota.fornecedor.nome)}</b>, com <b>${nota.itens.length}</b> produtos.</p>`, botoes: [{ texto: 'OK', classe: 'btn-verde' }] });
      } catch (e) { U.modal({ titulo: '❌ Não deu certo', html: `<p class="grande">${U.esc(e.message)}</p>`, botoes: [{ texto: 'OK', classe: 'btn-azul' }] }); }
    };
  },

  renderSync(box) {
    const conf = Sync.lerConfig();
    const redesenhar = () => Telas.config.renderSync(box);
    if (!conf) {
      box.innerHTML = `<h2>🔄 Sincronizar PC e celular</h2>
        <p>Hoje os dados ficam <b>só neste aparelho</b>. Para o PC e o celular verem os mesmos dados, ligue a sincronização
        com o <b>Firebase</b> (serviço gratuito do Google). Siga o passo a passo do arquivo <b>GUIA.md</b> e cole aqui
        a configuração (o trecho <code>const firebaseConfig = {...}</code>).</p>
        <label class="campo"><span>Configuração do Firebase</span><textarea id="sCfg" placeholder='const firebaseConfig = {\n  apiKey: "...",\n  authDomain: "...",\n  projectId: "...",\n  ...\n};'></textarea></label>
        <button class="btn btn-azul" id="sSalvarCfg">Ligar sincronização</button>`;
      U.$('#sSalvarCfg', box).onclick = async () => {
        try {
          const cfg = Sync.interpretarConfig(U.$('#sCfg', box).value);
          Sync.salvarConfig(cfg);
          await Sync.iniciar();
          U.toast('Configuração salva. Agora entre com e-mail e senha.', 'ok', 5000);
          redesenhar();
        } catch (e) { U.toast(e.message, 'erro', 6000); }
      };
      return;
    }
    if (!Sync.usuario) {
      box.innerHTML = `<h2>🔄 Sincronização</h2>
        <p>Projeto: <b>${U.esc(conf.config.projectId)}</b> ${Sync.estado === 'erro' ? `<span class="etiqueta vermelha">${U.esc(Sync.mensagemErro)}</span>` : ''}</p>
        <p class="suave">No <b>primeiro aparelho</b>, toque em "Criar conta". Nos outros, use o <b>mesmo e-mail e senha</b> e toque em "Entrar".</p>
        <div class="grade grade-2">
          <label class="campo"><span>E-mail</span><input id="sEmail" type="email" autocomplete="username"></label>
          <label class="campo"><span>Senha (mínimo 6 letras/números)</span><input id="sSenha" type="password" autocomplete="current-password"></label>
        </div>
        <div class="linha">
          <button class="btn btn-verde" id="sEntrar">Entrar</button>
          <button class="btn btn-azul" id="sCriar">Criar conta</button>
          <button class="btn btn-contorno btn-pequeno" id="sEsqueci">Esqueci a senha</button>
          <button class="btn btn-contorno btn-pequeno" id="sRemover">Desligar sincronização</button>
        </div>`;
      const acao = async fn => {
        const email = U.$('#sEmail', box).value.trim(), senha = U.$('#sSenha', box).value;
        try {
          if (!Sync.auth) await Sync.iniciar();
          await fn(email, senha);
          U.toast('Conectado! Sincronizando…', 'ok');
          setTimeout(redesenhar, 800);
        } catch (e) { U.toast(Sync.traduzirErro(e), 'erro', 6000); }
      };
      U.$('#sEntrar', box).onclick = () => acao(Sync.entrar);
      U.$('#sCriar', box).onclick = () => acao(Sync.criarConta);
      U.$('#sEsqueci', box).onclick = async () => {
        const email = U.$('#sEmail', box).value.trim();
        if (!email) { U.toast('Digite o e-mail primeiro', 'alerta'); return; }
        try { await Sync.esqueciSenha(email); U.toast('Enviamos um e-mail para trocar a senha.', 'ok', 6000); } catch (e) { U.toast(Sync.traduzirErro(e), 'erro'); }
      };
      U.$('#sRemover', box).onclick = async () => { await Sync.desligar(); redesenhar(); };
      return;
    }
    box.innerHTML = `<h2>🔄 Sincronização ligada</h2>
      <p>Conectado como <b>${U.esc(Sync.usuario.email)}</b> no projeto <b>${U.esc(conf.config.projectId)}</b>.</p>
      <p>Situação: <b>${U.esc(document.getElementById('syncStatus').textContent)}</b>${Sync.ultimaSync ? ' • última vez às ' + Sync.ultimaSync.toLocaleTimeString('pt-BR') : ''}
        ${Sync.mensagemErro ? `<br><span class="vermelho">${U.esc(Sync.mensagemErro)}</span>` : ''}</p>
      <div class="linha">
        <button class="btn btn-azul" id="sAgora">🔄 Sincronizar agora</button>
        <button class="btn btn-contorno" id="sSair">Sair desta conta</button>
        <button class="btn btn-contorno" id="sDesligar">Desligar sincronização</button>
      </div>`;
    U.$('#sAgora', box).onclick = async () => { await Sync.sincronizar(); redesenhar(); U.toast(Sync.estado === 'ok' ? 'Tudo sincronizado' : Sync.mensagemErro || 'Verifique a internet', Sync.estado === 'ok' ? 'ok' : 'erro'); };
    U.$('#sSair', box).onclick = async () => { await Sync.sair(); redesenhar(); };
    U.$('#sDesligar', box).onclick = async () => {
      if (!await U.confirmar('Desligar sincronização', 'Os dados continuam neste aparelho, mas param de ir para a nuvem. Continuar?', { ok: 'Desligar' })) return;
      await Sync.desligar(); redesenhar();
    };
  }
};

/* ==========================================================
   DADOS DE EXEMPLO (para testar o sistema)
   ========================================================== */
const Exemplo = {};
Exemplo.ean = function (n) { // EAN-13 de uso interno (começa com 2)
  const base = ('20000' + String(n).padStart(7, '0')).slice(0, 12);
  let s = 0; base.split('').reverse().forEach((d, i) => { s += Number(d) * (i % 2 === 0 ? 3 : 1); });
  return base + ((10 - s % 10) % 10);
};
Exemplo.carregar = async function () {
  const itens = [
    ['Arroz Tipo 1 5kg', 'UN', 21.90, 29.90, 30, 5], ['Feijão Preto 1kg', 'UN', 6.20, 8.99, 40, 8], ['Óleo de Soja 900ml', 'UN', 5.40, 7.49, 36, 6],
    ['Açúcar Cristal 1kg', 'UN', 3.80, 5.29, 30, 6], ['Café Torrado 500g', 'UN', 14.50, 19.90, 24, 4], ['Leite Integral 1L', 'UN', 4.10, 5.79, 48, 12],
    ['Refrigerante Cola 2L', 'UN', 6.90, 9.99, 24, 6], ['Sabão em Pó 1kg', 'UN', 9.80, 13.90, 18, 3], ['Queijo Mussarela', 'KG', 32.00, 44.90, 6, 1],
    ['Macarrão Espaguete 500g', 'UN', 3.20, 4.79, 40, 8],
  ];
  const notaId = U.uuid(), agora = new Date();
  const dataNota = new Date(+agora - 32 * 86400000).toISOString();
  const lista = [], prods = [];
  const notaItens = itens.map((x, i) => {
    const p = { id: U.uuid(), nome: x[0], ean: x[1] === 'KG' ? '' : Exemplo.ean(i + 1), codigo: '', unidade: x[1], precoVenda: x[3], custo: x[2], estoqueMin: x[5], ncm: '', categoria: 'Mercearia', fornecedores: [{ cnpj: '11222333000181', nome: 'Distribuidora Exemplo Ltda', cProd: 'EX' + (i + 1), fator: 1, unidade: x[1] }], criadoPorNota: notaId };
    prods.push(p);
    lista.push(['produtos', p]);
    lista.push(['movimentos', { id: U.uuid(), data: dataNota, produtoId: p.id, qtd: x[4], tipo: 'entrada', custoUnit: x[2], ref: { tipo: 'nota', id: notaId, item: i + 1 }, obs: 'Nota 1234 - Distribuidora Exemplo Ltda' }]);
    return { idx: i + 1, cProd: 'EX' + (i + 1), cEAN: p.ean, xProd: x[0].toUpperCase(), ncm: '', uCom: x[1], qCom: x[4], vUnCom: x[2], vProd: U.arred(x[2] * x[4], 2), custoTotal: U.arred(x[2] * x[4], 2), fator: 1, status: 'ativo', produtoId: p.id, produtoNome: p.nome, qtdEstoque: x[4], custoUnitEstoque: x[2], unidadeEstoque: x[1], precoVenda: x[3], produtoCriado: true };
  });
  lista.push(['notas', { id: notaId, chave: '', numero: '1234', serie: '1', dataEmissao: dataNota, fornecedor: { cnpj: '11222333000181', nome: 'Distribuidora Exemplo Ltda' }, origem: 'manual', dataEntrada: dataNota, status: 'lancada', itens: notaItens }]);
  lista.push(DB.hist('entrada', 'Dados de exemplo: entrada da nota 1234 de Distribuidora Exemplo Ltda', { tipo: 'nota', id: notaId }));
  // vendas nos últimos 30 dias
  const formas = ['dinheiro', 'pix', 'pix', 'debito', 'credito'];
  const serie = Number(DB.dispositivo.serie) || 1;
  let numero = DB.proximoNumeroVenda();
  const estoque = {}; prods.forEach((p, i) => { estoque[p.id] = itens[i][4]; });
  for (let d = 29; d >= 0; d--) {
    const nVendas = 1 + Math.floor(Math.random() * 3);
    for (let k = 0; k < nVendas; k++) {
      const data = new Date(+agora - d * 86400000); data.setHours(8 + Math.floor(Math.random() * 10), Math.floor(Math.random() * 60));
      if (data > agora) continue;
      const vItens = [];
      const nIt = 1 + Math.floor(Math.random() * 3);
      for (let j = 0; j < nIt; j++) {
        const i = Math.floor(Math.random() * prods.length), p = prods[i];
        const qtd = p.unidade === 'KG' ? U.arred(0.2 + Math.random() * 0.6, 3) : 1 + Math.floor(Math.random() * 2);
        if (estoque[p.id] < qtd || vItens.some(x => x.produtoId === p.id)) continue;
        estoque[p.id] -= qtd;
        vItens.push({ produtoId: p.id, nome: p.nome, unidade: p.unidade, qtd, preco: p.precoVenda, desconto: 0, total: U.arred(qtd * p.precoVenda, 2), custoUnit: itens[i][2] });
      }
      if (!vItens.length) continue;
      const total = U.arred(vItens.reduce((s, x) => s + x.total, 0), 2);
      const v = { id: U.uuid(), numero: numero++, serie, data: data.toISOString(), itens: vItens, subtotal: total, descontoGeral: 0, total, pagamentos: [{ forma: formas[Math.floor(Math.random() * formas.length)], valor: total }], troco: 0, recebido: null, cliente: { nome: '', doc: '' }, status: 'concluida', dispositivo: DB.dispositivo.nome };
      lista.push(['vendas', v]);
      vItens.forEach(it => lista.push(['movimentos', { id: U.uuid(), data: v.data, produtoId: it.produtoId, qtd: -it.qtd, tipo: 'venda', custoUnit: null, ref: { tipo: 'venda', id: v.id }, obs: `Venda ${serie}-${v.numero}` }]));
    }
  }
  const mesAtual = U.hojeISO().slice(0, 8);
  lista.push(['despesas', { id: U.uuid(), data: mesAtual + '05', categoria: 'Aluguel', descricao: 'Aluguel da loja (exemplo)', valor: 800 }]);
  lista.push(['despesas', { id: U.uuid(), data: mesAtual + '10', categoria: 'Energia', descricao: 'Conta de luz (exemplo)', valor: 180 }]);
  lista.push(DB.hist('sistema', 'Dados de exemplo carregados'));
  await DB.salvarVarios(lista);
};
