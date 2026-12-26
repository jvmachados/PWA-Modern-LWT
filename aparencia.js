// Tamanho da letra, espaço entre linhas e tema. Escolhas só deste aparelho; ficam no
// localStorage porque precisam valer antes de a tela aparecer (veja também o index.html).
import { el } from './tela.js';

const LETRAS = [1, 1.125, 1.25, 1.4, 1.6, 1.85];
const LINHAS = [['Junto', 1.6], ['Normal', 1.9], ['Solto', 2.3]];
const TEMAS = [['Auto', 'auto'], ['Claro', 'claro'], ['Sépia', 'sepia'], ['Escuro', 'escuro']];
const PADRAO = { letra: 2, linha: 1, tema: 'auto' };

function ler() {
  let salva;
  try { salva = JSON.parse(localStorage.getItem('aparencia')); } catch { /* usa o padrão */ }
  const a = { ...PADRAO, ...salva };
  return { letra: LETRAS[a.letra] ? a.letra : 2, linha: LINHAS[a.linha] ? a.linha : 1, tema: a.tema };
}

export function aplicarAparencia() {
  const { letra, linha, tema } = ler();
  const raiz = document.documentElement;
  raiz.style.setProperty('--letra', `${LETRAS[letra]}rem`);
  raiz.style.setProperty('--entrelinha', LINHAS[linha][1]);
  raiz.dataset.tema = tema;
}

export function controlesAparencia() {
  const mudar = (novo) => {
    try { localStorage.setItem('aparencia', JSON.stringify({ ...ler(), ...novo })); } catch { /* sem espaço: vale até fechar */ }
    aplicarAparencia();
    mostrar();
  };
  const botao = (texto, acao, rotulo) => el('button', { type: 'button', className: 'discreto', onclick: acao, ...(rotulo && { 'aria-label': rotulo }) }, texto);
  const menor = botao('A−', () => mudar({ letra: ler().letra - 1 }), 'Diminuir a letra');
  const maior = botao('A+', () => mudar({ letra: ler().letra + 1 }), 'Aumentar a letra');
  const linhas = LINHAS.map(([nome], i) => botao(nome, () => mudar({ linha: i })));
  const temas = TEMAS.map(([nome, valor]) => botao(nome, () => mudar({ tema: valor })));
  function mostrar() {
    const a = ler();
    menor.disabled = a.letra === 0;
    maior.disabled = a.letra === LETRAS.length - 1;
    linhas.forEach((b, i) => b.setAttribute('aria-pressed', String(i === a.linha)));
    temas.forEach((b, i) => b.setAttribute('aria-pressed', String(TEMAS[i][1] === a.tema)));
  }
  mostrar();
  const grupo = (nome, botoes) => el('div', { className: 'opcoes', role: 'group', 'aria-label': nome }, el('span', {}, nome), ...botoes);
  return el('div', { className: 'aparencia' }, grupo('Letra', [menor, maior]), grupo('Linhas', linhas), grupo('Tema', temas));
}
