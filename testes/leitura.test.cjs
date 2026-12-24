const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { aparelho, escolher, adicionar, abrirTexto, palavra, nivel, marcarNivel, fecharPainel, sincronizar, lerPasta, raiz } = require('./ajuda.cjs');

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

test('todos os arquivos do app estão na lista offline', () => {
  const sw = fs.readFileSync(path.join(raiz, 'sw.js'), 'utf8');
  for (const f of fs.readdirSync(raiz)) if (/\.(js|css|html)$/.test(f) && f !== 'sw.js') assert.ok(sw.includes(`'${f}'`), f);
});
