// O Chrome de teste não tem vozes: aqui elas são de mentira e anotam o que falariam.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { aparelho, adicionar, palavra, marcarNivel, fecharPainel } = require('./ajuda.cjs');

const vozesFalsas = () => {
  window.ditas = [];
  window.segurar = false; // true: a fala começa e não termina
  const voz = (name, lang, localService = true) => ({ name, lang, localService, default: false, voiceURI: name });
  const vozes = [voz('Anna', 'de_DE'), voz('Luca', 'it-IT'), voz('Muda', 'de-AT'), voz('Quebrada', 'fr-FR'), voz('German+Adam espeak-ng', 'de')];
  let atual = null;
  let ouvinte;
  window.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } };
  Object.defineProperty(window, 'speechSynthesis', { value: {
    getVoices: () => (window.semVozes ? [] : vozes),
    addEventListener: (_, f) => { ouvinte = f; window.avisarVozes = () => ouvinte(); },
    speak(f) {
      atual = f;
      window.ditas.push({ texto: f.text, voz: f.voice.name, lang: f.lang, ritmo: f.rate });
      if (f.voice.name === 'Muda') return;
      setTimeout(() => {
        if (atual !== f) return;
        if (f.voice.name === 'Quebrada') return f.onerror({ error: 'voice-unavailable' });
        f.onstart?.();
        if (!window.segurar) setTimeout(() => { if (atual === f) { atual = null; f.onend(); } }, 30);
      }, 5);
    },
    cancel() { const f = atual; atual = null; if (f) setTimeout(() => f.onerror({ error: 'interrupted' }), 5); },
  } });
};
const ditas = (p) => p.evaluate(() => window.ditas);
const esperarFalas = (p, n) => p.waitForFunction((q) => window.ditas.length >= q, n);

test('lê o texto inteiro, frase por frase, e fecha a barra no fim', async (t) => {
  const p = await aparelho(t, vozesFalsas);
  await adicionar(p, 'A', 'Dr. Müller kam. Er\nging.\n\nEnde!', 'de');
  await p.click('#ouvir');
  await esperarFalas(p, 3);
  await p.locator('#tocador').waitFor({ state: 'detached' });
  const falas = await ditas(p);
  assert.deepEqual(falas.map((f) => f.texto), ['Dr. Müller kam.', 'Er ging.', 'Ende!']);
  assert.deepEqual([falas[0].voz, falas[0].lang], ['Anna', 'de-DE']);
  assert.deepEqual(p.erros, []);
});

test('pausar, continuar a mesma frase, avançar e mudar a velocidade', async (t) => {
  const p = await aparelho(t, vozesFalsas);
  await adicionar(p, 'B', 'Eins hier. Zwei hier. Drei hier.', 'de');
  await p.evaluate(() => { window.segurar = true; });
  await p.click('#ouvir');
  await esperarFalas(p, 1);
  const destaque = () => p.evaluate(() => [...CSS.highlights.get('falando')].map(String).join());
  assert.equal(await destaque(), 'Eins hier.');
  await p.click('text=Pausar');
  await p.click('text=Continuar');
  await esperarFalas(p, 2);
  await p.click('[aria-label="Próxima frase"]');
  await esperarFalas(p, 3);
  assert.equal(await destaque(), 'Zwei hier.');
  await p.selectOption('#tocador select', '0.7');
  await esperarFalas(p, 4);
  const falas = await ditas(p);
  assert.deepEqual(falas.map((f) => f.texto), ['Eins hier.', 'Eins hier.', 'Zwei hier.', 'Zwei hier.']);
  assert.equal(falas[3].ritmo, 0.7);
  // Tocar numa palavra pausa; marcar o nível não tira o destaque; sair da tela encerra.
  await palavra(p, 'Drei').click();
  await p.locator('#tocador', { hasText: 'Continuar' }).waitFor();
  await marcarNivel(p, 2);
  assert.equal(await destaque(), 'Zwei hier.');
  await p.click('text=Ler daqui');
  await esperarFalas(p, 5);
  assert.equal((await ditas(p))[4].texto, 'Drei hier.');
  await p.click('nav a >> nth=0');
  await p.locator('#tocador').waitFor({ state: 'detached' });
  assert.deepEqual(p.erros, []);
});

test('latim sem voz: avisa, não lê; com substituta escolhida, lê sem mácrons', async (t) => {
  const p = await aparelho(t, vozesFalsas);
  await adicionar(p, 'C', 'Gallia est dīvīsa. Bellum est.');
  await p.click('#ouvir');
  await p.locator('#aviso', { hasText: 'Não há voz para Latim' }).waitFor();
  assert.deepEqual(await ditas(p), []);
  await p.click('nav >> text=Ajustes');
  await p.locator('#vozes', { hasText: 'não tem voz para Latim' }).waitFor();
  await p.selectOption('#voz-la', 'Luca');
  await p.locator('.voz', { has: p.locator('#voz-la') }).locator('button').click();
  await esperarFalas(p, 1);
  await p.click('nav a >> nth=0');
  await p.click('.textos a >> nth=0');
  await palavra(p, 'dīvīsa').click();
  await p.click('text=Ouvir frase');
  await esperarFalas(p, 2);
  const [, fala] = await ditas(p);
  assert.deepEqual([fala.texto, fala.voz], ['Gallia est divisa.', 'Luca']);
  await p.click('text=Ouvir termo');
  await esperarFalas(p, 3);
  assert.equal((await ditas(p))[2].texto, 'divisa');
});

test('voz listada mas não instalada gera aviso, com erro ou em silêncio', async (t) => {
  const p = await aparelho(t, vozesFalsas);
  await p.click('nav >> text=Ajustes');
  await p.selectOption('#voz-de', 'Quebrada');
  const testar = p.locator('.voz', { has: p.locator('#voz-de') }).locator('button');
  await testar.click();
  await p.locator('#aviso', { hasText: 'não está instalada' }).waitFor();
  await p.selectOption('#voz-de', 'Muda');
  await testar.click();
  await p.locator('#aviso', { hasText: 'a voz não respondeu' }).waitFor({ timeout: 11000 });
});

test('nenhuma voz no sistema, e vozes que chegam depois', async (t) => {
  const p = await aparelho(t, vozesFalsas);
  await p.evaluate(() => { window.semVozes = true; });
  await p.click('nav >> text=Ajustes');
  await p.locator('#vozes', { hasText: '--enable-speech-dispatcher' }).waitFor();
  // As vozes chegaram atrasadas: a tela se atualiza sozinha e esconde as variações do eSpeak.
  await p.evaluate(() => { window.semVozes = false; window.avisarVozes(); });
  await p.locator('#voz-de').waitFor();
  assert.equal(await p.locator('#voz-de option', { hasText: 'Adam' }).count(), 0);
  assert.equal(await p.locator('#voz-de option', { hasText: 'Anna' }).count(), 1);
});

test('ouvir a frase no flashcard', async (t) => {
  const p = await aparelho(t, vozesFalsas);
  await adicionar(p, 'D', 'Das Haus ist alt.', 'de');
  await palavra(p, 'Haus').click();
  await marcarNivel(p, 1);
  await p.fill('#painel input >> nth=0', 'casa');
  await fecharPainel(p);
  await p.click('nav >> text=Revisar');
  await p.click('.sentido .botao >> nth=0');
  await p.click('.cartao button');
  await esperarFalas(p, 1);
  assert.equal((await ditas(p))[0].texto, 'Das Haus ist alt.');
});

test('o aviso fecha com um toque, ao trocar de tela ou sozinho', async (t) => {
  const p = await aparelho(t, vozesFalsas);
  await adicionar(p, 'L', 'Pax est.');
  const aviso = p.locator('#aviso');
  await p.click('#ouvir');
  await p.click('[aria-label="Fechar aviso"]');
  await aviso.waitFor({ state: 'hidden' });
  await p.click('#ouvir');
  await aviso.waitFor();
  await p.click('nav >> text=Revisar');
  await aviso.waitFor({ state: 'hidden' });
  await p.goBack();
  await p.click('#ouvir');
  await aviso.waitFor();
  await aviso.waitFor({ state: 'hidden', timeout: 11500 });
});
