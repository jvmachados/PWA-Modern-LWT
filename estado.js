// Combina as alterações de todos os aparelhos. A ordem de leitura não importa:
// cada campo (nível, tradução, notas...) fica com a alteração mais recente.
import { IDIOMAS } from './idiomas.js';

export const NIVEIS = ['', 'Desconhecida', 'Pouco dominada', 'Média', 'Alta', 'Aprendida'];

export function linhasValidas(conteudo) {
  const eventos = [];
  for (const linha of conteudo.split('\n')) {
    try {
      const e = JSON.parse(linha);
      if (e && typeof e.id === 'string' && !Number.isNaN(Date.parse(e.quando)) && e.tipo) eventos.push(e);
    } catch { /* linha vazia ou cortada no meio da sincronização */ }
  }
  return eventos;
}

// Junta duas versões do mesmo arquivo de alterações sem perder nem repetir linhas.
export function unir(a, b) {
  const porId = new Map();
  for (const e of [...linhasValidas(a), ...linhasValidas(b)]) if (!porId.has(e.id)) porId.set(e.id, e);
  return [...porId.values()].map((e) => `${JSON.stringify(e)}\n`).join('');
}

export function novoEstado() {
  const estado = { idiomas: new Map(), textos: new Map(), termos: new Map(), revisoes: new Map(), inversas: new Map(), ultimo: '' };
  for (const [id, campos] of Object.entries(IDIOMAS)) estado.idiomas.set(id, { campos: { id, ...campos }, carimbos: {} });
  return estado;
}

export const idTermo = (idioma, chave) => `${idioma}|${chave}`;

export function aplicar(estado, e) {
  if (e.quando > estado.ultimo) estado.ultimo = e.quando;
  // São tipos separados porque cada sentido do flashcard tem sua própria agenda.
  const revisoes = { revisao: estado.revisoes, 'revisao-inversa': estado.inversas }[e.tipo];
  if (revisoes) {
    if (!(e.nota >= 1 && e.nota <= 4) || !Number.isFinite(e.hora)) return;
    const chave = idTermo(e.idioma, e.termo);
    if (!revisoes.has(chave)) revisoes.set(chave, new Map());
    revisoes.get(chave).set(e.id, e); // por id: a mesma revisão nunca conta duas vezes
    return;
  }
  let mapa;
  let id;
  let base;
  if (e.tipo === 'termo') [mapa, id, base] = [estado.termos, idTermo(e.idioma, e.termo), { idioma: e.idioma, chave: e.termo }];
  else if (e.tipo === 'texto') [mapa, id, base] = [estado.textos, e.texto, { id: e.texto }];
  else if (e.tipo === 'idioma') [mapa, id, base] = [estado.idiomas, e.idioma, { id: e.idioma }];
  else return; // tipo de uma versão mais nova do app: ignora sem apagar
  if (!mapa.has(id)) mapa.set(id, { campos: base, carimbos: {} });
  const item = mapa.get(id);
  const carimbo = `${e.quando}|${e.aparelho}|${e.id}`;
  for (const [campo, valor] of Object.entries(e.campos ?? {})) {
    if (campo in item.carimbos && item.carimbos[campo] >= carimbo) continue;
    item.campos[campo] = valor;
    item.carimbos[campo] = carimbo;
  }
}

export function montar(conteudos) {
  const estado = novoEstado();
  for (const conteudo of conteudos) for (const e of linhasValidas(conteudo)) aplicar(estado, e);
  return estado;
}

// Hora da próxima alteração: sempre depois de tudo que este aparelho já viu,
// mesmo que o relógio de um dos aparelhos esteja errado.
export const proximaHora = (estado, agora = Date.now()) =>
  new Date(Math.max(agora, estado.ultimo ? Date.parse(estado.ultimo) + 1 : 0)).toISOString();

const visivel = (item) => (item && !item.campos.excluido ? item.campos : null);
export const termoDe = (estado, idioma, chave) => visivel(estado.termos.get(idTermo(idioma, chave)));
export const textoDe = (estado, id) => visivel(estado.textos.get(id));
export const idiomaDe = (estado, id) => estado.idiomas.get(id)?.campos ?? { id, nome: id, codigo: id, dicionarios: [] };
export const listarTextos = (estado) => [...estado.textos.values()].map(visivel).filter((t) => t?.arquivo);
export const listarIdiomas = (estado) => [...estado.idiomas.values()].map(visivel).filter(Boolean)
  .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
export const listarTermos = (estado, idioma) => [...estado.termos.values()].map(visivel)
  .filter((t) => t?.idioma === idioma);
// Inclui os excluídos: uma revisão feita hoje conta no limite do dia mesmo assim.
export const itensParaRevisar = (estado, idioma, inverso = false) => [...estado.termos].filter(([, t]) => t.campos.idioma === idioma)
  .map(([id, t]) => ({ termo: t.campos, criado: t.carimbos.escrito ?? '', revisoes: [...((inverso ? estado.inversas : estado.revisoes).get(id)?.values() ?? [])] }));
