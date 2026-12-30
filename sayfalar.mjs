/** Writes plain text pages for search engines and for reading: every surah and every chapter of Bukhari, in Turkish and in English. */
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {dirname} from 'node:path';

const SITE = JSON.parse(readFileSync('site.json', 'utf8')).url;
const NAMES = {tr: "Kur'an ve Hadis Paylaş", en: 'Share Quran Hadith'};
const PER_PAGE = 50;
globalThis.window = globalThis;
for (const file of ['data.js', 'dil/kuran-en.js', 'hadis/bukhari.js', 'dil/bukhari-en.js']) (0, eval)(readFileSync(file, 'utf8'));
const {KURAN, KURAN_EN, HADIS, HADIS_EN} = globalThis;

const escape = text => text.replace(/[&<>"]/g, sign => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[sign]);
const slug = text => text.replace(/\(.*?\)/g, '').toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i').replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
/** A whole-word cut for the description under a search result. */
const brief = (text, size = 155) => (text.length <= size ? text : `${text.slice(0, size).replace(/\s+\S*$/, '')}...`);

const WORDS = {
  tr: {home: 'Görsel hazırla', surahs: 'Sureler', chapters: 'Buhârî bölümleri', card: 'Görselini yap', previous: 'Önceki', next: 'Sonraki', other: 'English', note: 'Metinlerde hata olabilir; paylaşmadan önce güvenilir bir kaynaktan doğrulayın.', surahList: 'sure', chapterList: 'hadis/buhari'},
  en: {home: 'Make a card', surahs: 'Surahs', chapters: 'Chapters of Bukhari', card: 'Make a card', previous: 'Previous', next: 'Next', other: 'Türkçe', note: 'The texts can contain mistakes; check a trusted source before sharing.', surahList: 'en/surah', chapterList: 'en/hadith/bukhari'},
};
const addresses = [];

const write = (page, twin) => {
  const w = WORDS[page.lang];
  const url = path => `${SITE}/${path}`;
  const alternates = {[page.lang]: page.path, [twin.lang]: twin.path};
  const data = {'@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: page.trail.map(([name, path], index) => ({'@type': 'ListItem', position: index + 1, name, item: url(path)}))};
  const html = `<!doctype html>
<html lang="${page.lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(page.title)}</title>
<meta name="description" content="${escape(page.description)}">
<link rel="canonical" href="${url(page.path)}">
${Object.entries(alternates).map(([lang, path]) => `<link rel="alternate" hreflang="${lang}" href="${url(path)}">`).join('\n')}
<link rel="alternate" hreflang="x-default" href="${url(alternates.en)}">
<meta property="og:type" content="article">
<meta property="og:site_name" content="${NAMES[page.lang]}">
<meta property="og:title" content="${escape(page.title)}">
<meta property="og:description" content="${escape(page.description)}">
<meta property="og:url" content="${url(page.path)}">
<meta property="og:image" content="${url('onizleme.png')}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/sayfa.css">
<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>
</head>
<body>
<header><a href="/">${NAMES[page.lang]}</a><span><a href="/${w.surahList}">${w.surahs}</a> · <a href="/${w.chapterList}">${w.chapters}</a> · <a href="/${twin.path}" hreflang="${twin.lang}">${w.other}</a></span></header>
<main>
<h1>${escape(page.heading)}</h1>
<p>${escape(page.intro)}</p>
${page.body}
${page.before || page.after ? `<nav class="gez"><span>${page.before ? `<a href="/${page.before.path}" rel="prev">← ${escape(page.before.heading)}</a>` : ''}</span><span>${page.after ? `<a href="/${page.after.path}" rel="next">${escape(page.after.heading)} →</a>` : ''}</span></nav>` : ''}
</main>
<footer><p>${w.note} <a href="/">${w.home}</a></p></footer>
</body>
</html>
`;
  const file = `dist/${page.path}.html`;
  mkdirSync(dirname(file), {recursive: true});
  writeFileSync(file, html);
  addresses.push({path: page.path, alternates});
};

const surahPages = lang => {
  const en = lang === 'en';
  const w = WORDS[lang];
  const {names, okunus} = en ? KURAN_EN : KURAN;
  const meal = en ? KURAN_EN.meal : KURAN.meal.vakfi;
  return names.map((name, s) => {
    const count = meal[s].length;
    const heading = en ? `Surah ${name}` : `${name} Suresi`;
    const path = `${w.surahList}/${slug(name)}`;
    return {
      lang, path, heading,
      title: en ? `${heading} (${s + 1}): Arabic, transliteration and English` : `${heading}: Arapça, Türkçe okunuşu ve meali`,
      description: brief(en ? `${heading}, ${count} verses, in Arabic with transliteration and English translation. ${meal[s][0]}` : `${heading}, ${count} ayet. Arapça yazılışı, Türkçe okunuşu ve meali. ${meal[s][0]}`),
      intro: en ? `Surah ${s + 1} of the Quran, ${count} verses. Arabic text, transliteration and the Saheeh International translation.` : `Kur'an'ın ${s + 1}. suresi, ${count} ayet. Arapça metin, Türkçe okunuş ve Diyanet Vakfı meali.`,
      trail: [[NAMES[lang], ''], [w.surahs, w.surahList], [heading, path]],
      body: meal[s].map((text, v) => `<section class="item" id="${v + 1}"><h2>${en ? `Verse ${v + 1}` : `${v + 1}. ayet`} · <a href="/1/${s + 1}/${v + 1}?lang=${lang}" rel="nofollow">${w.card}</a></h2>
<p lang="ar" dir="rtl">${escape(KURAN.ar.sade[s][v])}</p>
<p class="okunus">${escape(okunus[s][v].charAt(0).toLocaleUpperCase(lang) + okunus[s][v].slice(1))}</p>
<p>${escape(text)}</p></section>`).join('\n'),
    };
  });
};

const chapterPages = lang => {
  const en = lang === 'en';
  const w = WORDS[lang];
  const {bolumler, hadisler} = HADIS.bukhari;
  const book = en ? 'Sahih al-Bukhari' : 'Buhârî';
  return bolumler[lang].flatMap((name, index) => {
    const rows = hadisler.filter(row => row[4] === index + 1 && Number.isInteger(row[0]));
    const pages = Math.max(1, Math.ceil(rows.length / PER_PAGE));
    return Array.from({length: pages}, (_, p) => {
      const part = rows.slice(p * PER_PAGE, (p + 1) * PER_PAGE);
      const text = row => (en ? HADIS_EN.bukhari[row[0]] ?? '' : row[2]);
      const heading = `${book}: ${name}${pages > 1 ? ` (${p + 1}/${pages})` : ''}`;
      const path = `${w.chapterList}/${slug(name)}${p > 0 ? `-${p + 1}` : ''}`;
      const [from, to] = [part[0][0], part.at(-1)[0]];
      const first = part.map(text).find(Boolean) ?? '';
      return {
        lang, path, heading,
        title: en ? `${name} hadiths, Sahih al-Bukhari ${from}-${to}` : `${name} hadisleri, Buhârî ${from}-${to}`,
        description: brief(en ? `${rows.length} hadiths on ${name} from Sahih al-Bukhari, in Arabic and English. ${first}` : `Sahîh-i Buhârî'nin ${name} bölümünden ${rows.length} hadis, Arapçası ve Türkçesi. ${first}`),
        intro: en ? `Book ${index + 1} of Sahih al-Bukhari, hadiths ${from} to ${to}, in Arabic and English.` : `Sahîh-i Buhârî'nin ${index + 1}. bölümü, ${from}-${to} numaralı hadisler, Arapça ve Türkçe.`,
        trail: [[NAMES[lang], ''], [w.chapters, w.chapterList], [heading, path]],
        body: `<div class="hadis">${part.map(row => `<section class="item" id="${row[0]}"><h2>${book} ${row[0]} · <a href="/2/${row[0]}?lang=${lang}" rel="nofollow">${w.card}</a></h2>
${row[1] ? `<p lang="ar" dir="rtl">${escape(row[1])}</p>` : ''}
${text(row) ? `<p>${escape(text(row))}</p>` : ''}</section>`).join('\n')}</div>`,
      };
    });
  });
};

const listPage = (lang, path, heading, title, intro, pages) => ({
  lang, path, heading, title, description: brief(intro), intro, trail: [[NAMES[lang], ''], [heading, path]],
  body: `<ol class="liste">${pages.filter(page => !/\((?!1\/)\d+\/\d+\)$/.test(page.heading)).map(page => `<li><a href="/${page.path}">${escape(page.heading.replace(/^(Buhârî|Sahih al-Bukhari): /, '').replace(/ \(1\/\d+\)$/, ''))}</a></li>`).join('')}</ol>`,
});

const pair = (turkish, english) => {
  for (const pages of [turkish, english]) pages.forEach((page, index) => Object.assign(page, {before: pages[index - 1], after: pages[index + 1]}));
  if (turkish.length !== english.length) throw new Error('Türkçe ve İngilizce sayfalar eşleşmiyor');
  turkish.forEach((page, index) => {
    write(page, english[index]);
    write(english[index], page);
  });
};

export const writePages = () => {
  const [st, se, ct, ce] = [surahPages('tr'), surahPages('en'), chapterPages('tr'), chapterPages('en')];
  const all = [...st, ...se, ...ct, ...ce].map(page => page.path);
  if (new Set(all).size !== all.length) throw new Error(`Aynı adrese iki sayfa: ${all.filter((path, index) => all.indexOf(path) !== index)}`);
  pair(st, se);
  pair(ct, ce);
  const lists = [
    [listPage('tr', 'sure', 'Sureler', "Kur'an sureleri: Arapça, okunuş ve meal", "Kur'an-ı Kerim'in 114 suresi; Arapça metni, Türkçe okunuşu ve mealiyle.", st), listPage('en', 'en/surah', 'Surahs', 'Surahs of the Quran: Arabic, transliteration and English', 'All 114 surahs of the Quran in Arabic, with transliteration and English translation.', se)],
    [listPage('tr', 'hadis/buhari', 'Buhârî bölümleri', 'Sahîh-i Buhârî bölümleri ve hadisleri', "Sahîh-i Buhârî'nin 97 bölümü; hadislerin Arapçası ve Türkçesiyle.", ct), listPage('en', 'en/hadith/bukhari', 'Chapters of Bukhari', 'Sahih al-Bukhari: chapters and hadiths', 'The 97 books of Sahih al-Bukhari, with every hadith in Arabic and English.', ce)],
  ];
  for (const [a, b] of lists) {
    write(a, b);
    write(b, a);
  }
  const entry = ({path, alternates}) => `<url><loc>${SITE}/${path}</loc>${Object.entries(alternates).map(([lang, other]) => `<xhtml:link rel="alternate" hreflang="${lang}" href="${SITE}/${other}"/>`).join('')}</url>`;
  writeFileSync('dist/sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n<url><loc>${SITE}/</loc></url>\n${addresses.map(entry).join('\n')}\n</urlset>\n`);
  writeFileSync('dist/robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n`);
  return addresses.length;
};
