/** Draws onizleme.png, the picture shown when the site's address is shared. Run once: node kaynak/onizleme.mjs */
import {writeFileSync} from 'node:fs';
import {createCanvas, GlobalFonts} from '@napi-rs/canvas';

GlobalFonts.registerFromPath('fonts/amiri-quran.woff2', 'Amiri Quran');
GlobalFonts.registerFromPath('fonts/aleo-latin-700.woff2', 'Aleo');
GlobalFonts.registerFromPath('fonts/aleo-latin-ext-700.woff2', 'AleoExt');
const canvas = createCanvas(1200, 630);
const c = canvas.getContext('2d');
c.fillStyle = '#fdf5e0';
c.fillRect(0, 0, 1200, 630);
c.strokeStyle = '#1d4a30';
c.lineWidth = 18;
c.strokeRect(9, 9, 1182, 612);
c.textAlign = 'center';
c.textBaseline = 'middle';
c.fillStyle = '#a8202a';
c.direction = 'rtl';
c.font = '72px "Amiri Quran"';
c.fillText('بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ', 600, 185);
c.direction = 'ltr';
c.fillStyle = '#14532d';
c.font = '700 76px Aleo, AleoExt';
c.fillText('Share Quran Hadith', 600, 365);
c.fillStyle = '#5f5a4d';
c.font = '700 32px Aleo, AleoExt';
c.fillText('Ayet ve hadislerden paylaşılabilir görseller', 600, 455);
c.fillText('Turn verses and hadiths into shareable cards', 600, 505);
writeFileSync('onizleme.png', canvas.toBuffer('image/png'));
