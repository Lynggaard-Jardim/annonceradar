// Lynggaard Jardims mærke som SVG. I firmaets eget repo læses det fra hjemmesidens ene kilde
// (mark-paths.ts); i det offentlige repo fra assets/maerke.svg, som eksporten skriver derfra.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SOURCE = path.join(HERE, '..', '..', 'website', 'src', 'website', 'frontend', 'ui', 'mark-paths.ts');
export const ASSET = path.join(HERE, 'assets', 'maerke.svg');

export async function markSvg() {
  const src = await fs.readFile(SOURCE, 'utf8').catch(() => '');
  const get = key => src.match(new RegExp(`${key}: '([^']+)'`))?.[1];
  if (!get('dark') || !get('accent')) return fs.readFile(ASSET, 'utf8').catch(() => '');
  return `<svg class="maerke" viewBox="${get('viewBox')}" aria-hidden="true" focusable="false"><path fill="currentColor" d="${get('dark')}"/><path class="maerke__kobber" d="${get('accent')}"/></svg>`;
}

// Med faste farver, til ikon og favicon, hvor der ikke er noget stilark.
export const markSvgColored = async () => (await markSvg())
  .replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ').replace('currentColor', '#1B3229').replace('class="maerke__kobber"', 'fill="#B4552C"');
