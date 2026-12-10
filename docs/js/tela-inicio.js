/* ==========================================================
   tela-inicio.js — tela inicial e menu "Mais"
   ========================================================== */
'use strict';

Telas.inicio = {
  titulo: 'Início',
  autoAtualizar: true,
  render(el) {
    const loja = DB.loja();
    const h = new Date().getHours();
    const saudacao = h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
    const hoje = Rel.calcular(U.periodo('hoje'), { semAnterior: true });
    const baixos = Rel.estoqueBaixo();
    const temProdutos = DB.lista('produtos').length > 0;
    const d = new Date();

    el.innerHTML = `
      <div class="linha entre mb">
        <div>
          <h2 style="margin:0">${saudacao}${loja.fantasia || loja.nome ? ', ' + U.esc(loja.fantasia || loja.nome) : ''}!</h2>
          <div class="suave">${d.getDate()} de ${U.MESES[d.getMonth()]} de ${d.getFullYear()}</div>
        </div>
      </div>

      <div class="atalhos">
        <a class="atalho vender" href="#/vender"><span>🛒</span>VENDER</a>
        <a class="atalho a1" href="#/compras/nova"><span>📥</span>Entrada de nota</a>
        <a class="atalho a2" href="#/estoque"><span>📦</span>Estoque</a>
        <a class="atalho a3" href="#/relatorios"><span>📊</span>Relatórios</a>
        <a class="atalho a4" href="#/vendas"><span>🧾</span>Vendas feitas</a>
        <a class="atalho a5" href="#/despesas"><span>💸</span>Despesas</a>
        <a class="atalho a6" href="#/mais"><span>☰</span>Mais opções</a>
      </div>

      ${!temProdutos ? `<div class="aviso info mt"><b>Primeiro passo:</b> cadastre os produtos da loja.
        O jeito mais rápido é fazer a <a href="#/compras/nova">entrada de uma nota do fornecedor</a> —
        os produtos da nota já entram cadastrados. Também dá para cadastrar um por um em <a href="#/estoque">Estoque</a>.</div>` : ''}

      <h2 class="mt">Hoje</h2>
      <div class="grade grade-3">
        <div class="indicador destaque"><div class="rotulo">💰 Vendido hoje</div><div class="valor">${U.dinheiro(hoje.faturamento)}</div>
          <div class="extra">${hoje.nVendas} venda${hoje.nVendas === 1 ? '' : 's'}</div></div>
        <div class="indicador"><div class="rotulo">📈 Lucro bruto hoje</div><div class="valor ${hoje.lucroBruto < 0 ? 'vermelho' : ''}">${U.dinheiro(hoje.lucroBruto)}</div>
          <div class="extra">margem ${U.pct(hoje.margemBruta)}</div></div>
        <div class="indicador"><div class="rotulo">🧾 Ticket médio</div><div class="valor">${U.dinheiro(hoje.ticketMedio)}</div>
          <div class="extra">valor médio por venda</div></div>
      </div>

      ${(() => { const lm = Rel.limiteMEI(); return lm && (lm.pct >= 0.8 || lm.projecao > lm.limite) ? `<div class="aviso ${lm.pct >= 1 ? 'perigo' : 'alerta'} mt">📏 <b>Limite do MEI:</b> a loja já vendeu ${U.dinheiro(lm.faturado)} em ${lm.ano} (${U.pct(lm.pct)} do limite de ${U.dinheiro(lm.limite)}). <a href="#/relatorios">Ver detalhes</a></div>` : ''; })()}
      ${baixos.length ? `
      <h2 class="mt">⚠️ Produtos acabando (${baixos.length})</h2>
      <ul class="lista lista-caixa">
        ${baixos.slice(0, 6).map(p => `<li onclick="location.hash='#/produto/${p.id}'">
          <div class="cresce"><div class="titulo">${U.esc(p.nome)}</div><div class="sub">mínimo: ${U.qtd(p.estoqueMin || 0)} ${U.esc(p.unidade || 'UN')}</div></div>
          <span class="etiqueta ${DB.estoque(p.id) <= 0 ? 'vermelha' : 'laranja'}">${U.qtd(DB.estoque(p.id))} ${U.esc(p.unidade || 'UN')}</span></li>`).join('')}
      </ul>
      ${baixos.length > 6 ? `<p><a href="#/estoque/baixo">Ver todos os ${baixos.length} produtos acabando →</a></p>` : ''}` : ''}
    `;
  }
};

Telas.mais = {
  titulo: 'Mais opções',
  render(el) {
    const item = (href, ic, t, sub) => `<li onclick="location.hash='${href}'"><span style="font-size:1.8rem">${ic}</span>
      <div class="cresce"><div class="titulo">${t}</div><div class="sub">${sub}</div></div><span>›</span></li>`;
    el.innerHTML = `<ul class="lista lista-caixa">
      ${item('#/vendas', '🧾', 'Vendas feitas', 'Ver, reimprimir ou cancelar vendas')}
      ${item('#/relatorios', '📊', 'Relatórios', 'Faturamento, lucro, produtos mais vendidos')}
      ${item('#/despesas', '💸', 'Despesas', 'Aluguel, luz, água, funcionários...')}
      ${item('#/historico', '🕘', 'Histórico', 'Tudo o que foi feito no sistema')}
      ${item('#/config', '⚙️', 'Configurações', 'Dados da loja, sincronização, cópia de segurança, tamanho da letra')}
    </ul>`;
  }
};
