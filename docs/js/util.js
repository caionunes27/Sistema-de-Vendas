/* ==========================================================
   util.js — funções de apoio usadas no sistema inteiro
   (formatar dinheiro e datas, janelas, avisos, downloads...)
   ========================================================== */
'use strict';

const U = {};

/* ---------- Identificadores e datas ---------- */
U.uuid = function () {
  if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    const r = Math.random() * 16 | 0;
    return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16);
  });
};
U.agora = () => new Date().toISOString();
U.pad = (n, t = 2) => String(n).padStart(t, '0');

/** 'AAAA-MM-DD' no fuso do aparelho */
U.diaChave = function (d) {
  d = d instanceof Date ? d : new Date(d);
  return d.getFullYear() + '-' + U.pad(d.getMonth() + 1) + '-' + U.pad(d.getDate());
};
U.hojeISO = () => U.diaChave(new Date());
/** Converte 'AAAA-MM-DD' em Date (meia-noite local) */
U.dataDeDia = function (s) { const [a, m, d] = s.split('-').map(Number); return new Date(a, m - 1, d); };
U.data = function (iso) { if (!iso) return ''; const d = new Date(iso); return U.pad(d.getDate()) + '/' + U.pad(d.getMonth() + 1) + '/' + d.getFullYear(); };
U.hora = function (iso) { if (!iso) return ''; const d = new Date(iso); return U.pad(d.getHours()) + ':' + U.pad(d.getMinutes()); };
U.dataHora = iso => iso ? U.data(iso) + ' ' + U.hora(iso) : '';
U.MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

/** Data/hora no formato exigido pela NF-e: 2026-12-08T17:38:00-03:00 */
U.dataHoraFuso = function (iso) {
  const d = iso ? new Date(iso) : new Date();
  const off = -d.getTimezoneOffset();
  const sinal = off >= 0 ? '+' : '-';
  const h = U.pad(Math.floor(Math.abs(off) / 60)), m = U.pad(Math.abs(off) % 60);
  return d.getFullYear() + '-' + U.pad(d.getMonth() + 1) + '-' + U.pad(d.getDate()) + 'T' +
    U.pad(d.getHours()) + ':' + U.pad(d.getMinutes()) + ':' + U.pad(d.getSeconds()) + sinal + h + ':' + m;
};

/* ---------- Números e dinheiro ---------- */
U.arred = (v, casas = 2) => { const f = Math.pow(10, casas); return Math.round((Number(v) || 0) * f + Number.EPSILON) / f; };
U.dinheiro = v => (Number(v) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
U.num = (v, casas = 2) => (Number(v) || 0).toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas });
U.qtd = v => (Number(v) || 0).toLocaleString('pt-BR', { maximumFractionDigits: 3 });
U.pct = v => (isFinite(v) ? (v * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + '%' : '—');

/** Lê um número digitado no jeito brasileiro ("1.234,56") ou americano ("1234.56") */
U.lerNum = function (s) {
  if (typeof s === 'number') return s;
  s = String(s || '').trim().replace(/[R$\s]/g, '');
  if (!s) return 0;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  const n = parseFloat(s);
  return isFinite(n) ? n : 0;
};
/** Formata para um campo de texto editável: 12.5 -> "12,50" */
U.paraCampo = (v, casas = 2) => (v === null || v === undefined || v === '') ? '' : U.arred(v, casas).toFixed(casas).replace('.', ',');

/* ---------- Texto ---------- */
U.esc = s => String(s === null || s === undefined ? '' : s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
U.digitos = s => String(s || '').replace(/\D/g, '');
/** Tira acentos e deixa minúsculo — usado nas buscas */
U.normalizar = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
U.fmtCNPJ = s => { s = U.digitos(s); return s.length === 14 ? s.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5') : s; };
U.fmtCPF = s => { s = U.digitos(s); return s.length === 11 ? s.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4') : s; };
U.fmtDoc = s => { const d = U.digitos(s); return d.length === 14 ? U.fmtCNPJ(d) : d.length === 11 ? U.fmtCPF(d) : (s || ''); };
U.fmtChave = s => U.digitos(s).replace(/(\d{4})(?=\d)/g, '$1 ');

/** Confere se um código de barras de produto (EAN-8/12/13/14) é válido */
U.gtinValido = function (s) {
  s = U.digitos(s);
  if (![8, 12, 13, 14].includes(s.length) || /^0+$/.test(s)) return false;
  const dig = s.split('').map(Number);
  const dv = dig.pop();
  let soma = 0;
  dig.reverse().forEach((d, i) => { soma += d * (i % 2 === 0 ? 3 : 1); });
  return ((10 - (soma % 10)) % 10) === dv;
};

/* ---------- Seletores rápidos ---------- */
U.$ = (sel, raiz = document) => raiz.querySelector(sel);
U.$$ = (sel, raiz = document) => Array.from(raiz.querySelectorAll(sel));

U.debounce = function (fn, ms) {
  let t;
  return function (...args) { clearTimeout(t); t = setTimeout(() => fn.apply(this, args), ms); };
};

/* ---------- Avisos rápidos ---------- */
U.toast = function (msg, tipo = '', ms = 3200) {
  const div = document.createElement('div');
  div.className = 'toast ' + tipo;
  div.textContent = msg;
  document.getElementById('toasts').appendChild(div);
  setTimeout(() => div.remove(), ms);
};

/* ---------- Janelas (modais) ---------- */
/**
 * Abre uma janela.
 * opcoes: { titulo, html, larga, botoes: [{texto, classe, acao(fechar), fecha}], aoAbrir(el), aoFechar() }
 */
U.modal = function (op) {
  const fundo = document.createElement('div');
  fundo.className = 'modal-fundo';
  fundo.innerHTML = `
    <div class="modal ${op.larga ? 'larga' : ''}" role="dialog" aria-modal="true">
      <div class="modal-cabeca"><h2>${op.titulo || ''}</h2>
        <button class="modal-fechar" aria-label="Fechar">✕</button></div>
      <div class="modal-corpo">${op.html || ''}</div>
      ${op.botoes && op.botoes.length ? '<div class="modal-botoes"></div>' : ''}
    </div>`;
  const el = fundo.querySelector('.modal');
  let fechado = false;
  const fechar = (resultado) => {
    if (fechado) return;
    fechado = true;
    fundo.remove();
    document.removeEventListener('keydown', tecla);
    if (op.aoFechar) op.aoFechar(resultado);
  };
  const tecla = e => { if (e.key === 'Escape' && U.$$('.modal-fundo').pop() === fundo) fechar(); };
  document.addEventListener('keydown', tecla);
  fundo.addEventListener('mousedown', e => { if (e.target === fundo && op.fecharFora !== false) fechar(); });
  el.querySelector('.modal-fechar').onclick = () => fechar();
  if (op.botoes) {
    const area = el.querySelector('.modal-botoes');
    op.botoes.forEach(b => {
      const bt = document.createElement('button');
      bt.className = 'btn ' + (b.classe || '');
      bt.innerHTML = b.texto;
      bt.onclick = async () => {
        if (b.acao) { const r = await b.acao(fechar, el); if (r === false) return; }
        if (b.fecha !== false) fechar(b.valor);
      };
      area.appendChild(bt);
    });
  }
  document.body.appendChild(fundo);
  if (op.aoAbrir) op.aoAbrir(el, fechar);
  const foco = el.querySelector('[autofocus]');
  if (foco) setTimeout(() => foco.focus(), 60);
  return { el, fechar };
};

/** Pergunta "sim ou não". Devolve uma Promise com true/false. */
U.confirmar = function (titulo, mensagemHtml, { ok = 'Sim', cancelar = 'Não', perigo = false } = {}) {
  return new Promise(res => {
    let resp = false;
    U.modal({
      titulo, html: `<div class="grande">${mensagemHtml}</div>`,
      botoes: [
        { texto: cancelar, classe: 'btn-contorno', acao: () => { resp = false; } },
        { texto: ok, classe: perigo ? 'btn-vermelho' : 'btn-verde', acao: () => { resp = true; } }
      ],
      aoFechar: () => res(resp)
    });
  });
};

/** Pede um valor (texto ou número). Devolve Promise com o texto ou null. */
U.perguntar = function (titulo, rotulo, { valor = '', tipo = 'text', modoTeclado = '', dica = '' } = {}) {
  return new Promise(res => {
    let resp = null;
    U.modal({
      titulo,
      html: `<label class="campo"><span>${rotulo}</span>
        <input id="perguntaValor" type="${tipo}" ${modoTeclado ? `inputmode="${modoTeclado}"` : ''} value="${U.esc(valor)}" autofocus>
        ${dica ? `<small>${dica}</small>` : ''}</label>`,
      botoes: [
        { texto: 'Cancelar', classe: 'btn-contorno' },
        { texto: 'OK', classe: 'btn-verde', acao: (f, el) => { resp = el.querySelector('#perguntaValor').value; } }
      ],
      aoAbrir: (el, fechar) => {
        const inp = el.querySelector('#perguntaValor');
        inp.addEventListener('keydown', e => { if (e.key === 'Enter') { resp = inp.value; fechar(); } });
        setTimeout(() => inp.select(), 80);
      },
      aoFechar: () => res(resp)
    });
  });
};

/* ---------- Aplicativo Android (APK) ----------
   Dentro do APK o sistema roda num "WebView" do Android, que não baixa arquivos
   nem abre a janela de compartilhar sozinho. Nesse caso o arquivo é gravado na
   memória do app e o Android abre a lista "Compartilhar / Abrir com". */
U.nativo = () => !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
U.nativoChamar = (plugin, metodo, opcoes) => window.Capacitor.nativePromise(plugin, metodo, opcoes || {});
U.blobParaBase64 = blob => new Promise((res, rej) => {
  const r = new FileReader();
  r.onload = () => res(String(r.result).split(',')[1] || '');
  r.onerror = () => rej(r.error);
  r.readAsDataURL(blob);
});
/** Converte base64 em texto respeitando a codificação declarada no XML */
U.base64ParaTexto = function (b64) {
  const bin = atob(b64);
  if (/encoding=["'](ISO-8859-1|latin1|windows-1252)["']/i.test(bin.slice(0, 120))) return bin;
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder('utf-8').decode(bytes);
};
U.compartilharNativo = async function (blob, nome, titulo) {
  try {
    const b64 = await U.blobParaBase64(blob);
    const r = await U.nativoChamar('Filesystem', 'writeFile', { path: nome, data: b64, directory: 'CACHE' });
    await U.nativoChamar('Share', 'share', { title: titulo || nome, files: [r.uri], dialogTitle: titulo || 'Abrir ou enviar o arquivo' });
  } catch (e) {
    if (/cancel/i.test(String(e && (e.message || e)))) return; // a pessoa fechou a janela
    console.error(e);
    U.toast('Não consegui abrir o arquivo: ' + (e && e.message || e), 'erro', 6000);
  }
};
/** Abre um site fora do sistema (no aplicativo, abre o navegador do celular) */
U.abrirLink = function (url) {
  if (U.nativo()) location.href = url; // o aplicativo entrega o endereço ao navegador do Android
  else window.open(url, '_blank');
};

/* ---------- Arquivos ---------- */
U.baixar = function (conteudo, nome, tipo = 'application/octet-stream') {
  const blob = conteudo instanceof Blob ? conteudo : new Blob([conteudo], { type: tipo });
  if (U.nativo()) { U.compartilharNativo(blob, nome, 'Salvar ou enviar: ' + nome); return; }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = nome;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
};

/** No celular abre a janela de "Compartilhar" (WhatsApp, e-mail...). No PC, baixa o arquivo. */
U.compartilhar = async function (blob, nome, titulo) {
  if (U.nativo()) return U.compartilharNativo(blob, nome, titulo);
  try {
    const arq = new File([blob], nome, { type: blob.type });
    if (navigator.canShare && navigator.canShare({ files: [arq] })) {
      await navigator.share({ files: [arq], title: titulo || nome });
      return;
    }
  } catch (e) {
    if (e && e.name === 'AbortError') return;
  }
  U.baixar(blob, nome);
  U.toast('Arquivo baixado: ' + nome, 'ok');
};

/** Abre o PDF numa nova aba (para imprimir) ou baixa, se o navegador bloquear. */
U.abrirPDF = function (blob, nome) {
  if (U.nativo()) { U.compartilharNativo(blob, nome, 'Abrir ou imprimir: ' + nome); return; }
  const url = URL.createObjectURL(blob);
  const w = window.open(url, '_blank');
  if (!w) U.baixar(blob, nome);
  setTimeout(() => URL.revokeObjectURL(url), 60000);
};

U.lerArquivoTexto = function (arquivo) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => {
      let txt = r.result;
      // Algumas notas antigas vêm em ISO-8859-1: se aparecer caractere estranho, relê nessa codificação
      if (/�/.test(txt) && /encoding=["']ISO-8859-1["']/i.test(txt)) {
        const r2 = new FileReader();
        r2.onload = () => res(r2.result);
        r2.onerror = rej;
        r2.readAsText(arquivo, 'ISO-8859-1');
      } else res(txt);
    };
    r.onerror = rej;
    r.readAsText(arquivo, 'UTF-8');
  });
};

/** Abre a janela de escolher arquivo e devolve o(s) arquivo(s) escolhido(s) */
U.escolherArquivo = function (aceita, multiplos = false) {
  return new Promise(res => {
    const inp = document.createElement('input');
    inp.type = 'file'; inp.accept = aceita; inp.multiple = multiplos;
    inp.style.display = 'none';
    inp.onchange = () => { res(multiplos ? Array.from(inp.files) : inp.files[0]); inp.remove(); };
    document.body.appendChild(inp);
    inp.click();
  });
};

/* ---------- Som e vibração ao ler código ---------- */
U.bip = function () {
  try {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return;
    U._audio = U._audio || new C();
    const o = U._audio.createOscillator(), g = U._audio.createGain();
    o.frequency.value = 1400; o.type = 'square';
    g.gain.value = 0.08;
    o.connect(g); g.connect(U._audio.destination);
    o.start(); o.stop(U._audio.currentTime + 0.09);
  } catch (e) { /* sem som, tudo bem */ }
  if (navigator.vibrate) navigator.vibrate(60);
};

/* ---------- Períodos para relatórios ---------- */
U.periodo = function (tipo, de, ate) {
  const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
  const dia = 86400000;
  let ini, fim;
  switch (tipo) {
    case 'hoje': ini = hoje; fim = new Date(+hoje + dia); break;
    case 'ontem': ini = new Date(+hoje - dia); fim = hoje; break;
    case '7dias': ini = new Date(+hoje - 6 * dia); fim = new Date(+hoje + dia); break;
    case 'mes': ini = new Date(hoje.getFullYear(), hoje.getMonth(), 1); fim = new Date(hoje.getFullYear(), hoje.getMonth() + 1, 1); break;
    case 'mesPassado': ini = new Date(hoje.getFullYear(), hoje.getMonth() - 1, 1); fim = new Date(hoje.getFullYear(), hoje.getMonth(), 1); break;
    case 'ano': ini = new Date(hoje.getFullYear(), 0, 1); fim = new Date(hoje.getFullYear() + 1, 0, 1); break;
    case 'tudo': ini = new Date(2000, 0, 1); fim = new Date(+hoje + dia); break;
    default: // personalizado
      ini = de ? U.dataDeDia(de) : hoje;
      fim = ate ? new Date(+U.dataDeDia(ate) + dia) : new Date(+hoje + dia);
  }
  return { ini, fim };
};
U.noPeriodo = (iso, p) => { const t = new Date(iso); return t >= p.ini && t < p.fim; };

/* ---------- CSV (abre no Excel em português) ---------- */
U.csv = function (linhas) {
  const cel = v => {
    if (typeof v === 'number') return String(U.arred(v, 4)).replace('.', ',');
    v = String(v === null || v === undefined ? '' : v);
    return /[;"\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
  };
  return '﻿' + linhas.map(l => l.map(cel).join(';')).join('\r\n');
};

U.ehCelular = () => /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);

/* Registro das telas do sistema (cada arquivo tela-*.js adiciona as suas) */
const Telas = {};
