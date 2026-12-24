// Usa o app num Chrome de verdade. A janela de escolher pasta é do sistema e não pode ser
// automatizada: aqui ela é trocada por uma pasta interna do navegador.
const { test } = require('node:test');
const assert = require('node:assert/strict');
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

test('ler, marcar nível, guardar contexto e manter ao reabrir', async (t) => {
  const p = await aparelho(t);
  await escolher(p);
  await adicionar(p, 'De bello', 'Gallia est omnis dīvīsa. Bellum longum est.');
  assert.equal(await nivel(p, 'Bellum'), '0');
  await palavra(p, 'Bellum').click();
  await marcarNivel(p, 3);
  await p.fill('#painel input >> nth=0', 'guerra');
  await fecharPainel(p);
  assert.match(await p.locator('#texto').textContent(), /Gallia est omnis dīvīsa\. Bellum longum est\./);
  await adicionar(p, 'Outro', 'Cicero dixit bellum esse malum.');
  assert.equal(await nivel(p, 'bellum'), '3');
  await palavra(p, 'bellum').click();
  assert.equal(await p.inputValue('#painel input >> nth=0'), 'guerra');
  assert.match(await p.textContent('.contexto'), /Bellum longum est\..*De bello/);
  assert.match(await p.getAttribute('.dicionarios a >> nth=0', 'href'), /grand-dictionnaire-latin\.com.*parola=bellum$/);
  await sincronizar(p);
  const arquivos = await lerPasta(p);
  assert.ok(Object.keys(arquivos).some((c) => /^textos\/latim\/de-bello-\w+\.txt$/.test(c)));
  await p.reload();
  await p.locator('#texto').waitFor();
  assert.equal(await nivel(p, 'bellum'), '3');
  assert.deepEqual(p.erros, []);
});

test('texto digitado no painel não se perde ao sair da tela', async (t) => {
  const p = await aparelho(t);
  await adicionar(p, 'A', 'Das Haus ist alt.', 'de');
  await palavra(p, 'Haus').click();
  await p.locator('#painel textarea').pressSequentially('das, Häuser');
  await p.evaluate(() => { location.hash = '#/'; });
  await abrirTexto(p, 'A');
  assert.equal(await nivel(p, 'Haus'), '1');
});

test('selecionar e marcar uma expressão', async (t) => {
  const p = await aparelho(t);
  await adicionar(p, 'E', 'Magna res publica est. De re et res\npublica dico.');
  await p.evaluate(() => {
    const ps = [...document.querySelectorAll('.palavra')];
    getSelection().setBaseAndExtent(ps[1].firstChild, 1, ps[2].firstChild, 3);
  });
  await p.click('#marcar');
  assert.equal(await p.textContent('#painel h2'), 'res publica');
  await marcarNivel(p, 2);
  assert.equal(await p.locator('.expressao[data-nivel="2"]').count(), 2);
  assert.equal(await p.locator('#texto').textContent(), 'Magna res publica est. De re et res\npublica dico.');
  await palavra(p, 'res').click();
  await p.click('text=Ver a expressão');
  await p.click('text=Remover marcação');
  await p.locator('#painel').waitFor({ state: 'hidden' });
  assert.equal(await p.locator('.expressao').count(), 0);
});

test('dois aparelhos editam offline e tudo se combina', async (t) => {
  const [a, b] = [await aparelho(t), await aparelho(t)];
  await escolher(a); await escolher(b);
  await adicionar(a, 'Comum', 'Bellum et pax.');
  await palavra(a, 'Bellum').click();
  await marcarNivel(a, 1);
  await dropbox(a, b);
  await abrirTexto(b, 'Comum');
  assert.equal(await nivel(b, 'Bellum'), '1');
  // Agora cada um mexe sem ver o outro.
  await palavra(b, 'Bellum').click();
  await marcarNivel(b, 4);
  await a.fill('#painel input >> nth=0', 'guerra');
  await fecharPainel(a);
  await palavra(a, 'pax').click();
  await marcarNivel(a, 5);
  await dropbox(a, b);
  for (const p of [a, b]) {
    await abrirTexto(p, 'Comum');
    assert.equal(await nivel(p, 'Bellum'), '4');
    assert.equal(await nivel(p, 'pax'), '5');
    await palavra(p, 'Bellum').click();
    assert.equal(await p.inputValue('#painel input >> nth=0'), 'guerra');
    assert.deepEqual(p.erros, []);
  }
  // Nenhum aparelho grava no arquivo do outro.
  for (const [c, v] of Object.entries(await lerPasta(a))) {
    if (c.endsWith('.jsonl')) for (const l of v.trim().split('\n')) assert.ok(c.includes(`/${JSON.parse(l).aparelho}/`));
  }
});

test('editar um texto cria arquivo novo e mantém o antigo', async (t) => {
  const p = await aparelho(t);
  await escolher(p);
  await adicionar(p, 'T', 'Primum.');
  await p.click('nav a >> nth=0');
  await p.click('text=Editar');
  await p.fill('#conteudo', 'Secundum.');
  await p.click('form button >> nth=0');
  await p.locator('.palavra', { hasText: 'Secundum' }).waitFor();
  await sincronizar(p);
  const txt = Object.entries(await lerPasta(p)).filter(([c]) => c.endsWith('.txt')).map(([, v]) => v).sort();
  assert.deepEqual(txt, ['Primum.', 'Secundum.']);
});

test('a gravação na pasta acontece sozinha, sem tocar em nada', async (t) => {
  const p = await aparelho(t);
  await escolher(p);
  await adicionar(p, 'Auto', 'Sponte sua.');
  await palavra(p, 'Sponte').click();
  await marcarNivel(p, 2);
  await p.waitForTimeout(2500);
  assert.match(Object.values(await lerPasta(p)).join(''), /"termo":"sponte"/);
});

test('marcar durante a recarga não perde a marcação', async (t) => {
  const p = await aparelho(t);
  const niveis = await p.evaluate(async () => {
    const d = await import('./deposito.js');
    const tarefas = [];
    for (let i = 0; i < 20; i++) tarefas.push(d.registrar({ tipo: 'termo', idioma: 'la', termo: `t${i}` }, { nivel: 1 }), d.recarregar());
    await Promise.all(tarefas);
    return d.estado.termos.size;
  });
  assert.equal(niveis, 20);
});

test('sem permissão, continua funcionando e grava depois do toque', async (t) => {
  const p = await aparelho(t, () => {
    window.livre = !localStorage.negar;
    FileSystemHandle.prototype.queryPermission = async () => (window.livre ? 'granted' : 'prompt');
    FileSystemHandle.prototype.requestPermission = async () => { window.livre = true; return 'granted'; };
  });
  await escolher(p);
  await p.evaluate(() => { localStorage.negar = 1; });
  await p.reload();
  await p.locator('#pasta', { hasText: 'Permitir acesso' }).waitFor();
  await adicionar(p, 'Offline', 'Sine permissione.');
  assert.ok(!Object.keys(await lerPasta(p)).some((c) => c.endsWith('.txt')));
  await escolher(p);
  assert.ok(Object.keys(await lerPasta(p)).some((c) => c.endsWith('.txt')));
});

test('arquivo próprio danificado na pasta é recuperado', async (t) => {
  const p = await aparelho(t);
  await escolher(p);
  await adicionar(p, 'R', 'Verbum.');
  await sincronizar(p);
  const [caminho, antes] = Object.entries(await lerPasta(p)).find(([c]) => c.endsWith('.jsonl'));
  await porNaPasta(p, { [caminho]: '' });
  await sincronizar(p);
  assert.equal((await lerPasta(p))[caminho], antes);
});

test('backup vai e volta sem duplicar', async (t) => {
  const [a, b] = [await aparelho(t), await aparelho(t)];
  await adicionar(a, 'Meu texto', 'Schöne Grüße.', 'de');
  await palavra(a, 'Grüße').click();
  await marcarNivel(a, 2);
  await a.click('text=Ajustes');
  const [baixado] = await Promise.all([a.waitForEvent('download'), a.click('#exportar')]);
  const arquivo = await baixado.path();
  await b.click('text=Ajustes');
  await b.setInputFiles('#backup', arquivo);
  await b.locator('#aviso', { hasText: 'recuperadas' }).waitFor();
  await b.setInputFiles('#backup', arquivo);
  await b.locator('#aviso', { hasText: 'já estava aqui' }).waitFor();
  await abrirTexto(b, 'Meu texto');
  assert.equal(await nivel(b, 'Grüße'), '2');
  await b.click('text=Ajustes');
  await b.setInputFiles('#backup', { name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{}') });
  await b.locator('#aviso', { hasText: 'não é um backup' }).waitFor();
});

test('importar .txt antigo (não UTF-8) e vários de uma vez', async (t) => {
  const p = await aparelho(t);
  await p.click('text=Adicionar texto');
  await p.selectOption('#idioma', 'de');
  await p.setInputFiles('#txt', { name: 'alt.txt', mimeType: 'text/plain', buffer: Buffer.from('Schöne Grüße', 'latin1') });
  await p.waitForFunction(() => document.querySelector('#conteudo').value === 'Schöne Grüße');
  assert.equal(await p.inputValue('#titulo'), 'alt');
  await p.setInputFiles('#txt', ['um', 'dois'].map((n) => ({ name: `${n}.txt`, mimeType: 'text/plain', buffer: Buffer.from(n) })));
  await p.locator('.textos li').nth(1).waitFor();
  assert.equal(await p.locator('.textos li').count(), 2);
});

test('acrescentar idioma e trocar dicionários', async (t) => {
  const p = await aparelho(t);
  await p.click('text=Ajustes');
  await p.click('summary:text("Adicionar outro idioma")');
  const f = p.locator('details[open]');
  await f.locator('input').nth(0).fill('Francês');
  await f.locator('input').nth(1).fill('fr');
  await f.locator('textarea').fill('Larousse | https://www.larousse.fr/dictionnaires/francais/{termo}');
  await f.locator('input[type=checkbox]').nth(1).check();
  await f.locator('button').click();
  await p.locator('summary', { hasText: 'Francês' }).waitFor();
  await adicionar(p, 'F', "L'homme rit.", 'fr');
  await palavra(p, 'homme').click();
  assert.equal(await p.textContent('.dicionarios'), 'Larousse');
});

test('abre sem internet', async (t) => {
  const p = await aparelho(t);
  await adicionar(p, 'S', 'Sine rete.');
  await p.evaluate(() => navigator.serviceWorker.ready);
  await p.context().setOffline(true);
  await p.reload();
  await palavra(p, 'rete').waitFor();
});

test('todos os arquivos do app estão na lista offline', () => {
  const sw = fs.readFileSync(path.join(raiz, 'sw.js'), 'utf8');
  for (const f of fs.readdirSync(raiz)) if (/\.(js|css|html)$/.test(f) && f !== 'sw.js') assert.ok(sw.includes(`'${f}'`), f);
});
