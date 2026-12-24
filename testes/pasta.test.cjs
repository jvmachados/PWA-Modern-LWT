// Abre o app num Chrome de verdade. A janela de escolher pasta é do sistema e não
// pode ser automatizada: aqui ela é trocada por uma pasta interna do navegador.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { chromium } = require('playwright');

const raiz = path.join(__dirname, '..');
const tipos = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png',
  '.webmanifest': 'application/manifest+json' };

async function preparar(t) {
  const servidor = http.createServer((req, res) => {
    const nome = req.url === '/' ? 'index.html' : req.url.slice(1);
    fs.readFile(path.join(raiz, nome), (erro, dados) => {
      res.writeHead(erro ? 404 : 200, { 'Content-Type': tipos[path.extname(nome)] ?? 'text/plain' });
      res.end(dados);
    });
  });
  await new Promise((ok) => servidor.listen(0, ok));
  const perfil = fs.mkdtempSync(path.join(os.tmpdir(), 'leitor-'));
  const desligar = () => { servidor.closeAllConnections(); return new Promise((ok) => servidor.close(ok)); };
  const abertos = [];
  t.after(async () => {
    for (const c of abertos) await c.close();
    if (servidor.listening) await desligar();
    fs.rmSync(perfil, { recursive: true, force: true });
  });
  const url = `http://localhost:${servidor.address().port}/`;
  const abrir = async (preparo) => {
    const contexto = await chromium.launchPersistentContext(perfil);
    abertos.push(contexto);
    await contexto.addInitScript(() => { window.showDirectoryPicker = () => navigator.storage.getDirectory(); });
    if (preparo) await contexto.addInitScript(preparo);
    const pagina = contexto.pages()[0];
    await pagina.goto(url);
    return { contexto, pagina };
  };
  return { abrir, desligar };
}

const espera = (pagina, texto) => pagina.locator('#situacao', { hasText: texto }).waitFor({ timeout: 5000 });

async function escolherEGravar(pagina) {
  await espera(pagina, 'Comece escolhendo');
  await pagina.click('#escolher');
  await espera(pagina, 'Pasta pronta');
  await pagina.click('#gravar');
  await espera(pagina, 'Agora feche o app');
}

test('grava, fecha, reabre e lê, com acentos intactos', async (t) => {
  const { abrir } = await preparar(t);
  const um = await abrir();
  await escolherEGravar(um.pagina);
  await um.contexto.close();
  const { pagina } = await abrir();
  await espera(pagina, 'Funcionou!');
  assert.match(await pagina.textContent('#arquivos'), /Grüße! Gallia est omnis dīvīsa/);
});

test('se a permissão caducar, um toque recupera a pasta', async (t) => {
  const { abrir } = await preparar(t);
  const um = await abrir();
  await escolherEGravar(um.pagina);
  await um.contexto.close();
  const { pagina } = await abrir(() => {
    FileSystemHandle.prototype.queryPermission = async () => 'prompt';
    FileSystemHandle.prototype.requestPermission = async () => 'granted';
  });
  await espera(pagina, 'preciso da sua permissão');
  assert.equal(await pagina.isDisabled('#gravar'), true);
  await pagina.click('#permitir');
  await espera(pagina, 'Funcionou!');
});

test('gravar de novo acrescenta, e o arquivo do outro aparelho não muda', async (t) => {
  const { abrir } = await preparar(t);
  const { pagina } = await abrir();
  await escolherEGravar(pagina);
  const alheio = '{"abertura":"x","texto":"do outro"}\n';
  await pagina.evaluate(async (c) => {
    const { gravar } = await import('./pasta.js');
    await gravar(await navigator.storage.getDirectory(), 'teste-outro-1111.jsonl', c);
  }, alheio);
  await pagina.click('#gravar');
  await pagina.locator('#arquivos', { hasText: 'do outro' }).waitFor();
  const [outro, meu] = await pagina.evaluate(async () => {
    const { ler, listar } = await import('./pasta.js');
    const p = await navigator.storage.getDirectory();
    const nomes = await listar(p);
    return [await ler(p, 'teste-outro-1111.jsonl'), await ler(p, nomes.find((n) => n.includes('computador')))];
  });
  assert.equal(outro, alheio);
  assert.equal(meu.trim().split('\n').length, 2);
});

test('falha de leitura não apaga o que já existia', async (t) => {
  const { abrir } = await preparar(t);
  const { pagina } = await abrir();
  await escolherEGravar(pagina);
  await pagina.evaluate(() => {
    window.original = FileSystemFileHandle.prototype.getFile;
    FileSystemFileHandle.prototype.getFile = async () => { throw new DOMException('teste', 'NotReadableError'); };
  });
  await pagina.click('#gravar');
  await espera(pagina, 'NotReadableError');
  await pagina.evaluate(() => { FileSystemFileHandle.prototype.getFile = window.original; });
  await pagina.click('#ler');
  await espera(pagina, 'Pasta lida');
  assert.match(await pagina.textContent('#arquivos'), /Gallia/);
});

test('abre sem internet', async (t) => {
  const { abrir, desligar } = await preparar(t);
  const { pagina } = await abrir();
  await pagina.evaluate(() => navigator.serviceWorker.ready);
  await desligar();
  await pagina.reload();
  await espera(pagina, 'Comece escolhendo');
});
