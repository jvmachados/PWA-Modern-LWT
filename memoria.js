// Memória do navegador (IndexedDB). "memoria" guarda a pasta escolhida, o nome do aparelho e
// preferências locais. "audios" guarda gravações só até irem para a pasta. "arquivos" é uma cópia dos dados, para ler e editar sem depender da pasta.

const abrir = () => new Promise((ok, falha) => {
  const pedido = indexedDB.open('leitor', 3);
  pedido.onupgradeneeded = () => {
    for (const nome of ['memoria', 'arquivos', 'audios']) {
      if (!pedido.result.objectStoreNames.contains(nome)) pedido.result.createObjectStore(nome);
    }
  };
  pedido.onsuccess = () => ok(pedido.result);
  pedido.onerror = () => falha(pedido.error);
});

async function usar(gaveta, modo, acao) {
  const banco = await abrir();
  try {
    return await new Promise((ok, falha) => {
      const transacao = banco.transaction(gaveta, modo);
      const pedido = acao(transacao.objectStore(gaveta));
      transacao.oncomplete = () => ok(pedido?.result);
      transacao.onerror = transacao.onabort = () => falha(transacao.error);
    });
  } finally {
    banco.close();
  }
}

export const lembrar = (chave) => usar('memoria', 'readonly', (m) => m.get(chave));
export const guardar = (chave, valor) => usar('memoria', 'readwrite', (m) => m.put(valor, chave));

export async function todosArquivos() {
  const mapa = new Map();
  await usar('arquivos', 'readonly', (a) => {
    a.openCursor().onsuccess = ({ target: { result: c } }) => { if (c) { mapa.set(c.key, c.value); c.continue(); } };
  });
  return mapa;
}

// Lê e regrava num passo só, para que duas abas não percam alterações uma da outra.
// mudar(registro ou undefined) devolve o novo registro; undefined deixa como está.
export const mudarArquivo = (caminho, mudar) => usar('arquivos', 'readwrite', (a) => {
  a.get(caminho).onsuccess = ({ target }) => {
    const novo = mudar(target.result);
    if (novo) a.put(novo, caminho);
  };
});
export const apagarArquivo = (caminho) => usar('arquivos', 'readwrite', (a) => a.delete(caminho));

export const guardarAudio = (caminho, arquivo) => usar('audios', 'readwrite', (a) => a.put(arquivo, caminho));
export const pegarAudio = (caminho) => usar('audios', 'readonly', (a) => a.get(caminho));
export const apagarAudio = (caminho) => usar('audios', 'readwrite', (a) => a.delete(caminho));
export const audiosPendentes = () => usar('audios', 'readonly', (a) => a.getAllKeys());
