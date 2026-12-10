# Sistema de Vendas — guia de instalação e uso

Sistema de vendas simples para lojas pequenas. Funciona no **celular (aplicativo Android)** e no **computador**,
**sem internet** (os dados ficam no aparelho) e, se você ligar a sincronização, **PC e celular mostram os mesmos dados**.

**Tudo é gratuito**: GitHub (guarda o código, publica o site e gera o APK), Firebase no plano grátis
"Spark" (sincronização, sem cartão de crédito), Consulta DANFE (busca da nota pela chave) e Cloudflare no plano grátis
(só para a busca no computador). Nenhuma parte do sistema usa serviço pago.

O que ele faz:

- **Entrada de notas de fornecedor**: lendo o código de barras do DANFE com a câmera, digitando a chave de acesso,
  abrindo o arquivo XML da nota (traz todos os produtos sozinho) ou lançando à mão. O sistema também pode
  **buscar a nota completa pela chave**, de graça, pelo Consulta DANFE (seção 11).
  Dá para **desfazer a nota inteira ou só alguns itens**.
- **Venda** (o "caixa"): busca por nome, leitura do código de barras pela câmera ou leitor USB, troco, desconto,
  pagamento em duas formas, parcelas no crédito, cancelamento de venda (devolve ao estoque).
- **Documentos da venda**: recibo em PDF (bobina 80 mm), DANFE em PDF (NFC-e 80 mm ou NF-e A4) e arquivo XML
  no layout 4.00 — **como prévia sem valor fiscal** (veja a seção 7). No celular, abre direto o WhatsApp para enviar.
- **Estoque e custo médio** calculados sozinhos, aviso de produto acabando, ajuste/contagem de estoque.
- **Taxas das maquininhas** (débito, crédito à vista e parcelado, PIX): o sistema mostra quanto a loja recebe
  de verdade em cada venda e desconta as taxas do lucro.
- **Relatórios**: faturamento, custo das mercadorias vendidas (CMV), lucro bruto, taxas, margem, markup, despesas,
  impostos estimados, lucro líquido estimado, ticket médio, ponto de equilíbrio, produtos mais vendidos,
  produtos parados, formas de pagamento, compras por fornecedor, **limite anual do MEI**. Exporta PDF e planilha (CSV).
- **Despesas** da loja e **histórico** de tudo o que foi feito, com aparelho e horário.

---

## 1. O que vem na pasta

```
docs/                     ← O SISTEMA (é o site e também o conteúdo do aplicativo)
   index.html               abre o sistema
   js/  css/  vendor/       código, aparência e bibliotecas
   exemplos/                nota XML e código de barras de EXEMPLO para testar
.github/workflows/        ← receita que faz o GitHub gerar o APK sozinho
apk/                      ← ícones, tela de abertura e assinatura do aplicativo Android
ponte/worker.js           ← "ponte" grátis para a busca da nota no computador (seção 11)
package.json, capacitor.config.json  ← configuração do aplicativo Android (Capacitor)
GUIA.md                   ← este guia
```

## 2. Testar agora no computador (2 minutos)

1. Descompacte o arquivo `.zip`.
2. Abra a pasta `docs` e dê dois cliques em **`index.html`** (no **Google Chrome** ou **Microsoft Edge**).
3. Em **Configurações → Carregar dados de exemplo**, o sistema cria produtos, vendas e despesas de mentira para
   você ver os relatórios funcionando.
4. Para testar a entrada de nota: **Entrada de notas → Nova entrada → Abrir o arquivo XML** e escolha
   `docs/exemplos/nota-fornecedor-EXEMPLO.xml`.
5. Quando terminar de testar: **Configurações → Apagar todos os dados deste aparelho** (digite APAGAR).

## 3. Subir para o GitHub (site + APK automáticos, grátis)

Um único repositório no GitHub faz três coisas: guarda o código, **publica o site** (para o PC) e **gera o APK**
(para o celular). **Os dados da loja não vão para lá** — ficam nos aparelhos e, se ligar, no Firebase.

1. Crie uma conta em **github.com** (se ainda não tiver).
2. Clique em **New repository**. Nome: `vendas`. Deixe **Public** (no plano grátis, o site e o APK automático
   precisam de repositório público — o código fica visível, os dados da loja não). Clique em **Create repository**.
3. Na página do repositório, clique em **"uploading an existing file"**.
4. Abra a pasta descompactada `sistema-vendas`, **selecione tudo o que está dentro dela** (`docs`, `apk`, `ponte`,
   `.github`, `package.json`, `capacitor.config.json`, `GUIA.md`…) e arraste para a página do GitHub.
   Espere subir e clique em **Commit changes**.
   - No Windows a pasta `.github` aparece normalmente. Confira se ela subiu: o repositório deve mostrar a pasta
     `.github`. Se não aparecer, clique em **Add file → Create new file**, digite o nome
     `.github/workflows/gerar-apk.yml`, cole o conteúdo desse arquivo (abra-o no Bloco de Notas) e **Commit**.
5. **Site para o computador:** vá em **Settings → Pages**, em *Build and deployment* escolha **Deploy from a branch**,
   branch **main**, pasta **/docs**, e clique em **Save**. Em 1 ou 2 minutos o sistema estará em
   **`https://SEU-USUARIO.github.io/vendas/`**.
6. **APK para o celular:** clique na aba **Actions**. O GitHub começa a montar o aplicativo sozinho ("Gerar APK do
   Android"; leva uns 5 a 10 minutos). Quando aparecer o ✅ verde, o APK estará em **Releases** (coluna da direita
   na página do repositório). Se a aba Actions pedir para habilitar, clique em **I understand… enable**.

**Atualizar o sistema depois:** suba de novo os arquivos alterados (mesmo passo 3–4). O site atualiza sozinho e o
GitHub gera um APK novo com número de versão maior. No site, aumente também o número em `docs/sw.js`
(linha `const VERSAO = 'sv-1.2.0'`) para os computadores pegarem a versão nova.

## 4. Instalar

**Celular Android (aplicativo):**
1. No celular, abra **`https://github.com/SEU-USUARIO/vendas/releases/latest`**.
2. Toque em **Vendas.apk** para baixar e depois toque no arquivo baixado.
3. O Android vai pedir para **permitir instalar apps desta fonte** (do Chrome ou do gerenciador de arquivos): permita.
   Se o Play Protect avisar que o app é desconhecido, toque em **Mais detalhes → Instalar mesmo assim** (é normal para
   apps que não vêm da Play Store).
4. Abra o app **Vendas**. Na primeira leitura de código de barras ele pede permissão da **câmera**: toque em **Permitir**.

Para **atualizar**, instale o APK novo por cima do antigo: **os dados continuam**. Atenção: **desinstalar** o
aplicativo apaga os dados do celular — mantenha a sincronização ligada (seção 5) ou faça cópias de segurança.

**Computador (Chrome ou Edge):** abra `https://SEU-USUARIO.github.io/vendas/` e clique no ícone de **instalar**
(um monitor com seta) na barra de endereço → **Instalar**. Ele ganha um ícone na área de trabalho e abre numa janela
própria, como um programa. (iPhone: Safari → Compartilhar → Adicionar à Tela de Início.)

## 5. Ligar a sincronização entre PC e celular (Firebase — grátis)

Sem isso, cada aparelho tem os seus próprios dados. Com isso, tudo o que é feito num aparece no outro
(se um estiver sem internet, ele guarda as mudanças e envia quando a internet voltar).

### 5.1 Criar o projeto (só uma vez, uns 10 minutos)

O plano **Spark** do Firebase é gratuito e não pede cartão de crédito — use só ele.

1. Entre em **console.firebase.google.com** com uma conta Google e clique em **Criar um projeto**.
   Nome: `vendas-loja` (qualquer um). Pode desligar o Google Analytics. Clique em **Criar projeto**.
2. No menu da esquerda, abra **Criação (Build) → Authentication → Vamos começar**.
   Em *Provedores de login*, escolha **E-mail/senha**, ative a primeira chave e clique em **Salvar**.
3. No menu, abra **Criação (Build) → Firestore Database → Criar banco de dados**.
   Local: **southamerica-east1 (São Paulo)**. Escolha **modo de produção**. Clique em **Criar**.
4. Ainda no Firestore, abra a aba **Regras**, apague o que estiver lá, cole o texto abaixo e clique em **Publicar**:

   ```
   rules_version = '2';
   service cloud.firestore {
     match /databases/{database}/documents {
       match /lojas/{usuario}/{documento=**} {
         allow read, write: if request.auth != null && request.auth.uid == usuario;
       }
     }
   }
   ```

   (Isso garante que só quem entra com o e-mail e senha da loja enxerga os dados.)
5. Clique na **engrenagem ⚙ → Configurações do projeto**. Em **Seus apps**, clique no ícone **`</>`** (Web),
   dê um apelido (ex.: `sistema`) e clique em **Registrar app**.
6. Vai aparecer um trecho assim — **copie ele inteiro**:

   ```js
   const firebaseConfig = {
     apiKey: "AIza...",
     authDomain: "vendas-loja.firebaseapp.com",
     projectId: "vendas-loja",
     storageBucket: "...",
     messagingSenderId: "...",
     appId: "..."
   };
   ```

### 5.2 Ligar nos aparelhos

1. No sistema, abra **Configurações → Sincronizar PC e celular**, cole o trecho e toque em **Ligar sincronização**.
2. **No primeiro aparelho**: digite um e-mail e uma senha e toque em **Criar conta**.
3. **No segundo aparelho**: cole o mesmo trecho, use **o mesmo e-mail e senha** e toque em **Entrar**.
4. Em **Configurações → Este aparelho**, deixe a **série** diferente em cada um (ex.: PC = 1, celular = 2),
   para os números das vendas não se repetirem.

O indicador no topo da tela mostra a situação: **Sincronizado**, **Sincronizando…**, **Sem internet (N a enviar)**.

> Dica: se o celular já tiver dados de teste e o PC os dados de verdade, apague os dados do celular antes de entrar
> na conta (Configurações → Apagar todos os dados), senão os testes também vão para a nuvem.

## 6. Manual rápido (para o dia a dia)

**Vender**
1. Toque em **VENDER**. Digite o nome do produto, leia o código de barras com o 📷 ou use um leitor USB.
2. Use **+ / −** para a quantidade. Toque no nome do produto para mudar preço ou dar desconto no item.
3. Toque em **FINALIZAR VENDA**, escolha a forma de pagamento. No dinheiro, digite quanto o cliente deu e
   o sistema mostra o **troco**.
4. Depois de confirmar: **Recibo**, **Nota/DANFE**, **XML** ou **Enviar recibo** (abre o WhatsApp no celular).

No computador: **F2** vai para a busca e **F9** finaliza a venda.

**Cancelar uma venda:** Vendas feitas → toque na venda → **Cancelar esta venda**. Os produtos voltam ao estoque.

**Entrada de nota do fornecedor**
1. **Entrada de nota → Nova entrada**. O melhor caminho é **Abrir o arquivo XML** (o fornecedor manda por e-mail).
   Também dá para **ler o código de barras do DANFE** — a câmera lê a chave e depois pede o XML ou para você
   digitar os produtos.
2. Na conferência, cada produto aparece em **verde** (já cadastrado, vai somar no estoque) ou **azul** (produto novo).
   - Se o fornecedor vende em **caixa/fardo** e você vende por **unidade**, preencha quantas unidades vêm na caixa.
   - Confira o **preço de venda** (o sistema sugere com o acréscimo padrão das Configurações).
3. Toque em **Confirmar entrada no estoque**. Da próxima vez, os produtos desse fornecedor já são reconhecidos.

**Desfazer uma nota:** Entrada de notas → toque na nota → **Desfazer a nota inteira** ou **Desfazer este item**.
O estoque e o custo médio voltam a ficar como antes.

**Taxas da maquininha:** em **Configurações → Taxas das formas de pagamento**, preencha a % que a maquininha
cobra em cada forma (débito, crédito à vista, parcelado de 2x a 6x e de 7x a 12x, PIX) e, se houver, um valor fixo
por venda. Na hora de vender no crédito, escolha o número de parcelas: a tela mostra a taxa e quanto a loja recebe.
Cada venda guarda a taxa do dia — se a taxa mudar, as vendas antigas não mudam. Nos relatórios aparece quanto
foi pago de taxa e quanto cai na conta em cada forma de pagamento.

**Estoque:** busque o produto para ver estoque, custo médio, lucro por unidade e todas as movimentações.
Use **Ajustar estoque** para contagem, perda/quebra ou mercadoria que chegou sem nota.

**Relatórios:** escolha o período (hoje, mês, ano…). Toque no **?** de cada número para ver a explicação.
Lance as contas da loja em **Despesas** para o sistema calcular o **lucro líquido**.

**Cópia de segurança:** Configurações → **Baixar cópia de segurança** de vez em quando e guarde no Google Drive
ou pendrive.

**Letra pequena?** Configurações → **Tamanho da letra → Grande / Muito grande**.

## 7. Sobre a nota fiscal

**Para MEI (o caso da loja):** hoje, nas vendas para **consumidor pessoa física**, o MEI não é obrigado a emitir nota
(só se o cliente pedir); nas vendas para **empresas (CNPJ)**, é obrigado. As regras publicadas em 2026 para a
reforma tributária mantêm essa dispensa a partir de 2027, usando a declaração anual (DASN-SIMEI) — como esse
assunto mudou várias vezes, **confirme com o contador**. O sistema já vem configurado como MEI: imposto estimado 0%
(lance o **DAS** mensal em Despesas, com "repetir nos próximos meses") e um **aviso de limite de faturamento anual**
nos Relatórios e na tela inicial.


O recibo, o DANFE e o XML que o sistema gera são **prévias sem valor fiscal**: estão no formato da NF-e/NFC-e,
mas não são assinados nem enviados à SEFAZ — e vêm marcados assim. Para emitir nota de verdade no Espírito Santo:

- **Nota Fiscal Fácil (NFF)**, aplicativo da SEFAZ-ES para varejistas **MEI ou Simples Nacional com inscrição
  estadual**: emite NFC-e pelo celular **sem certificado digital**. Pode ser usado junto com este sistema.
- **Emissor próprio**: exige certificado digital A1, credenciamento na SEFAZ-ES e o código CSC (para NFC-e).
  O sistema pode ser ligado no futuro a um serviço de emissão (API) — a estrutura já gera os dados da nota.

Converse com o contador da loja. Os valores de impostos dos relatórios são **estimativas**.

**Por que precisa do XML do fornecedor?** O código de barras do DANFE guarda só a *chave de acesso*
(fornecedor, número, data). A lista de produtos está no XML. Baixar o XML pela chave no Portal da NF-e
exige o certificado digital da loja; por isso o mais prático é pedir ao fornecedor que **sempre envie o XML**
(ele é obrigado a disponibilizar).

## 8. Dicas

- **Leitor de código de barras USB** (desses de mercado) funciona no PC sem configurar nada: com o cursor no campo
  de busca da tela de venda, é só ler o produto.
- **Impressora térmica 80 mm:** abra o recibo em PDF e mande imprimir normalmente.
- O código de barras **comprido** do DANFE é difícil para algumas câmeras: deixe a nota bem iluminada, o código
  deitado na tela e use a **🔦 lanterna** se aparecer. Se não ler, digite a chave (os 44 números).
- Para testar a câmera, abra `docs/exemplos/codigo-de-barras-nota-EXEMPLO.png` na tela do PC e aponte o celular.

## 9. Para quem for mexer no código

Tudo é **HTML + CSS + JavaScript puro**, sem etapa de compilação: edite os arquivos em `docs/` e recarregue a página.
O aplicativo Android é o mesmo código dentro de um "invólucro" do **Capacitor** (gratuito), montado pelo GitHub
Actions (`.github/workflows/gerar-apk.yml`). No APK, `U.nativo()` é verdadeiro e o sistema usa os plugins nativos
`Filesystem`/`Share` (arquivos) e `CapacitorHttp` (busca da nota sem ponte).

**Assinatura do APK:** `apk/assinatura.jks` (senha `sistemavendas`). Ela garante que cada APK novo instale por cima
do anterior. Como o repositório é público, quem quiser mais segurança pode criar outra assinatura e guardar a senha
como *secret* `SENHA_ASSINATURA` no GitHub (Settings → Secrets and variables → Actions). **Não troque a assinatura
depois de instalar**: o celular só aceita atualização com a mesma assinatura (senão é preciso desinstalar, e os dados
do celular se perdem).
Os comentários estão em português.

| Arquivo | O que faz |
|---|---|
| `js/util.js` | formatar dinheiro/datas, janelas (modais), avisos, downloads (no APK: compartilhar arquivos) |
| `js/db.js` | banco de dados local (IndexedDB), **estoque e custo médio calculados pelos movimentos**, backup |
| `js/taxas.js` | taxas das formas de pagamento (faixas do crédito, cálculo por venda) |
| `ponte/worker.js` | a "ponte" (Cloudflare Worker) para a busca da nota pela chave no computador (seção 11) |
| `js/sync.js` | sincronização com o Firebase (fila de envio + busca do que mudou) |
| `js/nfe.js` | chave de acesso (validação módulo 11), leitura do XML do fornecedor, geração do XML da venda |
| `js/pdf.js` | recibo, DANFE NFC-e (80 mm), DANFE NF-e (A4) e relatório em PDF (jsPDF) |
| `js/scanner.js` | câmera / leitor de código de barras (html5-qrcode) |
| `js/tela-*.js` | uma tela cada: início, vender, estoque, compras (notas), vendas, relatórios, outras |
| `js/app.js` | navegação entre telas (pelo `#/endereço`) e inicialização |

Ideias de como os dados funcionam:

- Cada registro tem `id`, `_upd` (quando mudou), `_dev` (aparelho) e `_del` (apagado). Nada é apagado de verdade:
  é marcado como apagado, para a sincronização levar a informação ao outro aparelho.
- **Estoque = soma dos movimentos** (`entrada`, `venda`, `ajuste`). Desfazer nota ou cancelar venda marca os
  movimentos como apagados, e o estoque/custo médio são recalculados (`DB.recalcularProduto`). Isso também evita
  conflito quando PC e celular vendem ao mesmo tempo sem internet.
- Na nuvem fica um documento por registro em `lojas/{usuário}/registros/{colecao__id}`, com a data do servidor;
  cada aparelho busca só o que mudou desde a última vez.
- Para ver os dados pelo console do navegador (F12): `DB.lista('produtos')`, `DB.estoque(id)`, `Rel.calcular(U.periodo('mes'))`.

Próximos passos possíveis: clientes e vendas a prazo (fiado), etiquetas de preço, emissão fiscal por API,
devolução parcial de venda.

## 10. Problemas comuns

| Problema | Solução |
|---|---|
| A câmera não abre | No APK: Configurações do Android → Apps → Vendas → Permissões → Câmera. No navegador: o sistema precisa estar em `https://` (seção 3). |
| "Entrar para sincronizar" no topo | Abra Configurações e entre com o e-mail e senha da loja. |
| Erro de permissão na sincronização | Confira as **Regras** do Firestore (seção 5.1, passo 4). |
| Os aparelhos não mostram os mesmos dados | Os dois precisam usar o **mesmo e-mail** na sincronização. |
| Estoque negativo | Venda de produto sem entrada de nota. Faça a entrada ou ajuste o estoque. |
| Mudei o código e o computador não atualizou | Aumente a `VERSAO` em `docs/sw.js`, suba de novo e feche/abra o app. |
| A aba Actions mostrou ❌ vermelho | Clique no item com ❌ e veja qual passo falhou. Pode mandar a mensagem de erro para quem estiver te ajudando. |
| "App não instalado" ao atualizar o APK | A assinatura mudou. Faça uma cópia de segurança, desinstale, instale o novo e restaure. |
| Busca da nota no computador não funciona | No computador ela precisa da ponte (seção 11.2). No celular, não. |
| Busca da nota: "só notas deste mês" | A busca grátis só acha notas recentes. Use o arquivo XML. |
| Busca da nota: "não encontrada" | Nota emitida há pouco tempo, ou chave lida errada. Tente mais tarde ou use o XML. |

## 11. Buscar a nota do fornecedor pela chave (grátis)

Com isso ligado, ao **ler o código de barras do DANFE** o sistema busca a nota completa (com os produtos) e já abre
a conferência — sem precisar do arquivo XML.

Quem faz a busca é o **Consulta DANFE** (consultadanfe.com), que tem uma consulta pública gratuita, sem cadastro.
Limites dessa consulta grátis:

- encontra **NF-e (modelo 55) emitidas no mês atual** — até o dia 14, também as do mês anterior. Por isso, dê
  entrada nas notas **no mesmo mês** em que elas chegam; para notas mais antigas, use o arquivo XML;
- tem limite de consultas por minuto e por dia (uma loja pequena não chega perto);
- o XML que ele monta traz os produtos e serve para o estoque, mas **não substitui o XML original** do fornecedor
  para a contabilidade.

(Por que não direto na SEFAZ? Para liberar o XML completo, a SEFAZ exige o certificado digital da loja, uma
"manifestação" assinada e um servidor próprio. Não dá para fazer só no aplicativo.)

### 11.1 No aplicativo do celular (mais simples)

**Configurações → Buscar a nota do fornecedor pela chave → marque "Ligar a busca automática" → Salvar.** Pronto:
no aplicativo Android a busca funciona direto, sem mais nada.

### 11.2 No computador (precisa da "ponte", também grátis)

No navegador, o Consulta DANFE não aceita chamadas de outros sites. A "ponte" é um programinha grátis na Cloudflare
que faz a consulta pelo sistema. Só precisa se você quiser buscar notas **pelo computador**.

1. Crie uma conta grátis em **dash.cloudflare.com**.
2. Vá em **Workers & Pages → Create → Create Worker** (pode começar pelo modelo "Hello World"), dê um nome
   (ex.: `notas-loja`) e clique em **Deploy**.
3. Clique em **Edit code**, apague o código de exemplo, cole todo o conteúdo do arquivo `ponte/worker.js`
   e clique em **Deploy**.
4. Vá em **Settings → Variables and Secrets → Add**, tipo **Secret**, nome `SENHA`, valor = uma senha inventada
   por você. Clique em **Deploy** de novo, se pedir.
5. Abra o endereço do worker (algo como `https://notas-loja.SEU-USUARIO.workers.dev`): deve aparecer
   "Ponte do Sistema de Vendas funcionando."
6. No sistema (no computador): **Configurações → Buscar a nota…**, cole o **endereço da ponte** e a **senha**,
   marque **Ligar** e **Salvar**. Use **Testar com uma chave** com uma nota emitida neste mês.

### 11.3 Como fica no dia a dia

**Entrada de notas → Nova entrada → Ler o código de barras da nota.** O sistema lê a chave, busca a nota e abre a
conferência dos produtos sozinho. Se a busca não der certo (nota de mês anterior, sem internet, limite de consultas),
aparecem as opções de sempre: abrir o XML ou digitar os produtos.

> Se algum dia o Consulta DANFE mudar a forma de responder e a busca parar de funcionar, a mensagem de erro aparece
> na tela; o resto do sistema continua normal.
