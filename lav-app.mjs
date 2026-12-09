// Kun macOS: laver Annonceradar.app i Programmer med mærket som ikon, så programmet kan ligge i Dock.
// Det starter app.mjs fra denne mappe (eller genbruger en, der kører) og åbner vinduet. Kræver Node på
// maskinen. Kør igen, hvis mappen flyttes.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchBrowser } from './funnels.mjs';
import { markSvgColored } from './maerke.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
// Den fælles Programmer-mappe, så det står i Finder, Launchpad og kan trækkes i Dock; ellers brugerens egen.
const APPS = await fs.access('/Applications', fs.constants.W_OK).then(() => '/Applications', () => path.join(os.homedir(), 'Applications'));
const APP = path.join(APPS, 'Annonceradar.app');

// Ikonet: mærket på en mint flade med macOS' runde hjørner.
async function makeIcon(dir) {
  const svg = (await markSvgColored()).replace('<svg ', '<svg width="520" height="520" ');
  const html = `<body style="margin:0;background:transparent"><div style="width:1024px;height:1024px;display:grid;place-items:center">
    <div style="width:824px;height:824px;border-radius:185px;background:#F2F7F4;display:grid;place-items:center;box-shadow:0 0 0 2px #dfe7e2 inset">
    ${svg}
    </div></div></body>`;
  const browser = await launchBrowser();
  const page = await browser.newPage({ viewport: { width: 1024, height: 1024 } });
  await page.setContent(html);
  const png = path.join(dir, 'icon-1024.png');
  await page.screenshot({ path: png, omitBackground: true });
  await browser.close();
  const set = path.join(dir, 'icon.iconset');
  await fs.mkdir(set, { recursive: true });
  for (const s of [16, 32, 128, 256, 512]) {
    execFileSync('sips', ['-z', String(s), String(s), png, '--out', path.join(set, `icon_${s}x${s}.png`)], { stdio: 'ignore' });
    execFileSync('sips', ['-z', String(s * 2), String(s * 2), png, '--out', path.join(set, `icon_${s}x${s}@2x.png`)], { stdio: 'ignore' });
  }
  execFileSync('iconutil', ['-c', 'icns', set, '-o', path.join(APP, 'Contents', 'Resources', 'icon.icns')]);
}

if (process.platform !== 'darwin') {
  console.error('lav-app virker kun på macOS. På Windows og Linux: brug `npm start`.');
  process.exit(1);
}
await fs.rm(APP, { recursive: true, force: true });
await fs.mkdir(path.join(APP, 'Contents', 'MacOS'), { recursive: true });
await fs.mkdir(path.join(APP, 'Contents', 'Resources'), { recursive: true });
await fs.writeFile(path.join(APP, 'Contents', 'Info.plist'), `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>CFBundleName</key><string>Annonceradar</string>
  <key>CFBundleDisplayName</key><string>Annonceradar</string>
  <key>CFBundleIdentifier</key><string>dk.lynggaardjardim.annonceradar</string>
  <key>CFBundleVersion</key><string>1.0</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleExecutable</key><string>Annonceradar</string>
  <key>CFBundleIconFile</key><string>icon</string>
  <key>LSUIElement</key><true/>
</dict></plist>
`);
// Startprogrammet starter serveren i baggrunden og slutter selv. Kører serveren allerede, åbner den nye
// bare vinduet og lukker igen (app.mjs, EADDRINUSE). Finder giver en kort PATH, derfor Homebrews mapper.
const launcher = path.join(APP, 'Contents', 'MacOS', 'Annonceradar');
// Stierne i enkelte citationstegn, så shell'en aldrig læser noget i dem. Mappen med den node, der kører nu,
// står først i PATH (nvm og lignende kender Finder ikke). Den er en sti med versionsnummer, som forsvinder
// ved en opgradering, så de faste mapper står bagefter.
const sh = s => `'${s.replaceAll("'", `'\\''`)}'`;
await fs.writeFile(launcher, `#!/bin/sh
export PATH=${sh(path.dirname(process.execPath))}:/opt/homebrew/bin:/usr/local/bin:"$PATH"
cd ${sh(HERE)} || exit 1
nohup node app.mjs >> "$HOME/Library/Logs/Annonceradar.log" 2>&1 &
`);
await fs.chmod(launcher, 0o755);

const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'annonceradar-ikon-'));
try {
  await makeIcon(tmp);
} finally {
  await fs.rm(tmp, { recursive: true, force: true });
}
execFileSync('touch', [APP]); // så Finder viser det nye ikon
// En ældre kopi i brugerens egen Programmer-mappe ville stå dobbelt i Spotlight.
if (APPS === '/Applications') await fs.rm(path.join(os.homedir(), 'Applications', 'Annonceradar.app'), { recursive: true, force: true });
console.log(`Lavet: ${APP}\nÅbn det fra Programmer, Launchpad eller Spotlight, og træk det ned i Dock, hvis du vil have det der.`);
