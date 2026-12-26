import { el, por, campo, avisar, seguro } from './tela.js';
import { estado, salvarTexto, registrar, conteudoDe, traducaoDe } from './deposito.js';
import { listarTextos, listarIdiomas, textoDe } from './estado.js';
import { limparTexto, paragrafos } from './palavras.js';
import { lembrar, guardar } from './memoria.js';

const andamento = (parte) => el('div', { className: 'andamento', role: 'img', 'aria-label': `${Math.round(parte * 100)}% lido` },
  el('i', { style: `width: ${Math.round(parte * 100)}%` }));

export async function mostrarBiblioteca(tela) {
  const leituras = await lembrar('leituras') ?? {}; // { texto: { quando, parte } }, só deste aparelho
  const textos = listarTextos(estado);
  const grupos = listarIdiomas(estado)
    .map((idioma) => [idioma, textos.filter((t) => t.idioma === idioma.id)
      .sort((a, b) => a.titulo.localeCompare(b.titulo, 'pt-BR', { numeric: true }))])
    .filter(([, lista]) => lista.length);
  const recente = textos.filter((t) => leituras[t.id] && !(leituras[t.id].parte >= 1))
    .sort((a, b) => leituras[b.id].quando - leituras[a.id].quando)[0];
  const cartao = (t) => {
    const parte = leituras[t.id]?.parte;
    const selos = [t.traducao && 'Tradução', t.audio && 'Gravação'].filter(Boolean);
    return el('li', { className: 'caixa' },
      el('a', { href: `#/texto/${t.id}` }, t.titulo),
      el('a', { href: `#/editar/${t.id}`, className: 'discreto', 'aria-label': `Editar ${t.titulo}` }, 'Editar'),
      selos.length > 0 && el('div', { className: 'selos' }, ...selos.map((s) => el('span', {}, s))),
      parte > 0 && andamento(parte));
  };
  por(tela,
    el('div', { className: 'topo' }, el('h1', {}, 'Biblioteca'),
      el('a', { href: '#/novo', className: 'botao' }, 'Adicionar texto')),
    recente && el('a', { className: 'continuar caixa', href: `#/texto/${recente.id}` }, el('small', {}, 'Continuar lendo'),
      el('strong', {}, recente.titulo), leituras[recente.id].parte > 0 && andamento(leituras[recente.id].parte)),
    ...grupos.map(([idioma, lista]) => el('section', {}, el('h2', {}, idioma.nome),
      el('ul', { className: 'textos' }, ...lista.map(cartao)))),
    !grupos.length && el('p', { className: 'vazio' }, 'Nenhum texto ainda. Cole um texto ou importe arquivos .txt.'),
  );
}

// Arquivos antigos podem não estar em UTF-8; nesse caso, tenta o padrão antigo do Windows.
async function lerTxt(arquivo) {
  const bytes = await arquivo.arrayBuffer();
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
  catch { return new TextDecoder('windows-1252').decode(bytes); }
}

export async function mostrarEdicao(tela, id, parte) {
  const texto = id && textoDe(estado, id);
  if (id && !texto) return tela.append(el('p', {}, 'Este texto não existe mais.'));
  const original = texto ? await conteudoDe(texto) : '';
  if (original === null) return tela.append(el('p', {}, 'Este texto ainda não chegou pela sincronização.'));
  const preferido = texto?.idioma ?? await lembrar('ultimo-idioma');
  const idioma = el('select', { id: 'idioma' }, ...listarIdiomas(estado).map((i) =>
    el('option', { value: i.id, selected: i.id === preferido }, i.nome)));
  const titulo = el('input', { id: 'titulo', required: true, value: texto?.titulo ?? '', autocomplete: 'off' });
  const conteudo = el('textarea', { id: 'conteudo', required: true, rows: 14, value: original });
  const jaTraduzido = texto ? await traducaoDe(texto) : null;
  const faltaChegar = !!texto?.traducao && jaTraduzido === null;
  const traducao = el('textarea', { id: 'colar-traducao', rows: 10, lang: 'pt-BR', value: jaTraduzido ?? '', disabled: faltaChegar });
  const txtTraducao = el('input', { id: 'txt-traducao', type: 'file', accept: '.txt,text/plain', disabled: faltaChegar });
  txtTraducao.onchange = seguro(async () => {
    if (!txtTraducao.files[0]) return;
    traducao.value = limparTexto(await lerTxt(txtTraducao.files[0]));
    comparar();
  });
  const contagem = el('p', { id: 'contagem', className: 'vazio' });
  const comparar = () => {
    const [a, b] = [paragrafos(conteudo.value).length, paragrafos(traducao.value).length];
    contagem.textContent = faltaChegar ? 'A tradução deste texto ainda não chegou pela sincronização.'
      : !b ? 'Separe os parágrafos com uma linha em branco, como no original.'
        : a === b ? `Os dois têm ${a} ${a === 1 ? 'parágrafo' : 'parágrafos'}: ao alternar, você continua no mesmo ponto.`
          : `O original tem ${a} e a tradução tem ${b} parágrafos: ao alternar, o ponto será aproximado.`;
  };
  conteudo.oninput = traducao.oninput = comparar;
  const audio = el('input', { id: 'audio', type: 'file', accept: 'audio/*,.mp3,.m4a,.ogg,.opus,.wav' });
  const tirarAudio = el('input', { id: 'tirar-audio', type: 'checkbox' });
  const importar = el('input', { id: 'txt', type: 'file', accept: '.txt,text/plain', multiple: true });

  importar.onchange = seguro(async () => {
    const arquivos = [...importar.files];
    if (arquivos.length === 1) {
      conteudo.value = limparTexto(await lerTxt(arquivos[0]));
      titulo.value ||= arquivos[0].name.replace(/\.txt$/i, '');
      comparar();
      return;
    }
    let importados = 0;
    for (const a of arquivos) {
      const lido = limparTexto(await lerTxt(a));
      if (!lido) continue;
      await salvarTexto({ titulo: a.name.replace(/\.txt$/i, ''), idioma: idioma.value, conteudo: lido });
      importados++;
    }
    await guardar('ultimo-idioma', idioma.value);
    location.hash = '#/';
    avisar(`${importados} textos importados.`);
  });

  const formulario = el('form', {},
    campo('Idioma', idioma),
    !id && campo('Importar .txt (vários de uma vez, se quiser)', importar),
    campo('Título', titulo),
    campo('Texto', conteudo),
    el('details', { open: !!texto?.traducao || parte === 'traducao' }, el('summary', {}, 'Tradução (opcional)'),
      campo('Importar .txt da tradução', txtTraducao),
      campo('Ou cole a tradução aqui', traducao), contagem),
    el('details', { open: !!texto?.audio || parte === 'audio' }, el('summary', {}, 'Gravação em MP3 (opcional)'),
      texto?.audio && el('p', {}, `Anexada: ${texto.audio.nome}`),
      campo(texto?.audio ? 'Trocar por outro arquivo' : 'Escolher arquivo de áudio', audio),
      texto?.audio && el('label', { className: 'opcao' }, tirarAudio, 'Desanexar (o arquivo continua na pasta audios)')),
    el('div', { className: 'acoes' }, el('button', {}, 'Salvar'), el('a', { href: '#/' }, 'Cancelar'),
      id && el('button', { type: 'button', className: 'perigo', onclick: seguro(async () => {
        if (!confirm(`Excluir "${texto.titulo}" da biblioteca? Os termos marcados continuam salvos.`)) return;
        await registrar({ tipo: 'texto', texto: id }, { excluido: true });
        location.hash = '#/';
      }) }, 'Excluir')));
  formulario.onsubmit = seguro(async (e) => {
    e.preventDefault();
    const limpo = limparTexto(conteudo.value);
    if (!limpo || !titulo.value.trim()) return avisar('Preencha o título e o texto.', true);
    const botao = formulario.querySelector('button');
    botao.disabled = true;
    try {
      const novo = await salvarTexto({ id, titulo: titulo.value.trim(), idioma: idioma.value, conteudo: limpo,
        traducao: faltaChegar ? undefined : limparTexto(traducao.value),
        audio: audio.files[0] ?? (tirarAudio.checked ? null : undefined) });
      await guardar('ultimo-idioma', idioma.value);
      location.hash = `#/texto/${novo}`;
    } finally { botao.disabled = false; }
  });
  comparar();
  tela.append(el('h1', {}, id ? 'Editar texto' : 'Adicionar texto'), formulario);
  if (parte === 'traducao') traducao.focus();
  if (parte === 'audio') audio.focus();
}
