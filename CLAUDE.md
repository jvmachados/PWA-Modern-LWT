# Leitor

App pessoal (PWA) para aprender idiomas lendo. Dono não programador: explicar em português simples.
Uma etapa por vez; só avançar com aprovação. Um commit por etapa.

## Comandos
- Abrir: `npm start` e visitar http://localhost:8000
- Testes: `npm test` (precisa do Playwright com Chromium)

## Etapas
0. Teste da pasta: aprovado (Android e Linux, também no Vivaldi). O Android pede um toque para liberar a pasta ao reabrir.
1. Biblioteca, leitor, níveis, combinação de alterações, backup: pronta, aguardando aprovação
2. Flashcards · 3. Áudio · 4. Tradução

## Onde fica cada coisa
- `palavras.js` separa palavras e frases; `estado.js` combina alterações (ambos sem tela, fáceis de testar)
- `deposito.js` registra alterações, sincroniza e faz backup; `memoria.js` é a cópia no navegador
- `biblioteca.js`, `leitor.js`, `ajustes.js` são as telas; `app.js` liga tudo; `idiomas.js` tem os padrões

## Dados na pasta
- `textos/<idioma>/<titulo>-<id>.txt`: nunca regravado pelo app; editar cria outro arquivo
- `alteracoes/<aparelho>/<ano-mês>.jsonl`: uma alteração por linha, só com os campos que mudaram.
  Em cada campo vale o `quando` mais recente. Excluir é gravar `excluido: true`.

## Decisões
- HTML/CSS/JS puros, sem compilação nem dependências no app. Hospedagem: GitHub Pages.
- Só `pasta.js` acessa a pasta. Plano B se falhar no Android: APK com Capacitor.
- Cada aparelho grava só nos próprios arquivos; as alterações são combinadas na leitura.
- Erro de leitura nunca é tratado como arquivo vazio.
- Chave de API só no navegador; nunca na pasta, no backup ou no código.
- Idiomas iniciais: alemão e latim; novos idiomas entram por configuração, não por código.
- Interface em pt-BR. Aparelhos: Linux e Android, com Chrome.
- Arquivo novo do app precisa entrar na lista de `sw.js`.
- O app abre e edita sem a pasta; as mudanças ficam pendentes no navegador e são gravadas depois.
- Importar backup soma; eventos de outros aparelhos entram no arquivo deste aparelho.
- Alemão: maiúscula não distingue termos; trema e ß distinguem. Latim: acentos, mácrons e æ/œ não distinguem; u/v sim.
- Olivetti e outros dicionários abrem em nova aba; usam a forma de dicionário, se preenchida.
