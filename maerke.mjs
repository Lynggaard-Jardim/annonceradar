// Lynggaard Jardims mærke som SVG, læst fra assets/maerke.svg.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ASSET = path.join(path.dirname(fileURLToPath(import.meta.url)), 'assets', 'maerke.svg');

export const markSvg = () => fs.readFile(ASSET, 'utf8').catch(() => '');

// Med faste farver, til ikon og favicon, hvor der ikke er noget stilark.
export const markSvgColored = async () => (await markSvg())
  .replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ').replace('currentColor', '#1B3229').replace('class="maerke__kobber"', 'fill="#B4552C"');
