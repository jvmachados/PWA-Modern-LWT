# Modern LWT

(O nome antigo, "Leitor", continua no banco do navegador, no cache e no formato do backup: mudar apagaria dados.)

App pessoal (PWA) para aprender idiomas lendo. Dono não programador: explicar em português simples.
Uma etapa por vez; só avançar com aprovação. Um commit por etapa.

## Comandos
- Abrir: `npm start` e visitar http://localhost:8000
- Testes: `npm test` (precisa do Playwright com Chromium)

## Etapas
0. Teste da pasta: aprovado (Android e Linux, também no Vivaldi). O Android pede um toque para liberar a pasta ao reabrir.
1. Biblioteca, leitor, níveis, combinação de alterações, backup: aprovada
2. Flashcards: aprovada
3. Áudio: aprovada (no Linux, o usuário usa o Chrome para ouvir)
4. Tradução colada: aprovada. Plano original concluído. Tradução por IA: adiada a pedido do usuário
5. Ícone novo e gravação em MP3: aprovados
6. Nome novo, avisos que se fecham, flashcards nos dois sentidos: aprovados (sem digitar a resposta, a pedido do usuário)
7. Redesenho (texto leve, ajustes de leitura, cabeçalho que some, cartões): aprovado

## Onde fica cada coisa
- `palavras.js` separa palavras e frases; `estado.js` combina alterações (ambos sem tela, fáceis de testar)
- `deposito.js` registra alterações, sincroniza e faz backup; `memoria.js` é a cópia no navegador
- `repeticao.js` calcula quando cada termo volta (também sem tela)
- `voz.js` fala com as vozes do sistema; `tocador.js` é a barra de leitura do texto;
  `gravacao.js` toca o MP3 anexado
- `biblioteca.js`, `leitor.js`, `revisao.js`, `ajustes.js` são as telas; `app.js` liga tudo; `idiomas.js` tem os padrões

## Dados na pasta
- `textos/<idioma>/<titulo>-<id>.txt`: nunca regravado pelo app; editar cria outro arquivo.
  A tradução é um arquivo ao lado, com final `.pt.txt`
- `audios/<idioma>/<titulo>-<id>.mp3`: gravações. Ficam só na pasta (no navegador, apenas até serem gravadas nela)
  e não entram no backup, por serem grandes
- `alteracoes/<aparelho>/<ano-mês>.jsonl`: uma alteração por linha, só com os campos que mudaram.
  Em cada campo vale o `quando` mais recente. Excluir é gravar `excluido: true`.

## Decisões
- HTML/CSS/JS puros, sem compilação nem dependências no app. Hospedagem: GitHub Pages.
- Só `pasta.js` acessa a pasta. Plano B se falhar no Android: APK com Capacitor.
- Cada aparelho grava só nos próprios arquivos; as alterações são combinadas na leitura.
- Erro de leitura nunca é tratado como arquivo vazio.
- Sem IA e sem chave de API por enquanto. Se voltar: chave só no navegador; nunca na pasta, no backup ou no código.
- Idiomas iniciais: alemão e latim; novos idiomas entram por configuração, não por código.
- Interface em pt-BR. Aparelhos: Linux e Android, com Chrome.
- Arquivo novo do app precisa entrar na lista de `sw.js`.
- O app abre e edita sem a pasta; as mudanças ficam pendentes no navegador e são gravadas depois.
- Importar backup soma; eventos de outros aparelhos entram no arquivo deste aparelho.
- Alemão: maiúscula não distingue termos; trema e ß distinguem. Latim: acentos, mácrons e æ/œ não distinguem; u/v sim.
- Olivetti e outros dicionários abrem em nova aba; usam a forma de dicionário, se preenchida.
- Flashcards: cada resposta é uma alteração `revisao`; o prazo é recalculado de todas elas, nunca gravado.
  Repetir no mesmo dia não aumenta o prazo. A nota não muda o nível; só o usuário muda.
  Ficam de fora termos aprendidos e termos sem tradução nem notas.
- Áudio: lê frase por frase. Pausar é parar e recomeçar a frase (a pausa do navegador falha no Android).
  Nunca usa voz de outra língua sem o usuário escolher uma substituta. Voz e velocidade são locais.
- Linux: Chromium/Vivaldi só enxergam as vozes do sistema se abertos com `--enable-speech-dispatcher`.
- Alternar para a tradução mantém o ponto da leitura, parágrafo a parágrafo.
- Ícone: `icones/leitor.svg`, inspirado no LWT original (capa verde, página virando, fita vermelha). Os PNG saem dele.
- Flashcards inversos (tradução → termo) são alterações `revisao-inversa`, com agenda própria.
  O termo vira lacuna em todas as ocorrências da frase; se não for achado, a frase só aparece na resposta.
- Aparência (`aparencia.js`: letra, linhas, tema) e andamento da leitura são só deste aparelho.
- Palavra sem marcação tem fundo azul suave (`--nova`), escolhido pelo usuário: o pontilhado ficou discreto demais. Cores sempre pelas variáveis do `estilo.css`.
