import { el, por, campo, avisar, seguro } from './tela.js';
import { estado, conteudoDe, traducaoDe, registrar } from './deposito.js';
import { textoDe, termoDe, idiomaDe, listarTermos, NIVEIS } from './estado.js';
import { paragrafos, separar, fraseEm, termoSelecionado, acharExpressoes, semAcentos, trechosDeFala } from './palavras.js';
import { enderecoValido, linkDe } from './idiomas.js';
import { falar, calar } from './voz.js';
import { criarTocador } from './tocador.js';
import { controlesAparencia } from './aparencia.js';
import { criarGravacao } from './gravacao.js';
import { lembrar, guardar } from './memoria.js';

const nivelDe = (idioma, chave) => termoDe(estado, idioma.id, chave)?.nivel ?? 0;

// Devolve { atualizar, fechar } para o app avisar quando os dados mudam ou a tela troca.
export async function mostrarLeitor(tela, id) {
  const texto = textoDe(estado, id);
  if (!texto) { tela.append(el('p', {}, 'Este texto não existe mais.')); return null; }
  const conteudo = await conteudoDe(texto);
  if (conteudo === null) {
    tela.append(el('h1', {}, texto.titulo),
      el('p', {}, 'O arquivo deste texto ainda não chegou pela sincronização. Tente de novo daqui a pouco.'));
    return null;
  }
  const idioma = idiomaDe(estado, texto.idioma);
  const blocos = paragrafos(conteudo).map((p) => ({ texto: p, palavras: separar(p, idioma), no: el('p') }));
  const corpo = el('article', { id: 'texto', lang: idioma.codigo }, ...blocos.map((b) => b.no));
  blocos.forEach((b, i) => { b.no.dataset.bloco = i; });
  const marcar = el('button', { id: 'marcar', hidden: true }, 'Marcar seleção');
  const painel = el('aside', { id: 'painel', hidden: true, 'aria-label': 'Termo' });
  const trechos = blocos.flatMap((b) => trechosDeFala(b.texto, idioma)
    .map(([ini, fim]) => ({ bloco: b, ini, fim, texto: b.texto.slice(ini, fim).replace(/\s+/g, ' ') })));
  const traducao = texto.traducao ? await traducaoDe(texto) : '';
  const traduzidos = paragrafos(traducao ?? '').map((p) => el('p', {}, p));
  const traduzido = el('article', { id: 'traducao', lang: 'pt-BR', hidden: true }, ...(traducao === null
    ? [el('p', {}, 'A tradução ainda não chegou pela sincronização. Tente de novo daqui a pouco.')] : traduzidos));
  const alternar = el('button', { id: 'alternar', type: 'button', hidden: !texto.traducao }, 'Ver tradução');
  alternar.onclick = seguro(async () => {
    const [de, para] = corpo.hidden ? [traduzidos, blocos.map((b) => b.no)] : [blocos.map((b) => b.no), traduzidos];
    const teto = () => document.querySelector('header').getBoundingClientRect().bottom;
    const noTopo = scrollY < 40;
    // Guarda em que parágrafo, e em que altura dele, você está.
    const achado = de.findIndex((no) => no.getBoundingClientRect().bottom > teto());
    const i = achado < 0 ? de.length - 1 : achado;
    const lugar = de[i]?.getBoundingClientRect();
    const altura = lugar ? Math.max(0, (teto() - lugar.top) / lugar.height) : 0;
    if (traduzido.hidden) {
      await salvarAberto();
      fechar();
      tocador.fechar();
      calar();
      getSelection().removeAllRanges();
    }
    corpo.hidden = !corpo.hidden;
    traduzido.hidden = !corpo.hidden;
    ouvir.hidden = corpo.hidden;
    alternar.textContent = corpo.hidden ? 'Ver original' : 'Ver tradução';
    const igual = de.length === para.length || de.length < 2;
    const alvo = para[Math.min(para.length - 1, igual ? i : Math.round(i * (para.length - 1) / (de.length - 1)))];
    if (noTopo || !alvo) return scrollTo(0, 0);
    const novo = alvo.getBoundingClientRect();
    scrollBy(0, novo.top + altura * novo.height - teto() + (altura ? 0 : -8));
  });
  const ouvir = el('button', { id: 'ouvir', type: 'button', className: 'discreto', onclick: () => {
    const topo = document.querySelector('header').getBoundingClientRect().bottom;
    const visivel = blocos.find((b) => b.no.getBoundingClientRect().bottom > topo + 20);
    tocador.tocar(Math.max(0, trechos.findIndex((t) => t.bloco === visivel)));
  } }, texto.audio ? 'Voz' : 'Ouvir');
  const gravacao = texto.audio ? criarGravacao(texto, () => { tocador.pausar(); calar(); }) : null;
  const tocarGravacao = gravacao && el('button', { id: 'tocar-gravacao', type: 'button', className: 'discreto', onclick: gravacao.abrir }, 'Gravação');
  const faltam = [!texto.traducao && el('a', { href: `#/editar/${id}/traducao` }, 'Adicionar tradução'),
    !texto.audio && el('a', { href: `#/editar/${id}/audio` }, 'Anexar MP3')].filter(Boolean);
  const leitura = el('div', { id: 'leitura', className: 'caixa', hidden: true }, controlesAparencia());
  const ajustar = el('button', { id: 'ajustar', type: 'button', className: 'discreto', 'aria-label': 'Ajustes de leitura', 'aria-expanded': 'false', onclick: () => {
    leitura.hidden = !leitura.hidden;
    ajustar.setAttribute('aria-expanded', String(!leitura.hidden));
  } }, 'Aa');
  const botoes = el('div', { className: 'botoes' });
  por(botoes, tocarGravacao, ouvir, ajustar, ...faltam);
  por(tela, el('h1', {}, texto.titulo), botoes, leitura,
    corpo, traduzido, alternar, marcar, painel);

  // Destaca a frase lida sem mexer nas cores das palavras.
  const tocador = criarTocador(trechos, idioma, (trecho, parado) => {
    if (!window.Highlight) return;
    CSS.highlights.delete('falando');
    if (!trecho) return;
    const alcance = document.createRange();
    const nos = document.createTreeWalker(trecho.bloco.no, NodeFilter.SHOW_TEXT);
    let conta = 0;
    let comecou = false;
    while (nos.nextNode()) {
      const no = nos.currentNode;
      if (!comecou && trecho.ini < conta + no.length) { alcance.setStart(no, trecho.ini - conta); comecou = true; }
      if (trecho.fim <= conta + no.length) { alcance.setEnd(no, trecho.fim - conta); break; }
      conta += no.length;
    }
    CSS.highlights.set('falando', new Highlight(alcance));
    if (parado) return;
    const { top, bottom } = alcance.getBoundingClientRect();
    const teto = document.querySelector('header').getBoundingClientRect().bottom;
    const chao = painel.hidden || innerWidth >= 1024 ? innerHeight : painel.getBoundingClientRect().top;
    if (top < teto || bottom > chao) scrollBy({ top: top - teto - 24, behavior: 'smooth' });
  }, () => gravacao?.pausar());

  let expressoesAtuais = null;
  let salvarAberto = async () => {};

  function desenhar(bloco) {
    const expressoes = acharExpressoes(bloco.palavras, expressoesAtuais);
    const partes = [];
    let fim = 0;
    let grupo = null;
    bloco.palavras.forEach((p, i) => {
      const espaco = bloco.texto.slice(fim, p.ini);
      (grupo ?? { push: (x) => partes.push(x) }).push(espaco);
      const aqui = expressoes.find((x) => x.de === i);
      if (aqui) grupo = Object.assign([], { info: aqui });
      const no = el('span', { className: 'palavra' }, p.texto);
      no.dataset.i = i;
      (grupo ?? partes).push(no);
      if (grupo?.info.ate === i) {
        const caixa = el('span', { className: 'expressao' }, ...grupo);
        caixa.dataset.chave = grupo.info.chave;
        partes.push(caixa);
        grupo = null;
      }
      fim = p.fim;
    });
    bloco.no.replaceChildren(...partes, bloco.texto.slice(fim));
  }

  function atualizar() {
    const expressoes = listarTermos(estado, idioma.id).map((t) => t.chave).filter((c) => c.includes(' ')).sort();
    if (expressoes.join('\n') !== expressoesAtuais?.join('\n')) {
      expressoesAtuais = expressoes;
      blocos.forEach(desenhar);
    }
    for (const b of blocos) {
      for (const no of b.no.querySelectorAll('.palavra')) no.dataset.nivel = nivelDe(idioma, b.palavras[no.dataset.i].chave);
      for (const no of b.no.querySelectorAll('.expressao')) no.dataset.nivel = nivelDe(idioma, no.dataset.chave);
    }
    tocador.remarcar();
  }

  async function abrirPainel(termo, bloco, expressao) {
    gravacao?.pausar();
    tocador.pausar(); // olhar uma palavra interrompe a leitura; "Continuar" retoma
    await salvarAberto();
    const frase = fraseEm(bloco.texto, idioma, termo.ini, termo.fim);
    const salvo = termoDe(estado, idioma.id, termo.chave);
    const alvo = { tipo: 'termo', idioma: idioma.id, termo: termo.chave };
    const entradas = {
      traducao: el('input', { value: salvo?.traducao ?? '', autocomplete: 'off', lang: 'pt-BR' }),
      forma: el('input', { value: salvo?.forma ?? '', autocomplete: 'off', autocapitalize: 'off', lang: idioma.codigo }),
      notas: el('textarea', { value: salvo?.notas ?? '', rows: 2 }),
    };
    // Só vai para o registro o que você mudou aqui; assim não desfaz uma edição do outro aparelho.
    const base = Object.fromEntries(Object.entries(entradas).map(([n, e]) => [n, e.value]));

    const gravar = async (extra = {}) => {
      const campos = { ...extra };
      for (const [nome, e] of Object.entries(entradas)) if (e.value !== base[nome]) campos[nome] = e.value;
      if (!Object.keys(campos).length) return;
      if (!termoDe(estado, idioma.id, termo.chave)) {
        Object.assign(campos, { nivel: 1, ...campos, escrito: termo.texto, contexto: { frase, texto: id }, excluido: false });
        for (const [nome, e] of Object.entries(entradas)) campos[nome] = e.value;
      }
      for (const [nome, e] of Object.entries(entradas)) base[nome] = e.value;
      await registrar(alvo, campos);
      atualizar();
      preencher();
    };
    salvarAberto = gravar;

    const niveis = el('div', { className: 'niveis', role: 'group', 'aria-label': 'Nível' },
      ...NIVEIS.slice(1).map((nome, i) => {
        const botao = el('button', { type: 'button', onclick: seguro(() => gravar({ nivel: i + 1 })) }, nome);
        botao.dataset.nivel = i + 1;
        return botao;
      }));
    const dicionarios = el('div', { className: 'dicionarios' });
    const contexto = el('div', { className: 'contexto' });
    const remover = el('button', { type: 'button', className: 'discreto', onclick: seguro(async () => {
      salvarAberto = async () => {};
      await registrar(alvo, { excluido: true });
      atualizar();
      fechar();
    }) }, 'Remover marcação');

    function preencher() {
      const atual = termoDe(estado, idioma.id, termo.chave);
      for (const b of niveis.children) b.setAttribute('aria-pressed', String(Number(b.dataset.nivel) === atual?.nivel));
      remover.hidden = !atual;
      const procurar = entradas.forma.value.trim() || termo.texto;
      dicionarios.replaceChildren(...(idioma.dicionarios ?? []).filter((d) => enderecoValido(d.url)).map((d) =>
        el('a', { href: linkDe(d.url, idioma.ignorarAcentos ? semAcentos(procurar) : procurar), target: '_blank', rel: 'noopener noreferrer' }, d.nome)));
      contexto.replaceChildren();
      if (atual?.contexto) {
        const origem = estado.textos.get(atual.contexto.texto)?.campos.titulo ?? 'texto desconhecido';
        contexto.append(el('q', { lang: idioma.codigo }, atual.contexto.frase), el('small', {}, `Guardada de: ${origem}`));
        if (atual.contexto.frase !== frase) contexto.append(el('button', { type: 'button', className: 'discreto',
          onclick: seguro(() => gravar({ contexto: { frase, texto: id } })) }, 'Trocar pela frase daqui'));
      }
    }
    entradas.forma.oninput = preencher;
    for (const e of Object.values(entradas)) e.onchange = seguro(() => gravar());

    painel.replaceChildren(
      el('div', { className: 'topo' }, el('h2', { lang: idioma.codigo }, termo.texto),
        el('button', { type: 'button', className: 'discreto', onclick: seguro(async () => { await salvarAberto(); fechar(); }) }, 'Fechar')),
      ...(expressao ? [el('button', { type: 'button', className: 'discreto', onclick: seguro(() => abrirPainel(expressao, bloco)) },
        `Ver a expressão "${expressao.texto}"`)] : []),
      dicionarios,
      el('div', { className: 'sons' },
        el('button', { type: 'button', className: 'discreto', onclick: seguro(() => falarSo([termo.texto])) }, 'Ouvir termo'),
        el('button', { type: 'button', className: 'discreto', onclick: seguro(() => falarSo(
          trechosDeFala(frase, idioma).map(([a, b]) => frase.slice(a, b)))) }, 'Ouvir frase'),
        el('button', { type: 'button', className: 'discreto', onclick: () => tocador.tocar(
          trechos.findIndex((t) => t.bloco === bloco && t.fim > termo.ini)) }, 'Ler daqui')),
      niveis,
      campo('Tradução', entradas.traducao),
      campo('Forma de dicionário (opcional)', entradas.forma),
      campo('Notas', entradas.notas),
      contexto, remover);
    preencher();
    painel.hidden = false;
    document.body.classList.add('com-painel');
    painel.scrollTop = 0;
  }

  function fechar() {
    painel.hidden = true;
    document.body.classList.remove('com-painel');
    salvarAberto = async () => {};
  }

  const falarSo = async (partes) => {
    gravacao?.pausar();
    tocador.pausar();
    try { await falar(partes, idioma); } catch (e) { avisar(e.message, true); }
  };

  corpo.onclick = seguro(async (e) => {
    const no = e.target.closest('.palavra');
    if (!no || !getSelection().isCollapsed) return;
    const bloco = blocos[no.closest('[data-bloco]').dataset.bloco];
    const palavra = bloco.palavras[no.dataset.i];
    const caixa = no.closest('.expressao');
    let expressao;
    if (caixa) {
      const nos = caixa.querySelectorAll('.palavra');
      const de = bloco.palavras[nos[0].dataset.i];
      const ate = bloco.palavras[nos[nos.length - 1].dataset.i];
      expressao = termoSelecionado(bloco.texto, bloco.palavras, idioma, de.ini, ate.fim);
    }
    await abrirPainel(palavra, bloco, expressao);
    no.scrollIntoView({ block: 'nearest' });
  });

  // A seleção é lida assim que muda, porque tocar no botão pode desfazê-la.
  let selecionado = null;
  const aoSelecionar = () => {
    const selecao = getSelection();
    const trecho = selecao.rangeCount && !selecao.isCollapsed ? selecao.getRangeAt(0) : null;
    const no = trecho && corpo.contains(trecho.startContainer)
      && (trecho.startContainer.closest?.('[data-bloco]') ?? trecho.startContainer.parentElement.closest('[data-bloco]'));
    if (!no) { setTimeout(() => { if (getSelection().isCollapsed) marcar.hidden = true; }, 300); return; }
    const antes = document.createRange();
    antes.setStart(no, 0);
    antes.setEnd(trecho.startContainer, trecho.startOffset);
    const dentro = trecho.cloneRange();
    if (!no.contains(trecho.endContainer)) dentro.setEnd(no, no.childNodes.length);
    const ini = antes.toString().length;
    const bloco = blocos[no.dataset.bloco];
    const termo = termoSelecionado(bloco.texto, bloco.palavras, idioma, ini, ini + dentro.toString().length);
    selecionado = termo && { termo, bloco };
    marcar.hidden = !termo;
  };
  document.addEventListener('selectionchange', aoSelecionar);
  marcar.onmousedown = (e) => e.preventDefault();
  marcar.onclick = seguro(async () => {
    if (!selecionado) return;
    const { termo, bloco } = selecionado;
    if (termo.chave.split(' ').length > 12) return avisar('Selecione no máximo 12 palavras.', true);
    getSelection().removeAllRanges();
    marcar.hidden = true;
    await abrirPainel(termo, bloco);
  });

  // Lembra o parágrafo em que você parou, só neste aparelho.
  const cabecalho = document.querySelector('header').offsetHeight;
  const indice = () => Math.max(0, blocos.findIndex((b) => b.no.getBoundingClientRect().bottom > cabecalho));
  let relogio;
  const guardarPosicao = () => {
    clearTimeout(relogio);
    relogio = setTimeout(() => {
      if (corpo.hidden) return; // só a posição no original é lembrada
      const i = indice();
      guardar(`posicao-${id}`, i);
      guardarLeitura(i);
    }, 400);
  };
  // Quanto já foi lido, para a Biblioteca. Um texto que cabe inteiro na tela não tem andamento.
  const guardarLeitura = async (i) => {
    const { top, bottom } = corpo.getBoundingClientRect();
    const parte = bottom > innerHeight ? i / blocos.length : top >= 0 ? null : 1;
    await guardar('leituras', { ...await lembrar('leituras'), [id]: { quando: Date.now(), parte } });
  };
  atualizar();
  const posicao = await lembrar(`posicao-${id}`);
  if (posicao) blocos[posicao]?.no.scrollIntoView();
  if (tela.isConnected) await guardarLeitura(indice());
  addEventListener('scroll', guardarPosicao, { passive: true });

  const aoEsconder = () => { if (document.hidden) salvarAberto(); };
  document.addEventListener('visibilitychange', aoEsconder);

  return {
    atualizar,
    async fechar() {
      tocador.fechar();
      gravacao?.fechar();
      calar();
      clearTimeout(relogio);
      removeEventListener('scroll', guardarPosicao);
      document.removeEventListener('selectionchange', aoSelecionar);
      document.removeEventListener('visibilitychange', aoEsconder);
      await salvarAberto();
      fechar();
    },
  };
}
