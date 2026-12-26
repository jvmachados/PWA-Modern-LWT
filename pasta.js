// Única parte do app que fala com a pasta do aparelho.
// Se um dia o app virar APK, só este arquivo precisa mudar.

export const suportado = () => 'showDirectoryPicker' in window;

export const escolher = () =>
  window.showDirectoryPicker({ id: 'leitor', mode: 'readwrite', startIn: 'documents' });

// Respostas possíveis: 'granted' (liberado), 'prompt' (precisa perguntar), 'denied' (negado).
export const permissao = (raiz) => raiz.queryPermission({ mode: 'readwrite' });
export const pedirPermissao = (raiz) => raiz.requestPermission({ mode: 'readwrite' });

async function arquivoEm(raiz, caminho, criar) {
  const partes = caminho.split('/');
  const nome = partes.pop();
  let pasta = raiz;
  for (const parte of partes) pasta = await pasta.getDirectoryHandle(parte, { create: criar });
  return pasta.getFileHandle(nome, { create: criar });
}

const assinar = (arquivo) => `${arquivo.size}:${arquivo.lastModified}`;

// Erros sobem: "não consegui ler" nunca é confundido com "está vazio".
export async function ler(raiz, caminho) {
  const arquivo = await (await arquivoEm(raiz, caminho, false)).getFile();
  return { conteudo: await arquivo.text(), assinatura: assinar(arquivo) };
}

export async function gravar(raiz, caminho, conteudo) {
  const escrita = await (await arquivoEm(raiz, caminho, true)).createWritable();
  await escrita.write(conteudo);
  await escrita.close();
  const lido = await ler(raiz, caminho);
  if (lido.conteudo !== conteudo) throw new Error(`O arquivo ${caminho} foi gravado, mas a leitura não confere.`);
  return lido.assinatura;
}

// Gravações: arquivos grandes, abertos direto da pasta sem passar inteiros pela memória.
export const abrirAudio = async (raiz, caminho) => (await arquivoEm(raiz, caminho, false)).getFile();
export async function gravarAudio(raiz, caminho, arquivo) {
  const escrita = await (await arquivoEm(raiz, caminho, true)).createWritable();
  await escrita.write(arquivo);
  await escrita.close();
  if ((await abrirAudio(raiz, caminho)).size !== arquivo.size) throw new Error(`A gravação ${caminho} não foi salva por inteiro.`);
}

// Lista os arquivos do app: caminho → assinatura (tamanho e data), para reler só o que mudou.
export async function listar(raiz) {
  const achados = new Map();
  const percorrer = async (pasta, prefixo) => {
    for await (const [nome, item] of pasta.entries()) {
      const caminho = prefixo + nome;
      if (item.kind === 'directory') await percorrer(item, `${caminho}/`);
      else if (/^(alteracoes\/.*\.jsonl|textos\/.*\.txt)$/.test(caminho)) achados.set(caminho, assinar(await item.getFile()));
    }
  };
  for (const nome of ['alteracoes', 'textos']) {
    await percorrer(await raiz.getDirectoryHandle(nome, { create: true }), `${nome}/`);
  }
  return achados;
}
