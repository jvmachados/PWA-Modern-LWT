import { test } from 'node:test';
import assert from 'node:assert/strict';
import { responder, agendar, montarFila, prazo, NOVO } from '../repeticao.js';
import { montar, itensParaRevisar } from '../estado.js';
import { destacar, comLacuna } from '../palavras.js';
import { IDIOMAS } from '../idiomas.js';

const dia = (n, h = 9) => new Date(2027, 0, n, h).getTime();
const rev = (n, nota, h = 9, id = `${n}-${h}`) => ({ id, quando: new Date(dia(n, h)).toISOString(), hora: dia(n, h), nota });

test('acertos em dia aumentam o prazo; errar recomeça', () => {
  let c = responder(NOVO, 3, dia(1));
  const prazos = [c.intervalo];
  let hoje = 1;
  for (let i = 0; i < 4; i++) { hoje += c.intervalo; c = responder(c, 3, dia(hoje)); prazos.push(c.intervalo); }
  assert.deepEqual(prazos, [2, 5, 13, 33, 83]);
  const errou = responder(c, 1, dia(hoje + 83));
  assert.equal(errou.intervalo, 0);
  assert.equal(errou.vence - errou.ultima, 600000);
  assert.ok(errou.facilidade < c.facilidade);
});
test('difícil < bom < fácil, sempre', () => {
  for (const intervalo of [0, 1, 2, 7, 40]) for (const facilidade of [1.3, 2.5]) {
    const c = { ...NOVO, intervalo, facilidade, ultima: dia(1), primeira: dia(1) };
    const [d, b, f] = [2, 3, 4].map((n) => responder(c, n, dia(1 + intervalo)).intervalo);
    assert.ok(d < b && b < f, `${intervalo}: ${d} ${b} ${f}`);
    if (intervalo) assert.ok(d > intervalo);
  }
});
test('vence pelo dia do calendário, não por 24 horas', () => {
  assert.equal(responder(NOVO, 2, dia(1, 23)).vence, new Date(2027, 0, 2).getTime());
});
test('mesma palavra revisada nos dois aparelhos no mesmo dia não dispara o prazo', () => {
  const antes = [rev(1, 3), rev(3, 3)];
  const uma = agendar([...antes, rev(8, 3, 9)]);
  const duas = agendar([...antes, rev(8, 3, 9), rev(8, 3, 20)]);
  assert.equal(duas.intervalo, uma.intervalo);
  assert.equal(duas.facilidade, uma.facilidade);
  assert.equal(agendar([...antes, rev(8, 3, 9), rev(8, 1, 20)]).intervalo, 0);
});
test('a ordem de leitura dos arquivos não muda o resultado', () => {
  const l = [rev(1, 3), rev(3, 1), rev(3, 3, 10), rev(5, 4)];
  assert.deepEqual(agendar(l.toReversed()), agendar(l));
});
test('revisar antes da hora nunca encurta nem infla o prazo', () => {
  const c = { ...NOVO, intervalo: 30, ultima: dia(1), primeira: dia(1) };
  assert.equal(responder(c, 3, dia(2)).intervalo, 30);
  assert.equal(responder(c, 2, dia(20)).intervalo, 30);
});
test('relógio andando para trás e prazos enormes não quebram', () => {
  const c = { ...NOVO, intervalo: 1500, ultima: dia(10), primeira: dia(1) };
  assert.equal(responder(c, 3, dia(5)).intervalo, 1500);
  assert.equal(responder(c, 4, dia(2000)).intervalo, 1825);
});
test('fila: limite de novos, aprendidas e sem tradução fora', () => {
  const item = (chave, campos, revisoes = [], criado = chave) => ({ termo: { chave, nivel: 1, traducao: 'x', ...campos }, revisoes, criado });
  const f = montarFila([item('c'), item('a'), item('b'), item('hoje', {}, [rev(5, 3, 8)]), item('vencido', {}, [rev(1, 3)]),
    item('errado', {}, [rev(4, 1), rev(5, 1)]), item('aprendida', { nivel: 5 }), item('vazia', { traducao: ' ' }),
    item('fora', { excluido: true })], dia(5), 3);
  const nomes = (l) => l.map((i) => i.termo.chave);
  assert.deepEqual([nomes(f.novos), nomes(f.vencidos), nomes(f.errados), f.semTraducao], [['a', 'b'], ['vencido'], ['errado'], 1]);
});
test('a mesma revisão em dois arquivos conta uma vez', () => {
  const base = { aparelho: 'pc', idioma: 'la', termo: 'pax' };
  const linha = (e) => `${JSON.stringify(e)}\n`;
  const r = linha({ ...base, ...rev(1, 3), tipo: 'revisao' });
  const t = linha({ ...base, id: 't', quando: '2027-01-01T00:00:00.000Z', tipo: 'termo', campos: { nivel: 1, traducao: 'paz' } });
  assert.equal(itensParaRevisar(montar([t + r, r]), 'la')[0].revisoes.length, 1);
});
test('prazos escritos por extenso', () => {
  assert.deepEqual([0, 1, 5, 31, 90, 365, 730].map((intervalo) => prazo({ intervalo })),
    ['10 min', '1 dia', '5 dias', '1 mês', '3 meses', '1 ano', '2 anos']);
});
test('destaque do termo na frase', () => {
  const ver = (frase, chave, escrito) => { const d = destacar(frase, { chave, escrito }, IDIOMAS.la); return d && frase.slice(...d); };
  assert.equal(ver('Hic est Bellum.', 'bellum', 'bellum'), 'Bellum');
  assert.equal(ver('Magna res publica est.', 'res publica', 'res publica'), 'res publica');
  assert.equal(ver('Senatus Populusque.', 'populus', 'Populus'), 'Populus');
  assert.equal(ver('Nihil.', 'bellum', 'bellum'), null);
});
test('lacuna esconde todas as ocorrências, e nada se não achar', () => {
  const ver = (frase, chave, escrito, i = 'la') => comLacuna(frase, { chave, escrito }, IDIOMAS[i]);
  assert.equal(ver('Bellum bellō, bellum pacī.', 'bellum', 'bellum'), '_____ bellō, _____ pacī.');
  assert.equal(ver('Einigkeit macht stark.', 'einigkeit', 'Einigkeit', 'de'), '_____ macht stark.');
  assert.equal(ver('Magna res publica, res publica!', 'res publica', 'res publica'), 'Magna _____, _____!');
  assert.equal(ver('Senatus Populusque.', 'populus', 'Populus'), 'Senatus _____que.');
  assert.equal(ver('Nihil.', 'bellum', 'bellum'), null);
});
test('cada sentido tem sua agenda, e o inverso exige tradução', () => {
  const l = (e) => `${JSON.stringify({ aparelho: 'pc', idioma: 'la', termo: 'pax', ...e })}\n`;
  const s = montar([l({ ...rev(1, 3), tipo: 'revisao' }) + l({ ...rev(1, 1, 10), tipo: 'revisao-inversa' })
    + l({ id: 't', quando: '2027-01-01T00:00:00.000Z', tipo: 'termo', campos: { nivel: 1, notas: 'só nota' } })]);
  assert.deepEqual(itensParaRevisar(s, 'la')[0].revisoes.map((r) => r.nota), [3]);
  assert.deepEqual(itensParaRevisar(s, 'la', true)[0].revisoes.map((r) => r.nota), [1]);
  assert.equal(montarFila(itensParaRevisar(s, 'la'), dia(9), 20).vencidos.length, 1);
  assert.equal(montarFila(itensParaRevisar(s, 'la', true), dia(9), 20, true).semTraducao, 1);
});
