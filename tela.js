// Acrescenta só o que existe; o append do navegador escreveria "false" ou "undefined" na tela.
export const por = (no, ...filhos) => no.append(...filhos.filter((f) => f != null && f !== false));

// Ajudante para criar elementos da tela sem interpretar texto como código.
export function el(tipo, props = {}, ...filhos) {
  const e = document.createElement(tipo);
  for (const [nome, valor] of Object.entries(props)) {
    if (nome in e && nome !== 'list' && nome !== 'style') e[nome] = valor;
    else e.setAttribute(nome, valor);
  }
  por(e, ...filhos);
  return e;
}

export const campo = (rotulo, controle) => el('label', { className: 'campo' }, rotulo, controle);

// Todo aviso some sozinho e pode ser dispensado com um toque. Erros ficam um pouco mais.
export function avisar(texto, erro = false) {
  const aviso = document.getElementById('aviso');
  aviso.replaceChildren(el('span', {}, texto), el('button', { type: 'button', 'aria-label': 'Fechar aviso' }, '✕'));
  aviso.className = erro ? 'erro' : '';
  aviso.onclick = dispensar;
  aviso.hidden = false;
  clearTimeout(avisar.relogio);
  avisar.relogio = setTimeout(dispensar, erro ? 10000 : 5000);
}
export function dispensar() {
  clearTimeout(avisar.relogio);
  document.getElementById('aviso').hidden = true;
}

// Executa uma ação e mostra na tela qualquer erro.
export const seguro = (acao) => async (...args) => {
  try { return await acao(...args); } catch (e) {
    if (e.name !== 'AbortError') avisar(`Algo deu errado: ${e.message}`, true);
  }
};
