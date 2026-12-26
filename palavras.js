// Separação de palavras e frases. Só contas com texto: nada de tela nem de arquivos.

const PALAVRA = /\p{L}[\p{L}\p{M}]*(?:['’\-‐‑]\p{L}[\p{L}\p{M}]*)*/gu;

// Padroniza o texto ao entrar: quebras de linha, acentos compostos e hifens invisíveis.
export const limparTexto = (texto) => texto
  .replace(/\r\n?/g, '\n').replace(/[\u00AD\u200B\uFEFF]/g, '').normalize('NFC').trim();

// Linha em branco separa parágrafos; quebra simples fica dentro do parágrafo.
export const paragrafos = (texto) => limparTexto(texto).split(/\n[ \t]*\n\s*/).filter(Boolean);

export const semAcentos = (texto) => texto.normalize('NFD').replace(/\p{M}/gu, '').normalize('NFC')
  .replace(/æ/g, 'ae').replace(/Æ/g, 'Ae').replace(/œ/g, 'oe').replace(/Œ/g, 'Oe');

// "Chave" é a forma usada para reconhecer que duas palavras são o mesmo termo.
export function chaveDe(palavra, idioma) {
  let chave = palavra.normalize('NFC').replace(/’/g, "'").replace(/[‐‑]/g, '-').toLowerCase();
  if (idioma.ignorarAcentos) chave = semAcentos(chave);
  return chave;
}

// Devolve as palavras do parágrafo com sua posição: { texto, ini, fim, chave }.
export function separar(paragrafo, idioma) {
  const palavras = [];
  const incluir = (texto, ini) => palavras.push({ texto, ini, fim: ini + texto.length, chave: chaveDe(texto, idioma) });
  for (const { 0: achado, index } of paragrafo.matchAll(PALAVRA)) {
    const inteira = !idioma.apostrofoSepara || /^aujourd['’]hui$/i.test(achado);
    if (inteira) { incluir(achado, index); continue; }
    let ini = 0;
    for (const parte of achado.split(/(?<=['’])/)) {
      incluir(parte, index + ini);
      ini += parte.length;
    }
  }
  return palavras;
}

const ABREVIACOES = {
  de: ['dr', 'prof', 'hr', 'fr', 'nr', 'bzw', 'ca', 'vgl', 'st', 'str', 'evtl', 'ggf', 'geb', 'gest', 'inkl'],
  la: ['cn', 'ti', 'sp', 'ser', 'mam', 'app', 'kal', 'cf', 'cap', 'lib'],
};

// Devolve as frases do parágrafo como posições [ini, fim].
export function frases(paragrafo, idioma) {
  const resultado = [];
  let ini = 0;
  for (const achado of paragrafo.matchAll(/([.!?…]+)["”“»«'’‘)\]]*(?=\s)/g)) {
    const depois = paragrafo.slice(achado.index + achado[0].length).trimStart();
    if (/^\p{Ll}/u.test(depois)) continue;
    if (achado[1] === '.') {
      const antes = paragrafo.slice(ini, achado.index).match(/[\p{L}\p{M}\p{N}]+$/u)?.[0] ?? '';
      if (/^(\p{L}|\p{N}{1,2})$/u.test(antes)) continue; // "C. Iulius", "3. Oktober"
      if (ABREVIACOES[idioma.codigo]?.includes(antes.toLowerCase())) continue;
    }
    const fim = achado.index + achado[0].length;
    resultado.push([ini, fim]);
    ini = fim + (paragrafo.slice(fim).length - paragrafo.slice(fim).trimStart().length);
  }
  if (ini < paragrafo.length) resultado.push([ini, paragrafo.length]);
  return resultado;
}

const LIMITE = 400; // textos sem pontuação não podem gerar uma "frase" gigante

export function fraseEm(paragrafo, idioma, ini, fim) {
  const dentro = frases(paragrafo, idioma).filter(([a, b]) => a < fim && b > ini);
  let de = dentro[0]?.[0] ?? ini;
  let ate = dentro.at(-1)?.[1] ?? fim;
  if (ate - de > LIMITE) {
    if (ini - de > LIMITE / 2) de = paragrafo.indexOf(' ', ini - LIMITE / 2) + 1 || ini;
    if (de > ini) de = ini;
    if (ate - fim > LIMITE / 2) ate = Math.max(fim, paragrafo.lastIndexOf(' ', fim + LIMITE / 2));
  }
  return paragrafo.slice(de, ate).replace(/\s+/g, ' ').trim();
}

// Transforma o trecho selecionado num termo. Dentro de uma só palavra, aceita um pedaço
// (populus em populusque); em várias, completa as palavras cortadas nas pontas.
export function termoSelecionado(paragrafo, palavras, idioma, ini, fim) {
  const tocadas = palavras.filter((p) => p.ini < fim && p.fim > ini);
  if (!tocadas.length) return null;
  let de = tocadas[0].ini;
  let ate = tocadas.at(-1).fim;
  if (tocadas.length === 1) {
    de = Math.max(de, ini);
    ate = Math.min(ate, fim);
    return { texto: paragrafo.slice(de, ate), chave: chaveDe(paragrafo.slice(de, ate), idioma), ini: de, fim: ate };
  }
  return {
    texto: paragrafo.slice(de, ate).replace(/\s+/g, ' '),
    chave: tocadas.map((p) => p.chave).join(' '),
    ini: de,
    fim: ate,
  };
}

// Procura expressões salvas. Em caso de sobreposição, vale a mais longa a partir da esquerda.
// Devolve [{ chave, de, ate }], em que de/ate são posições na lista de palavras.
export function acharExpressoes(palavras, chaves) {
  const porInicio = new Map();
  for (const chave of chaves) {
    const partes = chave.split(' ');
    if (partes.length < 2) continue;
    if (!porInicio.has(partes[0])) porInicio.set(partes[0], []);
    porInicio.get(partes[0]).push(partes);
  }
  for (const lista of porInicio.values()) lista.sort((a, b) => b.length - a.length);
  const achadas = [];
  for (let i = 0; i < palavras.length; i++) {
    const partes = porInicio.get(palavras[i].chave)?.find((ps) => ps.every((p, n) => palavras[i + n]?.chave === p));
    if (!partes) continue;
    achadas.push({ chave: partes.join(' '), de: i, ate: i + partes.length - 1 });
    i += partes.length - 1;
  }
  return achadas;
}

// Todos os lugares da frase guardada em que o termo aparece: [[ini, fim], ...].
export function ocorrencias(frase, termo, idioma) {
  const palavras = separar(frase, idioma);
  const soltas = palavras.filter((p) => p.chave === termo.chave).map((p) => [p.ini, p.fim]);
  if (soltas.length) return soltas;
  const expressoes = acharExpressoes(palavras, [termo.chave]).map((x) => [palavras[x.de].ini, palavras[x.ate].fim]);
  if (expressoes.length || !termo.escrito) return expressoes;
  const pedacos = []; // parte de uma palavra, como populus em populusque
  for (let i = frase.indexOf(termo.escrito); i >= 0; i = frase.indexOf(termo.escrito, i + termo.escrito.length)) {
    pedacos.push([i, i + termo.escrito.length]);
  }
  return pedacos;
}

export const destacar = (frase, termo, idioma) => ocorrencias(frase, termo, idioma)[0] ?? null;

// A frase com lacunas no lugar do termo, ou null se não der para esconder com segurança.
export function comLacuna(frase, termo, idioma) {
  const lugares = ocorrencias(frase, termo, idioma);
  if (!lugares.length) return null;
  let fim = 0;
  let saida = '';
  for (const [a, b] of lugares) { saida += `${frase.slice(fim, a)}_____`; fim = b; }
  return saida + frase.slice(fim);
}

const FALA = 180; // falas longas demais travam algumas vozes do Chrome

// Divide o parágrafo em trechos para a leitura em voz alta: frases, e pedaços das muito longas.
export function trechosDeFala(paragrafo, idioma) {
  const trechos = [];
  for (let [ini, fim] of frases(paragrafo, idioma)) {
    while (fim - ini > FALA) {
      const janela = paragrafo.slice(ini, ini + FALA);
      const pausa = Math.max(...[', ', '; ', ': ', ',\n', ';\n', ':\n'].map((p) => janela.lastIndexOf(p)));
      let corte = pausa > FALA / 3 ? pausa + 1 : Math.max(janela.lastIndexOf(' '), janela.lastIndexOf('\n'));
      if (corte <= 0) corte = FALA;
      trechos.push([ini, ini + corte]);
      ini += corte;
      while (ini < fim && /\s/.test(paragrafo[ini])) ini++;
    }
    if (fim > ini) trechos.push([ini, fim]);
  }
  return trechos.filter(([a, b]) => /[\p{L}\p{N}]/u.test(paragrafo.slice(a, b)));
}
