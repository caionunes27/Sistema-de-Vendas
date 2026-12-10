/* ==========================================================
   scanner.js — leitura de código de barras pela câmera
   Usa a biblioteca html5-qrcode (pasta vendor).
   Também aceita leitor de código de barras USB: ele "digita"
   o código no campo de texto e aperta Enter.
   ========================================================== */
'use strict';

const Scanner = {};

/**
 * Abre a câmera.
 * op = { titulo, dica, continuo (fica lendo vários), aoLer(codigo) -> true para fechar }
 */
Scanner.abrir = function (op) {
  let leitor = null, ultimo = '', ultimoEm = 0, lanternaLigada = false;
  const idCaixa = 'leitor-' + Date.now();
  const janela = U.modal({
    titulo: op.titulo || '📷 Ler código de barras',
    html: `
      <div class="leitor-caixa" id="${idCaixa}"></div>
      <p class="leitor-dica">${op.dica || 'Aponte a câmera para o código de barras. Segure firme, com boa luz.'}</p>
      <div class="linha" style="justify-content:center">
        <button class="btn btn-contorno btn-pequeno oculto" id="btnLanterna">🔦 Lanterna</button>
        <button class="btn btn-contorno btn-pequeno oculto" id="btnTrocarCam">🔄 Trocar câmera</button>
      </div>
      <label class="campo mt"><span>Ou digite o código:</span>
        <div class="input-com-botao"><input id="codigoDigitado" inputmode="numeric" autocomplete="off" placeholder="Números do código">
        <button class="btn btn-verde" id="btnCodigoOk">OK</button></div></label>
      <div id="leitorErro"></div>`,
    aoFechar: () => parar(),
  });
  const el = janela.el;

  const entregar = codigo => {
    codigo = String(codigo || '').trim();
    if (!codigo) return;
    const agora = Date.now();
    if (codigo === ultimo && agora - ultimoEm < 2000) return; // evita ler o mesmo código 2x seguidas
    ultimo = codigo; ultimoEm = agora;
    U.bip();
    const r = op.aoLer(codigo);
    if (r === true || (!op.continuo && r !== false)) janela.fechar();
  };

  const inp = el.querySelector('#codigoDigitado');
  const enviarDigitado = () => { const v = inp.value; inp.value = ''; ultimo = ''; entregar(v); };
  el.querySelector('#btnCodigoOk').onclick = enviarDigitado;
  inp.addEventListener('keydown', e => { if (e.key === 'Enter') enviarDigitado(); });

  async function parar() {
    if (!leitor) return;
    try { if (leitor.isScanning) await leitor.stop(); leitor.clear(); } catch (e) { /* já parado */ }
    leitor = null;
  }

  let cameras = [], camIdx = 0;
  async function iniciar(idCamera) {
    if (typeof Html5Qrcode === 'undefined') { mostrarErro('A biblioteca da câmera não carregou.'); return; }
    if (!window.isSecureContext && location.protocol !== 'file:') {
      mostrarErro('A câmera só funciona quando o sistema é aberto por um endereço seguro (https). Digite o código abaixo.');
      return;
    }
    const F = Html5QrcodeSupportedFormats;
    leitor = new Html5Qrcode(idCaixa, {
      verbose: false,
      formatsToSupport: [F.CODE_128, F.EAN_13, F.EAN_8, F.UPC_A, F.UPC_E, F.ITF, F.CODE_39, F.QR_CODE],
      experimentalFeatures: { useBarCodeDetectorIfSupported: true },
    });
    const config = {
      fps: 12,
      qrbox: (w, h) => ({ width: Math.floor(w * 0.92), height: Math.max(80, Math.floor(Math.min(h * 0.45, w * 0.5))) }),
      // resolução alta ajuda a ler o código comprido (44 números) do DANFE
      videoConstraints: idCamera ? { deviceId: { exact: idCamera }, width: { ideal: 1920 }, height: { ideal: 1080 } }
        : { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } },
    };
    try {
      await leitor.start(idCamera || { facingMode: 'environment' }, config, txt => entregar(txt), () => { });
      // Lanterna (só alguns celulares)
      try {
        const cap = leitor.getRunningTrackCameraCapabilities();
        const torch = cap.torchFeature();
        if (torch.isSupported()) {
          const b = el.querySelector('#btnLanterna');
          b.classList.remove('oculto');
          b.onclick = async () => { lanternaLigada = !lanternaLigada; await torch.apply(lanternaLigada); };
        }
      } catch (e) { }
      try {
        cameras = await Html5Qrcode.getCameras();
        if (cameras.length > 1) {
          const b = el.querySelector('#btnTrocarCam');
          b.classList.remove('oculto');
          b.onclick = async () => { camIdx = (camIdx + 1) % cameras.length; await parar(); el.querySelector('#' + idCaixa).innerHTML = ''; iniciar(cameras[camIdx].id); };
        }
      } catch (e) { }
    } catch (e) {
      console.warn(e);
      mostrarErro('Não consegui abrir a câmera. Verifique se o navegador tem permissão para usar a câmera, ou digite o código abaixo.');
      setTimeout(() => inp.focus(), 100);
    }
  }
  function mostrarErro(msg) {
    el.querySelector('#leitorErro').innerHTML = `<div class="aviso alerta mt">${msg}</div>`;
    el.querySelector('#' + idCaixa).style.display = 'none';
  }
  iniciar();
  return janela;
};
