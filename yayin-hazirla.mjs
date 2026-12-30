/** Copies only what the browser needs into dist/, so the command line tool and the data scripts are not part of the site. */
import {cpSync, mkdirSync, rmSync, writeFileSync} from 'node:fs';

rmSync('dist', {recursive: true, force: true});
mkdirSync('dist');
for (const name of ['index.html', 'style.css', 'app.js', 'okuma.js', 'cekirdek.js', 'metinler.js', 'data.js', 'hadis', 'dil', 'fonts']) {
  cpSync(name, `dist/${name}`, {recursive: true});
}
// These are asked for with ?v=<number>, which changes whenever they do, so browsers may keep them for good.
writeFileSync('dist/_headers', ['/data.js', '/hadis/*', '/dil/*', '/fonts/*'].map(path => `${path}\n  Cache-Control: public, max-age=31536000, immutable\n`).join('\n'));
console.log('dist/ hazır');
