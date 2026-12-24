# Leitor

App pessoal (PWA) para aprender idiomas lendo. Dono não programador: explicar em português simples.
Uma etapa por vez; só avançar com aprovação. Um commit por etapa.

## Comandos
- Abrir: `npm start` e visitar http://localhost:8000
- Testes: `npm test` (precisa do Playwright com Chromium)

## Etapas
0. Teste da pasta no Android (código pronto, falta confirmar no celular)
1. Biblioteca, leitor, níveis, combinação de alterações, backup
2. Flashcards · 3. Áudio · 4. Tradução

## Decisões
- HTML/CSS/JS puros, sem compilação nem dependências no app. Hospedagem: GitHub Pages.
- Só `pasta.js` acessa a pasta. Plano B se falhar no Android: APK com Capacitor.
- Cada aparelho grava só nos próprios arquivos; as alterações são combinadas na leitura.
- Erro de leitura nunca é tratado como arquivo vazio.
- Chave de API só no navegador; nunca na pasta, no backup ou no código.
- Idiomas iniciais: alemão e latim; novos idiomas entram por configuração, não por código.
- Interface em pt-BR. Aparelhos: Linux e Android, com Chrome.
- Arquivo novo do app precisa entrar na lista de `sw.js`.
