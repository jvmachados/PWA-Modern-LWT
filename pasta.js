// Única parte do app que fala com a pasta do aparelho.
// Se um dia o app virar APK, só este arquivo precisa mudar.

export const suportado = () => 'showDirectoryPicker' in window;

export const escolher = () =>
  window.showDirectoryPicker({ id: 'leitor', mode: 'readwrite', startIn: 'documents' });

// Respostas possíveis: 'granted' (liberado), 'prompt' (precisa perguntar), 'denied' (negado).
export const permissao = (pasta) => pasta.queryPermission({ mode: 'readwrite' });
export const pedirPermissao = (pasta) => pasta.requestPermission({ mode: 'readwrite' });

// Devolve null só quando o arquivo não existe. Qualquer outro erro sobe,
// para nunca confundir "não consegui ler" com "está vazio" e apagar dados.
export async function ler(pasta, nome) {
  try {
    const arquivo = await (await pasta.getFileHandle(nome)).getFile();
    return await arquivo.text();
  } catch (erro) {
    if (erro.name === 'NotFoundError') return null;
    throw erro;
  }
}

export async function gravar(pasta, nome, conteudo) {
  const arquivo = await pasta.getFileHandle(nome, { create: true });
  const escrita = await arquivo.createWritable();
  await escrita.write(conteudo);
  await escrita.close();
  if (await ler(pasta, nome) !== conteudo) {
    throw new Error(`O arquivo ${nome} foi gravado, mas a leitura não confere.`);
  }
}

export async function listar(pasta) {
  const nomes = [];
  for await (const [nome, item] of pasta.entries()) {
    if (item.kind === 'file') nomes.push(nome);
  }
  return nomes.sort();
}
