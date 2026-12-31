'use strict';
/**
 * Reads requests such as "İbrahim 31-45" or "6018", splits them into pictures and
 * draws them. The texts come from data.js (KURAN) and hadis/*.js (HADIS), which
 * are looked up when needed because only the chosen source is loaded. Used by the page (app.js) and by the terminal command (ayet.mjs), which
 * each bring their own canvas.
 */
globalThis.ayetCekirdek = makeCanvas => {
let language = 'tr';
const setLanguage = next => { language = next; };
const english = () => language === 'en';
/** The Turkish or the English of the same thing. */
const say = (tr, en) => (english() ? en : tr);
const meals = translator => (english() ? globalThis.KURAN_EN.meal : globalThis.KURAN.meal[translator] ?? globalThis.KURAN_EK[translator]);
const arabicIn = script => globalThis.KURAN.ar[script] ?? globalThis.KURAN_EK[script];
/** Files only some choices need. */
const extrasOf = o => [...(o.script === 'osmani' ? ['dil/kuran-osmani.js'] : []), ...(!english() && o.translator !== 'vakfi' ? [`dil/kuran-${o.translator}.js`] : [])];

const K = {
  get names() { return english() ? globalThis.KURAN_EN.names : globalThis.KURAN.names; },
  get okunus() { return english() ? globalThis.KURAN_EN.okunus : globalThis.KURAN.okunus; },
};
/**
 * Every source, in the order it is offered. A new hadith book needs its file in hadis/ and a line here.
 * `no` is the book's number in links (/2/6018), so once the site is public it must never change: 3 is kept for Tirmidhi, 4 for Abu Dawud.
 */
const SOURCES = [
  {id: 'kuran', no: 1, names: {tr: "Kur'an", en: 'Quran'}, file: 'data.js', files: {en: 'dil/kuran-en.js'}, aliases: ['kuran', 'quran']},
  {id: 'bukhari', no: 2, names: {tr: 'Buhârî', en: 'Sahih al-Bukhari'}, file: 'hadis/bukhari.js', files: {en: 'dil/bukhari-en.js'}, aliases: ['buhari', 'bukhari']},
];
const filesOf = source => [source.file, ...(source.files[language] ? [source.files[language]] : [])];
const THEMES = {
  krem: {bg: '#fdf5e0', frame: '#1d4a30', ornament: '#c9a86a', head: '#a08a5c', arabic: '#a8202a', reading: '#a8202a', meal: '#1c1c1c', ref: '#5f5a4d'},
  beyaz: {bg: '#ffffff', frame: '#2b2b2b', ornament: '#b9b9b9', head: '#767676', arabic: '#111111', reading: '#4a5a52', meal: '#111111', ref: '#666666'},
  yesil: {bg: '#123c28', frame: '#d9bd7c', ornament: '#d9bd7c', head: '#d9bd7c', arabic: '#fff6dc', reading: '#e7cf96', meal: '#ffffff', ref: '#c6d6cb'},
  gece: {bg: '#141b2b', frame: '#8fa3cc', ornament: '#8fa3cc', head: '#a9b9da', arabic: '#ffffff', reading: '#b9cbf0', meal: '#eef2fb', ref: '#a9b3c9'},
};
const BESMELE = {ar: script => arabicIn(script)[0][0], okunus: () => say('Bismillâhirrahmânirrahîm', 'Bismillaahir Rahmaanir Raheem'), meal: i => meals(i)[0][0]};
const WIDTH = 1080;
const SIDE = 96;
/** Text never gets smaller than this share of its normal size; a longer verse is spread over several pictures. */
const SMALLEST = 0.74;
/** Verses are only put together while they stay at least this big. */
const COMFORT = 0.8;

/* ---------- what was asked for ---------- */

const plain = text => text.toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i').replace(/[^a-z0-9]/g, '');
const ALIASES = {imran: 3, aliimran: 3, bera: 9, berae: 9, insirah: 94, serh: 94, gafir: 40, mumin: 40, dehr: 76, lehep: 111, mesed: 111, amme: 78, zilzal: 99, leheb: 111, hakka: 69, kadr: 97, feth: 48, hacc: 22, saff: 61, cumua: 62, kiyamet: 75, casiye: 45, yasin: 36, taha: 20, isra: 17, benisrail: 17, secde: 32, ikhlas: 112};
const findSurah = name => {
  const wanted = plain(name);
  if (!wanted) return 0;
  // Either language's name works as long as its texts are loaded; "Baqarah" finds "Al-Baqarah".
  const lists = [globalThis.KURAN.names.map(plain), ...(globalThis.KURAN_EN ? [globalThis.KURAN_EN.names.map(plain), globalThis.KURAN_EN.names.map(item => plain(item.replace(/^[A-Z][a-z]{1,2}-/, '')))] : [])];
  const names = lists[0];
  const exact = lists.map(list => list.indexOf(wanted) + 1).find(Boolean) || ALIASES[wanted];
  if (exact) return exact;
  const near = names.flatMap((item, index) => (wanted.length > 2 && item.startsWith(wanted) ? [index + 1] : []));
  return near.length === 1 ? near[0] : 0;
};

const parseLine = line => {
  const text = line.replace(/[’‘`]/g, "'").replace(/[–—]/g, '-').trim();
  const byNumber = text.match(/^(\d{1,3})\.?(?:\s*su(?:re|ra)\S*)?(?:[\s:/,]+(\d+)(?:\s*-\s*(\d+))?\.?(?:\s*ayet.*)?)?$/i);
  const byName = text.match(/^(.*?)(?:\s*,?\s*(\d+)\.?(?:\s*(?:-|ile|ve|ila|to|and)\s*(\d+)\.?)?)?\s*(?:ayet\S*(?:\s+(?:arası|kadar))?)?\.?$/i);
  const name = byNumber ? '' : (byName?.[1] ?? '').replace(/^s[uû]ra[ht]?\s+/i, '').replace(/\s+verses?$/i, '').replace(/\s+s[uû]re\S*\s*$/i, '').replace(/\s+s[uû]re\S*/i, '');
  const surah = byNumber ? Number(byNumber[1]) : findSurah(name);
  if (!surah || surah > 114) return {error: `"${line.trim()}"${say(': sure bulunamadı', ': no such surah')}`};
  const last = K.okunus[surah - 1].length;
  const [a, b] = byNumber ? [byNumber[2], byNumber[3]] : [byName[2], byName[3]];
  const from = a ? Number(a) : 1;
  const to = b ? Number(b) : a ? from : last;
  if (from < 1 || to > last) return {error: say(`${K.names[surah - 1]} suresi ${last} ayettir`, `Surah ${K.names[surah - 1]} has ${last} verses`)};
  if (from > to) return {error: `"${line.trim()}"${say(': ilk ayet son ayetten büyük', ': the first verse is after the last')}`};
  return {surah, from, to};
};

const loose = text => text.toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i').replace(/['’‘`]/g, '');
const hadithsOf = book => globalThis.HADIS[book].hadisler;
const translationOf = (book, row) => (english() ? globalThis.HADIS_EN[book][row[0]] ?? '' : row[2]);
const toHadith = (book, row) => ({hadith: true, book, number: row[0], arabic: row[1], text: translationOf(book, row), saying: row[3] && row[1].slice(...row[3]), section: globalThis.HADIS[book].bolumler?.[language][row[4] - 1] ?? ''});

/** "6018", "1, 8, 13", "1-5", with or without the book's name. */
const parseHadiths = (line, book) => {
  const {names, aliases} = SOURCES.find(source => source.id === book);
  const words = line.replace(/[–—]/g, '-').replace(/\s*-\s*/g, '-').split(/[\s,;:]+/).filter(word => word && !aliases.includes(plain(word)) && !/^(hadis|hadith|no|nolu|numara|number)/.test(plain(word)));
  if (words.length === 0) return [{error: `"${line.trim()}"${say(': hadis numarası yaz', ': write a hadith number')}`}];
  return words.flatMap(word => {
    const match = word.match(/^(\d+(?:\.\d)?)(?:-(\d+))?\.?$/);
    if (!match) return [{error: `"${word}"${say(': hadis numarası değil', ': not a hadith number')}`}];
    const from = Number(match[1]);
    const to = match[2] ? Number(match[2]) : from;
    if (to - from > 99) return [{error: `${word}${say(': bir seferde en çok 100 hadis', ': at most 100 hadiths at a time')}`}];
    const rows = hadithsOf(book).filter(row => row[0] >= from && row[0] <= to && (from === to || Number.isInteger(row[0])));
    return rows.length > 0 ? rows.map(row => toHadith(book, row)) : [{error: say(`${names.tr}: ${word} numaralı hadis yok`, `${names.en}: there is no hadith ${word}`)}];
  });
};

/** Hadiths whose translation holds every word asked for, the short and shareable ones first. */
const sectionsOf = book => {
  const {bolumler, hadisler} = globalThis.HADIS[book];
  return (bolumler?.[language] ?? []).map((name, index) => ({no: index + 1, name, count: hadisler.filter(row => row[4] === index + 1).length}));
};

/** `section` narrows the search to one chapter; with no words it lists that chapter from its beginning. */
const searchHadiths = (text, book, limit = 20, section = 0) => {
  const words = loose(text).split(/\s+/).filter(Boolean);
  if (words.length === 0) return section ? hadithsOf(book).filter(row => row[4] === section).slice(0, limit).map(row => toHadith(book, row)) : [];
  const names = sectionsOf(book).map(item => loose(item.name));
  // From the start of a word, so "anger" does not find "danger" but "komşu" still finds "komşusuna".
  const starts = words.map(word => new RegExp(`(?<![\\p{L}\\p{N}])${word.replace(/[^\p{L}\p{N}]/gu, '\\$&')}`, 'u'));
  return hadithsOf(book)
    .map(row => ({row, text: translationOf(book, row)}))
    .filter(({row, text: translation}) => translation && (!section || row[4] === section) && starts.every(start => start.test(loose(translation)) || start.test(names[row[4] - 1] ?? '')))
    .sort((a, b) => a.text.length - b.text.length)
    .slice(0, limit)
    .map(({row}) => toHadith(book, row));
};

/* ---------- drawing ---------- */

const pen = makeCanvas(1, 1).getContext('2d');
const arabicDigits = number => String(number).replace(/\d/g, digit => '٠١٢٣٤٥٦٧٨٩'[digit]);
const capital = text => text.charAt(0).toLocaleUpperCase(language) + text.slice(1);

const wrap = (text, font, rtl, width) => {
  pen.font = font;
  pen.direction = rtl ? 'rtl' : 'ltr';
  const lines = [];
  let line = '';
  for (const word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (line && pen.measureText(next).width > width) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  return line ? [...lines, line] : lines;
};

/** The same number of lines made as even as possible, so no word is left alone on the last one. */
const even = (text, font, rtl, width) => {
  let lines = wrap(text, font, rtl, width);
  let [low, high] = [width / 2, width];
  for (let step = 0; lines.length > 1 && step < 6; step += 1) {
    const middle = (low + high) / 2;
    const tried = wrap(text, font, rtl, middle);
    if (tried.length === lines.length) [lines, high] = [tried, middle];
    else low = middle;
  }
  return lines;
};

const hadithBlocks = (page, o, block) => {
  const arabic = o.chain || !page.saying ? page.arabic : page.saying;
  return [
    ...(o.arabic && arabic ? [block('arabic', [arabic], 50, 1.75, 400, true)] : []),
    ...(o.meal && page.text ? [block('meal', [page.text], 38, 1.36, 700)] : []),
  ];
};

const blocksOf = (page, o, scale, final = false) => {
  const s = page.surah - 1;
  const factor = scale * o.size;
  const block = (kind, texts, px, lead, weight, rtl) => {
    // Used when a long text is shared out over several pictures.
    const again = text => block(kind, [text], px, lead, weight, rtl);
    const size = Math.round(px * factor);
    const font = rtl ? `${size}px ${page.hadith ? 'Amiri' : '"Amiri Quran", Amiri'}` : `${weight} ${size}px Aleo, Amiri`;
    const parts = (o.inline ? [texts.join(' ')] : texts).map(text => (final ? even : wrap)(text, font, rtl, WIDTH - SIDE * 2));
    // Lines that open a new verse; a little space goes above each.
    const starts = parts.slice(0, -1).reduce((list, part) => [...list, (list[list.length - 1] ?? 0) + part.length], []);
    return {source: texts.join(' '), again, kind, font, rtl, lead: Math.round(size * lead), lines: parts.flat(), starts, space: Math.round(size * (rtl ? 0.25 : 0.4))};
  };
  if (page.hadith) return hadithBlocks(page, o, block);
  const verses = Array.from({length: page.to - page.from + 1}, (_, index) => page.from + index);
  // One verse needs no number: the title and the reference already say which one it is.
  const numbered = o.numbers && verses.length > 1;
  const blocks = [];
  const withBesmele = o.besmele && page.first && page.surah !== 9 && !(page.surah === 1 && page.from === 1);
  if (withBesmele) {
    blocks.push({once: true, ...(o.arabic ? block('arabic', [BESMELE.ar(o.script)], 44, 2, 400, true) : o.reading ? block('reading', [BESMELE.okunus()], 34, 1.4, 400) : block('meal', [BESMELE.meal(o.translator)], 34, 1.4, 700))});
  }
  if (o.paired && verses.length > 1) {
    verses.forEach((v, index) => {
      const own = [
        ...(o.arabic ? [block('arabic', [`${arabicIn(o.script)[s][v - 1]}${numbered ? `\u00a0\u06dd${arabicDigits(v)}` : ''}`], 56, 1.9, 400, true)] : []),
        ...(o.reading ? [block('reading', [`${numbered && !o.arabic ? `${v}.\u00a0` : ''}${capital(K.okunus[s][v - 1])}`], 33, 1.38, 400)] : []),
        ...(o.meal ? [block('meal', [`${numbered && !o.arabic && !o.reading ? `${v}.\u00a0` : ''}${meals(o.translator)[s][v - 1]}`], 36, 1.36, 700)] : []),
      ];
      // Close together within a verse, clearly apart between verses.
      own.forEach((item, position) => { item.gap = Math.round((position > 0 ? 12 : index > 0 ? (item.rtl ? 76 : 58) : GAP) * factor); });
      if (own.length > 0 && index > 0) own[0].ruled = true;
      blocks.push(...own);
    });
    return blocks;
  }
  if (o.arabic) {
    blocks.push(block('arabic', verses.map(v => arabicIn(o.script)[s][v - 1] + (numbered ? `\u00a0\u06dd${arabicDigits(v)}` : '')), 56, 2, 400, true));
  }
  const latin = (list, change) => verses.map(v => (numbered ? `${v}.\u00a0` : '') + change(list[v - 1]));
  if (o.reading) blocks.push(block('reading', latin(K.okunus[s], capital), 35, 1.38, 400));
  if (o.meal) blocks.push(block('meal', latin(meals(o.translator)[s], text => text), 38, 1.36, 700));
  return blocks;
};

const GAP = 34;
const TOP = 150;
/** The most a QR code may take up, with the quiet edge it needs around it. */
const QR_SIZE = 210;
const QR_EDGE = 4;
const bottomOf = o => (o.qr ? QR_SIZE + (o.footer ? 145 : 90) : o.footer ? 170 : 130);
const heightOf = blocks => blocks.reduce((sum, block) => sum + block.lines.length * block.lead + (block.starts?.length ?? 0) * (block.space ?? 0), 0) + blocks.slice(1).reduce((sum, block) => sum + (block.gap ?? GAP), 0) + 70;
const room = o => o.height - TOP - bottomOf(o);

/** The limits are about the size on the card: text chosen large may shrink down to where normal text would, before it is split or the card grows. */
const least = (limit, o) => limit / Math.max(1, o.size);

/** Largest scale at which the page fits, or 0. */
const fit = (page, o, smallest) => {
  for (let scale = 1; scale >= least(smallest, o) - 0.001; scale -= 0.03) {
    if (heightOf(blocksOf(page, o, scale)) <= room(o)) return scale;
  }
  return 0;
};

/** How good a place a word's end is to stop at: a sentence, a clause, or anywhere. */
const stopAfter = word => (/[.!?؟۔»”"][)\]"”»،,]*$/.test(word) || /[\u06d6-\u06db]$/.test(word) ? 0 : /[,;:،؛]$/.test(word) ? 0.12 : 0.3);

/** Cuts a text into `count` parts of nearly equal length, moving each cut a little to where a sentence ends. */
const share = (text, count) => {
  const words = text.split(' ');
  const ends = words.reduce((list, word) => [...list, (list[list.length - 1] ?? 0) + word.length + 1], []);
  const part = ends[ends.length - 1] / count;
  const cuts = [0];
  for (let k = 1; k < count; k += 1) {
    let best = cuts[k - 1];
    let cost = Infinity;
    for (let index = cuts[k - 1]; index < words.length; index += 1) {
      const distance = Math.abs(ends[index] - part * k) / part;
      const price = distance + stopAfter(words[index]);
      if (distance <= 0.3 && price < cost) [best, cost] = [index + 1, price];
    }
    // No word ends near enough (a short text over many pictures): the nearest one will do.
    if (cost === Infinity) best = Math.max(cuts[k - 1], ends.findIndex(end => end >= part * k) + 1);
    cuts.push(best);
  }
  return cuts.map((cut, index) => words.slice(cut, cuts[index + 1] ?? words.length).join(' '));
};

/** Spreads one long verse or hadith over pictures, each holding the same stretch of every layer: Arabic, reading and translation. */
const spread = (page, o) => {
  const layers = blocksOf(page, o, least(COMFORT, o), true);
  const full = room(o);
  for (let count = Math.max(2, Math.ceil(heightOf(layers) / full)); ; count += 1) {
    const parts = layers.map(layer => (layer.once ? [] : share(layer.source, count)));
    const sheets = Array.from({length: count}, (_, index) => layers.flatMap((layer, order) => {
      if (layer.once) return index === 0 ? [layer] : [];
      const text = parts[order][index];
      if (!text) return [];
      // Shows that the text began on an earlier picture or goes on to the next. The spaces do not break, so dots never stand alone on a line.
      const before = parts[order].slice(0, index).some(Boolean) ? '...\u00a0' : '';
      const after = parts[order].slice(index + 1).some(Boolean) ? '\u00a0...' : '';
      return [layer.again(`${before}${text}${after}`)];
    }));
    if (sheets.every(blocks => heightOf(blocks) <= full) || count > 300) {
      return sheets.map((blocks, index) => ({...page, blocks, part: index + 1, parts: count}));
    }
  }
};

/** Everything on one picture: the chosen size while the text stays readable, a longer picture after that. */
const TIGHTEST = 0.62;
/** Browsers cannot draw or save a picture much longer than this. */
const LONGEST = 16000;
const onePage = (range, o) => {
  const page = {...range, first: true};
  // A taller card comes before smaller text, as far as the shapes people share anyway: 4:5, then 9:16.
  for (const [tall, smallest] of [[o.height, 1], [1350, 1], [1920, COMFORT], [1920, TIGHTEST]]) {
    if (tall < o.height) continue;
    const scale = fit(page, {...o, height: tall}, smallest);
    if (!scale) continue;
    const blocks = blocksOf(page, o, scale, true);
    return {...page, blocks, height: Math.max(o.height, Math.ceil(heightOf(blocks) + TOP + bottomOf(o)))};
  }
  const blocks = blocksOf(page, o, least(TIGHTEST, o), true);
  const height = Math.max(o.height, Math.ceil(heightOf(blocks) + TOP + bottomOf(o)));
  return height > LONGEST ? {error: `${reference(page)}${say(': tek sayfa için çok uzun, aralığı daralt', ': too long for one page, choose fewer verses')}`} : {...page, blocks, height};
};

const paginate = (range, o) => {
  if (range.hadith && blocksOf(range, o, 1).length === 0) return [{error: `${reference(range)}: ${o.meal ? say('Türkçesi kaynakta yok', 'no English in the source') : say('Arapçası kaynakta yok', 'no Arabic in the source')}`}];
  if (o.whole) return [onePage(range, o)];
  if (range.hadith) return fit(range, o, SMALLEST) ? [range] : spread(range, o);
  const pages = [];
  let from = range.from;
  while (from <= range.to) {
    let to = from;
    const page = end => ({surah: range.surah, from, to: end, first: from === range.from});
    while (!o.single && to < range.to && fit(page(to + 1), o, COMFORT)) to += 1;
    // Slightly smaller text beats a last picture with only a verse or two on it.
    const left = range.to - to;
    const rest = !o.single && left > 0 && left <= to - from + 1 ? fit(page(range.to), o, TIGHTEST) : 0;
    if (rest) return [...pages, {...page(range.to), blocks: blocksOf(page(range.to), o, rest, true)}];
    pages.push(...(fit(page(to), o, SMALLEST) ? [page(to)] : spread(page(to), o)));
    from = to + 1;
  }
  return pages;
};

const corner = (c, x, y, fx, fy) => {
  c.save();
  c.translate(x, y);
  c.scale(fx, fy);
  c.beginPath();
  c.moveTo(0, 92); c.lineTo(0, 26); c.quadraticCurveTo(26, 26, 26, 0); c.lineTo(92, 0);
  c.moveTo(14, 78); c.bezierCurveTo(14, 46, 46, 46, 46, 14); c.moveTo(14, 46); c.bezierCurveTo(46, 46, 46, 14, 78, 14);
  c.stroke();
  c.beginPath();
  c.arc(46, 46, 5, 0, Math.PI * 2);
  c.fill();
  c.restore();
};

const bookName = page => SOURCES.find(source => source.id === page.book).names[language];
const span = page => `${page.from}${page.to > page.from ? `-${page.to}` : ''}`;
const surahName = page => say(`${K.names[page.surah - 1]} Suresi`, `Surah ${K.names[page.surah - 1]}`);
/** With `o.section` a hadith's chapter stands between the book and the number, the usual way to cite one. */
const reference = (page, o) => {
  const chapter = o?.section && page.section ? `, ${page.section}` : '';
  const place = page.hadith ? `${bookName(page)}${chapter}${say(',', chapter && ',')} ${page.number}` : say(`${surahName(page)} ${span(page)}`, `${surahName(page)} ${page.surah}:${span(page)}`);
  return `${place}${page.parts > 1 ? ` · ${page.part}/${page.parts}` : ''}`;
};
/** The translation as plain text with its source under it, to go along with the picture. '' when there is none. */
const textOf = (page, o) => {
  const source = `(${reference({...page, parts: 0}, o)})`;
  if (page.hadith) return page.text ? `${page.text}\n\n${source}` : '';
  const verses = meals(o.translator)[page.surah - 1].slice(page.from - 1, page.to);
  return `${verses.map((verse, index) => (verses.length > 1 && o.numbers ? `${page.from + index}. ${verse}` : verse)).join('\n')}\n\n${source}`;
};
const titleOf = (page, o) => {
  if (o.title) return o.title;
  if (page.hadith) return say('Hadîs-i Şerîf', 'Hadith');
  return `${surahName(page)}${o.numbers && page.from === page.to ? say(` ${page.from}. Ayet`, `, Verse ${page.from}`) : ''}`;
};

const LIGHT = [THEMES.krem, THEMES.beyaz];
/** Always dark on light, whatever the theme: many phones cannot read the opposite. */
const drawQr = (c, code, height, o) => {
  const light = LIGHT.includes(o.theme);
  const cells = code.length + QR_EDGE * 2;
  const cell = Math.floor(QR_SIZE / cells);
  const [x, y] = [Math.round((WIDTH - cell * cells) / 2), height - 48 - cell * cells];
  c.shadowBlur = 0;
  c.shadowColor = 'transparent';
  c.fillStyle = light ? o.theme.bg : '#ffffff';
  c.fillRect(x, y, cell * cells, cell * cells);
  c.fillStyle = light ? o.theme.frame : o.theme.bg;
  code.forEach((row, j) => row.forEach((dark, i) => {
    if (dark) c.fillRect(x + (i + QR_EDGE) * cell, y + (j + QR_EDGE) * cell, cell, cell);
  }));
};

const draw = (page, o) => {
  const t = o.theme;
  const blocks = page.blocks ?? blocksOf(page, o, fit(page, o, SMALLEST), true);
  const needed = heightOf(blocks);
  const height = page.height ?? o.height;
  const canvas = makeCanvas(WIDTH, height);
  const c = canvas.getContext('2d');
  c.fillStyle = t.bg;
  c.fillRect(0, 0, WIDTH, height);
  if (o.background) {
    // Fills the card without stretching; what does not fit is cut off evenly. The theme's own colour then veils it so the text stays readable.
    const zoom = Math.max(WIDTH / o.background.width, height / o.background.height);
    const [w, h] = [o.background.width * zoom, o.background.height * zoom];
    c.drawImage(o.background, (WIDTH - w) / 2, (height - h) / 2, w, h);
    c.globalAlpha = o.veil;
    c.fillRect(0, 0, WIDTH, height);
    c.globalAlpha = 1;
  }
  c.strokeStyle = t.frame;
  c.lineWidth = 14;
  c.strokeRect(7, 7, WIDTH - 14, height - 14);
  c.strokeStyle = c.fillStyle = t.ornament;
  c.lineWidth = 2.5;
  for (const [x, y, fx, fy] of [[42, 42, 1, 1], [WIDTH - 42, 42, -1, 1], [42, height - 42, 1, -1], [WIDTH - 42, height - 42, -1, -1]]) corner(c, x, y, fx, fy);

  if (o.background) {
    c.shadowColor = t.bg;
    c.shadowBlur = 14;
  }
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillStyle = t.head;
  c.font = '400 28px Aleo';
  c.fillText(titleOf(page, o), WIDTH / 2, 76, WIDTH - 320);
  c.fillRect(WIDTH / 2 - 60, 106, 120, 2);

  let y = TOP + Math.max(0, (height - TOP - bottomOf(o) - needed) / 2);
  for (const [order, block] of blocks.entries()) {
    if (order > 0) y += block.gap ?? GAP;
    if (order > 0 && block.ruled) {
      // A hairline between two verses. Pause signs rise above an Arabic line, so there it keeps nearer to the verse before.
      c.fillStyle = t.ornament;
      c.fillRect(60, Math.round(y - block.gap * (block.rtl ? 0.68 : 0.5)), WIDTH - 120, 1);
    }
    c.font = block.font;
    c.direction = block.rtl ? 'rtl' : 'ltr';
    c.fillStyle = t[block.kind];
    for (const [index, line] of block.lines.entries()) {
      if (block.starts.includes(index)) y += block.space;
      c.fillText(line, WIDTH / 2, y + block.lead / 2);
      y += block.lead;
    }
  }
  y += GAP;
  c.direction = 'ltr';
  c.font = '400 27px Aleo';
  c.fillStyle = t.ref;
  c.fillText(`(${reference(page, o)})`, WIDTH / 2, y + 18, WIDTH - SIDE * 2);
  if (o.footer) {
    c.font = '700 28px Aleo';
    c.fillStyle = t.head;
    c.fillText(o.footer, WIDTH / 2, height - (o.qr ? QR_SIZE + 72 : 82), WIDTH - 320);
  }
  const code = o.qr?.(page);
  if (code) drawQr(c, code, height, o);
  return canvas;
};

/* ---------- reading ---------- */

/** A source as one long row of single verses or hadiths, for reading from one to the next. */
const readerOf = id => {
  if (id !== 'kuran') {
    const rows = hadithsOf(id);
    return {
      count: rows.length,
      indexOf: page => rows.findIndex(row => row[0] === page.number),
      at: (index, o) => {
        const page = toHadith(id, rows[index]);
        return {page, arabic: o.chain || !page.saying ? page.arabic : page.saying, reading: '', text: page.text};
      },
    };
  }
  const starts = K.okunus.reduce((list, verses) => [...list, list[list.length - 1] + verses.length], [0]);
  return {
    count: starts[114],
    indexOf: page => starts[page.surah - 1] + page.from - 1,
    at: (index, o) => {
      const s = starts.findLastIndex(start => start <= index);
      const v = index - starts[s];
      return {page: {surah: s + 1, from: v + 1, to: v + 1}, arabic: arabicIn(o.script)[s][v], reading: capital(K.okunus[s][v]), text: meals(o.translator)[s][v]};
    },
  };
};

/* ---------- files ---------- */

const fileName = page => `${page.hadith ? `${plain(bookName(page))}-${page.number}` : `${plain(K.names[page.surah - 1])}-${page.from}${page.to > page.from ? `-${page.to}` : ''}`}${page.parts > 1 ? `-sayfa${page.part}` : ''}.png`;
const CRC = Uint32Array.from({length: 256}, (_, n) => {
  let value = n;
  for (let bit = 0; bit < 8; bit += 1) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  return value;
});
const crc32 = bytes => {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = CRC[(crc ^ byte) & 255] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
};
/** An uncompressed zip: PNGs do not get smaller, and this needs no library. */
const zip = files => {
  const parts = [];
  const directory = [];
  let offset = 0;
  const fields = list => {
    const view = new DataView(new ArrayBuffer(list.reduce((sum, [size]) => sum + size, 0)));
    let at = 0;
    for (const [size, value] of list) {
      if (size === 2) view.setUint16(at, value, true); else view.setUint32(at, value, true);
      at += size;
    }
    return new Uint8Array(view.buffer);
  };
  for (const {name, bytes} of files) {
    const label = new TextEncoder().encode(name);
    const common = [[2, 20], [2, 0x800], [2, 0], [2, 0], [2, 0x21], [4, crc32(bytes)], [4, bytes.length], [4, bytes.length], [2, label.length], [2, 0]];
    parts.push(fields([[4, 0x04034b50], ...common]), label, bytes);
    directory.push(fields([[4, 0x02014b50], [2, 20], ...common, [2, 0], [2, 0], [2, 0], [4, 0], [4, offset]]), label);
    offset += 30 + label.length + bytes.length;
  }
  const size = directory.reduce((sum, part) => sum + part.length, 0);
  return [...parts, ...directory, fields([[4, 0x06054b50], [2, 0], [2, 0], [2, files.length], [2, files.length], [4, size], [4, offset], [2, 0]])];
};

return {extrasOf, sectionsOf, readerOf, textOf, SOURCES, THEMES, setLanguage, filesOf, parseHadiths, searchHadiths, SMALLEST, COMFORT, parseLine, paginate, draw, reference, fileName, zip, plain, blocksOf, heightOf, room, fit};
};
