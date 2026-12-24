// Usa o app num Chrome de verdade. A janela de escolher pasta é do sistema e não pode ser
// automatizada: aqui ela é trocada por uma pasta interna do navegador.
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { chromium } = require('playwright');

const raiz = path.join(__dirname, '..');
const tipos = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png' };
let navegador;
let servidor;
let url;

test.before(async () => {
  servidor = http.createServer((req, res) => {
    const nome = req.url === '/' ? 'index.html' : req.url.slice(1);
    fs.readFile(path.join(raiz, nome), (erro, dados) => {
      res.writeHead(erro ? 404 : 200, { 'Content-Type': tipos[path.extname(nome)] ?? 'text/plain' });
      res.end(dados);
    });
  });
  await new Promise((ok) => servidor.listen(0, ok));
  url = `http://localhost:${servidor.address().port}/`;
  navegador = await chromium.launch();
});
test.after(async () => { await navegador.close(); servidor.closeAllConnections(); servidor.close(); });

async function aparelho(t, preparo) {
  const contexto = await navegador.newContext({ acceptDownloads: true });
  t.after(() => contexto.close());
  await contexto.addInitScript(() => { window.showDirectoryPicker = () => navigator.storage.getDirectory(); });
  if (preparo) await contexto.addInitScript(preparo);
  const p = await contexto.newPage();
  p.setDefaultTimeout(6000);
  p.erros = [];
  p.on('pageerror', (e) => p.erros.push(e.message));
  await p.goto(url);
  return p;
}
const emDia = (p) => p.locator('#pasta', { hasText: 'Pasta em dia' }).waitFor();
const escolher = async (p) => { await p.click('#pasta'); await emDia(p); };
async function adicionar(p, titulo, conteudo, idioma = 'la') {
  await p.click('nav a >> nth=0');
  await p.click('text=Adicionar texto');
  await p.selectOption('#idioma', idioma);
  await p.fill('#titulo', titulo);
  await p.fill('#conteudo', conteudo);
  await p.click('form button >> nth=0');
  await p.locator('#texto').waitFor();
}
const abrirTexto = async (p, titulo) => { await p.click('nav a >> nth=0'); await p.click(`.textos a:text-is("${titulo}")`); await p.locator('#texto').waitFor(); };
const palavra = (p, t) => p.locator('.palavra', { hasText: new RegExp(`^${t}$`) }).first();
const nivel = (p, t) => palavra(p, t).getAttribute('data-nivel');
const marcarNivel = async (p, n) => {
  await p.click(`.niveis button[data-nivel="${n}"]`);
  await p.locator(`.niveis button[data-nivel="${n}"][aria-pressed=true]`).waitFor();
};
const fecharPainel = async (p) => { await p.click('#painel >> text=Fechar'); await p.locator('#painel').waitFor({ state: 'hidden' }); };
const sincronizar = (p) => p.evaluate(async () =>
  (await import('./deposito.js')).sincronizar(await navigator.storage.getDirectory()));
const lerPasta = (p) => p.evaluate(async () => {
  const saida = {};
  const ver = async (pasta, pre) => { for await (const [n, h] of pasta.entries()) {
    if (h.kind === 'directory') await ver(h, `${pre}${n}/`); else saida[pre + n] = await (await h.getFile()).text(); } };
  await ver(await navigator.storage.getDirectory(), '');
  return saida;
});
const porNaPasta = (p, arquivos) => p.evaluate(async (as) => {
  const { gravar } = await import('./pasta.js');
  for (const [c, v] of Object.entries(as)) await gravar(await navigator.storage.getDirectory(), c, v);
}, arquivos);
// Faz o papel do Dropbox: leva a cada lado os arquivos que o outro criou.
async function dropbox(a, b) {
  for (const p of [a, b]) await sincronizar(p);
  const nome = (p) => p.evaluate(async () => (await import('./memoria.js')).lembrar('aparelho'));
  const [fa, fb, na, nb] = [await lerPasta(a), await lerPasta(b), await nome(a), await nome(b)];
  const de = (f, n) => Object.fromEntries(Object.entries(f).filter(([c]) => c.startsWith('textos/') || c.startsWith(`alteracoes/${n}/`)));
  await porNaPasta(b, de(fa, na));
  await porNaPasta(a, de(fb, nb));
  for (const p of [a, b]) await sincronizar(p);
  return [na, nb];
}

module.exports = { aparelho, emDia, escolher, adicionar, abrirTexto, palavra, nivel, marcarNivel, fecharPainel, sincronizar, lerPasta, porNaPasta, dropbox, raiz };
