const { test } = require('node:test');
const assert = require('node:assert/strict');
const { aparelho, escolher, adicionar, abrirTexto, palavra, nivel, marcarNivel, fecharPainel, sincronizar, lerPasta, porNaPasta, dropbox } = require('./ajuda.cjs');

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

test('abre sem internet', async (t) => {
  const p = await aparelho(t);
  await adicionar(p, 'S', 'Sine rete.');
  await p.evaluate(() => navigator.serviceWorker.ready);
  await p.context().setOffline(true);
  await p.reload();
  await palavra(p, 'rete').waitFor();
});
