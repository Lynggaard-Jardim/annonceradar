// Konkurrenternes Meta-annoncer vendt om: grupperet pr. landingsside i stedet for pr. annonce.
// Læser den offentlige Meta Ad Library-side (annoncedata ligger som JSON i siden og i de
// svar, der kommer, når man scroller), tager et mobil-skærmbillede af hver landingsside og
// skriver en HTML-rapport i rapporter/<dato_tid>/. Ingen API-nøgle, ingen Apify.
import { chromium, devices } from 'playwright';
import { realpathSync } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const NO_LINK = '(intet link)';

// Fjerner sporing, så 50 annoncer til den samme side ender i den samme gruppe.
export function normalize(raw) {
  if (!raw) return null;
  let u;
  try { u = new URL(String(raw).trim()); } catch { return null; }
  if (!/^https?:$/.test(u.protocol)) return null;
  u.protocol = 'https:';
  u.hostname = u.hostname.toLowerCase().replace(/^www\./, '');
  u.hash = '';
  for (const [k, v] of [...u.searchParams]) {
    if (/(^|_)utm_|^(fbclid|gclid|ref)$|^(_hs|mc_)/i.test(k) || /\{\{.*\}\}/.test(v)) u.searchParams.delete(k);
  }
  u.pathname = u.pathname.replace(/\/+$/, '') || '/';
  return u.toString();
}

// Karrusel- og DCO-kort peger på de rigtige sider. Katalogannoncer (DPA) har ét kort pr.
// produkt, så der er hovedlinket den fælles side.
// Links til Metas egne steder (fb.me, Messenger, WhatsApp ...) er ikke en landingsside: de
// tæller med under "bliver på Meta".
const ON_META = /^https:\/\/([a-z0-9-]+\.)*(facebook\.com|fb\.me|fb\.com|m\.me|messenger\.com|instagram\.com|wa\.me|whatsapp\.com)\//;
export function landingsOf(snap) {
  const offsite = u => u && !ON_META.test(u);
  const cards = snap.display_format === 'DPA' ? [] : (snap.cards ?? []).map(c => normalize(c.link_url)).filter(offsite);
  const urls = cards.length ? cards : [normalize(snap.link_url)].filter(offsite);
  return urls.length ? [...new Set(urls)] : [NO_LINK];
}

// Google Ads Transparency Center: samme idé, men Google gemmer annoncerne som billeder uden
// link, så landingssiden kan ikke ses. Annoncerne samles under domænet i stedet.
export const isGoogle = u => /^https:\/\/adstransparency\.google\.com\//.test(u);
const GOOGLE_FORMAT = { 1: 'tekst', 2: 'billede', 3: 'video' };

export function googleAd(c, key, region, now = Date.now() / 1000) {
  const first = Number(c['6']?.['1']) || null, last = Number(c['7']?.['1']) || null;
  return {
    id: c['2'],
    source: 'google',
    advertiser: c['12'] ?? '',
    // "Sidst vist" opdateres dagligt; en uge uden visninger regnes som stoppet.
    active: !!last && now - last < 7 * 86400,
    start: first,
    days: first ? Math.max(1, Math.round(((last ?? now) - first) / 86400)) : null,
    copies: 1,
    platforms: ['google'],
    format: GOOGLE_FORMAT[c['4']] ?? '',
    cta: '', title: '', body: '',
    thumb: (c['3']?.['3']?.['2'] ?? '').match(/src="([^"]+)"/)?.[1] ?? '',
    url: `https://adstransparency.google.com/advertiser/${c['1']}/creative/${c['2']}?region=${region}`,
    landings: [`google:${key}`],
  };
}

export function collectAds(obj, into) {
  if (!obj || typeof obj !== 'object') return;
  if (obj.ad_archive_id && obj.snapshot) { into.set(obj.ad_archive_id, obj); return; }
  for (const v of Object.values(obj)) collectAds(v, into);
}

function parseInto(text, into) {
  try { collectAds(JSON.parse(text), into); return; } catch {}
  for (const line of text.split('\n')) { try { collectAds(JSON.parse(line), into); } catch {} }
}

export function slim(a, now = Date.now() / 1000) {
  const s = a.snapshot, c0 = s.cards?.[0] ?? {};
  const end = a.is_active ? now : (a.end_date ?? now);
  return {
    id: a.ad_archive_id,
    advertiser: s.page_name ?? a.page_name ?? '',
    active: !!a.is_active,
    start: a.start_date ?? null,
    days: a.start_date ? Math.max(1, Math.round((end - a.start_date) / 86400)) : null,
    copies: a.collation_count ?? 1,
    platforms: a.publisher_platform ?? [],
    format: s.display_format ?? '',
    cta: s.cta_text || c0.cta_text || '',
    title: (s.title || c0.title || '').trim(),
    body: (s.body?.text || c0.body || '').trim(),
    thumb: s.images?.[0]?.resized_image_url || s.videos?.[0]?.video_preview_image_url
      || c0.resized_image_url || c0.video_preview_image_url || '',
    landings: landingsOf(s),
  };
}

export function groupByLanding(ads) {
  const groups = new Map();
  for (const ad of ads) for (const url of ad.landings) {
    const key = `${ad.advertiser}\u0000${url}`;
    const g = groups.get(key) ?? { advertiser: ad.advertiser, url, ads: [], count: 0, active: 0, since: null };
    g.ads.push(ad);
    g.count += ad.copies;
    if (ad.active) g.active += ad.copies;
    if (ad.start && (!g.since || ad.start < g.since)) g.since = ad.start;
    if (ad.reach != null) g.reach = (g.reach ?? 0) + ad.reach;
    if (ad.reach != null && ad.reachBefore != null) g.grew = (g.grew ?? 0) + ad.reach - ad.reachBefore;
    if (ad.shown) { g.shownLow = (g.shownLow ?? 0) + ad.shown.low; g.shownHigh = (g.shownHigh ?? 0) + ad.shown.high; }
    if (ad.isNew) g.fresh = (g.fresh ?? 0) + 1;
    groups.set(key, g);
  }
  // Annoncer der har kørt længe, er dem der sandsynligvis virker: de står øverst.
  for (const g of groups.values()) g.ads.sort((a, b) => (b.days ?? 0) - (a.days ?? 0));
  return [...groups.values()].sort((a, b) => b.count - a.count);
}

// Sammenligner med sidste kørsel. "Ny" kræver både, at annoncen ikke blev set sidst, og at den
// startede efter den: Ad Library viser annoncerne i skiftende rækkefølge, så med --max kan en
// gammel annonce mangle i én kørsel. Startdatoen er en dato, deraf den ekstra dag.
export function compare(ads, prevAds, prevMade) {
  const since = Date.parse(prevMade) / 1000 - 86400;
  const prev = new Map(prevAds.map(a => [a.id, a]));
  let fresh = 0, stopped = 0;
  for (const ad of ads) {
    const p = prev.get(ad.id);
    if (!p) {
      if (ad.start > since) { ad.isNew = true; fresh++; }
      continue;
    }
    if (p.active && !ad.active) { ad.stoppedSince = true; stopped++; }
    if (p.reach != null) ad.reachBefore = p.reach;
    if (p.shown) ad.shownBefore = p.shown;
  }
  const seen = new Set([...prevAds, ...ads.filter(a => !a.isNew)].flatMap(a => a.landings));
  const newPages = [...new Set(ads.filter(a => a.isNew).flatMap(a => a.landings))]
    .filter(u => u !== NO_LINK && !u.startsWith('google:') && !seen.has(u));
  return { fresh, stopped, newPages };
}

async function previousRun(dir) {
  const runs = (await fs.readdir(dir).catch(() => [])).sort().reverse();
  for (const r of runs) {
    try {
      const d = JSON.parse(await fs.readFile(path.join(dir, r, 'ads.json'), 'utf8'));
      return { made: d.made, ads: [...new Map(d.groups.flatMap(g => g.ads).map(a => [a.id, a])).values()] };
    } catch { /* en mappe uden ads.json er en afbrudt kørsel: tag den før */ }
  }
  return null;
}

// Chrome eller Edge på maskinen, hvis en af dem findes (så ingen browser skal hentes eller pakkes med),
// ellers Playwrights egen Chromium. chromiumSandbox: Playwright slår ellers browserens sandkasse fra, og
// rapporten åbner landingssider, som fremmede har valgt.
export async function launchBrowser() {
  for (const channel of ['chrome', 'msedge']) {
    try { return await chromium.launch({ channel, chromiumSandbox: true }); } catch { /* prøv den næste */ }
  }
  try { return await chromium.launch({ chromiumSandbox: true }); } catch {
    throw new Error('Fandt hverken Google Chrome, Microsoft Edge eller Playwrights Chromium. Installér Google Chrome, og prøv igen.');
  }
}

// total er Metas eget tal for, hvor mange annoncer linket har; ads er dem, vi nåede at hente.
export async function scrapeLibrary(ctx, url, max) {
  const page = await ctx.newPage();
  const found = new Map();
  page.on('response', r => {
    if (r.url().includes('/api/graphql')) r.text().then(t => parseInto(t, found), () => {});
  });
  let html = '';
  // Meta svarer en gang imellem med en tom liste; ét nyt forsøg plejer at give den.
  for (let attempt = 0; attempt < 2 && found.size === 0; attempt++) {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60_000 });
    await page.waitForTimeout(3000);
    html = await page.content();
    if (html.includes('"xfb_ad_library_is_captcha_required":true') || /\/login|checkpoint/.test(new URL(page.url()).pathname)) {
      throw new Error('Meta beder om login eller captcha. Værktøjet omgår det ikke: åbn linket i en browser i stedet.');
    }
    for (const m of html.matchAll(/<script type="application\/json"[^>]*>([\s\S]*?)<\/script>/g)) parseInto(m[1], found);
    if (/"search_results_connection":\{"count":0\b/.test(html)) break;
  }
  for (let still = 0; found.size < max && still < 4;) {
    const before = found.size;
    await page.mouse.wheel(0, 8000);
    await page.waitForTimeout(1800);
    still = found.size === before ? still + 1 : 0;
  }
  await page.close();
  const count = html.match(/"search_results_connection":\{"count":(\d+)/)?.[1];
  // Ingen annoncer og ikke Metas eget nul: siden er ikke læst (Meta har ændret den, eller listen kom aldrig).
  // Det må ikke ligne "ingen annoncer".
  if (!found.size && count !== '0') throw new Error('Meta svarede ikke med en annonceliste. Prøv igen om lidt.');
  return { ads: [...found.values()].slice(0, max), total: Math.max(Number(count ?? 0), found.size) };
}

// Finder de Facebook-sider, der annoncerer for et domæne: søg på domænet, og tag annoncøren på de
// annoncer, der linker dertil. Det rammer den rigtige side og ikke bare en med samme navn.
export async function findMetaPages(ctx, domain, pageName) {
  const url = `https://www.facebook.com/ads/library/?active_status=all&ad_type=all&country=DK&q=${encodeURIComponent(domain)}&search_type=keyword_unordered&media_type=all`;
  const { ads } = await scrapeLibrary(ctx, url, 60);
  const host = h => h === domain || h.endsWith('.' + domain);
  const ours = u => { try { return host(new URL(u).hostname); } catch { return false; } };
  const pages = new Map();
  const tally = (s, byName) => {
    const p = pages.get(s.page_id) ?? { id: s.page_id, name: s.page_name, hits: 0, ...(byName ? { byName: true } : {}) };
    p.hits++;
    pages.set(s.page_id, p);
  };
  for (const a of ads) {
    const s = a.snapshot;
    if (landingsOf(s).some(ours) || host((s.caption || '').toLowerCase().replace(/^https?:\/\//, '').split('/')[0])) tally(s, false);
  }
  // Annoncører med kun leadformularer linker ikke til domænet. Så kan brugeren give sidens navn
  // ("Eksempel ApS"), og kun sider med hele det navn i deres eget navn tæller. Et gæt ud fra domænets
  // første led ramte navnebrødre i andre lande, så det gøres aldrig automatisk; siden mærkes byName.
  if (pageName) {
    const want = pageName.trim().toLowerCase();
    const byName = await scrapeLibrary(ctx, url.replace(`q=${encodeURIComponent(domain)}`, `q=${encodeURIComponent(pageName.trim())}`), 60);
    for (const a of byName.ads) if ((a.snapshot.page_name || '').toLowerCase().includes(want)) tally(a.snapshot, true);
  }
  return [...pages.values()].sort((a, b) => b.hits - a.hits);
}

// Efter mange opslag sender Google browseren til en side om "usædvanlig trafik" i stedet for annoncerne.
// Det omgår vi ikke: opslaget meldes som afvist (blocked), og Google får ro i en pause.
const GOOGLE_PAUSE = 15 * 60_000;
let googlePausedUntil = 0;

export async function scrapeGoogle(ctx, url, max, all = true) {
  if (Date.now() < googlePausedUntil) return { ads: [], total: 0, blocked: true };
  const page = await ctx.newPage();
  const found = new Map();
  let failed = false;
  page.on('response', r => {
    if (r.url().includes('SearchService/SearchCreatives')) {
      if (!r.ok()) failed = true;
      r.json().then(j => { for (const c of Array.isArray(j?.['1']) ? j['1'] : []) if (c?.['2']) found.set(c['2'], c); }).catch(() => {});
    }
  });
  await page.goto(url, { waitUntil: 'networkidle', timeout: 60_000 }).catch(() => { failed = true; });
  // Afvist er ikke det samme som nul annoncer: siden er en anden end den, vi bad om.
  const at = page.url();
  if (!isGoogle(at)) {
    await page.close();
    // Ingen side overhovedet er forbindelsen, ikke Google: det er en fejl, ikke en afvisning med pause.
    if (!/^https?:/.test(at)) throw new Error('Google svarede ikke. Tjek forbindelsen, og prøv igen.');
    googlePausedUntil = Date.now() + GOOGLE_PAUSE;
    return { ads: [], total: 0, blocked: true };
  }
  const shownTotal = (await page.locator('body').innerText().catch(() => '')).match(/~?([\d.]+) annonce/)?.[1];
  // Siden blev ikke færdig, eller Googles svar var en fejl, og der er intet at vise: det er ikke nul annoncer.
  if (failed && !found.size && !shownTotal) {
    await page.close();
    throw new Error('Google svarede ikke med en annonceliste. Prøv igen om lidt.');
  }
  // Et domæne viser først 40 annoncer; "Se alle" åbner listen, der indlæses ved scroll.
  if (all) {
    await page.getByText(/Se alle|See all/i).first().click({ timeout: 5000 }).then(() => page.waitForTimeout(2000), () => {});
    for (let still = 0; found.size < max && still < 4;) {
      const before = found.size;
      await page.mouse.wheel(0, 10_000);
      await page.waitForTimeout(1500);
      still = found.size === before ? still + 1 : 0;
    }
  }
  await page.close();
  const u = new URL(url);
  const region = u.searchParams.get('region') || 'DK';
  const domain = u.searchParams.get('domain');
  const ads = [...found.values()].slice(0, max).map(c => googleAd(c, domain || c['12'] || '?', region));
  return { ads, total: Math.max(Number(shownTotal?.replace(/\./g, '') ?? 0), ads.length) };
}

// Visninger står kun på annoncens egen side, i det svar siden selv henter.
export async function fetchGoogleShown(ctx, ads) {
  const page = await ctx.newPage();
  let i = 0;
  for (const ad of ads) {
    try {
      const details = page.waitForResponse(r => r.url().includes('LookupService/GetCreativeById'), { timeout: 20_000 });
      details.catch(() => {});
      await page.goto(ad.url, { waitUntil: 'domcontentloaded', timeout: 30_000 });
      const r = (await (await details).json())['1']?.['19'];
      if (r?.['3']) ad.shown = { low: Number(r['2'] ?? 0), high: Number(r['3']) };
    } catch { /* visninger er et plus: annoncen vises bare uden tal */ }
    if (++i % 10 === 0) console.log(`Visninger: ${i}/${ads.length}`);
  }
  await page.close();
}

async function shoot(ctx, url, file) {
  const page = await ctx.newPage();
  // Sidens egne scripts kører med: efter et minut lukkes den, så den ikke kan holde rapporten fast.
  const guard = setTimeout(() => page.close().catch(() => {}), 60_000);
  try {
    await page.goto(url, { waitUntil: 'load', timeout: 30_000 });
    await page.waitForTimeout(2000);
    // Det privatlivsvenlige valg på cookiebannere, så selve siden kan ses.
    // Matcher på tekst, ikke rolle: nogle bannere (fx Cookie Information) giver knappen role="alert".
    await page.locator('button, [role=button], a')
      .filter({ hasText: /afvis|kun nødvendige|tillad udvalgte|reject all|decline|only necessary|necessary only/i })
      .filter({ visible: true }).first().click({ timeout: 1500 }).then(() => page.waitForTimeout(600), () => {});
    // Scroll siden igennem én gang, så billeder der først indlæses ved scroll, kommer med.
    const info = await page.evaluate(async () => {
      const h = Math.min(document.documentElement.scrollHeight, 6000);
      for (let y = 0; y < h; y += 600) { scrollTo(0, y); await new Promise(r => setTimeout(r, 120)); }
      scrollTo(0, 0);
      return { title: document.title.trim(), h1: document.querySelector('h1')?.innerText.trim() ?? '', height: h };
    });
    await page.screenshot({ path: file, type: 'jpeg', quality: 70, fullPage: true,
      clip: { x: 0, y: 0, width: page.viewportSize().width, height: Math.min(Math.max(Number(info.height) || 800, 1), 6000) } });
    return { title: String(info.title).slice(0, 300), h1: String(info.h1).slice(0, 300), finalUrl: normalize(page.url()), ok: true };
  } catch (e) {
    return { error: String(e.message).split('\n')[0] };
  } finally {
    clearTimeout(guard);
    await page.close().catch(() => {});
  }
}

// Rækkevidden i EU står kun i annoncens detaljer. Vi åbner dem, som en person ville
// (klik på "Se annonceoplysninger"), og læser tallet i det svar, siden selv henter.
// workers > 1 åbner flere faner, så mange annoncer går hurtigere; hold det lavt af hensyn til Meta.
export async function fetchReach(ctx, ads, workers = 1) {
  const queue = [...ads];
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(workers, ads.length) }, () => reachWorker(ctx, queue, ads.length, () => ++i)));
}

async function reachWorker(ctx, queue, total, count) {
  const page = await ctx.newPage();
  for (let ad; (ad = queue.shift());) {
    try {
      await page.goto(`https://www.facebook.com/ads/library/?active_status=all&ad_type=all&country=DK&id=${ad.id}&media_type=all&search_type=keyword_unordered`,
        { waitUntil: 'domcontentloaded', timeout: 30_000 });
      const details = page.waitForResponse(r => r.url().includes('/api/graphql')
        && /AdDetailsQuery/.test(r.request().postData() || ''), { timeout: 20_000 });
      details.catch(() => {});
      await page.getByRole('dialog').getByText(/^Se (annonce|oversigts)oplysninger$/).first().click({ timeout: 15_000 });
      const m = (await (await details).text()).match(/"eu_total_reach":(\d+)/);
      if (m) ad.reach = Number(m[1]);
    } catch { /* rækkevidden er et plus: en annonce uden den vises bare uden tal */ }
    const n = count();
    if (n % 10 === 0) console.log(`Rækkevidde: ${n}/${total}`);
  }
  await page.close();
}

// Månedligt forbrug som Marketing Spend Intelligence (Obsidian) regner det: EU-rækkevidden pr. dag
// annoncen har kørt, gange 30, gange CPM (pris pr. 1.000). monthlyReach er alt før CPM.
export const monthlyReach = ad => (ad.reach != null && ad.days ? (ad.reach / ad.days) * 30 : null);

async function download(url, file) {
  try {
    if (!/^https:\/\//.test(url)) return false;
    const r = await fetch(url, { signal: AbortSignal.timeout(20_000) });
    if (!r.ok) return false;
    await fs.writeFile(file, Buffer.from(await r.arrayBuffer()));
    return true;
  } catch { return false; }
}

async function main() {
  const args = process.argv.slice(2);
  // Et ukendt flag (også --help) må ikke starte en kørsel mod Meta og Google.
  if (args.some(a => a.startsWith('--') && !/^--(max|reach)=\d+$/.test(a))) {
    console.error('Brug: npm run tjek -- [--max=300] [--reach=200] [links]. Uden links læses konkurrenter.txt.');
    process.exit(1);
  }
  const max = Number(args.find(a => a.startsWith('--max='))?.slice(6)) || 300;
  let urls = args.filter(a => !a.startsWith('--'));
  if (!urls.length) {
    urls = (await fs.readFile(path.join(HERE, 'konkurrenter.txt'), 'utf8').catch(() => ''))
      .split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('#'));
  }
  const bad = urls.filter(u => !/^https:\/\/(www\.)?facebook\.com\/ads\/library\//.test(u) && !isGoogle(u));
  if (!urls.length || bad.length) {
    console.error(bad.length ? `Hverken et Meta Ad Library- eller et Google Ads Transparency-link: ${bad.join(', ')}` : 'Ingen links: kopiér konkurrenter.eksempel.txt til konkurrenter.txt og skriv dem der, eller giv ét med.');
    process.exit(1);
  }

  const reachArg = args.find(a => a.startsWith('--reach='));
  const reachMax = reachArg ? Number(reachArg.slice(8)) || 0 : 200;
  await run({ urls, max, reachMax, dir: path.join(HERE, 'rapporter') });
}

// Hele rapporten: annoncer, billeder, rækkevidde, skærmbilleder og sammenligning med den seneste
// rapport i dir. Bruges af kommandolinjen og af Claude-udvidelsen (mcp.mjs). Giver stien til index.html.
export async function run({ urls, max = 300, reachMax = 200, dir }) {
  const prev = await previousRun(dir);
  const stamp = new Date().toLocaleString('sv-SE').slice(0, 16).replace(' ', '_').replace(':', '');
  const out = path.join(dir, stamp);
  await fs.mkdir(path.join(out, 'img'), { recursive: true });
  await fs.mkdir(path.join(out, 'shots'), { recursive: true });

  const browser = await launchBrowser();
  try {
    const desk = await browser.newContext({ locale: 'da-DK', viewport: { width: 1280, height: 900 } });
    const raw = new Map(), google = new Map();
    let googleBlocked = false;
    for (const u of urls) {
      console.log(`Henter annoncer: ${u}`);
      if (isGoogle(u)) {
        const g = await scrapeGoogle(desk, u, max);
        if (g.blocked) { googleBlocked = true; console.log('Google afviste opslaget. Rapporten laves uden Google-annoncer.'); }
        for (const ad of g.ads) google.set(ad.id, ad);
      } else for (const a of (await scrapeLibrary(desk, u, max)).ads) raw.set(a.ad_archive_id, a);
    }
    const ads = [...[...raw.values()].map(a => slim(a)), ...google.values()];
    console.log(`${ads.length} annoncer fundet. Henter annoncebilleder ...`);
    // Meta-billedlinks udløber efter nogle uger, så rapporten gemmer sin egen kopi.
    for (let i = 0; i < ads.length; i += 20) {
      await Promise.all(ads.slice(i, i + 20).map(async ad => {
        if (ad.thumb && /^[\w-]+$/.test(ad.id) && await download(ad.thumb, path.join(out, 'img', `${ad.id}.jpg`))) ad.thumb = `img/${ad.id}.jpg`;
      }));
    }

    // De længst kørende aktive annoncer først, så de samme får tal fra kørsel til kørsel.
    const activeOf = google => ads.filter(a => a.active && (a.source === 'google') === google)
      .sort((a, b) => (a.start ?? 0) - (b.start ?? 0)).slice(0, reachMax);
    const metaActive = activeOf(false), googleActive = activeOf(true);
    if (metaActive.length) {
      console.log(`Henter rækkevidde for ${metaActive.length} aktive Meta-annoncer (ca. ${Math.ceil(metaActive.length * 4 / 60)} min) ...`);
      await fetchReach(desk, metaActive);
    }
    if (googleActive.length) {
      console.log(`Henter visninger for ${googleActive.length} aktive Google-annoncer (ca. ${Math.ceil(googleActive.length * 3 / 60)} min) ...`);
      await fetchGoogleShown(desk, googleActive);
    }

    const phone = await browser.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 2, locale: 'da-DK' });
    const shots = new Map();
    for (const url of new Set(ads.flatMap(a => a.landings))) {
      if (url === NO_LINK || url.startsWith('google:')) continue;
      const file = `shots/${shots.size + 1}.jpg`;
      console.log(`Skærmbillede ${shots.size + 1}: ${url}`);
      const res = await shoot(phone, url, path.join(out, file));
      shots.set(url, res.ok ? { ...res, shot: file } : res);
    }
    // Korte links og omdirigeringer (hubs.ly, bit.ly ...) samles under den side, de ender på.
    const finalOf = u => shots.get(u)?.finalUrl || u;
    for (const ad of ads) ad.landings = [...new Set(ad.landings.map(finalOf))];
    const changes = prev ? compare(ads, prev.ads, prev.made) : null;
    const groups = groupByLanding(ads);
    for (const g of groups) {
      const via = [...shots.keys()].filter(u => u !== g.url && finalOf(u) === g.url);
      g.page = shots.get(g.url) ?? shots.get(via[0]);
      if (via.length) g.via = via;
      if (changes?.newPages.includes(g.url)) g.newPage = true;
    }
    if (changes) console.log(`Siden ${prev.made}: ${changes.fresh} nye annoncer, ${changes.stopped} stoppet, ${changes.newPages.length} nye landingssider.`);

    const data = { made: new Date().toISOString(), sources: urls, ads: ads.length, groups, prev: prev?.made ?? null, changes, googleBlocked };
    await fs.writeFile(path.join(out, 'ads.json'), JSON.stringify(data, null, 1));
    const tpl = await fs.readFile(path.join(HERE, 'report.html'), 'utf8');
    const json = JSON.stringify(data).replace(/</g, '\\u003c');
    await fs.writeFile(path.join(out, 'index.html'), tpl.replace('__DATA__', () => json));
    console.log(`\n${groups.filter(g => g.url !== NO_LINK && !g.url.startsWith('google:')).length} landingssider. Rapport: ${path.join(out, 'index.html')}`);
    return path.join(out, 'index.html');
  } finally {
    await browser.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  main().catch(e => { console.error(e.message); process.exit(1); });
}
