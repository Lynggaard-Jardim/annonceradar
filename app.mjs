#!/usr/bin/env node
// Programmet "Annonceradar": en lokal server bag app.html. Kun denne computer kan nå den
// (127.0.0.1). `node app.mjs` starter den (eller genbruger en, der kører), åbner vinduet og
// lukker selv efter et kvarter uden brug. Claude-udvidelsen (mcp.mjs) starter den samme server i sin
// egen proces med startApp(), så programmet også virker uden Node på maskinen.
import { execFile } from 'node:child_process';
import { realpathSync } from 'node:fs';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  DATA, addCompany, assign, cleanCompany, cleanDomain, listCompetitors, lookup, openExternal, readCompanies, remove, savedLookup, startReport,
} from './lookup.mjs';
import { markSvg, markSvgColored } from './maerke.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
// Skrifterne findes kun i firmaets eget repo (hjemmesidens filer); ellers bruges systemets skrift.
const FONT_DIR = path.join(HERE, '..', '..', 'website', 'src', 'website', 'assets', 'assets', 'fonts');
const FONTS = {
  'schibsted.woff2': path.join(FONT_DIR, 'schibsted-grotesk-latin.woff2'),
};
const HOST = '127.0.0.1';
// Porten kan flyttes, hvis 4747 er optaget af noget andet på maskinen.
const PORT = Number(process.env.ANNONCERADAR_PORT) || 4747;
const ORIGIN = `http://${HOST}:${PORT}`;
const IDLE_MS = 15 * 60_000;
// Rækkevidde for så mange aktive annoncer (tre ad gangen), så forbruget dækker de fleste; 1-2 minutter i alt.
const REACH_ADS = 60;
const TYPES = { '.html': 'text/html; charset=utf-8', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png' };

const BUSY = 'Der hentes annoncer lige nu. Vent, til det er færdigt, og prøv igen.';
const running = new Map(); // domæne → "opslag" | "rapport"
const errors = new Map();
let lastRequest = Date.now();

const send = (res, code, data) => {
  res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' });
  res.end(JSON.stringify(data));
};

// Én ting ad gangen pr. konkurrent; resten kører i baggrunden, og listen viser hvad der kører.
function job(domain, kind, fn) {
  if (running.has(domain)) return false;
  running.set(domain, kind);
  errors.delete(domain);
  fn().catch(e => errors.set(domain, e.message)).finally(() => running.delete(domain));
  return true;
}

async function readJson(req) {
  let s = '';
  for await (const chunk of req) {
    s += chunk;
    if (s.length > 10_000) throw new Error('For stor forespørgsel');
  }
  return JSON.parse(s || '{}');
}

const server = http.createServer(async (req, res) => {
  lastRequest = Date.now();
  // Kun under eget navn (mod DNS rebinding), og POST kun som JSON, så en fremmed hjemmeside ikke
  // kan sende forespørgsler hertil uden browserens CORS-tjek.
  if (![`${HOST}:${PORT}`, `localhost:${PORT}`].includes(req.headers.host)) return send(res, 403, { error: 'Forkert vært' });
  const url = new URL(req.url, ORIGIN);
  try {
    if (req.method === 'GET' && url.pathname === '/') {
      const html = (await fs.readFile(path.join(HERE, 'app.html'), 'utf8')).replace('<!--MAERKE-->', await markSvg());
      res.writeHead(200, { 'content-type': TYPES['.html'], 'cache-control': 'no-store' });
      return res.end(html);
    }
    if (req.method === 'GET' && url.pathname === '/favicon.svg') {
      const svg = await markSvgColored();
      res.writeHead(200, { 'content-type': 'image/svg+xml' });
      return res.end(svg);
    }
    if (req.method === 'GET' && url.pathname.startsWith('/fonts/') && FONTS[url.pathname.slice(7)]) {
      const font = await fs.readFile(FONTS[url.pathname.slice(7)]);
      res.writeHead(200, { 'content-type': 'font/woff2', 'cache-control': 'max-age=86400' });
      return res.end(font);
    }
    if (req.method === 'GET' && url.pathname === '/api/konkurrenter') {
      return send(res, 200, {
        competitors: await listCompetitors(), companies: await readCompanies(),
        running: Object.fromEntries(running), errors: Object.fromEntries(errors),
      });
    }
    if (req.method === 'GET' && url.pathname.startsWith('/filer/')) {
      const file = path.resolve(DATA, decodeURIComponent(url.pathname.slice('/filer/'.length)));
      const type = TYPES[path.extname(file)];
      if (!file.startsWith(DATA + path.sep) || !type) return send(res, 404, { error: 'Ikke fundet' });
      const data = await fs.readFile(file);
      res.writeHead(200, { 'content-type': type });
      return res.end(data);
    }
    if (req.method === 'POST') {
      if (!String(req.headers['content-type']).startsWith('application/json')) return send(res, 415, { error: 'Kun JSON' });
      const body = await readJson(req);
      if (url.pathname === '/api/virksomhed') {
        const name = cleanCompany(body.navn);
        if (!name) return send(res, 400, { error: 'Skriv et navn på 2-60 tegn.' });
        await addCompany(name);
        return send(res, 200, { navn: name });
      }
      if (url.pathname === '/api/opdater-alle') {
        // Kun den valgte virksomheds sider, når en er valgt.
        const company = (await readCompanies())[cleanCompany(body.virksomhed)];
        const mine = company && new Set([...company.egne, ...company.konkurrenter]);
        const all = (await listCompetitors()).filter(c => !mine || mine.has(c.domain));
        (async () => {
          for (const c of all) {
            if (running.has(c.domain)) continue;
            running.set(c.domain, 'opslag');
            await lookup(c.domain, REACH_ADS, c.lookup?.facebook_page ?? undefined)
              .catch(e => errors.set(c.domain, e.message)).finally(() => running.delete(c.domain));
          }
        })();
        return send(res, 202, { count: all.length });
      }
      if (url.pathname === '/api/slet-virksomhed') {
        const name = cleanCompany(body.navn);
        const v = name && (await readCompanies())[name];
        if (!v) return send(res, 404, { error: 'Virksomheden findes ikke.' });
        if ([...v.egne, ...v.konkurrenter].some(d => running.has(d))) return send(res, 409, { error: BUSY });
        return send(res, 200, { slettet: await remove(name) });
      }
      const domain = cleanDomain(body.domain ?? '');
      if (!domain) return send(res, 400, { error: `"${body.domain ?? ''}" er ikke et domæne. Skriv fx eksempel.dk.` });
      if (url.pathname === '/api/slet') {
        if (running.has(domain)) return send(res, 409, { error: BUSY });
        errors.delete(domain);
        return send(res, 200, { domain, slettet: await remove(cleanCompany(body.virksomhed), domain) });
      }
      const given = typeof body.facebook_page === 'string' && body.facebook_page.trim().length >= 3 ? body.facebook_page.trim().slice(0, 100) : undefined;
      if (url.pathname === '/api/opslag') {
        const company = cleanCompany(body.virksomhed);
        if (company) await assign(company, domain, body.egen === true);
        const page = given ?? (await savedLookup(domain))?.facebook_page ?? undefined;
        return send(res, job(domain, 'opslag', () => lookup(domain, REACH_ADS, page)) ? 202 : 409, { domain });
      }
      if (url.pathname === '/api/rapport') {
        const page = given ?? (await savedLookup(domain))?.facebook_page ?? undefined;
        return send(res, job(domain, 'rapport', async () => (await startReport(domain, page)).done) ? 202 : 409, { domain });
      }
    }
    send(res, 404, { error: 'Ikke fundet' });
  } catch (e) {
    send(res, e.code === 'ENOENT' ? 404 : 500, { error: e.message });
  }
});

function openWindow() {
  // På Mac ligner Chrome uden adresselinje et program; ellers åbnes standardbrowseren.
  if (process.platform !== 'darwin') return openExternal(`${ORIGIN}/`);
  execFile('open', ['-na', 'Google Chrome', '--args', `--app=${ORIGIN}/`, '--window-size=1440,920'], err => {
    if (err) openExternal(`${ORIGIN}/`);
  });
}

// standalone: processen er kun programmet, så den lukker efter et kvarter uden brug og, hvis en anden
// allerede kører på porten, straks efter at vinduet er åbnet. Fra udvidelsen lever den med Claude.
export function startApp({ open = false, standalone = false } = {}) {
  return new Promise((resolve, reject) => {
    server.once('error', err => {
      if (err.code !== 'EADDRINUSE') return reject(err);
      console.log(`Annonceradar kører allerede på ${ORIGIN}/`);
      if (open) openWindow();
      if (standalone) setTimeout(() => process.exit(0), 500);
      resolve(`${ORIGIN}/`);
    });
    server.listen(PORT, HOST, () => {
      console.log(`Annonceradar kører på ${ORIGIN}/ (data i ${DATA})`);
      if (open) openWindow();
      if (standalone) setInterval(() => { if (!running.size && Date.now() - lastRequest > IDLE_MS) process.exit(0); }, 60_000);
      resolve(`${ORIGIN}/`);
    });
  });
}

// realpath: startet gennem npx er argv[1] et link i node_modules/.bin, ikke filen selv.
if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  startApp({ open: !process.argv.includes('--no-open'), standalone: true }).catch(e => { console.error(e.message); process.exit(1); });
}
