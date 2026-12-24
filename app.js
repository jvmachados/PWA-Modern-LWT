import * as disco from './pasta.js';
import { lembrar, guardar } from './memoria.js';

const $ = (id) => document.getElementById(id);
const abertura = crypto.randomUUID().slice(0, 8); // muda a cada vez que o app abre
const registro = [];
let pasta = null;
let aparelho = '';

function anotar(texto) {
  registro.push(`${new Date().toLocaleTimeString('pt-BR')} ${texto}`);
  $('relatorio').textContent = registro.join('\n');
}

function situacao(texto, tipo = '') {
  $('situacao').textContent = texto;
  $('situacao').className = tipo;
  anotar(texto);
}

// Executa a ação de um botão e mostra qualquer erro na tela.
const tentar = (nome, acao) => async () => {
  try {
    await acao();
  } catch (erro) {
    if (erro.name === 'AbortError') situacao('Escolha de pasta cancelada ou recusada pelo navegador.');
    else situacao(`Erro ao ${nome}: ${erro.name}: ${erro.message}`, 'erro');
  }
};

function liberar(sim) {
  $('gravar').disabled = !sim;
  $('ler').disabled = !sim;
  $('permitir').hidden = sim || !pasta;
}

async function mostrarArquivos() {
  const nomes = (await disco.listar(pasta)).filter((n) => /^teste-.*\.jsonl$/.test(n));
  let deAntes = false;
  let deOutro = false;
  $('arquivos').replaceChildren();
  for (const nome of nomes) {
    const conteudo = await disco.ler(pasta, nome) ?? '';
    const meu = nome === `teste-${aparelho}.jsonl`;
    const titulo = document.createElement('p');
    titulo.textContent = `${nome}${meu ? ' (este aparelho)' : ' (outro aparelho)'}`;
    const corpo = document.createElement('pre');
    corpo.textContent = conteudo;
    $('arquivos').append(titulo, corpo);
    if (!meu) deOutro = true;
    else deAntes = conteudo.split('\n').filter(Boolean).some((l) => JSON.parse(l).abertura !== abertura);
  }
  anotar(`Arquivos de teste encontrados: ${nomes.length}`);
  if (deOutro) anotar('Encontrei arquivo de outro aparelho: a sincronização chegou.');
  if (deAntes) situacao('Funcionou! Li uma frase gravada numa abertura anterior do app.', 'ok');
  else situacao(nomes.length ? 'Pasta lida. Agora feche o app por completo e abra de novo.' : 'Pasta pronta. Grave uma frase.');
}

$('escolher').onclick = tentar('escolher a pasta', async () => {
  pasta = await disco.escolher();
  $('nome-pasta').textContent = pasta.name;
  liberar(true);
  await guardar('pasta', pasta);
  await mostrarArquivos();
});

$('permitir').onclick = tentar('pedir permissão', async () => {
  const resposta = await disco.pedirPermissao(pasta);
  anotar(`Resposta ao pedido de permissão: ${resposta}`);
  liberar(resposta === 'granted');
  if (resposta === 'granted') await mostrarArquivos();
  else situacao('Sem permissão. Tente de novo ou escolha a pasta outra vez.', 'erro');
});

$('gravar').onclick = tentar('gravar', async () => {
  $('gravar').disabled = true; // evita duas gravações ao mesmo tempo
  try {
    const nome = `teste-${aparelho}.jsonl`;
    const antes = await disco.ler(pasta, nome) ?? '';
    const linha = JSON.stringify({ quando: new Date().toISOString(), abertura, texto: $('texto').value });
    await disco.gravar(pasta, nome, `${antes}${linha}\n`);
    anotar(`Gravei e conferi ${nome}`);
    await mostrarArquivos();
  } finally {
    $('gravar').disabled = false;
  }
});

$('ler').onclick = tentar('ler', mostrarArquivos);

$('copiar').onclick = tentar('copiar', async () => {
  await navigator.clipboard.writeText($('relatorio').textContent);
  $('copiar').textContent = 'Copiado';
});

await tentar('iniciar', async () => {
  const instalado = matchMedia('(display-mode: standalone)').matches;
  anotar(navigator.userAgent);
  anotar(`Aberto como: ${instalado ? 'app instalado' : 'aba do navegador'}`);
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch((e) => anotar(`Modo offline indisponível: ${e.message}`));
  }
  if (!disco.suportado()) {
    $('escolher').disabled = true;
    return situacao('Este navegador não permite escolher pastas. Use o Chrome atualizado.', 'erro');
  }
  aparelho = await lembrar('aparelho');
  if (!aparelho) {
    const tipo = /Android/.test(navigator.userAgent) ? 'celular' : 'computador';
    aparelho = `${tipo}-${crypto.randomUUID().slice(0, 4)}`;
    await guardar('aparelho', aparelho);
  }
  anotar(`Aparelho: ${aparelho}`);
  pasta = await lembrar('pasta') ?? null;
  if (!pasta) return situacao('Comece escolhendo uma pasta.');
  $('nome-pasta').textContent = pasta.name;
  const estado = await disco.permissao(pasta);
  anotar(`Permissão ao reabrir: ${estado}`);
  liberar(estado === 'granted');
  if (estado === 'granted') await mostrarArquivos();
  else situacao('Lembro da pasta, mas preciso da sua permissão. Toque em "Permitir acesso".');
})();
