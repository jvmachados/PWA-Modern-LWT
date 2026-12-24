import { test } from 'node:test';
import assert from 'node:assert/strict';
import { montar, termoDe, unir, linhasValidas, proximaHora, novoEstado, aplicar, listarTermos } from '../estado.js';

let n = 0;
const ev = (aparelho, seg, campos, termo = 'bellum') => ({ id: `e${n++}`, quando: `2026-12-24T10:00:${String(seg).padStart(2, '0')}.000Z`,
  aparelho, tipo: 'termo', idioma: 'la', termo, campos });
const arq = (...evs) => evs.map((e) => `${JSON.stringify(e)}\n`).join('');
const ver = (...arquivos) => termoDe(montar(arquivos), 'la', 'bellum');

test('campos diferentes editados offline se somam', () => {
  const t = ver(arq(ev('pc', 1, { nivel: 1, traducao: 'guerra' }), ev('pc', 5, { notas: 'neutro' })), arq(ev('cel', 4, { nivel: 3 })));
  assert.deepEqual([t.nivel, t.traducao, t.notas], [3, 'guerra', 'neutro']);
});
test('mesmo campo: vale o mais recente, em qualquer ordem de leitura', () => {
  const evs = [ev('pc', 1, { nivel: 1 }), ev('cel', 3, { nivel: 4 }), ev('pc', 2, { nivel: 2, notas: 'x' }), ev('cel', 3, { excluido: false })];
  const ordens = (l) => l.length < 2 ? [l] : l.flatMap((x, i) => ordens(l.toSpliced(i, 1)).map((r) => [x, ...r]));
  for (const o of ordens(evs)) {
    const t = ver(arq(...o));
    assert.deepEqual([t.nivel, t.notas], [4, 'x']);
  }
});
test('empate exato de horário dá o mesmo resultado nos dois aparelhos', () => {
  const a = arq(ev('pc', 1, { nivel: 2 }));
  const b = arq(ev('cel', 1, { nivel: 5 }));
  assert.equal(ver(a, b).nivel, ver(b, a).nivel);
});
test('remover e marcar de novo', () => {
  const [a, b, c] = [ev('pc', 1, { nivel: 2 }), ev('cel', 2, { excluido: true }), ev('pc', 3, { excluido: false, nivel: 1 })];
  assert.equal(ver(arq(a), arq(b)), null);
  assert.equal(ver(arq(a, c), arq(b)).nivel, 1);
});
test('arquivo cortado, repetido ou cópia em conflito não perde nem duplica', () => {
  const [a, b, c] = [ev('pc', 1, { nivel: 1 }), ev('pc', 2, { nivel: 2 }), ev('pc', 3, { nivel: 3 })];
  const cortado = arq(a, b).slice(0, -20);
  assert.equal(linhasValidas(cortado).length, 1);
  assert.equal(linhasValidas(unir(cortado, arq(b, c))).length, 3);
  assert.equal(unir(arq(a, b), arq(a, b)), arq(a, b));
});
test('relógio errado: a edição feita depois de ver a outra sempre vence', () => {
  const e = novoEstado();
  aplicar(e, { ...ev('cel', 1, { nivel: 5 }), quando: '2030-01-01T00:00:00.000Z' });
  aplicar(e, { ...ev('pc', 1, { nivel: 2 }), quando: proximaHora(e, Date.parse('2026-12-24')) });
  assert.equal(termoDe(e, 'la', 'bellum').nivel, 2);
});
test('tipo desconhecido é ignorado e termos não vazam entre idiomas', () => {
  const s = montar([arq({ ...ev('pc', 1, {}), tipo: 'futuro' }, ev('pc', 1, { nivel: 1 }))]);
  assert.equal(listarTermos(s, 'de').length, 0);
  assert.equal(listarTermos(s, 'la').length, 1);
});
