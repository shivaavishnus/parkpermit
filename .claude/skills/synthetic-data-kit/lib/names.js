/**
 * Fictional people and organisations. Names are assembled from invented syllables, so they read
 * naturally but are not drawn from lists of real people. Use IDs, not names, as keys.
 */
const FIRST_A = [
  'Ava',
  'Bri',
  'Cal',
  'Dar',
  'Eli',
  'Fen',
  'Gal',
  'Hal',
  'Iro',
  'Jun',
  'Kae',
  'Lio',
  'Mar',
  'Nel',
  'Ori',
  'Pax',
  'Quin',
  'Ren',
  'Sol',
  'Tav',
];
const FIRST_B = ['a', 'en', 'ia', 'o', 'is', 'el', 'yn', 'ar', 'ie', 'an'];
const LAST_A = [
  'Ash',
  'Brook',
  'Cald',
  'Dun',
  'Ell',
  'Fair',
  'Grey',
  'Holl',
  'Ivy',
  'Kes',
  'Lind',
  'Mar',
  'North',
  'Oak',
  'Pen',
  'Quill',
  'Rowan',
  'Stone',
  'Thorn',
  'Vale',
];
const LAST_B = ['ford', 'vale', 'wick', 'more', 'ley', 'bank', 'ridge', 'well', 'croft', 'mere'];

export function personName(rng) {
  return `${rng.pick(FIRST_A)}${rng.pick(FIRST_B)} ${rng.pick(LAST_A)}${rng.pick(LAST_B)}`;
}

/** Use reserved example domains (RFC 2606) for any email/URL so nothing reaches a real inbox. */
export function exampleEmail(rng, domain = 'example.test') {
  return `${rng.pick(FIRST_A).toLowerCase()}.${rng.pick(LAST_A).toLowerCase()}${rng.int(1, 999)}@${domain}`;
}
