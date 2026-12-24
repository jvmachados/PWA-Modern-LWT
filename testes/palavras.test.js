import { test } from 'node:test';
import assert from 'node:assert/strict';
import { separar, frases, fraseEm, paragrafos, limparTexto, chaveDe, termoSelecionado, acharExpressoes, trechosDeFala } from '../palavras.js';
import { IDIOMAS, linkDe, enderecoValido } from '../idiomas.js';

const { de, la } = IDIOMAS;
const fr = { codigo: 'fr', apostrofoSepara: true };
const textos = (t, i) => separar(t, i).map((p) => p.texto);
const chaves = (t, i) => separar(t, i).map((p) => p.chave);
const emFrases = (t, i) => frases(t, i).map(([a, b]) => t.slice(a, b));

test('alemão: pontuação, números, hífen e apóstrofo', () => {
  assert.deepEqual(textos('„Grüße!“, sagte er 1945. Geht’s gut? Die E-Mail – ja.', de),
    ['Grüße', 'sagte', 'er', 'Geht’s', 'gut', 'Die', 'E-Mail', 'ja']);
});
test('alemão: maiúscula não conta; trema e ß contam', () => {
  assert.equal(chaveDe('Gehen', de), chaveDe('gehen', de));
  assert.notEqual(chaveDe('schon', de), chaveDe('schön', de));
  assert.notEqual(chaveDe('Masse', de), chaveDe('Maße', de));
  assert.equal(chaveDe("geht's", de), chaveDe('Geht’s', de));
});
test('acento composto e simples são a mesma palavra', () => {
  assert.deepEqual(chaves('scho\u0308n', de), chaves('schön', de));
  assert.deepEqual(textos(limparTexto('Donau\u00ADdampf'), de), ['Donaudampf']);
});
test('latim: mácrons, acentos e ligaduras não contam; u/v contam', () => {
  assert.deepEqual(chaves('Amō dīvīsa cælum Dóminus', la), ['amo', 'divisa', 'caelum', 'dominus']);
  assert.notEqual(chaveDe('uia', la), chaveDe('via', la));
  assert.deepEqual(textos('Senatus Populusque', la), ['Senatus', 'Populusque']);
});
test('francês: elisão separa, aujourd’hui não', () => {
  assert.deepEqual(textos("L'homme d’aujourd'hui, aujourd’hui", fr), ["L'", 'homme', 'd’', "aujourd'", 'hui', 'aujourd’hui']);
});
test('posições apontam para o texto certo', () => {
  const t = "C'est  l’été, n'est-ce pas?";
  for (const p of separar(t, fr)) assert.equal(t.slice(p.ini, p.fim), p.texto);
});
test('frases: abreviações, datas, iniciais e aspas', () => {
  assert.deepEqual(emFrases('Dr. Müller kam am 3. Oktober. Er sagte: „Gut.“ Dann ging er.', de),
    ['Dr. Müller kam am 3. Oktober.', 'Er sagte: „Gut.“', 'Dann ging er.']);
  assert.deepEqual(emFrases('C. Iulius Caesar venit. Cn. Pompeius fugit!  Quid?', la),
    ['C. Iulius Caesar venit.', 'Cn. Pompeius fugit!', 'Quid?']);
  assert.deepEqual(emFrases('Es war 1945. Der Krieg war aus.', de).length, 2);
});
test('frase de contexto contém o termo e nunca é gigante', () => {
  const t = 'Uma aqui. Gallia est\nomnis divisa. Fim.';
  const p = separar(t, la).find((x) => x.texto === 'omnis');
  assert.equal(fraseEm(t, la, p.ini, p.fim), 'Gallia est omnis divisa.');
  const longo = `${'lorem ipsum '.repeat(300)}ALVO ${'dolor sit '.repeat(300)}`;
  const f = fraseEm(longo, la, longo.indexOf('ALVO'), longo.indexOf('ALVO') + 4);
  assert.ok(f.includes('ALVO') && f.length <= 420, `${f.length}`);
});
test('parágrafos: linha em branco separa, quebra simples não', () => {
  assert.deepEqual(paragrafos('a\r\nb\r\n\r\n  \r\nc\n'), ['a\nb', 'c']);
});
test('seleção: pedaço de uma palavra, ou várias completadas', () => {
  const t = 'Senatus Populusque Romanus';
  const ps = separar(t, la);
  assert.equal(termoSelecionado(t, ps, la, 8, 15).chave, 'populus');
  assert.equal(termoSelecionado(t, ps, la, 10, 21).chave, 'populusque romanus');
  assert.equal(termoSelecionado(t, ps, la, 7, 8), null);
});
test('expressões: vale a mais longa, também atravessando quebra de linha', () => {
  const ps = separar('Magna res publica\nRomana et res publica', la);
  assert.deepEqual(acharExpressoes(ps, ['res publica', 'res publica romana', 'magna']),
    [{ chave: 'res publica romana', de: 1, ate: 3 }, { chave: 'res publica', de: 5, ate: 6 }]);
});
test('links de dicionário', () => {
  assert.equal(linkDe('https://x.org/{termo}', 'schön & gut'), 'https://x.org/sch%C3%B6n%20%26%20gut');
  assert.equal(enderecoValido('javascript:alert({termo})'), false);
  for (const i of [de, la]) for (const d of i.dicionarios) assert.ok(enderecoValido(d.url));
});
test('trechos de fala: curtos, sem perder nem repetir palavras', () => {
  const longa = `${'Longissima oratio sine fine, '.repeat(20)}finis. Brevis.\n* * *`;
  const partes = trechosDeFala(longa, la).map(([a, b]) => longa.slice(a, b));
  assert.ok(partes.every((x) => x.length <= 180));
  assert.deepEqual(partes.flatMap((x) => textos(x, la)), textos(longa, la));
  assert.equal(trechosDeFala('* * *', la).length, 0);
  assert.equal(trechosDeFala('x'.repeat(500), la).length, 3);
});
