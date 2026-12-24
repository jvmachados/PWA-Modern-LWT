import { el, campo, avisar, seguro } from './tela.js';
import { estado, salvarTexto, registrar, conteudoDe } from './deposito.js';
import { listarTextos, listarIdiomas, textoDe } from './estado.js';
import { limparTexto } from './palavras.js';
import { lembrar, guardar } from './memoria.js';

export function mostrarBiblioteca(tela) {
  const textos = listarTextos(estado);
  const grupos = listarIdiomas(estado)
    .map((idioma) => [idioma, textos.filter((t) => t.idioma === idioma.id)
      .sort((a, b) => a.titulo.localeCompare(b.titulo, 'pt-BR', { numeric: true }))])
    .filter(([, lista]) => lista.length);
  tela.append(
    el('div', { className: 'topo' }, el('h1', {}, 'Biblioteca'),
      el('a', { href: '#/novo', className: 'botao' }, 'Adicionar texto')),
    ...grupos.map(([idioma, lista]) => el('section', {}, el('h2', {}, idioma.nome),
      el('ul', { className: 'textos' }, ...lista.map((t) => el('li', {},
        el('a', { href: `#/texto/${t.id}` }, t.titulo),
        el('a', { href: `#/editar/${t.id}`, className: 'discreto', 'aria-label': `Editar ${t.titulo}` }, 'Editar')))))),
    !grupos.length && el('p', { className: 'vazio' }, 'Nenhum texto ainda. Cole um texto ou importe arquivos .txt.'),
  );
}

// Arquivos antigos podem não estar em UTF-8; nesse caso, tenta o padrão antigo do Windows.
async function lerTxt(arquivo) {
  const bytes = await arquivo.arrayBuffer();
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
  catch { return new TextDecoder('windows-1252').decode(bytes); }
}

export async function mostrarEdicao(tela, id) {
  const texto = id && textoDe(estado, id);
  if (id && !texto) return tela.append(el('p', {}, 'Este texto não existe mais.'));
  const original = texto ? await conteudoDe(texto) : '';
  if (original === null) return tela.append(el('p', {}, 'Este texto ainda não chegou pela sincronização.'));
  const preferido = texto?.idioma ?? await lembrar('ultimo-idioma');
  const idioma = el('select', { id: 'idioma' }, ...listarIdiomas(estado).map((i) =>
    el('option', { value: i.id, selected: i.id === preferido }, i.nome)));
  const titulo = el('input', { id: 'titulo', required: true, value: texto?.titulo ?? '', autocomplete: 'off' });
  const conteudo = el('textarea', { id: 'conteudo', required: true, rows: 14, value: original });
  const importar = el('input', { id: 'txt', type: 'file', accept: '.txt,text/plain', multiple: true });

  importar.onchange = seguro(async () => {
    const arquivos = [...importar.files];
    if (arquivos.length === 1) {
      conteudo.value = limparTexto(await lerTxt(arquivos[0]));
      titulo.value ||= arquivos[0].name.replace(/\.txt$/i, '');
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
      const novo = await salvarTexto({ id, titulo: titulo.value.trim(), idioma: idioma.value, conteudo: limpo });
      await guardar('ultimo-idioma', idioma.value);
      location.hash = `#/texto/${novo}`;
    } finally { botao.disabled = false; }
  });
  tela.append(el('h1', {}, id ? 'Editar texto' : 'Adicionar texto'), formulario);
}
