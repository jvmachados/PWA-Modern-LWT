// Toca a gravação (MP3) anexada a um texto. Lembra onde você parou, só neste aparelho.
import { el, avisar } from './tela.js';
import { audioDe } from './deposito.js';
import { lembrar, guardar } from './memoria.js';

const relogio = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export function criarGravacao(texto, aoTocar) {
  const chave = `gravacao-${texto.id}`;
  let barra = null;
  let som = null;
  let abrindo = false;
  let guardada = 0;

  const guardarPonto = () => {
    if (!som || !Number.isFinite(som.duration)) return;
    guardada = som.currentTime;
    guardar(chave, som.duration - som.currentTime < 3 ? 0 : som.currentTime);
  };

  function fechar() {
    if (!barra) return;
    guardarPonto();
    som.onerror = null;
    som.pause();
    URL.revokeObjectURL(som.src);
    som.removeAttribute('src');
    barra.remove();
    barra = som = null;
  }

  const tocar = () => som?.play().catch((e) => {
    if (e.name !== 'AbortError' && e.name !== 'NotAllowedError' && e.name !== 'NotSupportedError') avisar(`Não consegui tocar: ${e.message}`, true);
  });

  async function abrir() {
    if (barra) return tocar();
    if (abrindo) return;
    abrindo = true;
    try {
      const arquivo = await audioDe(texto.audio);
      const [ponto, ritmo] = [await lembrar(chave) ?? 0, await lembrar('velocidade-gravacao') ?? 1];
      if (!abrir.permitido) return; // a tela mudou enquanto o arquivo abria
      som = el('audio', { src: URL.createObjectURL(arquivo), preload: 'metadata' });
      const pausa = el('button', { type: 'button', className: 'discreto', onclick: () => (som.paused ? tocar() : som.pause()) }, 'Continuar');
      const pular = (s) => { som.currentTime = Math.max(0, Math.min(som.duration || 0, som.currentTime + s)); };
      const linha = el('input', { type: 'range', min: 0, max: 1, step: 0.1, value: 0, 'aria-label': 'Posição na gravação' });
      const tempo = el('span', { className: 'tempo' }, '0:00');
      const velocidades = el('select', { 'aria-label': 'Velocidade da gravação' }, ...[0.6, 0.7, 0.8, 0.9, 1, 1.2, 1.4].map((v) =>
        el('option', { value: v, selected: v === ritmo }, `${String(v).replace('.', ',')}×`)));
      velocidades.onchange = () => {
        som.playbackRate = som.defaultPlaybackRate = Number(velocidades.value);
        guardar('velocidade-gravacao', som.playbackRate);
      };
      som.defaultPlaybackRate = som.playbackRate = ritmo;
      const mostrarTempo = () => {
        linha.value = som.currentTime;
        tempo.textContent = `${relogio(som.currentTime)} / ${relogio(som.duration || 0)}`;
      };
      som.onloadedmetadata = () => {
        linha.max = som.duration;
        if (ponto < som.duration) som.currentTime = ponto;
        mostrarTempo();
      };
      som.ontimeupdate = () => {
        mostrarTempo();
        if (Math.abs(som.currentTime - guardada) > 5) guardarPonto();
      };
      som.onplay = () => { pausa.textContent = 'Pausar'; aoTocar(); };
      som.onpause = () => { pausa.textContent = 'Continuar'; guardarPonto(); };
      som.onerror = () => { fechar(); avisar('Não consegui tocar esta gravação. O arquivo pode estar danificado ou em um formato não aceito.', true); };
      linha.oninput = () => { som.currentTime = Number(linha.value); };
      barra = el('div', { id: 'gravacao', className: 'tocador', role: 'group', 'aria-label': 'Gravação' },
        el('div', { className: 'linha' }, linha, tempo),
        el('button', { type: 'button', className: 'discreto', 'aria-label': 'Voltar 5 segundos', onclick: () => pular(-5) }, '−5 s'),
        pausa,
        el('button', { type: 'button', className: 'discreto', 'aria-label': 'Avançar 5 segundos', onclick: () => pular(5) }, '+5 s'),
        velocidades,
        el('button', { type: 'button', className: 'discreto', onclick: fechar }, 'Fechar'));
      document.querySelector('header').append(barra);
      if ('mediaSession' in navigator) navigator.mediaSession.metadata = new MediaMetadata({ title: texto.titulo, artist: 'Modern LWT' });
      await tocar();
    } catch (e) {
      avisar(e.message, true);
    } finally { abrindo = false; }
  }
  abrir.permitido = true;

  return { abrir, pausar: () => som?.pause(), fechar() { abrir.permitido = false; fechar(); } };
}
