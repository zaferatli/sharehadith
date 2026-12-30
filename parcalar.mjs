/** Writes parca/: one small file per surah and per hundred hadiths, so a card can be drawn long before the full texts arrive. */
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';

/** Has to be the same number as PIECE in app.js. */
const PIECE = 100;

const pieces = () => {
  globalThis.window = globalThis;
  for (const file of ['data.js', 'dil/kuran-en.js', 'hadis/bukhari.js', 'dil/bukhari-en.js']) (0, eval)(readFileSync(file, 'utf8'));
  const {KURAN, KURAN_EN, HADIS, HADIS_EN} = globalThis;
  const all = {};
  KURAN.names.forEach((_, s) => {
    const shared = {names: KURAN.names, sizes: KURAN.okunus.map(verses => verses.length), surah: s + 1, arabic: KURAN.ar.sade[s]};
    all[`kuran-${s + 1}-tr`] = {...shared, reading: KURAN.okunus[s], meal: KURAN.meal.vakfi[s]};
    all[`kuran-${s + 1}-en`] = {...shared, english: KURAN_EN.names, reading: KURAN_EN.okunus[s], meal: KURAN_EN.meal[s]};
  });
  const {bolumler, hadisler} = HADIS.bukhari;
  for (const no of new Set(hadisler.map(row => Math.floor(row[0] / PIECE)))) {
    const rows = hadisler.filter(row => Math.floor(row[0] / PIECE) === no);
    all[`bukhari-${no}-tr`] = {sections: {tr: bolumler.tr}, rows};
    all[`bukhari-${no}-en`] = {sections: {en: bolumler.en}, rows: rows.map(([number, arabic, , ...rest]) => [number, arabic, '', ...rest]), english: Object.fromEntries(rows.map(([number]) => [number, HADIS_EN.bukhari[number] ?? '']))};
  }
  return all;
};
const script = (name, piece) => `(window.PARCA??={})["${name}"]=${JSON.stringify(piece).replace(/</g, '\\u003c')};`;

/** Returns what a plain visit opens with, to be put into the page itself. */
export const writePieces = () => {
  mkdirSync('dist/parca');
  const all = pieces();
  for (const [name, piece] of Object.entries(all)) writeFileSync(`dist/parca/${name}.js`, script(name, piece));
  return ['kuran-1-tr', 'kuran-1-en'].map(name => script(name, all[name])).join('\n');
};
