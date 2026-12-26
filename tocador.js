// Barra de leitura em voz alta do texto inteiro, frase por frase.
import { el, avisar } from './tela.js';
import { falar, calar, velocidade, guardarVelocidade } from './voz.js';

// trechos: [{ texto, ... }]; marcar(trecho ou null) destaca na tela o que está sendo lido.
export function criarTocador(trechos, idioma, marcar, aoTocar) {
  let atual = 0;
  let tocando = false;
  let barra = null;
  let trava = null;

  const pausa = el('button', { type: 'button', className: 'discreto', onclick: () => (tocando ? pausar() : tocar(atual)) });
  const mudar = (passo) => tocar(Math.min(trechos.length - 1, Math.max(0, atual + passo)));

  function mostrarEstado() { pausa.textContent = tocando ? 'Pausar' : 'Continuar'; }

  // A pausa do navegador não funciona no Android; por isso, paramos e recomeçamos a frase.
  function pausar() {
    tocando = false;
    calar();
    trava?.release().catch(() => {});
    trava = null;
    mostrarEstado();
  }

  function fechar() {
    if (!barra) return;
    pausar();
    barra.remove();
    barra = null;
    marcar(null);
  }

  async function tocar(i) {
    if (!trechos[i]) return;
    aoTocar();
    if (!barra) {
      const ritmo = el('select', { 'aria-label': 'Velocidade' }, ...[0.6, 0.7, 0.8, 0.9, 1, 1.2, 1.4].map((v) =>
        el('option', { value: v }, `${String(v).replace('.', ',')}×`)));
      ritmo.onchange = async () => { await guardarVelocidade(Number(ritmo.value)); if (tocando) tocar(atual); };
      barra = el('div', { id: 'tocador', className: 'tocador', role: 'group', 'aria-label': 'Leitura em voz alta' },
        el('button', { type: 'button', className: 'discreto', 'aria-label': 'Frase anterior', onclick: () => mudar(-1) }, '◀'),
        pausa,
        el('button', { type: 'button', className: 'discreto', 'aria-label': 'Próxima frase', onclick: () => mudar(1) }, '▶'),
        ritmo,
        el('button', { type: 'button', className: 'discreto', onclick: fechar }, 'Parar'));
      document.querySelector('header').append(barra);
      velocidade().then((v) => { ritmo.value = v; });
    }
    atual = i;
    tocando = true;
    mostrarEstado();
    // Mantém a tela acesa: com ela apagada, o Android interrompe a voz.
    if (!trava) navigator.wakeLock?.request('screen').then((t) => { if (tocando && !trava) trava = t; else t.release(); }).catch(() => {});
    try {
      const fim = await falar(trechos.map((t) => t.texto), idioma, { inicio: i, aoMudar: (n) => { atual = n; marcar(trechos[n]); } });
      if (fim) fechar();
    } catch (e) {
      fechar();
      avisar(e.message, true);
    }
  }

  return { tocar, pausar: () => { if (tocando) pausar(); }, fechar, remarcar: () => { if (barra) marcar(trechos[atual], true); } };
}
