// Leitura em voz alta com as vozes do sistema. Voz e velocidade são escolhas deste aparelho.
import { lembrar, guardar } from './memoria.js';

const EXEMPLOS = { de: 'Guten Tag! Wie geht es Ihnen?', la: 'Gallia est omnis divisa in partes tres.' };
export const exemploDe = (idioma) => EXEMPLOS[idioma.codigo] ?? idioma.nome;

const sintese = () => window.speechSynthesis;
// O Android às vezes escreve "de_DE" em vez de "de-DE".
const lingua = (tag) => tag.toLowerCase().split(/[-_]/)[0].replace(/^lat$/, 'la').replace(/^(deu|ger)$/, 'de');

export const servePara = (voz, idioma) => lingua(voz.lang) === idioma.codigo;

// O eSpeak do Linux repete cada voz em dezenas de timbres ("German+Adam"); fica só a original.
export const semVariacoes = (vozes) => vozes.filter((v) => !/\S\+\S/.test(v.name));

export const aoMudarVozes = (acao) => sintese()?.addEventListener?.('voiceschanged', acao);

// O navegador pode demorar um pouco para entregar a lista.
export async function todasVozes() {
  if (!sintese()) return [];
  for (let i = 0; i < 10; i++) {
    const vozes = sintese().getVoices();
    if (vozes.length) return semVariacoes(vozes);
    await new Promise((ok) => setTimeout(ok, 150));
  }
  return [];
}

// Usa a voz escolhida em Ajustes ou, sem escolha, uma do próprio idioma. Nunca troca de
// idioma por conta própria: sem voz adequada, devolve null.
export function escolherVoz(vozes, idioma, preferida) {
  const doIdioma = vozes.filter((v) => servePara(v, idioma));
  return vozes.find((v) => v.voiceURI === preferida)
    ?? doIdioma.find((v) => v.default) ?? doIdioma.find((v) => v.localService) ?? doIdioma[0] ?? null;
}

export const vozPreferida = (idioma) => lembrar(`voz-${idioma.id}`);
export const guardarVoz = (idioma, uri) => guardar(`voz-${idioma.id}`, uri);
export const velocidade = async () => await lembrar('velocidade') ?? 1;
export const guardarVelocidade = (v) => guardar('velocidade', v);

const MOTIVOS = {
  'language-unavailable': 'a voz deste idioma não está instalada',
  'voice-unavailable': 'a voz escolhida não está instalada',
  network: 'esta voz precisa de internet',
  'not-allowed': 'o navegador bloqueou o som; toque em Ouvir de novo',
  'audio-busy': 'outro app está usando o som',
};

let vez = 0;
let encerrar = null;
let falaAtual = null; // sem guardar a fala, o Chrome pode descartá-la antes de avisar o fim

export function calar() {
  vez++;
  encerrar?.();
  encerrar = null;
  sintese()?.cancel();
}

// Uma fala por vez. Devolve true se foi até o fim, false se foi interrompida.
function dizer(texto, voz, ritmo, minha) {
  return new Promise((ok, falha) => {
    const fala = new SpeechSynthesisUtterance(texto);
    falaAtual = fala;
    fala.voice = voz;
    fala.lang = voz.lang.replace('_', '-');
    fala.rate = ritmo;
    // O Android pode listar vozes não instaladas, que simplesmente ficam mudas.
    const espera = setTimeout(() => {
      if (minha !== vez) return;
      falha(new Error('a voz não respondeu; talvez não esteja instalada')); // antes de calar, que daria a fala por encerrada
      calar();
    }, 8000);
    const acabar = (inteira) => { clearTimeout(espera); ok(inteira); };
    encerrar = () => acabar(false);
    fala.onstart = () => clearTimeout(espera);
    fala.onend = () => acabar(minha === vez);
    fala.onerror = (e) => {
      if (minha !== vez || e.error === 'interrupted' || e.error === 'canceled') return acabar(false);
      clearTimeout(espera);
      falha(new Error(MOTIVOS[e.error] ?? `falha da voz (${e.error})`));
    };
    sintese().speak(fala);
  });
}

// Lê os trechos em ordem, a partir de "inicio". aoMudar(i) avisa qual está sendo lido.
export async function falar(trechos, idioma, { inicio = 0, aoMudar = () => {} } = {}) {
  calar();
  const minha = vez;
  const voz = escolherVoz(await todasVozes(), idioma, await vozPreferida(idioma));
  if (minha !== vez) return false;
  if (!voz) throw new Error(`Não há voz para ${idioma.nome} neste aparelho. Em Ajustes → Vozes, você pode escolher uma voz substituta.`);
  try {
    for (let i = inicio; i < trechos.length; i++) {
      aoMudar(i);
      const ritmo = await velocidade(); // relida a cada trecho, para mudar durante a leitura
      if (minha !== vez) return false;
      const texto = servePara(voz, idioma) || !idioma.ignorarAcentos ? trechos[i]
        : trechos[i].normalize('NFD').replace(/\p{M}/gu, ''); // voz de outra língua tropeça em "ā"
      if (!await dizer(texto, voz, ritmo, minha)) return false;
    }
    return true;
  } catch (e) {
    throw new Error(`Não consegui ouvir: ${e.message}. Confira em Ajustes → Vozes.`);
  }
}
