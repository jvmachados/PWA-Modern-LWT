// Acrescenta só o que existe; o append do navegador escreveria "false" ou "undefined" na tela.
export const por = (no, ...filhos) => no.append(...filhos.filter((f) => f != null && f !== false));

// Ajudante para criar elementos da tela sem interpretar texto como código.
export function el(tipo, props = {}, ...filhos) {
  const e = document.createElement(tipo);
  for (const [nome, valor] of Object.entries(props)) {
    if (nome in e && nome !== 'list') e[nome] = valor;
    else e.setAttribute(nome, valor);
  }
  por(e, ...filhos);
  return e;
}

export const campo = (rotulo, controle) => el('label', { className: 'campo' }, rotulo, controle);

export function avisar(texto, erro = false) {
  const aviso = document.getElementById('aviso');
  aviso.textContent = texto;
  aviso.className = erro ? 'erro' : '';
  aviso.hidden = !texto;
  clearTimeout(avisar.relogio);
  if (!erro) avisar.relogio = setTimeout(() => { aviso.hidden = true; }, 5000);
}

// Executa uma ação e mostra na tela qualquer erro.
export const seguro = (acao) => async (...args) => {
  try { return await acao(...args); } catch (e) {
    if (e.name !== 'AbortError') avisar(`Algo deu errado: ${e.message}`, true);
  }
};
