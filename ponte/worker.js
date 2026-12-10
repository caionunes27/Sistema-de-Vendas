/* ==========================================================
   PONTE para buscar a nota do fornecedor pela chave de acesso
   (Cloudflare Worker — plano gratuito)
   ----------------------------------------------------------
   Só é necessária no COMPUTADOR. No aplicativo Android o sistema
   fala direto com o Consulta DANFE.

   Por que existe: o Consulta DANFE (API pública e gratuita) não aceita
   chamadas vindas do navegador de outros sites ("CORS"). A ponte
   recebe a chave da nota, pergunta ao Consulta DANFE e devolve o XML.
   Limites do serviço grátis: NF-e (modelo 55) do mês atual; até o
   dia 14, também as do mês anterior.

   Configure no painel da Cloudflare (Settings → Variables and Secrets),
   como "Secret":
     SENHA → uma senha inventada por você (a mesma que vai no sistema)

   Uso: GET https://SEU-WORKER.workers.dev/nfe/{chave de 44 números}
        com o cabeçalho  X-Senha: {SENHA}
   ========================================================== */

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'X-Senha',
  'Access-Control-Expose-Headers': 'X-Error-Code, Retry-After, X-Fonte',
  'Access-Control-Max-Age': '86400',
};

function resposta(corpo, status, extras) {
  const h = Object.assign({ 'Content-Type': 'text/plain; charset=utf-8' }, CORS);
  for (const [k, v] of Object.entries(extras || {})) if (v) h[k] = v;
  return new Response(corpo, { status, headers: h });
}

/** Converte base64 em texto, respeitando a codificação declarada no XML */
function base64ParaTexto(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const inicio = bin.slice(0, 120);
  if (/encoding=["'](ISO-8859-1|latin1|windows-1252)["']/i.test(inicio)) return bin; // 1 byte = 1 caractere
  return new TextDecoder('utf-8').decode(bytes);
}

async function viaConsultaDanfe(chave) {
  let r;
  try {
    r = await fetch('https://consultadanfe.com/api/v1/consulta', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ chave }),
    });
  } catch (e) {
    return resposta('Não consegui falar com o Consulta DANFE: ' + e.message, 502, { 'X-Error-Code': 'servico_indisponivel' });
  }
  const codigo = r.headers.get('X-Error-Code') || '';
  const texto = await r.text();
  let j = null;
  try { j = JSON.parse(texto); } catch (e) { /* não é JSON */ }
  if (r.status !== 200) {
    const msg = (j && (j.message || j.error)) || texto || ('Erro ' + r.status);
    return resposta(msg, r.status, {
      'X-Error-Code': codigo || (j && j.error) || (r.status === 404 ? 'nao_encontrada' : r.status === 202 ? 'pendente' : ''),
      'Retry-After': r.headers.get('Retry-After') || '',
    });
  }
  if (!j || !j.xml_base64) return resposta((j && j.message) || 'A resposta veio sem o XML da nota.', 502, { 'X-Error-Code': 'sem_xml' });
  return resposta(base64ParaTexto(j.xml_base64), 200, { 'Content-Type': 'application/xml; charset=utf-8', 'X-Fonte': 'consultadanfe' });
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    if (request.method !== 'GET') return resposta('Use GET', 405);

    const url = new URL(request.url);
    if (url.pathname === '/' || url.pathname === '') return resposta('Ponte do Sistema de Vendas funcionando.', 200);

    const m = url.pathname.match(/^\/nfe\/(\d{44})$/);
    if (!m) return resposta('Endereço inválido. Use /nfe/{chave de 44 números}', 404);

    if (!env.SENHA) return resposta('Ponte sem configuração: crie o secret SENHA.', 500, { 'X-Error-Code': 'sem_configuracao' });
    if (request.headers.get('X-Senha') !== env.SENHA) return resposta('Senha incorreta', 401, { 'X-Error-Code': 'senha_incorreta' });

    return viaConsultaDanfe(m[1]);
  },
};
