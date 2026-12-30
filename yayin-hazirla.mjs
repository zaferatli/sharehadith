/** Copies only what the browser needs into dist/, so the command line tool and the data scripts are not part of the site. */
import {cpSync, mkdirSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {writePages} from './sayfalar.mjs';

rmSync('dist', {recursive: true, force: true});
mkdirSync('dist');
for (const name of ['index.html', 'style.css', 'app.js', 'okuma.js', 'cekirdek.js', 'metinler.js', 'data.js', 'hadis', 'dil', 'fonts', 'sayfa.css', 'favicon.svg', 'onizleme.png']) {
  cpSync(name, `dist/${name}`, {recursive: true});
}
// These are asked for with ?v=<number>, which changes whenever they do, so browsers may keep them for good.
writeFileSync('dist/_headers', ['/data.js', '/hadis/*', '/dil/*', '/fonts/*'].map(path => `${path}\n  Cache-Control: public, max-age=31536000, immutable\n`).join('\n'));
// Previews need full addresses, which only the published copy knows.
const {url} = JSON.parse(readFileSync('site.json', 'utf8'));
writeFileSync('dist/index.html', readFileSync('index.html', 'utf8').replaceAll('content="/onizleme.png"', `content="${url}/onizleme.png"`).replace('property="og:url" content="/"', `property="og:url" content="${url}/"`));
console.log(`dist/ hazır, ${writePages()} metin sayfası (${url})`);
