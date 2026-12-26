import { el, por, campo, avisar, seguro } from './tela.js';
import { estado, registrar } from './deposito.js';
import { listarIdiomas, idiomaDe, itensParaRevisar, NIVEIS } from './estado.js';
import { NOTAS, responder, prazo, montarFila } from './repeticao.js';
import { falar, calar } from './voz.js';
import { destacar, comLacuna, trechosDeFala } from './palavras.js';
import { lembrar, guardar } from './memoria.js';

const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

// sentido 'inverso': mostra a tradução e pede o termo. Cada sentido tem sua própria agenda.
export async function mostrarRevisao(tela, id, sentido) {
  const inverso = sentido === 'inverso';
  let novosPorDia = await lembrar('novos-por-dia') ?? 20;
  const filaDe = (idioma, inv) => montarFila(itensParaRevisar(estado, idioma, inv), Date.now(), novosPorDia, inv);

  function resumo() {
    const linhas = listarIdiomas(estado)
      .filter((idioma) => itensParaRevisar(estado, idioma.id).length);
    const limite = el('input', { id: 'novos', type: 'number', min: 0, max: 200, value: novosPorDia, inputMode: 'numeric' });
    limite.onchange = seguro(async () => {
      novosPorDia = Math.min(200, Math.max(0, Math.floor(Number(limite.value)) || 0));
      await guardar('novos-por-dia', novosPorDia);
      resumo();
    });
    tela.replaceChildren(el('h1', {}, 'Revisar'),
      ...linhas.map((idioma) => el('section', { className: 'caixa' }, el('h2', {}, idioma.nome),
        ...[false, true].map((inv) => {
          const fila = filaDe(idioma.id, inv);
          const total = fila.vencidos.length + fila.novos.length + fila.errados.length;
          return el('div', { className: 'sentido' }, el('div', {},
          el('h3', {}, inv ? `Português → ${idioma.nome}` : `${idioma.nome} → Português`),
          el('p', {}, total
            ? `${plural(fila.vencidos.length + fila.errados.length, 'termo para rever', 'termos para rever')} e ${plural(fila.novos.length, 'novo', 'novos')}.`
            : 'Nada para revisar agora.'),
          fila.semTraducao > 0 && el('p', { className: 'vazio' },
            `${plural(fila.semTraducao, 'termo ficou', 'termos ficaram')} de fora por não ter tradução${inv ? '' : ' nem notas'}.`)),
          total > 0 && el('a', { className: 'botao', href: `#/revisar/${idioma.id}${inv ? '/inverso' : ''}` }, 'Começar'));
        }))),
      ...(linhas.length ? [campo('Termos novos por dia, em cada idioma e sentido', limite)]
        : [el('p', { className: 'vazio' }, 'Marque palavras nos textos e escreva a tradução: elas aparecem aqui.')]));
  }

  if (!id) { resumo(); return { atualizar: resumo, async fechar() {} }; }

  const idioma = idiomaDe(estado, id);
  let naTela = false;
  let anterior = null;

  // A fila é recalculada a cada cartão; assim, o que foi revisado no outro aparelho sai dela.
  function proximo() {
    const fila = filaDe(id, inverso);
    const espera = [...fila.vencidos, ...fila.novos, ...fila.errados];
    const item = espera.find((i) => i.termo.chave !== anterior) ?? espera[0];
    naTela = !!item;
    if (item) return mostrarCartao(item, espera.length);
    tela.replaceChildren(el('h1', {}, 'Pronto por agora'),
      el('p', {}, `Você terminou as revisões de ${inverso ? `Português → ${idioma.nome}` : `${idioma.nome} → Português`}.`),
      el('a', { className: 'botao', href: '#/revisar' }, 'Voltar'));
  }

  function mostrarCartao({ termo, cartao }, faltam) {
    const frase = termo.contexto?.frase;
    const trecho = frase && destacar(frase, termo, idioma);
    const resposta = el('div', { id: 'resposta', hidden: true });
    const mostrar = el('button', { id: 'mostrar', className: 'largo' }, 'Mostrar resposta');
    const notas = el('div', { className: 'notas', role: 'group', 'aria-label': 'Como foi?' },
      ...[1, 2, 3, 4].map((nota) => {
        const botao = el('button', { type: 'button', onclick: seguro(async () => {
          for (const b of notas.children) b.disabled = true; // evita contar um toque duplo
          try {
            await registrar({ tipo: inverso ? 'revisao-inversa' : 'revisao', idioma: id, termo: termo.chave, nota, hora: Date.now() });
            calar();
            anterior = termo.chave;
            proximo();
          } finally { for (const b of notas.children) b.disabled = false; }
        }) }, NOTAS[nota], el('small', {}, prazo(responder(cartao, nota, Date.now()))));
        botao.dataset.nota = nota;
        return botao;
      }));
    const nivel = el('select', { id: 'nivel' }, ...NIVEIS.slice(1).map((nome, i) =>
      el('option', { value: i + 1, selected: termo.nivel === i + 1 }, nome)));
    nivel.onchange = seguro(() => registrar({ tipo: 'termo', idioma: id, termo: termo.chave }, { nivel: Number(nivel.value) }));

    const texto = frase ?? termo.escrito;
    const ouvir = el('button', { type: 'button', className: 'discreto', onclick: async () => {
      try { await falar(trechosDeFala(texto, idioma).map(([a, b]) => texto.slice(a, b)), idioma); }
      catch (e) { avisar(e.message, true); }
    } }, 'Ouvir');
    const completa = !frase ? '' : el('p', { className: 'frase', lang: idioma.codigo }, ...(trecho
      ? [frase.slice(0, trecho[0]), el('mark', {}, frase.slice(...trecho)), frase.slice(trecho[1])] : [frase]));
    // Se não der para esconder o termo na frase, ela só aparece junto com a resposta.
    const lacuna = inverso && frase ? comLacuna(frase, termo, idioma) : null;
    const origem = estado.textos.get(termo.contexto?.texto)?.campos;
    por(resposta,
      ...(inverso ? [el('p', { className: 'traducao', lang: idioma.codigo }, termo.escrito), completa, ouvir]
        : [termo.traducao && el('p', { className: 'traducao' }, termo.traducao)]),
      termo.forma ? el('p', { lang: idioma.codigo }, termo.forma) : '',
      termo.notas ? el('p', { className: 'anotacao' }, termo.notas) : '',
      origem ? el('p', { className: 'vazio' }, 'De: ', origem.excluido ? origem.titulo
        : el('a', { href: `#/texto/${termo.contexto.texto}` }, origem.titulo)) : '');
    const avaliar = el('div', { hidden: true }, notas, campo('Nível no texto', nivel));
    mostrar.onclick = () => {
      resposta.hidden = avaliar.hidden = false;
      mostrar.hidden = true;
      notas.children[2].focus({ preventScroll: true });
    };
    tela.replaceChildren(
      el('p', { className: 'topo vazio' }, el('span', {}, inverso ? `Português → ${idioma.nome}` : `${idioma.nome} → Português`), el('span', {}, plural(faltam, 'restante', 'restantes'))),
      el('article', { className: 'cartao caixa' }, ...(inverso
        ? [el('h1', { lang: 'pt-BR' }, termo.traducao), lacuna ? el('p', { className: 'frase', lang: idioma.codigo }, lacuna) : '']
        : [el('h1', { lang: idioma.codigo }, termo.escrito), completa, ouvir]), resposta),
      mostrar, avaliar);
    mostrar.focus({ preventScroll: true });
  }

  const aoTeclar = (e) => {
    if (e.ctrlKey || e.altKey || e.metaKey || e.repeat || e.target.closest('select, input, textarea')) return;
    if (/^[1-4]$/.test(e.key) && tela.querySelector('#resposta:not([hidden])')) tela.querySelector(`[data-nota="${e.key}"]`).click();
  };
  document.addEventListener('keydown', aoTeclar);
  proximo();
  return {
    atualizar() { if (!naTela) proximo(); }, // não troca o cartão enquanto você pensa
    async fechar() { calar(); document.removeEventListener('keydown', aoTeclar); },
  };
}
