'use strict';
/** Reading mode: one verse or hadith at a time over the whole screen, with the arrow keys, the buttons or a swipe. */

let reader = null;
let place = 0;
/** Where this reading began; closing without having moved leaves the page as it was. */
let began = 0;
let byLink = false;
const placeKey = () => `oku-${source.id}`;
const savedPlace = () => {
  const saved = remember(placeKey());
  const index = saved === null ? -1 : Number(saved);
  return Number.isInteger(index) && index >= 0 ? index : -1;
};

/** Phones colour the area around the page with this. */
const GREEN = '#14532d';
function tintBrowser() {
  const reading = document.documentElement.classList.contains('okunuyor');
  document.querySelector('meta[name=theme-color]').content = reading ? document.documentElement.style.getPropertyValue('--paper') : GREEN;
}

const showPlace = index => {
  place = Math.min(Math.max(index, 0), reader.count - 1);
  const o = options();
  const item = reader.at(place, o);
  const text = edits.get(item.page.number) ?? item.text;
  for (const id of ['okuArapca', 'okuOkunus', 'okuCeviri']) el(id).title = t().tapToCopy;
  el('okuYer').textContent = reference(item.page, {section: true});
  el('okuArapca').textContent = item.arabic;
  el('okuArapca').className = item.page.hadith ? 'hadis' : '';
  el('okuArapca').hidden = !item.arabic || !o.arabic;
  el('okuOkunus').textContent = item.reading;
  el('okuOkunus').hidden = !item.reading || !o.reading;
  el('okuCeviri').textContent = text || t().noText;
  el('okuCeviri').hidden = !o.meal && Boolean(item.arabic && o.arabic);
  el('okuGeri').disabled = place === 0;
  el('okuIleri').disabled = place === reader.count - 1;
  el('okuMetin').scrollTop = 0;
  // Opening someone's link does not move the visitor's own bookmark; reading on from it does.
  if (ready && !(byLink && place === began)) remember(placeKey(), String(place));
};
/** Until the full texts are here only the first page can be shown. */
const step = by => {
  if (ready) showPlace(place + by);
};

const startReading = index => {
  reader = readerOf(source.id);
  paint(remember('okuRenk') ?? options().theme.bg);
  el('okuma').showModal();
  document.documentElement.classList.add('okunuyor');
  tintBrowser();
  // Gives the phone's back button something to close, instead of leaving the site.
  history.pushState({okuma: true}, '');
  began = index;
  showPlace(index);
  el('okuMetin').focus();
};

/** Called by app.js, first with the small piece that comes ahead and again once everything is here. */
function readArrived() {
  if (!arrivedByLink) return;
  const pages = shown.map(card => card.page);
  const [first] = pages;
  // Reading mode follows one text; a link to several separate places shows its cards.
  const together = first && pages.every(page => page.hadith === first.hadith && page.surah === first.surah) && el('istek').value.trim().split(/[\n,]/).length === 1;
  if (ready) arrivedByLink = false;
  if (!together) return;
  if (!el('okuma').open) {
    // Closed by the visitor in the meantime, or not opened yet.
    if (byLink) return;
    byLink = true;
    startReading(readerOf(source.id).indexOf(first));
  } else if (ready) {
    reader = readerOf(source.id);
    began = reader.indexOf(first);
    showPlace(began);
  }
}

/** Called by app.js whenever a source has loaded. */
function offerResume() {
  const index = savedPlace();
  const all = readerOf(source.id);
  const known = index >= 0 && index < all.count;
  el('okuDevam').hidden = !known;
  if (known) el('okuDevam').textContent = t().resume(reference(all.at(index, options()).page));
}

el('oku').onclick = el('okuAc').onclick = () => {
  if (!ready) return;
  byLink = false;
  const first = shown[0]?.page;
  startReading(first ? readerOf(source.id).indexOf(first) : Math.max(savedPlace(), 0));
};
el('okuDevam').onclick = () => {
  byLink = false;
  if (ready) startReading(savedPlace());
};
el('okuGeri').onclick = () => step(-1);
el('okuIleri').onclick = () => step(1);
const current = () => {
  const {page} = reader.at(place, options());
  return edits.has(page.number) ? {...page, text: edits.get(page.number)} : page;
};
// Each text copies itself, with its source under it.
for (const [id, name] of [['okuArapca', 'arabic'], ['okuOkunus', 'reading'], ['okuCeviri', 'translation']]) {
  el(id).onclick = () => {
    // Someone marking a few words with the mouse wants those words, not the whole text.
    if (String(getSelection())) return;
    const page = current();
    const item = reader.at(place, options());
    const text = {arabic: item.arabic, reading: item.reading, translation: page.text ?? item.text}[name];
    if (text) void toClipboard(`${text}\n\n(${reference(page, options())})`, t().copied1(t()[name]));
    else notify(t().noText);
  };
}
/** What is being read, as cards. */
const currentCards = () => {
  const o = options();
  return Promise.all(paginate(current(), {...o, single: false}).filter(page => !page.error).map(async page => ({page, blob: await encode(draw(page, o))})));
};
el('okuPaylas').onclick = () => void busy(el('okuPaylas'), async () => {
  const cards = await currentCards();
  if (cards.length > 0) await shareCards(cards);
});
el('okuIndir').onclick = () => void busy(el('okuIndir'), async () => {
  const cards = await currentCards();
  if (cards.length > 0) await saveCards(cards);
});
el('okuKopyala').onclick = () => {
  void copyText(current());
};
el('okuLink').onclick = () => {
  const page = current();
  void shareLink(requestOf(page), reference(page));
};
el('okuKapat').onclick = () => el('okuma').close();
/** The page behind follows the reading: the verse or hadith one stopped at is the one shown there. */
const followReading = () => {
  // Another source or language may be loading by now; it brings its own page.
  if (place === began || !ready) return;
  const {page} = reader.at(place, options());
  ask(page, page);
  if (matchMedia('(max-width: 800px)').matches) document.querySelector('main').scrollIntoView();
};

let leaving = false;
el('okuma').addEventListener('close', () => {
  document.documentElement.classList.remove('okunuyor');
  tintBrowser();
  followReading();
  if (history.state?.okuma) {
    leaving = true;
    history.back();
  }
  if (ready) offerResume();
});
window.addEventListener('popstate', () => {
  // An address typed by hand arrives here too and must be left alone.
  if (!leaving && !el('okuma').open) return;
  leaving = false;
  if (el('okuma').open) el('okuma').close();
  // Going back returns to the address from before; what is shown may have changed since.
  if (ready) writeAddress();
});
el('okuma').addEventListener('keydown', event => {
  if (event.altKey || event.ctrlKey || event.metaKey || event.target.tagName === 'INPUT') return;
  const by = {ArrowLeft: -1, ArrowRight: 1}[event.key];
  if (!by) return;
  event.preventDefault();
  step(by);
});

onSwipe(el('okuMetin'), step);

const SIZES = [0.8, 0.9, 1, 1.15, 1.3, 1.5, 1.75];
let sizeStep = SIZES.includes(Number(remember('okuBoy'))) ? SIZES.indexOf(Number(remember('okuBoy'))) : 2;
const resize = change => {
  sizeStep = Math.min(Math.max(sizeStep + change, 0), SIZES.length - 1);
  el('okuma').style.setProperty('--o-size', SIZES[sizeStep]);
  remember('okuBoy', String(SIZES[sizeStep]));
};
el('okuKucuk').onclick = () => resize(-1);
el('okuBuyuk').onclick = () => resize(1);
resize(0);

/* ---------- colours ---------- */

const PAPERS = {light: ['#fdf5e0', '#ffffff', '#eceff1', '#e6f0e4', '#f3e4c8'], dark: ['#1b1b1d', '#000000', '#141b2b', '#123c28', '#2a1f17']};
const INKS = {
  light: {ink: '#1c1c1c', arabic: '#a8202a', reading: '#8f2a30', soft: '#5f5a4d'},
  dark: {ink: '#f1efe8', arabic: '#fff6dc', reading: '#e0c98f', soft: '#b9b7ad'},
};
const brightness = hex => {
  const [red, green, blue] = [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16) / 255).map(part => (part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4));
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
};
const contrast = (a, b) => {
  const [low, high] = [brightness(a), brightness(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
};
const kindOf = paper => (contrast(paper, '#ffffff') > contrast(paper, '#000000') ? 'dark' : 'light');

/** Any background can be chosen; a coloured text that would be hard to read on it falls back to plain black or white. */
function paint(paper) {
  const kind = kindOf(paper);
  const plain = kind === 'dark' ? '#ffffff' : '#000000';
  el('okuma').style.setProperty('--o-bg', paper);
  document.documentElement.style.setProperty('--paper', paper);
  tintBrowser();
  for (const [name, colour] of Object.entries(INKS[kind])) el('okuma').style.setProperty(`--o-${name}`, contrast(colour, paper) >= 4.5 ? colour : plain);
  el('okuma').style.colorScheme = kind;
  el('okuKendi').value = paper;
  el('okuAcik').setAttribute('aria-pressed', String(kind === 'light'));
  el('okuKoyu').setAttribute('aria-pressed', String(kind === 'dark'));
  el('okuRenkler').replaceChildren(...PAPERS[kind].map(colour => {
    const swatch = button('', '', () => choosePaper(colour));
    swatch.style.background = colour;
    swatch.setAttribute('aria-label', `${t().readingColour} ${colour}`);
    swatch.setAttribute('aria-pressed', String(colour === paper));
    return swatch;
  }));
}
function choosePaper(paper) {
  remember('okuRenk', paper);
  remember(`okuRenk-${kindOf(paper)}`, paper);
  paint(paper);
}
el('okuAcik').onclick = () => choosePaper(remember('okuRenk-light') ?? PAPERS.light[0]);
el('okuKoyu').onclick = () => choosePaper(remember('okuRenk-dark') ?? PAPERS.dark[0]);
el('okuKendi').oninput = () => choosePaper(el('okuKendi').value);

const showPanel = shown => {
  el('okuPanel').hidden = !shown;
  el('okuAyar').setAttribute('aria-expanded', String(shown));
};
el('okuAyar').onclick = () => showPanel(el('okuPanel').hidden);
// A tap beside the open panel only closes it; without this it would also copy the text underneath.
el('okuma').addEventListener('click', event => {
  // Choosing a colour redraws the swatches, so the one pressed may already be gone from the panel.
  if (el('okuPanel').hidden || !event.target.isConnected || el('okuPanel').contains(event.target) || event.target === el('okuAyar')) return;
  event.stopPropagation();
  showPanel(false);
}, true);
el('okuma').addEventListener('keydown', event => {
  if (event.key !== 'Escape' || el('okuPanel').hidden) return;
  event.preventDefault();
  showPanel(false);
});
el('okuma').addEventListener('close', () => showPanel(false));
