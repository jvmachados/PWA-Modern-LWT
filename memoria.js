// Pequena memória do próprio navegador (IndexedDB): lembra a pasta escolhida
// e o nome deste aparelho. Nada daqui vai para a pasta sincronizada.

const abrir = () => new Promise((ok, falha) => {
  const pedido = indexedDB.open('leitor', 1);
  pedido.onupgradeneeded = () => pedido.result.createObjectStore('memoria');
  pedido.onsuccess = () => ok(pedido.result);
  pedido.onerror = () => falha(pedido.error);
});

async function usar(modo, acao) {
  const banco = await abrir();
  try {
    return await new Promise((ok, falha) => {
      const transacao = banco.transaction('memoria', modo);
      const pedido = acao(transacao.objectStore('memoria'));
      transacao.oncomplete = () => ok(pedido.result);
      transacao.onerror = transacao.onabort = () => falha(transacao.error);
    });
  } finally {
    banco.close();
  }
}

export const lembrar = (chave) => usar('readonly', (m) => m.get(chave));
export const guardar = (chave, valor) => usar('readwrite', (m) => m.put(valor, chave));
