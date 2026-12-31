'use strict';
const el = id => document.getElementById(id);
const {extrasOf, sectionsOf, readerOf, textOf, SOURCES, THEMES, setLanguage, filesOf, parseLine, parseHadiths, searchHadiths, paginate, draw, reference, fileName, zip} = window.ayetCekirdek((width, height) => Object.assign(document.createElement('canvas'), {width, height}));

/** Remembered between visits; private windows may refuse storage, which is fine. */
const remember = (key, value) => {
  try {
    if (value === undefined) return localStorage.getItem(key);
    localStorage.setItem(key, value);
  } catch {
    // The choice simply lasts until the page is closed.
  }
  return null;
};

/** The visitor's own choice, or else Turkish for a browser that prefers it to English. */
const firstLanguage = () => {
  const chosen = remember('dil');
  if (chosen === 'tr' || chosen === 'en') return chosen;
  // The Turkish address is itself a choice of language.
  if (location.hostname.endsWith('hadispaylas.org')) return 'tr';
  return (navigator.languages ?? [navigator.language]).map(item => item.slice(0, 2)).find(item => item === 'tr' || item === 'en') ?? 'en';
};

let language = 'tr';
let source = SOURCES[0];
let ready = false;
let shown = [];
/** The visitor's own picture. It never leaves the page, so links do not carry it either. */
let background = null;
const t = () => window.METINLER[language];
const isQuran = () => source.id === 'kuran';
/** What each source starts with: al-Fatiha, and the hadith on neighbours and guests. */
/** Verses start together on one card; a long hadith is easier to share over several. Each source keeps its own choice. */
const SPLITS = {kuran: 'teksayfa', other: 'sigdir'};
const freshSplit = id => SPLITS[id] ?? SPLITS.other;
const splits = {};
const requests = {kuran: 'Fatiha 1-7', bukhari: '6018'};
/** Corrected translations, by hadith number, until the source or the language changes. */
const edits = new Map();

const options = () => ({
  arabic: el('arapca').checked, reading: el('okunus').checked, meal: el('meal').checked, chain: el('senet').checked, section: el('bolumAdi').checked,
  besmele: el('besmele').checked, numbers: el('numara').checked, single: el('bolme').value === 'tek', whole: el('bolme').value === 'teksayfa',
  inline: el('duzen').value === 'yanyana', paired: el('duzen').value === 'ayet', height: Number(el('boyut').value.split('x')[1]), theme: THEMES[el('tema').value],
  translator: el('mealKim').value, script: el('yazi').value, size: Number(el('olcek').value) / 100, title: el('baslik').value.trim(), footer: el('imza').value.trim(),
  qr: el('qr').checked ? page => qrOf(siteLink(requestOf(page))) : null,
  background, veil: Number(el('perde').value) / 100,
});

/* ---------- saving and sharing ---------- */

const save = (blob, name) => {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
};

let noticeTimer = 0;
const notify = text => {
  // An open reading mode covers everything outside it.
  (el('okuma').open ? el('okuma') : document.body).append(el('bildirim'));
  el('bildirim').textContent = text;
  el('bildirim').hidden = false;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => { el('bildirim').hidden = true; }, 4000);
};

/** Shows on the button itself that its work is going on, and keeps it from being pressed twice. */
const busy = async (item, work) => {
  if (item.classList.contains('mesgul')) return;
  item.classList.add('mesgul');
  item.setAttribute('aria-busy', 'true');
  try {
    // One frame, so the sign is there before the work begins.
    await new Promise(resolve => setTimeout(resolve, 20));
    await work();
  } finally {
    item.classList.remove('mesgul');
    item.removeAttribute('aria-busy');
  }
};

/** An empty card in the chosen shape, until the real one is drawn. */
const skeleton = () => {
  const figure = document.createElement('figure');
  figure.className = 'iskelet';
  figure.setAttribute('aria-hidden', 'true');
  figure.style.aspectRatio = el('boyut').value.replace('x', '/');
  figure.append(...Array.from({length: 5}, () => document.createElement('i')));
  return figure;
};
const waiting = on => document.querySelector('main').classList.toggle('bekliyor', on);

const saveCards = async cards => {
  if (cards.length === 1) {
    save(cards[0].blob, fileName(cards[0].page));
    return;
  }
  const files = await Promise.all(cards.map(async ({page, blob}, index) => ({name: `${String(index + 1).padStart(2, '0')}-${fileName(page)}`, bytes: new Uint8Array(await blob.arrayBuffer())})));
  save(new Blob(zip(files), {type: 'application/zip'}), isQuran() ? 'quran.zip' : 'hadith.zip');
};

/** The share sheet where there is one, then the clipboard, then a download. The pictures are ready beforehand because phones only allow sharing right after a tap. */
const shareCards = async cards => {
  const files = cards.map(({page, blob}) => new File([blob], fileName(page), {type: 'image/png'}));
  if (navigator.canShare?.({files})) {
    try {
      await navigator.share({files});
    } catch (error) {
      if (error.name !== 'AbortError') notify(t().tooMany);
    }
    return;
  }
  if (cards.length === 1 && navigator.clipboard?.write && window.ClipboardItem) {
    try {
      await navigator.clipboard.write([new ClipboardItem({'image/png': cards[0].blob})]);
      notify(t().copied);
      return;
    } catch {
      // Not allowed here; the download below still works.
    }
  }
  await saveCards(cards);
  notify(t().savedInstead);
};

/* ---------- links ---------- */

/** The settings a link carries, under the names used in it. Only the ones that differ from a fresh page are written. */
const LINKED = {ar: 'arapca', oku: 'okunus', ceviri: 'meal', senet: 'senet', bolum: 'bolumAdi', besmele: 'besmele', no: 'numara', duzen: 'duzen', bolme: 'bolme', boyut: 'boyut', renk: 'tema', meal: 'mealKim', yazi: 'yazi', olcek: 'olcek', baslik: 'baslik', imza: 'imza', qr: 'qr'};
const valueOf = id => (el(id).type === 'checkbox' ? String(Number(el(id).checked)) : el(id).value);
const FRESH = Object.fromEntries(Object.values(LINKED).map(id => [id, valueOf(id)]));

const isFile = location.protocol === 'file:';

/** What is asked for, written the short way: "14/31-45", "14:31,112:1-4" or "1,8,13". '' when nothing in it is valid. */
const shortRequest = () => {
  const lines = el('istek').value.split('\n').filter(line => line.trim());
  if (!isQuran()) return lines.join(' ').replace(/–/g, '-').replace(/\s*-\s*/g, '-').split(/[\s,]+/).filter(Boolean).join(',');
  const ranges = lines.map(parseLine).filter(range => !range.error);
  const short = ({surah, from, to}, mark) => {
    if (from === 1 && to === window.KURAN.okunus[surah - 1].length) return String(surah);
    return `${surah}${mark}${from}${to > from ? `-${to}` : ''}`;
  };
  return ranges.length === 1 ? short(ranges[0], '/') : ranges.map(range => short(range, ':')).join(',');
};

/**
 * "/2/6018?lang=tr": the book's number, what is asked for, then the settings. Opened as a file the same thing goes after a #.
 * A corrected translation is left out on purpose: a link must not put someone's own words under a hadith's number.
 */
const linkTo = request => {
  const settings = new URLSearchParams({lang: language});
  for (const [name, id] of Object.entries(LINKED)) {
    if (valueOf(id) !== (id === 'bolme' ? freshSplit(source.id) : FRESH[id])) settings.set(name, valueOf(id).slice(0, 80));
  }
  const route = `/${source.no}/${request}?${settings}`;
  return isFile ? `${location.href.split('#')[0]}#${route}` : `${location.origin}${route}`;
};
const requestOf = page => (page.hadith ? String(page.number) : `${page.surah}/${page.from}${page.to > page.from ? `-${page.to}` : ''}`);

/** What a QR code opens: the site itself, even from a copy on a computer, and nothing but the verse, so the code stays coarse and easy to read. */
const siteLink = request => `${location.protocol === 'https:' ? location.origin : 'https://sharehadith.org'}/${source.no}/${request}?lang=${language}`;

let touched = false;
/** Keeps the address on what is shown, so copying it from the browser works too. A first visit keeps its plain address. */
const writeAddress = () => {
  const request = shortRequest();
  if (!touched || !request) return;
  history.replaceState(history.state, '', linkTo(request));
  if (shown.length > 0) document.title = `${reference({...shown[0].page, parts: 0})} | ${t().name}`;
  if (isFile) return;
  // The same card in other colours is one page to a search engine.
  const canonical = document.querySelector('link[rel=canonical]') ?? document.head.appendChild(Object.assign(document.createElement('link'), {rel: 'canonical'}));
  // The site answers at more than one address; the published page names the main one.
  const main = document.querySelector('meta[property="og:url"]').content;
  canonical.href = `${main.startsWith('http') ? main.replace(/\/$/, '') : location.origin}${location.pathname}?lang=${language}`;
};

const shareLink = async (request, title) => {
  const url = linkTo(request);
  if (navigator.share && matchMedia('(pointer: coarse)').matches && location.protocol === 'https:') {
    await navigator.share({title, url}).catch(() => undefined);
    return;
  }
  try {
    await navigator.clipboard.writeText(url);
    notify(/^(file:|http:)/.test(location.protocol) ? t().linkLocal : background ? t().linkNoImage : t().linkCopied);
  } catch {
    window.prompt(t().linkManual, url);
  }
};

const toClipboard = async (text, done) => {
  try {
    await navigator.clipboard.writeText(text);
    notify(done);
  } catch {
    window.prompt(t().textManual, text);
  }
};

/** One verse or hadith, or everything shown; a text spread over several pictures is taken once. */
const copyText = async (...pages) => {
  const text = [...new Set(pages.map(page => textOf(page, options())).filter(Boolean))].join('\n\n');
  if (text) await toClipboard(text, t().textCopied);
  else notify(t().noText);
};

/** What the address asks for, or null. Unknown values are ignored, so an old or broken link still opens. */
const readLink = () => {
  const [path, query] = (isFile ? location.hash.slice(1) : location.pathname + location.search).split('?');
  const match = path.match(/^\/(\d+)\/([\d:,./-]{1,300})$/);
  const book = match && SOURCES.find(item => item.no === Number(match[1]));
  if (!book) return null;
  const parts = new URLSearchParams(query ?? '');
  for (const [name, field] of Object.entries(LINKED)) {
    const value = parts.get(name) ?? (field === 'bolme' ? freshSplit(book.id) : FRESH[field]);
    const item = el(field);
    if (item.type === 'checkbox') item.checked = value === '1';
    else if (item.tagName !== 'SELECT' || [...item.options].some(option => option.value === value)) item.value = value;
  }
  splits[book.id] = el('bolme').value;
  const request = match[2].replace(/\/$/, '');
  requests[book.id] = book.id === 'kuran' ? request.replaceAll('/', ':').split(',').filter(Boolean).join('\n') : request.split(',').filter(Boolean).join(', ');
  const asked = parts.get('lang') ?? parts.get('lan');
  return {id: book.id, language: ['tr', 'en'].includes(asked) ? asked : el('dil').value};
};

const openLink = () => {
  if (ready && location.href === linkTo(shortRequest())) return true;
  const link = readLink();
  if (!link) return false;
  // Shown in the sender's language, without changing what the visitor chose for themselves.
  el('dil').value = link.language;
  ready = false;
  touched = true;
  void open(link.id, link.language);
  return true;
};

/* ---------- cards ---------- */

/** The sources have scanning mistakes, so a translation can be put right before sharing. */
const editor = page => {
  const box = document.createElement('details');
  const title = document.createElement('summary');
  const text = document.createElement('textarea');
  box.className = 'duzelt';
  title.textContent = t().fix;
  text.rows = 6;
  text.value = page.text;
  text.setAttribute('aria-label', `${reference(page)} ${t().fixLabel}`);
  text.onchange = () => {
    edits.set(page.number, text.value.replace(/\s+/g, ' ').trim());
    void render();
  };
  box.append(title, text);
  return box;
};

const button = (text, className, action) => {
  const item = document.createElement('button');
  item.type = 'button';
  item.textContent = text;
  item.className = className;
  item.onclick = action;
  return item;
};

/** A real picture rather than a canvas, so a long press on a phone offers to save it. */
const cardOf = card => {
  const figure = document.createElement('figure');
  const caption = document.createElement('figcaption');
  const name = document.createElement('span');
  const buttons = document.createElement('div');
  const picture = new Image(card.width, card.height);
  picture.src = card.url;
  picture.alt = reference(card.page);
  name.textContent = reference(card.page, options());
  buttons.className = 'btns';
  buttons.append(button(t().share, '', () => void shareCards([card])), button(t().link, '', () => void shareLink(requestOf(card.page), reference(card.page))), button(t().save, 'primary', event => void busy(event.currentTarget, () => saveCards([card]))));
  if (textOf(card.page, options())) buttons.append(button(t().copyText, '', () => void copyText(card.page)));
  caption.append(name, buttons);
  figure.append(picture, caption);
  if (card.page.hadith && card.page.text && !(card.page.part > 1)) figure.append(editor(card.page));
  return figure;
};

/** canvas.toBlob waits for an idle moment, which can cost a second per card; this encodes at once. */
const pngOf = canvas => {
  const text = atob(canvas.toDataURL('image/png').split(',')[1]);
  return new Blob([Uint8Array.from(text, letter => letter.charCodeAt(0))], {type: 'image/png'});
};

/** Turns pictures into PNGs away from the page, so typing goes on meanwhile. Null where the browser cannot. */
const encoder = (() => {
  if (!window.OffscreenCanvas || !window.Worker || !window.createImageBitmap) return null;
  try {
    const work = `onmessage = async ({data: {id, bitmap}}) => {
      try {
        const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
        canvas.getContext('2d').drawImage(bitmap, 0, 0);
        postMessage({id, blob: await canvas.convertToBlob({type: 'image/png'})});
      } catch {
        postMessage({id});
      }
    };`;
    return new Worker(URL.createObjectURL(new Blob([work], {type: 'text/javascript'})));
  } catch {
    return null;
  }
})();
let encoderBroken = !encoder;
let encodeId = 0;
const encoding = new Map();
const encoded = (id, blob) => {
  encoding.get(id)?.(blob);
  encoding.delete(id);
};
if (encoder) {
  encoder.onmessage = ({data}) => encoded(data.id, data.blob);
  encoder.onerror = () => {
    encoderBroken = true;
    [...encoding.keys()].forEach(id => encoded(id));
  };
}
const encode = async canvas => {
  if (encoderBroken) return pngOf(canvas);
  try {
    const bitmap = await createImageBitmap(canvas);
    encodeId += 1;
    const id = encodeId;
    const blob = await new Promise(resolve => {
      encoding.set(id, resolve);
      encoder.postMessage({id, bitmap}, [bitmap]);
    });
    if (blob) return blob;
  } catch {
    // Drawn the slower way below.
  }
  encoderBroken = true;
  return pngOf(canvas);
};

/** The list shows what the card shows, unless someone is choosing in it right now. */
const followCard = () => {
  if (!ready || !isQuran() || shown.length === 0 || document.querySelector('.pick').contains(document.activeElement)) return;
  const [first, last] = [shown[0].page, shown.at(-1).page];
  el('sure').value = first.surah;
  el('ilk').value = first.from;
  el('son').value = last.surah === first.surah ? last.to : first.to;
};

let turn = 0;
/** What the cards on the page were drawn from, to know whether they need drawing again. */
let drawnFrom = '';
const wanted = () => JSON.stringify([source.id, language, el('istek').value, Object.values(LINKED).map(valueOf)]);

/** `early` draws from the small piece that came ahead of the full texts. */
const render = async (early = false) => {
  if (!ready && !early) return;
  turn += 1;
  const mine = turn;
  const o = options();
  const from = wanted();
  summarize();
  waiting(true);
  // The key or button that asked for this shows its effect first; drawing comes after.
  await new Promise(resolve => setTimeout(resolve));
  if (mine !== turn) return;
  if (isQuran() && !early) {
    try {
      await Promise.all(extrasOf(o).map(load));
    } catch (error) {
      notify(error.message);
      if (mine === turn) waiting(false);
      return;
    }
    if (mine !== turn) return;
  }
  const lines = el('istek').value.split('\n').filter(line => line.trim());
  const asked = isQuran() ? lines.map(parseLine) : lines.flatMap(line => parseHadiths(line, source.id)).map(item => (edits.has(item.number) ? {...item, text: edits.get(item.number)} : item));
  const errors = asked.flatMap(item => item.error ?? []);
  const anything = o.arabic || o.meal || (o.reading && isQuran());
  if (!anything) errors.push(t().needText);
  const pages = anything ? asked.filter(item => !item.error).flatMap(range => {
    const whole = paginate(range, o);
    // A whole long surah does not fit on any one card, so it is split instead of refused.
    return whole[0]?.error && o.whole && isQuran() ? paginate(range, {...o, whole: false}) : whole;
  }) : [];
  errors.push(...pages.flatMap(page => page.error ?? []));
  const cards = [];
  for (const page of pages.filter(item => !item.error)) {
    const canvas = draw(page, o);
    const blob = await encode(canvas);
    // Lets the page breathe between cards and a newer request take over.
    await new Promise(resolve => setTimeout(resolve));
    // Something else was asked for meanwhile; that drawing takes over.
    if (mine !== turn) {
      cards.forEach(card => URL.revokeObjectURL(card.url));
      return;
    }
    cards.push({page, blob, url: URL.createObjectURL(blob), width: canvas.width, height: canvas.height});
  }
  if (mine !== turn) return;
  shown.forEach(card => URL.revokeObjectURL(card.url));
  shown = cards;
  drawnFrom = from;
  waiting(false);
  el('hata').textContent = errors.join('\n');
  el('kartlar').replaceChildren(...shown.map(cardOf));
  // A single card needs its buttons only once: under the card on a wide screen, in the bottom bar on a phone.
  for (const id of ['cubuk', 'kartlar', 'sahne']) el(id).classList.toggle('tek', shown.length < 2);
  // The order only shows when a card holds several verses; without a word of explanation the setting looks broken.
  el('duzenNot').hidden = !isQuran() || el('duzen').value === 'bolum' || shown.length < 2 || shown.some(({page}) => page.to > page.from);
  el('ozet').textContent = shown.length > 1 ? t().count(shown.length) : shown.length > 0 ? '' : isQuran() ? t().emptyQuran : t().emptyHadith;
  el('hepsi').disabled = el('paylas').disabled = el('link').disabled = el('kopyala').disabled = shown.length === 0;
  el('hepsi').textContent = shown.length > 1 ? t().saveAll(shown.length) : t().save;
  el('posta').href = `mailto:zaferr@protonmail.com${shown.length > 0 ? `?subject=${encodeURIComponent(t().mailSubject(reference({...shown[0].page, parts: 0})))}` : ''}`;
  el('yer').textContent = shown.length === 1 ? reference(shown[0].page, options()) : '';
  followCard();
  writeAddress();
  visited();
};

/* ---------- source and language ---------- */

/** Raised whenever the files change, so browsers do not go on using the ones they kept. The same number is in index.html. */
const VERSION = 42;
const loaded = new Map();
const finished = new Set();
/** Loaded with a script tag, which unlike fetch also works when the page is opened as a file. */
const loadOnce = file => new Promise((resolve, reject) => {
  const script = Object.assign(document.createElement('script'), {src: `${file}?v=${VERSION}`, onload: resolve, onerror: () => {
    script.remove();
    reject(new Error(t().failed(file)));
  }});
  document.head.append(script);
});
/** A weak connection often drops a large file once; waiting a little and asking again usually gets it. */
const WAITS = [800, 2500, 6000];
const load = file => {
  if (!loaded.has(file)) {
    const attempt = async tries => {
      try {
        await loadOnce(file);
        finished.add(file);
      } catch (error) {
        if (tries >= WAITS.length || file.startsWith('parca/')) {
          loaded.delete(file);
          throw error;
        }
        await new Promise(resolve => setTimeout(resolve, WAITS[tries]));
        await attempt(tries + 1);
      }
    };
    loaded.set(file, attempt(0));
  }
  return loaded.get(file);
};

/* ---------- the first card, before the full texts are here ---------- */

const PIECE = 100;
/** The one small file that holds everything asked for, or '' when it is spread over several. */
const pieceOf = () => {
  const lines = el('istek').value.split('\n').filter(line => line.trim());
  if (isQuran()) {
    // al-Fatiha is what a plain visit opens with; other surahs come here by number, from a link.
    const surahs = new Set(lines.map(line => (/^fatiha/i.test(line) ? '1' : line.match(/^\s*(\d{1,3})(?=[\s:]|$)/)?.[1])));
    const [surah] = surahs;
    return surahs.size === 1 && surah ? `kuran-${surah}-${language}` : '';
  }
  const pieces = new Set((lines.join(' ').match(/\d+/g) ?? []).map(number => Math.floor(Number(number) / PIECE)));
  return pieces.size === 1 ? `${source.id}-${[...pieces][0]}-${language}` : '';
};

/** Puts a piece where the full texts will be. Those overwrite it when they arrive, and what has arrived is never replaced. */
const usePiece = piece => {
  const missing = name => !window[name] || window[name].piece;
  if (piece.sizes) {
    const filled = verses => piece.sizes.map((size, index) => (index === piece.surah - 1 ? verses : Array(size)));
    if (missing('KURAN')) window.KURAN = {piece: true, names: piece.names, ar: {sade: filled(piece.arabic)}, okunus: filled(piece.reading), meal: {vakfi: filled(piece.meal)}};
    if (piece.english && missing('KURAN_EN')) window.KURAN_EN = {piece: true, names: piece.english, okunus: filled(piece.reading), meal: filled(piece.meal)};
    return;
  }
  const [file, english] = [source.file, source.files.en];
  if (!finished.has(file)) (window.HADIS ??= {})[source.id] = {bolumler: piece.sections, hadisler: piece.rows};
  if (piece.english && !finished.has(english)) (window.HADIS_EN ??= {})[source.id] = piece.english;
};

const drawEarly = async () => {
  const name = pieceOf();
  const o = options();
  const plain = !isQuran() || extrasOf(o).length === 0;
  // The pieces only exist on the published site; a file on the computer needs no head start.
  if (!name || !plain || isFile || filesOf(source).every(file => finished.has(file))) return;
  const mine = opening;
  if (!window.PARCA?.[name]) await load(`parca/${name}.js`);
  if (mine !== opening || ready || !window.PARCA?.[name]) return;
  usePiece(window.PARCA[name]);
  await render(true);
  if (mine === opening && !ready) readArrived();
};

/** On a phone the closed form still says what is shown. */
const summarize = () => {
  const text = document.createElement('span');
  text.textContent = `${source.names[language]} · ${el('istek').value.trim().replace(/\s*\n\s*/g, ', ')}`;
  el('formOzet').replaceChildren(text);
};
const showForm = shown => {
  document.body.classList.toggle('kapali', !shown);
  remember('form', shown ? 'acik' : 'kapali');
  el('formOzet').setAttribute('aria-expanded', String(shown));
};
el('formKapat').onclick = () => showForm(false);
el('formAc').onclick = () => showForm(true);
el('formOzet').onclick = () => showForm(document.body.classList.contains('kapali'));
el('formOzet').setAttribute('aria-expanded', String(!document.body.classList.contains('kapali')));

const label = () => {
  const words = t();
  document.documentElement.lang = language;
  for (const code of ['tr', 'en']) el(`bayrak-${code}`).toggleAttribute('hidden', code !== language);
  document.title = words.name;
  // The text pages only exist on the published site.
  el('metinSayfalari').hidden = isFile;
  el('sureler').href = language === 'tr' ? '/sure' : '/en/surah';
  el('bolumler').href = language === 'tr' ? '/hadis/buhari' : '/en/hadith/bukhari';
  for (const item of document.querySelectorAll('[data-t]')) item.textContent = words[item.dataset.t];
  for (const item of document.querySelectorAll('[data-p]')) item.placeholder = words[item.dataset.p];
  for (const item of document.querySelectorAll('[data-a]')) item.setAttribute('aria-label', words[item.dataset.a]);
  el('okuAc').title = words.read;
  el('istekAd').textContent = isQuran() ? words.askQuran : words.askHadith;
  el('ipucu').textContent = isQuran() ? words.hintQuran : words.hintHadith;
  el('okuGeri').textContent = `← ${words.previous}`;
  el('okuIleri').textContent = `${words.next} →`;
  labelPicture();
  el('hepsi').textContent = words.save;
  el('kaynak').replaceChildren(...SOURCES.map(item => new Option(item.names[language], item.id)));
  el('kaynak').value = source.id;
  for (const item of document.querySelectorAll('[data-for], [data-only]')) {
    item.hidden = (item.dataset.for && item.dataset.for !== (isQuran() ? 'kuran' : 'hadis')) || (item.dataset.only && item.dataset.only !== language);
  }
};

const LARGEST = 2400;
const readPicture = async file => {
  const picture = await createImageBitmap(file);
  const zoom = Math.min(1, LARGEST / Math.max(picture.width, picture.height));
  // Phone photos are far larger than a card; every redraw would pay for that.
  const small = Object.assign(document.createElement('canvas'), {width: Math.round(picture.width * zoom), height: Math.round(picture.height * zoom)});
  small.getContext('2d').drawImage(picture, 0, 0, small.width, small.height);
  picture.close();
  return small;
};
const labelPicture = () => {
  el('resimSec').querySelector('span').textContent = background ? t().changeImage : t().chooseImage;
  el('resimSil').hidden = el('perdeAlani').hidden = !background;
};
el('resim').onchange = async () => {
  const [file] = el('resim').files;
  // Emptied so that choosing the same file again still counts as a change.
  el('resim').value = '';
  if (!file) return;
  try {
    background = await readPicture(file);
  } catch {
    notify(t().badImage);
    return;
  }
  labelPicture();
  await render();
};
el('resimSil').onclick = () => {
  background = null;
  labelPicture();
  void render();
};

let opening = 0;
const open = async (id, nextLanguage, request) => {
  if (request !== undefined) requests[id] = request;
  else if (ready) {
    requests[source.id] = el('istek').value;
    splits[source.id] = el('bolme').value;
  }
  turn += 1;
  opening += 1;
  ready = false;
  language = nextLanguage;
  source = SOURCES.find(item => item.id === id);
  setLanguage(language);
  edits.clear();
  label();
  el('bolme').value = splits[id] ?? freshSplit(id);
  el('istek').value = isQuran() ? requests[id] : onlyNumbers(requests[id] ?? '1');
  // A phone opens its number pad for hadiths; surahs can also be written by name.
  el('istek').inputMode = isQuran() ? 'text' : 'decimal';
  el('sonuclar').replaceChildren();
  el('kartlar').replaceChildren(skeleton());
  for (const name of ['kartlar', 'sahne']) el(name).classList.add('tek');
  el('hata').textContent = '';
  el('ozet').textContent = t().loading;
  el('hepsi').disabled = el('paylas').disabled = el('link').disabled = el('kopyala').disabled = true;
  summarize();
  drawnFrom = '';
  const mine = opening;
  const full = Promise.all(filesOf(source).map(load));
  // A head start only; if it fails the full texts still come.
  const early = drawEarly().catch(() => undefined);
  try {
    await full;
  } catch (error) {
    if (mine !== opening) return;
    await early;
    // Whatever the small piece could show stays; only the rest is missing.
    document.querySelector('.iskelet')?.remove();
    waiting(false);
    el('ozet').replaceChildren(`${error.message} `, button(t().retry, '', () => void open(source.id, language, el('istek').value)));
    return;
  }
  await early;
  if (mine !== opening) return;
  if (isQuran()) {
    const names = (language === 'en' ? window.KURAN_EN : window.KURAN).names;
    const kept = el('sure').value;
    el('sure').replaceChildren(...names.map((name, index) => new Option(`${index + 1}. ${name} (${window.KURAN.okunus[index].length})`, index + 1)));
    el('sure').value = kept || '1';
  }
  else {
    const kept = el('bolumSec').value;
    el('bolumSec').replaceChildren(new Option(t().allSections, '0'), ...sectionsOf(source.id).map(item => new Option(`${item.no}. ${item.name} (${item.count})`, item.no)));
    el('bolumSec').value = kept || '0';
  }
  ready = true;
  search();
  if (drawnFrom !== wanted()) await render();
  if (mine !== opening) return;
  followCard();
  readArrived();
  offerResume();
};

const search = () => {
  const text = el('ara').value.trim();
  const found = ready && !isQuran() ? searchHadiths(text, source.id, Number(el('bolumSec').value) ? 60 : 20, Number(el('bolumSec').value)) : [];
  el('sonuclar').replaceChildren(...found.map(item => {
    const row = document.createElement('li');
    const number = document.createElement('b');
    const pick = button('', '', () => {
      el('istek').value = String(item.number);
      touched = true;
      void render();
      if (matchMedia('(max-width: 800px)').matches) {
        // The list would push the card off the screen.
        el('sonuclar').replaceChildren();
        document.querySelector('main').scrollIntoView();
      }
    });
    number.textContent = `${item.number}${item.section ? ` · ${item.section}` : ''} `;
    pick.append(number, item.text.length > 170 ? `${item.text.slice(0, 170)}...` : item.text);
    row.append(pick);
    return row;
  }));
  if (ready && !isQuran() && found.length === 0 && text) el('sonuclar').textContent = t().nothing;
};

el('kaynak').onchange = () => {
  touched = true;
  el('ara').value = '';
  el('bolumSec').value = '0';
  void open(el('kaynak').value, language);
};
el('dil').onchange = () => {
  remember('dil', el('dil').value);
  void open(source.id, el('dil').value);
};
el('sure').onchange = () => {
  el('ilk').value = 1;
  el('son').value = 1;
};
el('ilk').onchange = () => {
  if (Number(el('son').value) < Number(el('ilk').value)) el('son').value = el('ilk').value;
};
el('bolumSec').onchange = search;
el('ekle').onclick = () => {
  if (!ready) return;
  ask({surah: Number(el('sure').value), from: Number(el('ilk').value) || 1}, {from: Number(el('son').value) || 1});
  if (matchMedia('(max-width: 800px)').matches) document.querySelector('main').scrollIntoView();
};
el('hepsi').onclick = () => void busy(el('hepsi'), () => saveCards(shown));
el('paylas').onclick = () => void shareCards(shown);
el('kopyala').onclick = () => void copyText(...shown.map(card => card.page));
el('link').onclick = () => void shareLink(shortRequest() || '1', t().name);
window.addEventListener('hashchange', openLink);

/** Hadiths are asked for by number only: digits, and what separates or joins them. */
const onlyNumbers = text => text.replace(/[^\d\s,.\-–]/g, '');
el('istek').addEventListener('input', () => {
  const box = el('istek');
  if (isQuran() || onlyNumbers(box.value) === box.value) return;
  const caret = onlyNumbers(box.value.slice(0, box.selectionStart)).length;
  box.value = onlyNumbers(box.value);
  box.setSelectionRange(caret, caret);
});

/** Asks for everything between two verses of one surah, or between two hadiths, and shows it. */
const ask = (first, last) => {
  const [from, to] = first.hadith ? [first.number, last.number] : [first.from, last.from];
  // Numbers such as 402.2 can stand alone but not end a range.
  const range = to > from ? `${Math.floor(from)}-${Math.floor(to)}` : String(from);
  el('istek').value = first.hadith ? range : `${(language === 'en' ? window.KURAN_EN : window.KURAN).names[first.surah - 1]} ${range}`;
  touched = true;
  void render();
};

/** Moves on by as much as is shown now: 1-7 is followed by the next seven, 6018 by 6019. A surah's end is never crossed in one step. */
const turnPage = step => {
  const lines = el('istek').value.split('\n').filter(line => line.trim());
  const asked = (isQuran() ? lines.map(parseLine) : lines.flatMap(line => parseHadiths(line, source.id))).filter(item => !item.error);
  if (asked.length === 0) return;
  const all = readerOf(source.id);
  const at = index => all.at(index, options()).page;
  const [start, end] = [all.indexOf(asked[0]), isQuran() ? all.indexOf({...asked.at(-1), from: asked.at(-1).to}) : all.indexOf(asked.at(-1))];
  const size = isQuran() ? asked.at(step > 0 ? -1 : 0).to - asked.at(step > 0 ? -1 : 0).from + 1 : Math.min(end - start + 1, asked.length);
  const near = step > 0 ? end + 1 : start - 1;
  if (near < 0 || near >= all.count) return;
  let far = near;
  const room = index => index >= 0 && index < all.count && (!isQuran() || at(index).surah === at(near).surah);
  while (Math.abs(far - near) + 1 < size && room(far + step)) far += step;
  ask(at(Math.min(near, far)), at(Math.max(near, far)));
};
/** What was looked at, in order. Going back walks through it; past either end it goes on to the neighbouring verse or hadith. */
const trail = [];
let trailAt = -1;
let typing = false;
const here = () => ({id: source.id, request: el('istek').value, typed: typing});
function visited() {
  const [now, last] = [here(), trail[trailAt]];
  if (last && last.id === now.id && last.request === now.request) return;
  // Half-typed requests are not places to come back to.
  if (last?.typed && now.typed) trail[trailAt] = now;
  else {
    trail.splice(trailAt + 1, Infinity, now);
    trailAt += 1;
  }
}
el('istek').addEventListener('input', () => { typing = true; });
el('istek').addEventListener('change', () => {
  typing = false;
  if (trail[trailAt]) trail[trailAt].typed = false;
});
const go = step => {
  if (!ready) return;
  const next = trail[trailAt + step];
  typing = false;
  if (!next) {
    const before = el('istek').value;
    turnPage(step);
    if (el('istek').value === before) return;
    if (step > 0) visited();
    else trail.unshift(here());
    if (step < 0) trailAt = 0;
    return;
  }
  trailAt += step;
  touched = true;
  if (next.id === source.id) {
    el('istek').value = next.request;
    void render();
  } else {
    el('kaynak').value = next.id;
    void open(next.id, language, next.request);
  }
};

/** Calls `action` with 1 for a swipe to what comes next and -1 for one back. */
const onSwipe = (node, action) => {
  let touch = null;
  node.addEventListener('touchstart', event => {
    const {clientX: x, clientY: y} = event.touches[0];
    // The screen's edges belong to the phone's own back gesture, and a zoomed page is being moved around.
    const free = x > 24 && x < innerWidth - 24 && (visualViewport?.scale ?? 1) < 1.05 && !event.target.closest('textarea');
    touch = event.touches.length === 1 && free ? {x, y} : null;
  }, {passive: true});
  node.addEventListener('touchend', event => {
    if (!touch) return;
    const dx = event.changedTouches[0].clientX - touch.x;
    const dy = event.changedTouches[0].clientY - touch.y;
    touch = null;
    // Clearly sideways; anything else is scrolling.
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 2) action(dx < 0 ? 1 : -1);
  }, {passive: true});
};
onSwipe(el('kartlar'), go);
el('geri').onclick = () => go(-1);
el('ileri').onclick = () => go(1);

document.addEventListener('keydown', event => {
  const step = {ArrowLeft: -1, ArrowRight: 1}[event.key];
  // Reading mode has its own arrows.
  if (!step || !ready || el('okuma').open || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  const field = event.target;
  if (field.type === 'range' || field.type === 'number') return;
  const inText = field.tagName === 'TEXTAREA' || ['text', 'search'].includes(field.type);
  // While typing the arrows move the caret; once it has nowhere left to go they turn the page.
  if (inText && (field.selectionStart !== field.selectionEnd || field.selectionStart !== (step > 0 ? field.value.length : 0))) return;
  event.preventDefault();
  go(step);
  if (field === el('istek')) field.setSelectionRange(...(step > 0 ? [field.value.length, field.value.length] : [0, 0]));
});

/** One verse per card and an order for several verses rule each other out, so choosing either gives up the other. */
el('duzen').addEventListener('input', () => {
  if (el('duzen').value !== 'bolum' && el('bolme').value === 'tek') el('bolme').value = 'teksayfa';
});
el('bolme').addEventListener('input', () => {
  if (el('bolme').value === 'tek') el('duzen').value = 'bolum';
});

let timer = 0;
document.querySelector('aside').addEventListener('input', event => {
  if (['sure', 'ilk', 'son', 'kaynak', 'dil', 'resim', 'bolumSec'].includes(event.target.id)) return;
  if (event.target.id !== 'ara') touched = true;
  clearTimeout(timer);
  timer = setTimeout(event.target.id === 'ara' ? search : () => void render(), 250);
});

el('dil').value = firstLanguage();
/** Canvas does not wait for fonts, so they are loaded before the first drawing. */
/** Set for someone who came by a link: the text opens in reading mode, with the card behind it. */
let arrivedByLink = false;
Promise.all([new Promise(resolve => document.addEventListener('DOMContentLoaded', resolve)), ...['40px "Amiri Quran"', '40px Amiri', '400 40px Aleo', '700 40px Aleo'].map(font => document.fonts.load(font, 'بِسْمِ ﷺ Aşğıâ'))])
  .finally(() => {
    const reloaded = performance.getEntriesByType('navigation')[0]?.type === 'reload';
    arrivedByLink = !reloaded && readLink() !== null;
    return openLink() || open(SOURCES[0].id, el('dil').value);
  });
