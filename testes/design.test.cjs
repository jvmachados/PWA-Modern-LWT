const { test } = require('node:test');
const assert = require('node:assert/strict');
const { aparelho, adicionar, abrirTexto, palavra, marcarNivel } = require('./ajuda.cjs');

const longo = (n) => Array.from({ length: n }, (_, i) => `Num${'abcdefghij'[i % 10]} ${'verbum '.repeat(40)}`.trim()).join('\n\n');
const css = (p, seletor, prop) => p.evaluate(([s, c]) => getComputedStyle(document.querySelector(s))[c], [seletor, prop]);

test('ajustes de leitura valem na hora e continuam ao reabrir', async (t) => {
  const p = await aparelho(t);
  await adicionar(p, 'T', 'Bellum est.');
  const antes = parseFloat(await css(p, '#texto', 'fontSize'));
  await p.click('#ajustar');
  await p.click('[aria-label="Aumentar a letra"]');
  await p.click('text=Solto');
  await p.click('text=Sépia');
  const tamanho = parseFloat(await css(p, '#texto', 'fontSize'));
  assert.ok(tamanho > antes);
  const fundo = await css(p, 'body', 'backgroundColor');
  assert.equal(fundo, 'rgb(243, 232, 210)');
  await p.reload();
  await p.locator('#texto').waitFor();
  assert.equal(parseFloat(await css(p, '#texto', 'fontSize')), tamanho);
  assert.equal(await css(p, 'body', 'backgroundColor'), fundo);
  await p.click('nav >> text=Ajustes');
  for (let i = 0; i < 3; i++) if (await p.isEnabled('[aria-label="Aumentar a letra"]')) await p.click('[aria-label="Aumentar a letra"]');
  assert.equal(await p.isDisabled('[aria-label="Aumentar a letra"]'), true);
  assert.deepEqual(p.erros, []);
});

test('texto legível em todos os temas (contraste mínimo 4,5)', async (t) => {
  const p = await aparelho(t);
  await adicionar(p, 'T', 'Bellum est.');
  for (const tema of ['claro', 'sepia', 'escuro']) {
    const ruins = await p.evaluate((nome) => {
      document.documentElement.dataset.tema = nome;
      const amostra = document.body.appendChild(document.createElement('i'));
      const cor = (v) => { amostra.style.color = `var(--${v})`; return getComputedStyle(amostra).color.match(/[\d.]+/g).slice(0, 3).map(Number); };
      const luz = (c) => c.map((x) => x / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)).reduce((s, x, i) => s + x * [0.2126, 0.7152, 0.0722][i], 0);
      const pares = [...['fundo', 'caixa', 'nova', 'n0', 'n1', 'n2', 'n3', 'n4'].map((f) => ['texto', f]),
        ['suave', 'fundo'], ['suave', 'caixa'], ['destaque', 'fundo'], ['destaque', 'caixa'], ['sobre', 'destaque']];
      const saida = pares.map(([a, b]) => { const [x, y] = [luz(cor(a)), luz(cor(b))].sort((m, n) => n - m); return [a, b, (x + 0.05) / (y + 0.05)]; }).filter((r) => r[2] < 4.5);
      amostra.remove();
      return saida;
    }, tema);
    assert.deepEqual(ruins, [], tema);
  }
});

test('palavra sem marcação tem fundo próprio, diferente da página e dos níveis', async (t) => {
  const p = await aparelho(t);
  await adicionar(p, 'T', 'Bellum est.');
  const nova = await css(p, '.palavra', 'backgroundColor');
  assert.ok(nova !== 'rgba(0, 0, 0, 0)' && nova !== await css(p, 'body', 'backgroundColor'));
  await palavra(p, 'Bellum').click();
  await marcarNivel(p, 1);
  assert.notEqual(await css(p, '.palavra', 'backgroundColor'), nova);
  await marcarNivel(p, 5);
  assert.equal(await css(p, '.palavra', 'backgroundColor'), 'rgba(0, 0, 0, 0)');
});

test('no celular, o cabeçalho some ao descer e volta ao subir', async (t) => {
  const p = await aparelho(t);
  await p.setViewportSize({ width: 400, height: 700 });
  await adicionar(p, 'T', longo(20));
  const visivel = (sim) => p.waitForFunction((s) => (document.querySelector('header').getBoundingClientRect().bottom > 20) === s, sim);
  await p.mouse.move(200, 400);
  await p.mouse.wheel(0, 900);
  await visivel(false);
  await p.mouse.wheel(0, -200);
  await visivel(true);
  await p.mouse.wheel(0, 900);
  await visivel(false);
  await p.evaluate(() => { location.hash = '#/'; });
  await visivel(true);
});

test('biblioteca: continuar lendo, andamento e selos', async (t) => {
  const p = await aparelho(t);
  await adicionar(p, 'Curto', 'Pax.');
  await adicionar(p, 'Longo', longo(20));
  await p.evaluate(() => scrollTo(0, document.querySelectorAll('#texto p')[10].offsetTop));
  await p.waitForTimeout(700);
  await p.click('nav a >> nth=0');
  await p.locator('.continuar', { hasText: 'Longo' }).waitFor();
  assert.match(await p.getAttribute('.continuar .andamento', 'aria-label'), /^(45|50|55)% lido$/);
  assert.equal(await p.locator('.textos li', { hasText: 'Curto' }).locator('.andamento').count(), 0);
  await p.click('.continuar');
  await p.locator('#texto').waitFor();
  await p.waitForFunction(() => scrollY > 300);
  await p.evaluate(() => scrollTo(0, document.body.scrollHeight));
  await p.waitForTimeout(700);
  await p.click('nav a >> nth=0');
  await p.locator('.continuar', { hasText: 'Curto' }).waitFor(); // o longo terminou
  assert.equal(await p.locator('.textos [aria-label="100% lido"]').count(), 1);
  // Tocar em qualquer parte do cartão abre o texto.
  await p.locator('.textos li', { hasText: 'Longo' }).click({ position: { x: 5, y: 5 } });
  await p.locator('#texto').waitFor();
});
