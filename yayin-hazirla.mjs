/** Copies only what the browser needs into dist/, so the command line tool and the data scripts are not part of the site. */
import {cpSync, mkdirSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {writePieces} from './parcalar.mjs';
import {writePages} from './sayfalar.mjs';

rmSync('dist', {recursive: true, force: true});
mkdirSync('dist');
for (const name of ['index.html', 'style.css', 'app.js', 'okuma.js', 'qr.js', 'cekirdek.js', 'metinler.js', 'data.js', 'hadis', 'dil', 'fonts', 'sayfa.css', 'favicon.svg', 'onizleme.png', 'manifest.webmanifest', 'simge-180.png', 'simge-192.png', 'simge-512.png']) {
  cpSync(name, `dist/${name}`, {recursive: true});
}
// These are asked for with ?v=<number>, which changes whenever they do, so browsers may keep them for good.
writeFileSync('dist/_headers', ['/data.js', '/hadis/*', '/dil/*', '/parca/*', '/fonts/*'].map(path => `${path}\n  Cache-Control: public, max-age=31536000, immutable\n`).join('\n'));
// Previews need full addresses, which only the published copy knows.
const version = readFileSync('app.js', 'utf8').match(/const VERSION = (\d+);/)[1];
if (!readFileSync('index.html', 'utf8').includes(`app.js?v=${version}`)) throw new Error('app.js ve index.html sürümleri farklı');
writeFileSync('dist/sw.js', readFileSync('sw.js', 'utf8').replace('__VERSION__', version));
const {url} = JSON.parse(readFileSync('site.json', 'utf8'));
// The fonts are needed for the very first drawing; asking for them early saves a round trip.
const fonts = ['amiri-quran', 'aleo-latin-700', 'aleo-latin-ext-700', 'aleo-latin-400', 'aleo-latin-ext-400'].map(name => `<link rel="preload" href="/fonts/${name}.woff2" as="font" type="font/woff2" crossorigin>`).join('\n');
const firstPieces = writePieces();
writeFileSync('dist/index.html', readFileSync('index.html', 'utf8').replaceAll('content="/onizleme.png"', `content="${url}/onizleme.png"`).replace('property="og:url" content="/"', `property="og:url" content="${url}/"`)
  .replace('<link rel="stylesheet"', `${fonts}\n<link rel="manifest" href="/manifest.webmanifest">\n<link rel="stylesheet"`)
  .replace('<script src="cekirdek.js', () => `<script>${firstPieces}</script>\n<script src="cekirdek.js`));
console.log(`dist/ hazır, ${writePages()} metin sayfası (${url})`);
