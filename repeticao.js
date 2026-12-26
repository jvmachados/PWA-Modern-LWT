// Repetição espaçada: decide quando cada termo volta. Só contas, sem tela nem arquivos.
// O agendamento nunca é gravado: é recalculado a partir de todas as revisões, de todos os
// aparelhos, em ordem. Por isso os dois aparelhos sempre chegam ao mesmo resultado.

export const NOTAS = ['', 'Errei', 'Difícil', 'Bom', 'Fácil'];
export const ERREI = 1;
const MINUTO = 60000;
const MAXIMO = 1825; // cinco anos

const inicioDoDia = (hora, mais = 0) => {
  const d = new Date(hora);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + mais).getTime();
};
// Conta dias do calendário (e não blocos de 24 h), inclusive na virada do horário de verão.
const diasEntre = (a, b) => Math.max(0, Math.round((inicioDoDia(b) - inicioDoDia(a)) / (1440 * MINUTO)));

export const NOVO = { intervalo: 0, facilidade: 2.5, ultima: null, primeira: null, vence: 0 };

export function responder(cartao, nota, hora) {
  let { intervalo, facilidade } = cartao;
  const primeira = cartao.primeira ?? hora;
  if (nota === ERREI) {
    if (intervalo) facilidade = Math.max(1.3, facilidade - 0.2);
    return { intervalo: 0, facilidade, primeira, ultima: hora, vence: hora + 10 * MINUTO };
  }
  if (!intervalo) {
    intervalo = [0, 0, 1, 2, 4][nota];
  } else {
    const passou = diasEntre(cartao.ultima, hora);
    // Repetir no mesmo dia (por exemplo, nos dois aparelhos) não aumenta o prazo.
    if (passou > 0) {
      facilidade = Math.min(3, Math.max(1.3, facilidade + [0, 0, -0.15, 0, 0.15][nota]));
      const emDia = passou >= intervalo;
      const base = emDia ? intervalo + (passou - intervalo) / 2 : passou;
      const dificil = emDia ? Math.max(intervalo + 1, intervalo * 1.2) : intervalo;
      const bom = Math.max(emDia ? dificil + 1 : intervalo, base * facilidade);
      const facil = Math.max(emDia ? bom + 1 : intervalo, base * facilidade * 1.3);
      intervalo = Math.min(MAXIMO, Math.round([0, 0, dificil, bom, facil][nota]));
    }
  }
  return { intervalo, facilidade, primeira, ultima: hora, vence: inicioDoDia(hora, intervalo) };
}

export function agendar(revisoes) {
  const ordem = [...revisoes].sort((a, b) => (a.quando + a.id < b.quando + b.id ? -1 : 1));
  return ordem.reduce((cartao, r) => responder(cartao, r.nota, r.hora), NOVO);
}

export function prazo(cartao) {
  const d = cartao.intervalo;
  if (!d) return '10 min';
  if (d < 31) return d === 1 ? '1 dia' : `${d} dias`;
  if (d < 365) return `${Math.round(d / 30)} ${Math.round(d / 30) === 1 ? 'mês' : 'meses'}`;
  return `${(d / 365).toFixed(1).replace('.', ',').replace(',0', '')} ${d < 548 ? 'ano' : 'anos'}`;
}

// Monta a fila do dia. itens: [{ termo, revisoes, criado }]
// No sentido inverso a pergunta é a tradução; só notas não bastam.
export function montarFila(itens, agora, novosPorDia, inverso = false) {
  const fila = { vencidos: [], novos: [], errados: [], semTraducao: 0 };
  let novosHoje = 0;
  for (const { termo, revisoes, criado } of itens) {
    const cartao = agendar(revisoes);
    if (cartao.primeira !== null && inicioDoDia(cartao.primeira) === inicioDoDia(agora)) novosHoje++;
    if (termo.excluido || !termo.nivel || termo.nivel >= 5) continue;
    if (!termo.traducao?.trim() && (inverso || !termo.notas?.trim())) { fila.semTraducao++; continue; }
    const item = { termo, cartao, criado };
    if (cartao.ultima === null) fila.novos.push(item);
    else if (cartao.vence <= agora) fila.vencidos.push(item);
    else if (!cartao.intervalo) fila.errados.push(item);
  }
  fila.vencidos.sort((a, b) => a.cartao.vence - b.cartao.vence);
  fila.errados.sort((a, b) => a.cartao.vence - b.cartao.vence);
  fila.novos.sort((a, b) => (a.criado < b.criado ? -1 : 1));
  fila.novos = fila.novos.slice(0, Math.max(0, novosPorDia - novosHoje));
  return fila;
}
