// Liga tudo: troca de telas e sincronização com a pasta.
import * as disco from './pasta.js';
import { lembrar, guardar } from './memoria.js';
import { iniciar, sincronizar } from './deposito.js';
import { mostrarBiblioteca, mostrarEdicao } from './biblioteca.js';
import { mostrarLeitor } from './leitor.js';
import { mostrarRevisao } from './revisao.js';
import { mostrarAjustes } from './ajustes.js';
import { aplicarAparencia } from './aparencia.js';
import { calar } from './voz.js';
import { el, avisar, dispensar, seguro } from './tela.js';

const cabecalho = document.querySelector('header');
const botaoPasta = document.getElementById('pasta');
let raiz = null;
let aberta = null; // tela atual, se ela precisar saber de mudanças
let vez = 0;

const mostrar = seguro(async () => {
  const minha = ++vez;
  if (document.getElementById('aviso').className === 'erro') dispensar(); // o erro era da tela anterior
  await aberta?.fechar();
  calar();
  aberta = null;
  const [, nome, id, parte] = location.hash.split('/');
  const nova = el('main', { id: 'tela' });
  document.getElementById('tela').replaceWith(nova);
  scrollTo(0, 0);
  cabecalho.classList.remove('escondido');
  const secao = { revisar: '#/revisar', ajustes: '#/ajustes' }[nome] ?? '#/';
  for (const a of document.querySelectorAll('nav a')) {
    if (a.getAttribute('href') === secao) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  }
  if (nome === 'texto' || nome === 'revisar') {
    const aberto = await (nome === 'texto' ? mostrarLeitor : mostrarRevisao)(nova, id, parte);
    if (minha === vez) aberta = aberto; else await aberto?.fechar();
  } else if (nome === 'novo') await mostrarEdicao(nova);
  else if (nome === 'editar') await mostrarEdicao(nova, id, parte);
  else if (nome === 'ajustes') mostrarAjustes(nova, { nome: raiz?.name, suportado: disco.suportado(), escolher });
  else await mostrarBiblioteca(nova);
});

function situacao(texto, tipo) {
  botaoPasta.textContent = texto;
  botaoPasta.dataset.tipo = tipo;
}

// Uma troca por vez; pedidos feitos durante uma troca geram só mais uma no final.
let ocupado = false;
let repetir = false;
async function trocar() {
  if (!disco.suportado()) return situacao('Só neste navegador', 'atencao');
  if (!raiz) return situacao('Escolher pasta', 'atencao');
  if (ocupado) { repetir = true; return; }
  ocupado = true;
  try {
    do {
      repetir = false;
      if (await disco.permissao(raiz) !== 'granted') { situacao('Permitir acesso à pasta', 'atencao'); break; }
      situacao('Atualizando…', '');
      const novidade = await sincronizar(raiz);
      situacao('Pasta em dia', 'ok');
      if (novidade) {
        if (aberta) aberta.atualizar();
        else if (!location.hash || location.hash === '#/' || /texto/.test(location.hash)) await mostrar();
      }
    } while (repetir);
  } catch (e) {
    situacao('Erro na pasta: tentar de novo', 'erro');
    avisar(`Não consegui usar a pasta (${e.name}: ${e.message}). Suas mudanças continuam guardadas neste navegador.`, true);
  } finally { ocupado = false; }
}

const escolher = seguro(async () => {
  raiz = await disco.escolher();
  await guardar('pasta', raiz);
  await trocar();
  await mostrar();
});

botaoPasta.onclick = seguro(async () => {
  if (!disco.suportado()) { location.hash = '#/ajustes'; return; }
  if (!raiz) return escolher();
  if (await disco.permissao(raiz) !== 'granted') await disco.pedirPermissao(raiz);
  await trocar();
});

// No celular, o cabeçalho some ao rolar para baixo e volta ao rolar para cima. Só reage ao dedo
// ou à roda do mouse (não à rolagem feita pelo app) e fica à vista se houver áudio tocando.
let rolagem = 0;
let gesto = 0;
for (const tipo of ['touchmove', 'wheel']) addEventListener(tipo, () => { gesto = Date.now(); }, { passive: true });
addEventListener('scroll', () => {
  const passo = scrollY - rolagem;
  if (Math.abs(passo) < 8) return;
  rolagem = scrollY;
  if (passo < 0 || scrollY < 80 || cabecalho.querySelector('.tocador')) cabecalho.classList.remove('escondido');
  else if (Date.now() - gesto < 1500) cabecalho.classList.add('escondido');
}, { passive: true });

let relogio;
addEventListener('alterado', () => { clearTimeout(relogio); relogio = setTimeout(trocar, 1000); });
addEventListener('redesenhar', mostrar);
addEventListener('hashchange', mostrar);
document.addEventListener('visibilitychange', trocar); // ao sair, grava; ao voltar, lê

aplicarAparencia();
seguro(async () => {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  navigator.storage?.persist?.(); // pede ao navegador para não descartar a cópia local
  await iniciar();
  raiz = await lembrar('pasta') ?? null;
  await mostrar();
  await trocar();
})();
