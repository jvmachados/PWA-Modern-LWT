const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { aparelho, escolher, adicionar, abrirTexto, palavra, sincronizar, dropbox, raiz } = require('./ajuda.cjs');

const MP3 = path.join(__dirname, 'som.mp3'); // 20 segundos
const tamanho = fs.statSync(MP3).size;
async function anexar(p, arquivo = MP3) {
  await p.click('text=Anexar MP3');
  await p.setInputFiles('#audio', arquivo);
  await p.click('form button >> nth=0');
  await p.locator('#tocar-gravacao').waitFor();
}
const audios = (p) => p.evaluate(async () => {
  const saida = {};
  const ver = async (d, pre) => { for await (const [n, h] of d.entries()) {
    if (h.kind === 'directory') await ver(h, `${pre}${n}/`); else saida[pre + n] = (await h.getFile()).size; } };
  try { await ver(await (await navigator.storage.getDirectory()).getDirectoryHandle('audios'), 'audios/'); } catch { /* ainda não existe */ }
  return saida;
});
const pendentes = (p) => p.evaluate(async () => (await (await import('./memoria.js')).audiosPendentes()).length);
const tocando = (p) => p.locator('#gravacao', { hasText: 'Pausar' }).waitFor();
const segundos = async (p) => Number(await p.inputValue('#gravacao input[type=range]'));

test('anexar, tocar, pausar ao tocar numa palavra e lembrar o ponto', async (t) => {
  const p = await aparelho(t);
  await adicionar(p, 'Ode', 'Bellum est.');
  await anexar(p);
  assert.equal(await p.textContent('#ouvir'), 'Voz');
  await p.click('#tocar-gravacao');
  await tocando(p);
  await p.locator('.tempo', { hasText: '/ 0:20' }).waitFor();
  await p.click('[aria-label="Avançar 5 segundos"]');
  await p.click('[aria-label="Avançar 5 segundos"]');
  await palavra(p, 'Bellum').click();
  await p.locator('#gravacao', { hasText: 'Continuar' }).waitFor();
  const parou = await segundos(p);
  assert.ok(parou >= 10 && parou < 14, `${parou}`);
  await p.click('nav a >> nth=0');
  await p.locator('#gravacao').waitFor({ state: 'detached' });
  await abrirTexto(p, 'Ode');
  await p.click('#tocar-gravacao');
  await tocando(p);
  await p.waitForFunction((s) => Number(document.querySelector('#gravacao input').value) >= s - 0.5, parou);
  await p.selectOption('#gravacao select', '0.8');
  assert.deepEqual(p.erros, []);
});

test('a gravação vai para a pasta, sai do navegador e toca no outro aparelho', async (t) => {
  const [a, b] = [await aparelho(t), await aparelho(t)];
  await escolher(a); await escolher(b);
  await adicionar(a, 'Ode', 'Bellum est.');
  await anexar(a);
  await sincronizar(a);
  const [[caminho, bytes]] = Object.entries(await audios(a));
  assert.match(caminho, /^audios\/latim\/ode-\w+\.mp3$/);
  assert.equal(bytes, tamanho);
  assert.equal(await pendentes(a), 0);
  await a.click('#tocar-gravacao');
  await tocando(a);

  // O registro chega antes do arquivo; depois, chega só um pedaço; por fim, inteiro.
  await dropbox(a, b);
  await abrirTexto(b, 'Ode');
  await b.click('#tocar-gravacao');
  await b.locator('#aviso', { hasText: 'não está na pasta' }).waitFor();
  const por = (n) => b.evaluate(async ([c, dados]) => {
    const { gravarAudio } = await import('./pasta.js');
    await gravarAudio(await navigator.storage.getDirectory(), c, new Blob([Uint8Array.from(atob(dados), (x) => x.charCodeAt(0))]));
  }, [caminho, fs.readFileSync(MP3).subarray(0, n).toString('base64')]);
  await por(5000);
  await b.click('#tocar-gravacao');
  await b.locator('#aviso', { hasText: 'ainda está chegando' }).waitFor();
  await por(tamanho);
  await b.click('#tocar-gravacao');
  await tocando(b);
});

test('com a pasta bloqueada, tocar pede a permissão', async (t) => {
  const p = await aparelho(t, () => {
    window.livre = !localStorage.negar;
    FileSystemHandle.prototype.queryPermission = async () => (window.livre ? 'granted' : 'prompt');
    FileSystemHandle.prototype.requestPermission = async () => { window.livre = true; return 'granted'; };
  });
  await escolher(p);
  await adicionar(p, 'Ode', 'Bellum est.');
  await anexar(p);
  await sincronizar(p);
  await p.evaluate(() => { localStorage.negar = 1; });
  await p.reload();
  await p.click('#tocar-gravacao');
  await tocando(p);
  await p.locator('#pasta', { hasText: 'Pasta em dia' }).waitFor();
});

test('arquivo inválido avisa; desanexar volta ao normal e não apaga da pasta', async (t) => {
  const p = await aparelho(t);
  await escolher(p);
  await adicionar(p, 'Ode', 'Bellum est.');
  await p.click('text=Anexar MP3');
  await p.setInputFiles('#audio', { name: 'x.pdf', mimeType: 'application/pdf', buffer: Buffer.from('x') });
  await p.click('form button >> nth=0');
  await p.locator('#aviso', { hasText: 'Escolha um arquivo de áudio' }).waitFor();
  await p.setInputFiles('#audio', { name: 'ruim.mp3', mimeType: 'audio/mpeg', buffer: Buffer.from('isto não é som') });
  await p.click('form button >> nth=0');
  await p.click('#tocar-gravacao');
  await p.locator('#aviso', { hasText: 'Não consegui tocar' }).waitFor();
  assert.equal(await p.locator('#gravacao').count(), 0);
  await sincronizar(p);
  await p.click('nav a >> nth=0');
  await p.click('text=Editar');
  await p.check('#tirar-audio');
  await p.click('form button >> nth=0');
  await p.locator('text=Anexar MP3').waitFor();
  assert.equal(await p.locator('#tocar-gravacao').count(), 0);
  assert.equal(Object.keys(await audios(p)).length, 1);
});

test('quem vem da versão anterior não perde nada', async (t) => {
  const p = await aparelho(t);
  await p.goto(`${p.url().split('#')[0]}CLAUDE.md`); // página do mesmo endereço, sem o app
  await p.evaluate(() => new Promise((ok) => { indexedDB.deleteDatabase('leitor').onsuccess = ok; }));
  await p.evaluate(() => new Promise((ok, falha) => {
    const r = indexedDB.open('leitor', 2);
    r.onerror = falha;
    r.onupgradeneeded = () => { r.result.createObjectStore('memoria'); r.result.createObjectStore('arquivos'); };
    r.onsuccess = () => {
      const tr = r.result.transaction(['memoria', 'arquivos'], 'readwrite');
      tr.objectStore('memoria').put('celular-abcd', 'aparelho');
      const e = { id: 'e1', quando: '2026-12-24T10:00:00.000Z', aparelho: 'celular-abcd', tipo: 'texto', texto: 't1', campos: { titulo: 'Antigo', idioma: 'la', arquivo: 'textos/latim/a-1.txt' } };
      tr.objectStore('arquivos').put({ conteudo: `${JSON.stringify(e)}\n` }, 'alteracoes/celular-abcd/2026-12.jsonl');
      tr.objectStore('arquivos').put({ conteudo: 'Vetus.' }, 'textos/latim/a-1.txt');
      tr.oncomplete = () => { r.result.close(); ok(); };
    };
  }));
  await p.goto(p.url().replace('CLAUDE.md', ''));
  await abrirTexto(p, 'Antigo');
  await palavra(p, 'Vetus').waitFor();
});

test('os ícones do manifesto existem e estão na lista offline', () => {
  const sw = fs.readFileSync(path.join(raiz, 'sw.js'), 'utf8');
  for (const { src } of JSON.parse(fs.readFileSync(path.join(raiz, 'manifest.webmanifest'), 'utf8')).icons) {
    assert.ok(fs.existsSync(path.join(raiz, src)) && sw.includes(`'${src}'`), src);
  }
});
