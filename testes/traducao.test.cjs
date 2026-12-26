const { test } = require('node:test');
const assert = require('node:assert/strict');
const { aparelho, escolher, adicionar, abrirTexto, palavra, marcarNivel, sincronizar, lerPasta, dropbox } = require('./ajuda.cjs');

const muitos = (nome, n, rep = 40) => Array.from({ length: n }, (_, i) => `${nome}${i} ${'verbum '.repeat(rep)}`.trim()).join('\n\n');
async function traduzir(p, texto) {
  await p.click('text=Adicionar tradução');
  await p.fill('#colar-traducao', texto);
}
const salvar = async (p) => { await p.click('form button >> nth=0'); await p.locator('#texto').waitFor(); };
// Primeiro parágrafo visível abaixo do cabeçalho.
const noTopo = (p, id) => p.evaluate((s) => {
  const teto = document.querySelector('header').getBoundingClientRect().bottom;
  return [...document.querySelectorAll(`${s} p`)].find((x) => x.getBoundingClientRect().bottom > teto + 2).textContent.split(' ')[0];
}, id);

test('colar tradução, alternar e continuar no mesmo parágrafo', async (t) => {
  const p = await aparelho(t);
  await adicionar(p, 'T', muitos('Lat', 30));
  assert.equal(await p.isVisible('#alternar'), false);
  await traduzir(p, muitos('Por', 30, 90));
  assert.match(await p.textContent('#contagem'), /Os dois têm 30 parágrafos/);
  await salvar(p);
  await p.evaluate(() => { const n = document.querySelectorAll('#texto p')[17]; scrollTo(0, n.offsetTop - 20); });
  assert.equal(await noTopo(p, '#texto'), 'Lat17');
  await p.click('#alternar');
  assert.equal(await noTopo(p, '#traducao'), 'Por17');
  assert.equal(await p.isVisible('#texto'), false);
  assert.equal(await p.isVisible('#ouvir'), false);
  await p.waitForTimeout(500);
  await p.click('#alternar');
  assert.equal(await noTopo(p, '#texto'), 'Lat17');
  assert.deepEqual(p.erros, []);
});

test('número diferente de parágrafos: avisa e aproxima', async (t) => {
  const p = await aparelho(t);
  await adicionar(p, 'T', muitos('Lat', 21));
  await traduzir(p, muitos('Por', 11));
  assert.match(await p.textContent('#contagem'), /tem 21 e a tradução tem 11/);
  await salvar(p);
  await p.evaluate(() => { const n = document.querySelectorAll('#texto p')[10]; scrollTo(0, n.offsetTop - 20); });
  await p.click('#alternar');
  assert.equal(await noTopo(p, '#traducao'), 'Por5');
});

test('alternar com o painel aberto guarda o que foi digitado', async (t) => {
  const p = await aparelho(t);
  await adicionar(p, 'T', 'Bellum est.');
  await traduzir(p, 'Há guerra.');
  await salvar(p);
  await palavra(p, 'Bellum').click();
  await marcarNivel(p, 2);
  await p.locator('#painel input >> nth=0').pressSequentially('guerra');
  await p.evaluate(() => document.querySelector('#alternar').click());
  await p.locator('#traducao', { hasText: 'Há guerra.' }).waitFor();
  assert.equal(await p.isVisible('#painel'), false);
  await p.click('#alternar');
  await palavra(p, 'Bellum').click();
  assert.equal(await p.inputValue('#painel input >> nth=0'), 'guerra');
});

test('tradução sincroniza, entra no backup, pode ser corrigida e removida', async (t) => {
  const [a, b] = [await aparelho(t), await aparelho(t)];
  await escolher(a); await escolher(b);
  await adicionar(a, 'Comum', 'Pax.');
  await traduzir(a, 'Paz!');
  await salvar(a);
  await dropbox(a, b);
  await abrirTexto(b, 'Comum');
  await b.click('#alternar');
  assert.equal(await b.textContent('#traducao'), 'Paz!');
  assert.ok(Object.keys(await lerPasta(b)).some((c) => /^textos\/latim\/comum-\w+\.pt\.txt$/.test(c)));

  const c = await aparelho(t);
  const copia = await b.evaluate(async () => (await import('./deposito.js')).exportarBackup());
  await c.evaluate(async (j) => (await import('./deposito.js')).importarBackup(j), copia);
  await c.click('nav >> text=Ajustes');
  await abrirTexto(c, 'Comum');
  await c.click('#alternar');
  assert.equal(await c.textContent('#traducao'), 'Paz!');

  await b.click('nav a >> nth=0');
  await b.click('text=Editar');
  await b.fill('#colar-traducao', '');
  await salvar(b);
  await b.locator('text=Adicionar tradução').waitFor();
  assert.equal(await b.isVisible('#alternar'), false);
  await sincronizar(b);
  assert.equal(Object.values(await lerPasta(b)).filter((v) => v === 'Pax.').length, 1); // o original não foi regravado
});

test('tradução que ainda não chegou não é apagada ao editar', async (t) => {
  const p = await aparelho(t);
  await adicionar(p, 'T', 'Pax.');
  await p.evaluate(async () => {
    const d = await import('./deposito.js');
    await d.registrar({ tipo: 'texto', texto: location.hash.split('/')[2] }, { traducao: 'textos/latim/longe-1.pt.txt' });
  });
  await abrirTexto(p, 'T');
  await p.click('#alternar');
  await p.locator('#traducao', { hasText: 'ainda não chegou' }).waitFor();
  await p.click('nav a >> nth=0');
  await p.click('text=Editar');
  assert.equal(await p.isDisabled('#colar-traducao'), true);
  await p.fill('#titulo', 'Novo');
  await salvar(p);
  assert.equal(await p.isVisible('#alternar'), true);
});

test('adicionar texto já com tradução, importada de .txt', async (t) => {
  const p = await aparelho(t);
  await p.click('text=Adicionar texto');
  await p.selectOption('#idioma', 'de');
  await p.fill('#titulo', 'X');
  await p.fill('#conteudo', 'Guten Tag.');
  await p.click('summary');
  await p.setInputFiles('#txt-traducao', { name: 'x.txt', mimeType: 'text/plain', buffer: Buffer.from('Bom dia.') });
  await p.waitForFunction(() => document.querySelector('#colar-traducao').value === 'Bom dia.');
  await salvar(p);
  await p.click('#alternar');
  assert.equal(await p.textContent('#traducao'), 'Bom dia.');
});

test('nenhuma tela mostra "false", "undefined" ou "null"', async (t) => {
  const p = await aparelho(t);
  const limpa = async (onde) => assert.doesNotMatch(await p.innerText('body'), /\b(false|undefined|null|NaN)\b|\[object/, onde);
  await limpa('biblioteca vazia');
  await adicionar(p, 'T', 'Bellum est.');
  await limpa('leitor sem tradução');
  await palavra(p, 'Bellum').click();
  await marcarNivel(p, 1);
  await p.locator('#painel textarea').fill('nota');
  await limpa('painel');
  await p.click('#painel >> text=Fechar');
  await traduzir(p, 'Há guerra.');
  await limpa('edição');
  await salvar(p);
  await limpa('leitor com tradução');
  await p.click('nav a >> nth=0');
  await p.locator('.textos').waitFor();
  await limpa('biblioteca');
  await p.click('nav >> text=Revisar');
  await p.locator('.sentido .botao').first().waitFor();
  await limpa('resumo da revisão');
  await p.click('.sentido .botao >> nth=0');
  await p.click('#mostrar');
  await limpa('flashcard');
  await p.click('nav >> text=Ajustes');
  await p.locator('#exportar').waitFor();
  await limpa('ajustes');
});
