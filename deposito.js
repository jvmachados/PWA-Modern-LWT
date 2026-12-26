// Guarda as alterações e troca dados com a pasta. Regra de ouro: cada aparelho só grava
// em alteracoes/<seu nome>/. Textos nunca são regravados: editar cria um arquivo novo.
import * as disco from './pasta.js';
import { lembrar, guardar, todosArquivos, mudarArquivo, apagarArquivo,
  guardarAudio, pegarAudio, apagarAudio, audiosPendentes } from './memoria.js';
import { montar, aplicar, unir, linhasValidas, novoEstado, proximaHora } from './estado.js';

export let estado = novoEstado();
let aparelho = '';

const novoId = (n) => crypto.randomUUID().replaceAll('-', '').slice(0, n);
const meu = (caminho) => caminho.startsWith(`alteracoes/${aparelho}/`);
const ehAlteracao = (caminho) => caminho.endsWith('.jsonl');

// Registrar e recarregar fazem fila; senão, uma marcação feita durante a recarga sumiria da tela.
let fila = Promise.resolve();
const naVez = (acao) => {
  const resultado = fila.then(acao);
  fila = resultado.catch(() => {});
  return resultado;
};

export const recarregar = () => naVez(async () => {
  const arquivos = await todosArquivos();
  estado = montar([...arquivos].filter(([c]) => ehAlteracao(c)).map(([, r]) => r.conteudo));
});

export async function iniciar() {
  aparelho = await lembrar('aparelho');
  if (!aparelho) {
    aparelho = `${/Android/.test(navigator.userAgent) ? 'celular' : 'computador'}-${novoId(4)}`;
    await guardar('aparelho', aparelho);
  }
  await recarregar();
}

const acrescentar = (eventos) => {
  const linhas = eventos.map((e) => `${JSON.stringify(e)}\n`).join('');
  return mudarArquivo(`alteracoes/${aparelho}/${new Date().toISOString().slice(0, 7)}.jsonl`, (r) =>
    ({ ...r, conteudo: (r?.conteudo ?? '') + linhas, pendente: true }));
};

// Ex.: registrar({ tipo: 'termo', idioma: 'la', termo: 'bellum' }, { nivel: 3 })
export async function registrar(alvo, campos) {
  await naVez(async () => {
    const evento = { id: novoId(12), quando: proximaHora(estado), aparelho, ...alvo, campos };
    await acrescentar([evento]);
    aplicar(estado, evento);
  });
  dispatchEvent(new Event('alterado'));
}

const apelido = (texto) => texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'texto';

const novoCaminho = (pasta, idioma, titulo, final) =>
  `${pasta}/${apelido(estado.idiomas.get(idioma).campos.nome)}/${apelido(titulo)}-${novoId(6)}${final}`;

async function criarArquivo(idioma, titulo, final, conteudo) {
  const caminho = novoCaminho('textos', idioma, titulo, final);
  await mudarArquivo(caminho, () => ({ conteudo, pendente: true }));
  return caminho;
}

// Sem id, cria um texto; com id, grava só o que mudou.
// traducao e audio: undefined deixa como está; vazio ou null remove.
export async function salvarTexto({ id, titulo, idioma, conteudo, traducao, audio }) {
  const atual = id ? estado.textos.get(id).campos : {};
  const campos = {};
  if (titulo !== atual.titulo) campos.titulo = titulo;
  if (idioma !== atual.idioma) campos.idioma = idioma;
  if (!id || conteudo !== await conteudoDe(atual)) {
    campos.arquivo = await criarArquivo(idioma, titulo, '.txt', conteudo);
  }
  if (traducao !== undefined && traducao !== (await traducaoDe(atual) ?? '')) {
    campos.traducao = traducao ? await criarArquivo(idioma, titulo, '.pt.txt', traducao) : null;
  }
  if (audio) {
    const final = audio.name.match(/\.(mp3|m4a|ogg|opus|wav)$/i)?.[0].toLowerCase();
    if (!final) throw new Error('Escolha um arquivo de áudio .mp3, .m4a, .ogg, .opus ou .wav.');
    const arquivo = novoCaminho('audios', idioma, titulo, final);
    await guardarAudio(arquivo, audio);
    campos.audio = { arquivo, nome: audio.name, tamanho: audio.size };
  } else if (audio === null && atual.audio) campos.audio = null;
  const texto = id ?? novoId(12);
  if (Object.keys(campos).length) await registrar({ tipo: 'texto', texto }, campos);
  return texto;
}

// null: o registro já chegou, mas o arquivo do texto ainda não.
export const conteudoDe = async (texto) => (await todosArquivos()).get(texto.arquivo)?.conteudo ?? null;
export const traducaoDe = async (texto) => (await todosArquivos()).get(texto.traducao)?.conteudo ?? null;

// Abre a gravação: da cópia temporária, se ainda não foi para a pasta, ou direto da pasta.
export async function audioDe({ arquivo, tamanho }) {
  const local = await pegarAudio(arquivo);
  if (local) return local;
  const raiz = await lembrar('pasta');
  if (!raiz) throw new Error('A gravação fica na sua pasta. Escolha a pasta para ouvi-la.');
  if (await disco.permissao(raiz) !== 'granted') {
    if (await disco.pedirPermissao(raiz) !== 'granted') throw new Error('Permita o acesso à pasta para ouvir a gravação.');
    dispatchEvent(new Event('alterado')); // aproveita a permissão para pôr a pasta em dia
  }
  let achado;
  try { achado = await disco.abrirAudio(raiz, arquivo); } catch (e) {
    if (e.name !== 'NotFoundError') throw e;
    throw new Error(`A gravação não está na pasta. Talvez ainda não tenha chegado pela sincronização (${arquivo}).`);
  }
  if (achado.size !== tamanho) throw new Error('A gravação ainda está chegando pela sincronização. Tente daqui a pouco.');
  return achado;
}

// Troca dados com a pasta. Devolve true se chegou algo novo de fora.
export const sincronizar = (raiz) => navigator.locks.request('leitor-pasta', async () => {
  let novidade = false;
  const naPasta = await disco.listar(raiz);
  const locais = await todosArquivos();

  for (const [caminho, assinatura] of naPasta) {
    if (locais.get(caminho)?.assinatura === assinatura) continue;
    const lido = await disco.ler(raiz, caminho);
    await mudarArquivo(caminho, (r) => {
      if (!ehAlteracao(caminho)) {
        if (r?.pendente || (r?.conteudo && !lido.conteudo)) return { ...r, assinatura: lido.assinatura };
        if (r?.conteudo !== lido.conteudo) novidade = true;
        return lido;
      }
      const conteudo = unir(r?.conteudo ?? '', lido.conteudo);
      const total = linhasValidas(conteudo).length;
      if (total > linhasValidas(r?.conteudo ?? '').length) novidade = true;
      const faltaNaPasta = total > linhasValidas(lido.conteudo).length;
      return { conteudo, assinatura: lido.assinatura, pendente: meu(caminho) && faltaNaPasta };
    });
  }

  // O que existe aqui e sumiu da pasta (ou a pasta é outra) volta para ela. Alterações de outro
  // aparelho são copiadas para o arquivo deste, para nunca gravar no arquivo alheio.
  for (const [caminho, registro] of locais) {
    if (naPasta.has(caminho)) continue;
    if (ehAlteracao(caminho) && !meu(caminho)) {
      await acrescentar(linhasValidas(registro.conteudo));
      await apagarArquivo(caminho);
    } else {
      await mudarArquivo(caminho, (r) => ({ ...r, pendente: true }));
    }
  }

  for (const [caminho, { pendente, conteudo }] of await todosArquivos()) {
    if (!pendente) continue;
    const assinatura = await disco.gravar(raiz, caminho, conteudo);
    // Se algo mudou durante a gravação, continua pendente para a próxima vez.
    await mudarArquivo(caminho, (r) => ({ ...r, assinatura, pendente: r.conteudo !== conteudo }));
  }
  for (const caminho of await audiosPendentes()) {
    await disco.gravarAudio(raiz, caminho, await pegarAudio(caminho));
    await apagarAudio(caminho); // só depois de conferir a cópia da pasta
  }
  if (novidade) await recarregar();
  return novidade;
});

export async function exportarBackup() {
  const arquivos = {};
  for (const [caminho, { conteudo }] of await todosArquivos()) arquivos[caminho] = conteudo;
  return JSON.stringify({ formato: 'leitor-backup', versao: 1, criado: new Date().toISOString(), arquivos }, null, 1);
}

// Soma o backup ao que já existe: nada é apagado e nada se repete.
export async function importarBackup(json) {
  let backup;
  try { backup = JSON.parse(json); } catch { backup = null; }
  if (backup?.formato !== 'leitor-backup' || typeof backup.arquivos !== 'object') {
    throw new Error('Este arquivo não é um backup do Modern LWT.');
  }
  if (backup.versao > 1) throw new Error('Este backup veio de uma versão mais nova do app.');
  const locais = await todosArquivos();
  const conhecidos = new Set([...locais].filter(([c]) => ehAlteracao(c))
    .flatMap(([, r]) => linhasValidas(r.conteudo).map((e) => e.id)));
  const novos = new Map();
  for (const [caminho, conteudo] of Object.entries(backup.arquivos)) {
    if (typeof conteudo !== 'string') continue;
    if (ehAlteracao(caminho)) {
      for (const e of linhasValidas(conteudo)) if (!conhecidos.has(e.id)) novos.set(e.id, e);
    } else if (/^textos\/[\w-]+\/[\w-]+(\.pt)?\.txt$/.test(caminho) && !locais.has(caminho)) {
      await mudarArquivo(caminho, () => ({ conteudo, pendente: true }));
    }
  }
  if (novos.size) await acrescentar([...novos.values()]);
  await recarregar();
  dispatchEvent(new Event('alterado'));
  return novos.size;
}
