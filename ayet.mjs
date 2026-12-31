#!/usr/bin/env node
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {homedir} from 'node:os';
import {basename, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {parseArgs} from 'node:util';
import {spawn} from 'node:child_process';
import {createCanvas, GlobalFonts, loadImage} from '@napi-rs/canvas';

/** The same program answers to two names; `hadis` starts from Bukhari. */
const asHadis = basename(process.argv[1]).startsWith('hadis');

const HELP = `Ayet ve hadisleri görsel olarak kaydeder.

Hadis (Buhârî)
  hadis 6018                 hadis numarasıyla (sunnah.com numarası)
  hadis 1 8 13               birden fazla, aralık da olur: hadis 1-5
  hadis --ara "komşu"        çevirisinde ara, numaraları listele
  --bolumsuz                 kaynakta bölüm adı yazmasın
  --senet                    Arapçada rivayet zinciri de olsun
  --metin "..."              tek hadiste çeviri metnini kendin yaz

Ayet

  ayet 14 31-45              14. sure (İbrahim), 31-45. ayetler
  ayet İbrahim 31-45         adıyla da olur
  ayet 112                   surenin tamamı
  ayet "Bakara 201" "İhlas" --okunussuz
  ayet "Rahman 1-13" --boyut hikaye --renk gece --imza "Zafer"

Çıkarılabilenler   --arapcasiz  --okunussuz  --mealsiz  --numarasiz
Eklenebilenler     --besmele  --baslik "..."  --imza "..."
--teksayfa         istenen ayetlerin hepsi tek görselde (gerekirse görsel uzar)
--ayetayet         her ayetin okunuşu ve meali hemen altında
--yanyana          ayetler arasında alt satıra geçme, art arda yaz
--tek              her ayet ayrı görsel (yoksa sığdığı kadar birleşir)
--boyut            kare | dikey | hikaye
--renk             krem | beyaz | yesil | gece
--meal             vakfi | diyanet | yazir
--yazi             sade | osmani
--olcek            yazı boyu, 70-130 (normal 130, sığmazsa küçülür)
--arkaplan foto.jpg  arka plana kendi resmin
--perde            resmin üstündeki renk örtüsü, 0-90 (normal 60)
--dil              tr | en (yoksa sistemin dili)
--klasor           kayıt yeri (yoksa İndirilenler/ayetler)
--kopyala          çeviriyi yazı olarak da panoya kopyala
--ac               bitince klasörü aç`;

const fail = message => {
  console.error(message);
  process.exit(1);
};

const flag = {type: 'boolean', default: false};
const text = value => ({type: 'string', default: value});
let args;
try {
  args = parseArgs({
    allowPositionals: true,
    options: {
      arapcasiz: flag, okunussuz: flag, mealsiz: flag, numarasiz: flag, besmele: flag, tek: flag, teksayfa: flag, yanyana: flag, ayetayet: flag, senet: flag, bolumsuz: flag, ara: text(''), metin: text(''), dil: text(''), kitap: text('bukhari'), ac: flag, kopyala: flag, yardim: flag, help: {...flag, short: 'h'},
      boyut: text('kare'), renk: text('krem'), meal: text('vakfi'), yazi: text('sade'), olcek: text('130'), baslik: text(''), imza: text(''), arkaplan: text(''), perde: text('60'), klasor: text(join(homedir(), 'Downloads', 'ayetler')),
    },
  });
} catch (error) {
  fail(`${error.message}\n\n${HELP}`);
}
const {values: v, positionals} = args;
if (v.help || v.yardim || (positionals.length === 0 && !v.ara)) {
  console.log(HELP);
  process.exit(0);
}

const here = path => fileURLToPath(new URL(path, import.meta.url));
globalThis.window = globalThis;
const run = file => (0, eval)(readFileSync(here(file), 'utf8'));
run('cekirdek.js');
GlobalFonts.registerFromPath(here('fonts/amiri-quran.woff2'), 'Amiri Quran');
GlobalFonts.registerFromPath(here('fonts/amiri.woff2'), 'Amiri');
for (const file of ['latin-400', 'latin-700', 'latin-ext-400', 'latin-ext-700']) {
  GlobalFonts.registerFromPath(here(`fonts/aleo-${file}.woff2`), file.includes('ext') ? 'AleoExt' : 'Aleo');
}

/** The page gets its Turkish letters from a second font file through CSS; here the fallback is named in each font. */
const makeCanvas = (width, height) => {
  const canvas = createCanvas(width, height);
  const context = canvas.getContext('2d');
  const own = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(context), 'font');
  Object.defineProperty(context, 'font', {get: () => own.get.call(context), set: value => own.set.call(context, value.replace(/Aleo(, Amiri)?$/, 'Aleo, AleoExt$1'))});
  return canvas;
};
const {textOf, SOURCES, THEMES, setLanguage, filesOf, extrasOf, parseLine, parseHadiths, searchHadiths, paginate, draw, reference, fileName} = globalThis.ayetCekirdek(makeCanvas);

const system = process.env.LC_ALL || process.env.LANG || Intl.DateTimeFormat().resolvedOptions().locale;
const tongue = v.dil || (/^tr/i.test(system) ? 'tr' : 'en');
if (!['tr', 'en'].includes(tongue)) fail('--dil tr ya da en olmalı');

// "ayet buhari 6018" works as well as "hadis 6018".
const named = SOURCES.find(item => item.id !== 'kuran' && item.aliases.includes((positionals[0] ?? '').toLocaleLowerCase('tr').replace(/[âî]/g, letter => (letter === 'â' ? 'a' : 'i'))));
if (named) positionals.shift();
const book = named ?? (asHadis || v.ara ? SOURCES.find(item => item.id !== 'kuran' && (item.id === v.kitap || item.aliases.includes(v.kitap))) ?? fail(`--kitap şunlardan biri olmalı: ${SOURCES.filter(item => item.id !== 'kuran').map(item => item.id).join(', ')}`) : null);
setLanguage(tongue);
filesOf(book ?? SOURCES.find(item => item.id === 'kuran')).forEach(run);
if (v.ara) {
  const found = searchHadiths(v.ara, book.id, 15);
  for (const item of found) console.log(`${String(item.number).padStart(6)}  [${item.section}] ${item.text.length > 200 ? `${item.text.slice(0, 200)}...` : item.text}\n`);
  console.log(found.length > 0 ? 'Görseli için: hadis <numara>' : 'Bulunamadı');
  process.exit(0);
}
if (positionals.length === 0) fail('Hadis numarası yaz, örneğin: hadis 6018');

const choose = (name, choices) => choices[v[name]] ?? fail(`--${name} şunlardan biri olmalı: ${Object.keys(choices).join(', ')}`);
const size = Number(v.olcek);
if (!(size >= 70 && size <= 130)) fail('--olcek 70 ile 130 arasında olmalı');
const options = {
  arabic: !v.arapcasiz, reading: !v.okunussuz, meal: !v.mealsiz, numbers: !v.numarasiz, chain: v.senet, section: !v.bolumsuz, besmele: v.besmele, single: v.tek, whole: v.teksayfa, inline: v.yanyana, paired: v.ayetayet,
  height: choose('boyut', {kare: 1080, dikey: 1350, hikaye: 1920}), theme: choose('renk', THEMES),
  translator: choose('meal', {vakfi: 'vakfi', diyanet: 'diyanet', yazir: 'yazir'}), script: choose('yazi', {sade: 'sade', osmani: 'osmani'}),
  size: size / 100, title: v.baslik.trim(), footer: v.imza.trim(),
};
if (v.arkaplan) {
  const veil = Number(v.perde);
  if (!(veil >= 0 && veil <= 90)) fail('--perde 0 ile 90 arasında olmalı');
  options.background = await loadImage(resolve(v.arkaplan)).catch(() => fail(`Resim açılamadı: ${v.arkaplan} (JPG, PNG ya da WebP olmalı)`));
  options.veil = veil / 100;
}
if (!options.arabic && !options.meal && (book || !options.reading)) fail('Görselde en az bir yazı kalmalı');

// Unquoted, "ayet 14 31-45" and "ayet ibrahim 31-45" arrive as separate words.
const requests = [];
for (const word of positionals) {
  const last = requests.length - 1;
  if (last >= 0 && /^\d+(-\d+)?$/.test(word) && !/[\s:]\d/.test(requests[last])) requests[last] += ` ${word}`;
  else requests.push(word);
}
if (!book) extrasOf(options).forEach(run);
const ranges = book ? parseHadiths(positionals.join(' '), book.id) : requests.map(parseLine);
if (v.metin) {
  if (!book || ranges.length !== 1) fail('--metin yalnız tek hadisle kullanılır');
  ranges[0].text = v.metin.trim();
}
const errors = ranges.flatMap(range => range.error ?? []);
if (v.tek && v.teksayfa) errors.push('--tek ile --teksayfa birlikte kullanılamaz');
if (errors.length > 0) fail(errors.join('\n'));

const folder = resolve(v.klasor);
mkdirSync(folder, {recursive: true});
const drawn = ranges.flatMap(range => paginate(range, options));
const pages = drawn.filter(page => !page.error);
drawn.filter(page => page.error).forEach(page => console.error(page.error));
for (const page of pages) {
  writeFileSync(join(folder, fileName(page)), draw(page, options).toBuffer('image/png'));
  console.log(`  ${reference(page, options)}  →  ${fileName(page)}`);
}
console.log(`${pages.length} görsel: ${folder}`);
if (v.kopyala) {
  // A long verse has several pictures but one text.
  const texts = [...new Set(pages.map(page => textOf(page, options)).filter(Boolean))];
  const copy = spawn('pbcopy', {env: {...process.env, LC_ALL: 'en_US.UTF-8'}});
  copy.on('error', () => console.error('Metin kopyalanamadı'));
  copy.on('close', code => code === 0 && console.log('Metin panoya kopyalandı'));
  copy.stdin.end(texts.join('\n\n'));
}
if (v.ac) spawn('open', [folder], {detached: true, stdio: 'ignore'}).unref();
