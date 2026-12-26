import { el, campo, avisar, seguro } from './tela.js';
import { estado, registrar, exportarBackup, importarBackup } from './deposito.js';
import { listarIdiomas } from './estado.js';
import { todasVozes, aoMudarVozes, servePara, escolherVoz, vozPreferida, guardarVoz, exemploDe, falar } from './voz.js';
import { controlesAparencia } from './aparencia.js';
import { enderecoValido } from './idiomas.js';

const paraLinhas = (dicionarios) => dicionarios.map((d) => `${d.nome} | ${d.url}`).join('\n');

function lerDicionarios(linhas) {
  return linhas.split('\n').map((l) => l.trim()).filter(Boolean).map((linha) => {
    const corte = linha.indexOf('|');
    const nome = linha.slice(0, corte).trim();
    const url = linha.slice(corte + 1).trim();
    if (corte < 1 || !nome || !enderecoValido(url)) throw new Error(`Confira esta linha: "${linha}". O formato é Nome | https://site/{termo}`);
    return { nome, url };
  });
}

function formularioIdioma(idioma) {
  const nome = el('input', { value: idioma?.nome ?? '', required: true });
  const codigo = el('input', { value: idioma?.codigo ?? '', required: true, pattern: '[a-z]{2,3}', placeholder: 'fr', autocapitalize: 'off', disabled: !!idioma });
  const dicionarios = el('textarea', { rows: 4, value: paraLinhas(idioma?.dicionarios ?? []), spellcheck: false });
  const acentos = el('input', { type: 'checkbox', checked: idioma?.ignorarAcentos ?? false });
  const apostrofo = el('input', { type: 'checkbox', checked: idioma?.apostrofoSepara ?? false });
  const formulario = el('form', {},
    campo('Nome', nome),
    campo('Código do idioma (fr = francês, it = italiano, en = inglês)', codigo),
    campo('Dicionários, um por linha: Nome | endereço com {termo}', dicionarios),
    el('label', { className: 'opcao' }, acentos, 'Ignorar acentos ao reconhecer palavras (amō = amo)'),
    el('label', { className: 'opcao' }, apostrofo, "Apóstrofo separa palavras (l'homme = l' + homme)"),
    el('button', {}, idioma ? 'Salvar idioma' : 'Adicionar idioma'));
  formulario.onsubmit = seguro(async (e) => {
    e.preventDefault();
    const id = idioma?.id ?? codigo.value;
    if (!idioma && estado.idiomas.has(id)) return avisar('Já existe um idioma com esse código.', true);
    const novos = { nome: nome.value.trim(), codigo: codigo.value, dicionarios: lerDicionarios(dicionarios.value),
      ignorarAcentos: acentos.checked, apostrofoSepara: apostrofo.checked };
    const mudou = Object.fromEntries(Object.entries(novos).filter(([c, v]) => JSON.stringify(v) !== JSON.stringify(idioma?.[c])));
    if (Object.keys(mudou).length) await registrar({ tipo: 'idioma', idioma: id }, mudou);
    avisar('Idioma salvo.');
    dispatchEvent(new Event('redesenhar'));
  });
  return el('details', {}, el('summary', {}, idioma?.nome ?? 'Adicionar outro idioma'), formulario);
}

async function escolhaDeVoz(idioma, vozes) {
  const nomear = (v) => el('option', { value: v.voiceURI }, `${v.name} (${v.lang})${v.localService ? '' : ', pela internet'}`);
  const doIdioma = vozes.filter((v) => servePara(v, idioma));
  const outras = vozes.filter((v) => !servePara(v, idioma)).sort((a, b) => a.lang.localeCompare(b.lang));
  const preferida = await vozPreferida(idioma);
  const lista = el('select', { id: `voz-${idioma.id}` },
    el('option', { value: '' }, doIdioma.length ? 'Automática' : 'Nenhuma'),
    ...(doIdioma.length ? [el('optgroup', { label: idioma.nome }, ...doIdioma.map(nomear))] : []),
    ...(outras.length ? [el('optgroup', { label: 'Substitutas (outra língua)' }, ...outras.map(nomear))] : []));
  lista.value = vozes.some((v) => v.voiceURI === preferida) ? preferida : '';
  const testar = el('button', { type: 'button', className: 'discreto', onclick: async () => {
    try { await falar([exemploDe(idioma)], idioma); } catch (e) { avisar(e.message, true); }
  } }, 'Testar voz');
  const conferir = () => { testar.disabled = !escolherVoz(vozes, idioma, lista.value); };
  lista.onchange = seguro(async () => { await guardarVoz(idioma, lista.value); conferir(); });
  conferir();
  return el('div', { className: 'voz' }, campo(idioma.nome, lista),
    !doIdioma.length && el('p', { className: 'vazio' }, `Este aparelho não tem voz para ${idioma.nome}. ${idioma.codigo === 'la'
      ? 'Uma voz italiana costuma ser a substituta mais próxima da pronúncia eclesiástica.' : 'Você pode instalar uma no sistema ou escolher uma substituta.'}`),
    testar);
}

export function mostrarAjustes(tela, pasta) {
  const importar = el('input', { id: 'backup', type: 'file', accept: '.json,application/json' });
  importar.onchange = seguro(async () => {
    if (!importar.files[0]) return;
    const total = await importarBackup(await importar.files[0].text());
    avisar(total ? `Backup importado: ${total} alterações recuperadas.` : 'Tudo deste backup já estava aqui.');
    dispatchEvent(new Event('redesenhar'));
  });
  const vozesNaTela = el('section', { id: 'vozes' }, el('h2', {}, 'Vozes'),
    el('p', {}, 'Valem só para este aparelho. Teste cada uma: o Android pode listar vozes que não estão instaladas.'));
  const lista = el('div', {}, el('p', { className: 'vazio' }, 'Procurando vozes…'));
  vozesNaTela.append(lista);
  let achou = false;
  const procurar = seguro(async () => {
    if (achou) return;
    const vozes = await todasVozes();
    if (achou) return;
    achou = vozes.length > 0;
    if (achou) return lista.replaceChildren(...await Promise.all(listarIdiomas(estado).map((i) => escolhaDeVoz(i, vozes))));
    lista.replaceChildren(el('p', {}, 'Este navegador não encontrou nenhuma voz no sistema.'));
    if (/Linux/.test(navigator.userAgent) && !/Android/.test(navigator.userAgent)) {
      lista.append(el('p', {}, 'No Linux, o navegador só usa as vozes instaladas se for aberto com a opção ',
        el('code', {}, '--enable-speech-dispatcher'), '. Feche todas as janelas dele antes de abrir com ela.'));
    }
  });
  aoMudarVozes(procurar); // as vozes podem chegar depois que a tela abriu
  procurar();
  tela.append(el('h1', {}, 'Ajustes'),
    el('section', {}, el('h2', {}, 'Aparência'), controlesAparencia()),
    el('section', {}, el('h2', {}, 'Pasta'),
      el('p', {}, pasta.nome ? `Pasta atual: ${pasta.nome}` : 'Nenhuma pasta escolhida. Por enquanto, os dados estão só neste navegador.'),
      pasta.suportado
        ? el('button', { onclick: pasta.escolher }, pasta.nome ? 'Trocar de pasta' : 'Escolher pasta')
        : el('p', {}, 'Este navegador não permite escolher pastas. Use Chrome ou Vivaldi.'),
      pasta.nome && el('p', { className: 'vazio' }, 'Se trocar de pasta, copie também a subpasta "audios", das gravações.')),
    el('section', {}, el('h2', {}, 'Idiomas'), ...listarIdiomas(estado).map(formularioIdioma), formularioIdioma()),
    vozesNaTela,
    el('section', {}, el('h2', {}, 'Backup'),
      el('p', {}, 'O backup reúne textos, traduções, termos e ajustes em um só arquivo. Importar soma ao que já existe, sem apagar nada. As gravações em MP3 não entram, por serem grandes: copie a subpasta "audios" da sua pasta.'),
      el('button', { id: 'exportar', onclick: seguro(async () => {
        const url = URL.createObjectURL(new Blob([await exportarBackup()], { type: 'application/json' }));
        el('a', { href: url, download: `modern-lwt-backup-${new Date().toISOString().slice(0, 10)}.json` }).click();
        setTimeout(() => URL.revokeObjectURL(url), 60000);
      }) }, 'Exportar backup'),
      campo('Importar backup', importar)));
}
