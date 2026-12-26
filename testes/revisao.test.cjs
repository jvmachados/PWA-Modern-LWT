const { test } = require('node:test');
const assert = require('node:assert/strict');
const { aparelho, escolher, adicionar, palavra, marcarNivel, fecharPainel, dropbox } = require('./ajuda.cjs');

test('flashcards: revisar, voltar no dia certo e respeitar o que foi feito no outro aparelho', async (t) => {
  const [a, b] = [await aparelho(t), await aparelho(t)];
  const dia = (n) => new Date(2027, 0, n, 9).getTime();
  for (const p of [a, b]) { await p.clock.setFixedTime(dia(1)); await escolher(p); }
  await adicionar(a, 'Cartas', 'Bellum longum est. Pax venit.');
  for (const [w, tr] of [['Bellum', 'guerra'], ['Pax', 'paz'], ['longum', '']]) {
    await palavra(a, w).click();
    await marcarNivel(a, 1);
    if (tr) await a.fill('#painel input >> nth=0', tr);
    await fecharPainel(a);
  }
  await a.click('nav >> text=Revisar');
  await a.locator('#tela', { hasText: /Latim → Português0 termos para rever e 2 novos.*1 termo ficou de fora/ }).waitFor();
  await a.click('.sentido .botao >> nth=0');
  assert.equal(await a.textContent('.cartao mark'), 'Bellum');
  assert.equal(await a.isVisible('#resposta'), false);
  await a.click('#mostrar');
  assert.match(await a.textContent('#resposta'), /guerra.*De: Cartas/);
  await a.click('[data-nota="3"]');
  await a.locator('.cartao mark', { hasText: 'Pax' }).waitFor();
  await a.keyboard.press('Enter');
  await a.keyboard.press('1');
  // Errou: volta ainda nesta sessão.
  await a.locator('#mostrar').waitFor();
  assert.equal(await a.textContent('.cartao mark'), 'Pax');
  await a.click('#mostrar');
  await a.keyboard.press('3');
  await a.locator('h1', { hasText: 'Pronto por agora' }).waitFor();
  await dropbox(a, b);
  await b.click('nav >> text=Revisar');
  await b.locator('#tela', { hasText: /Latim → PortuguêsNada para revisar agora/ }).waitFor();
  await b.clock.setFixedTime(dia(3));
  await b.click('nav a >> nth=0');
  await b.click('nav >> text=Revisar');
  await b.locator('#tela', { hasText: /Latim → Português2 termos para rever e 0 novos/ }).waitFor();
  await b.click('.sentido .botao >> nth=0');
  await b.click('#mostrar');
  await b.selectOption('#nivel', '5');
  await b.click('[data-nota="4"]');
  await b.locator('#mostrar').waitFor();
  await b.locator('#tela', { hasText: /1 restante/ }).waitFor();
  for (const p of [a, b]) assert.deepEqual(p.erros, []);
});

test('sentido inverso: mostra a tradução, esconde o termo e tem agenda própria', async (t) => {
  const p = await aparelho(t);
  await adicionar(p, 'Hino', 'Einigkeit und Recht, Einigkeit und Freiheit.', 'de');
  await palavra(p, 'Einigkeit').click();
  await marcarNivel(p, 1);
  await p.fill('#painel input >> nth=0', 'união');
  await fecharPainel(p);
  await p.click('nav >> text=Revisar');
  await p.click('a[href="#/revisar/de/inverso"]');
  await p.locator('.cartao h1', { hasText: 'união' }).waitFor();
  assert.equal(await p.textContent('.cartao .frase'), '_____ und Recht, _____ und Freiheit.');
  assert.doesNotMatch(await p.innerText('#tela'), /Einigkeit|Ouvir/);
  await p.click('#mostrar');
  assert.match(await p.innerText('#resposta'), /Einigkeit\n[^]*Einigkeit und Recht[^]*Ouvir/);
  await p.keyboard.press('3');
  await p.locator('h1', { hasText: 'Pronto por agora' }).waitFor();
  await p.click('text=Voltar');
  await p.locator('.sentido', { hasText: 'Português → Alemão' }).locator('text=Nada para revisar').waitFor();
  await p.locator('.sentido', { hasText: 'Alemão → Português' }).locator('text=1 novo').waitFor();
  assert.deepEqual(p.erros, []);
});
