// Idiomas de fábrica. O que você muda em Ajustes fica nas alterações, não aqui.
// {termo} é trocado pela palavra procurada.
export const IDIOMAS = {
  de: {
    nome: 'Alemão', codigo: 'de', ignorarAcentos: false, apostrofoSepara: false,
    dicionarios: [
      { nome: 'DWDS', url: 'https://www.dwds.de/?q={termo}' },
      { nome: 'Pons', url: 'https://pt.pons.com/tradu%C3%A7%C3%A3o/alem%C3%A3o-portugu%C3%AAs/{termo}' },
      { nome: 'Wikcionário', url: 'https://pt.wiktionary.org/wiki/{termo}' },
    ],
  },
  la: {
    nome: 'Latim', codigo: 'la', ignorarAcentos: true, apostrofoSepara: false,
    dicionarios: [
      { nome: 'Olivetti', url: 'https://www.grand-dictionnaire-latin.com/dictionnaire-latin-francais.php?parola={termo}' },
      { nome: 'Logeion', url: 'https://logeion.uchicago.edu/{termo}' },
      { nome: 'Wikcionário', url: 'https://pt.wiktionary.org/wiki/{termo}' },
    ],
  },
};

export const enderecoValido = (url) => /^https?:\/\/[^\s]+$/i.test(url) && url.includes('{termo}');
export const linkDe = (url, termo) => url.replaceAll('{termo}', encodeURIComponent(termo));
