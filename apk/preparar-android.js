/* Ajusta o projeto Android criado pelo Capacitor (roda no GitHub, antes de compilar):
   1. libera a CÂMERA (para ler código de barras);
   2. troca os ícones e a tela de abertura pelos da loja (pasta apk/res). */
const fs = require('fs');
const path = require('path');

const raiz = path.join(__dirname, '..');
const manifesto = path.join(raiz, 'android/app/src/main/AndroidManifest.xml');
let xml = fs.readFileSync(manifesto, 'utf8');
if (!xml.includes('android.permission.CAMERA')) {
  xml = xml.replace('<uses-permission android:name="android.permission.INTERNET" />',
    '<uses-permission android:name="android.permission.INTERNET" />\n' +
    '    <uses-permission android:name="android.permission.CAMERA" />\n' +
    '    <uses-feature android:name="android.hardware.camera" android:required="false" />');
  fs.writeFileSync(manifesto, xml);
  console.log('Permissão de câmera adicionada.');
}

function copiar(origem, destino) {
  for (const nome of fs.readdirSync(origem)) {
    const o = path.join(origem, nome), d = path.join(destino, nome);
    if (fs.statSync(o).isDirectory()) { fs.mkdirSync(d, { recursive: true }); copiar(o, d); }
    else fs.copyFileSync(o, d);
  }
}
copiar(path.join(__dirname, 'res'), path.join(raiz, 'android/app/src/main/res'));
console.log('Ícones e tela de abertura copiados.');
