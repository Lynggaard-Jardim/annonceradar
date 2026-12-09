// Opslag af én virksomheds annoncer ud fra domænet, og hvor resultaterne gemmes. Fælles for
// Claude-udvidelsen (mcp.mjs) og programmet (app.mjs), så de ser de samme konkurrenter.
import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { domainToASCII, domainToUnicode } from 'node:url';
import {
  NO_LINK, fetchGoogleShown, fetchReach, findMetaPages, groupByLanding, launchBrowser, monthlyReach, run, scrapeGoogle, scrapeLibrary, slim,
} from './funnels.mjs';

export const DATA = path.join(os.homedir(), 'Documents', 'Annonceradar');
const META_MAX = 100; // aktive annoncer pr. side; flere står bag see_all_url
export const metaUrl = (id, status) =>
  `https://www.facebook.com/ads/library/?active_status=${status}&ad_type=all&country=DK&view_all_page_id=${id}&search_type=page&media_type=all`;
export const googleUrl = domain => `https://adstransparency.google.com/?region=DK&domain=${encodeURIComponent(domain)}`;
const day = s => (s ? new Date(s * 1000).toISOString().slice(0, 10) : null);

// Åbner en fil eller adresse i systemets standardprogram.
export function openExternal(target) {
  const [cmd, args] = process.platform === 'darwin' ? ['open', [target]]
    : process.platform === 'win32' ? ['cmd', ['/c', 'start', '', target]] : ['xdg-open', [target]];
  execFile(cmd, args, () => {});
}

// LinkedIn og TikTok spærrer for automatiske opslag (blokering og captcha), og det omgår vi ikke. I stedet
// får man et link til deres egne annoncebiblioteker, søgt på Facebook-sidens navn eller domænets første led.
export function channelLinks(domain, lookup) {
  const name = (lookup?.meta?.pages?.[0]?.page || domainToUnicode(domain).split('.')[0]).replace(/\.(io|dk|com|ai)$/i, '').trim();
  const now = Math.floor(Date.now() / 864e5) * 864e5; // hele døgn, så linket er det samme hele dagen
  return {
    name,
    linkedin: `https://www.linkedin.com/ad-library/search?accountOwner=${encodeURIComponent(name)}`,
    tiktok: `https://library.tiktok.com/ads?region=DK&start_time=${now - 365 * 864e5}&end_time=${now}&adv_name=${encodeURIComponent(name)}&adv_biz_ids=&query_type=1&sort_type=last_shown_date,desc`,
  };
}

// "https://www.Eksempel.dk/da" → "eksempel.dk". Kun et domæne, aldrig en IP-adresse eller localhost.
// Domæner med æ, ø og å gemmes i den form, annoncernes links bruger (xn--...), så de findes og samles ét sted.
export function cleanDomain(input) {
  const d = String(input).trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').split(/[/?#:]/)[0].replace(/\.$/, '');
  if (!/^[\p{L}\p{N}-]+(\.[\p{L}\p{N}-]+)+$/u.test(d)) return null;
  const a = domainToASCII(d);
  // IP-tjekket ligger efter omskrivningen ("0x7f.1" bliver til 127.0.0.1), og datamappens egne filnavne
  // (virksomheder.json og dens midlertidige fil) er aldrig et domæne.
  return a && !/^[\d.]+$/.test(a) && !/\.(json|tmp)$/.test(a) ? a : null;
}

// Katalog- og DCO-annoncer har skabelontekst som "{{product.name}}" i stedet for en rigtig tekst.
const real = s => (s && !/^\s*\{\{[^}]+\}\}\s*$/.test(s) ? s : null);
const adOut = a => ({
  started: day(a.start), days: a.days, format: a.format, cta: a.cta?.slice(0, 60) || null, title: real(a.title)?.slice(0, 150) ?? null,
  text: real(a.body)?.slice(0, 300) ?? null, landing: a.landings[0] === NO_LINK ? 'stays on Meta' : a.landings[0].slice(0, 500),
  reach_eu: a.reach ?? null, monthly_reach: round(groupReach(a)), copies: a.copies, image: a.thumb || null,
  library_url: `https://www.facebook.com/ads/library/?id=${a.id}`,
});
const round = x => (x == null ? null : Math.round(x));
// Ad Library viser én annonce pr. ens indhold med antallet af kopier. Kopierne har hver deres rækkevidde og
// budget, og Marketing Spend Intelligence tæller dem hver for sig, så det gør vi også.
const groupReach = a => (monthlyReach(a) == null ? null : monthlyReach(a) * (a.copies || 1));
// 12 USD som Marketing Spend Intelligence bruger; deres egen historik gemmer 84 i kroner. Kan justeres i programmet.
export const CPM_DKK = 84;
const spendDkk = reach => Math.round((reach * CPM_DKK) / 1000);

async function lookupMeta(ctx, domain, top, pageName) {
  const pages = (await findMetaPages(ctx, domain, pageName)).slice(0, 3);
  const out = [];
  for (const p of pages) {
    const { ads: raw, total } = await scrapeLibrary(ctx, metaUrl(p.id, 'active'), META_MAX);
    const ads = raw.map(a => slim(a));
    const longest = [...ads].sort((a, b) => (b.days ?? 0) - (a.days ?? 0));
    await fetchReach(ctx, longest.slice(0, top), 3);
    // Forbruget kan kun regnes for annoncer med rækkevidde; svaret siger hvor mange af de aktive det er.
    const reachPerMonth = ads.reduce((s, a) => s + (groupReach(a) ?? 0), 0);
    const platforms = {};
    for (const a of ads) for (const pl of a.platforms) platforms[pl.toLowerCase()] = (platforms[pl.toLowerCase()] ?? 0) + 1;
    out.push({
      page: String(p.name).slice(0, 150),
      ...(p.byName ? { found_by: 'facebook_page name, not a link to the domain: say so, and check with the user that it is the right company' } : {}),
      active_ads: total,
      fetched: ads.length,
      more_than_shown: total > ads.length,
      see_all_url: metaUrl(p.id, 'active'),
      spend: {
        est_monthly_dkk: spendDkk(reachPerMonth), cpm_dkk: CPM_DKK, monthly_reach: Math.round(reachPerMonth),
        ads_with_reach: ads.filter(a => monthlyReach(a) != null).length,
        method: 'EU reach per day running x 30 x CPM / 1000 for every ad, copies of the same creative included, as Marketing ' +
          'Spend Intelligence (marketing-spend.com) estimates it. They count at most 50 ads, so their figure can be lower',
      },
      platforms,
      landing_pages: groupByLanding(ads).slice(0, 10).map(g => ({
        url: g.url === NO_LINK ? 'stays on Meta (lead form, Messenger, call)' : g.url.slice(0, 500),
        ads: g.count, unique_creatives: g.ads.length, running_since: day(g.since), reach_eu: g.reach ?? null,
      })),
      longest_running: longest.slice(0, 6).map(adOut),
    });
  }
  return pages.length ? { pages: out } : {
    pages: [],
    note: 'No Facebook/Instagram ads in Denmark link to this domain. They may run none, or only lead forms without a link: ' +
      'ask the user for the name of their Facebook page and call again with facebook_page.',
  };
}

// Når Google afviser opslaget, bliver de gemte Google-tal stående, mærket med den dag de er fra.
// Uden gemte tal er total_ads null, så ingen læser afvisningen som nul annoncer.
export function keepGoogle(google, prev, domain) {
  if (!google.blocked) return google;
  const old = prev?.google?.total_ads != null ? prev.google : null;
  const asOf = old ? (old.blocked ? old.as_of : prev.checked) : null;
  return {
    ...(old ?? { total_ads: null, see_all_url: googleUrl(domain) }),
    blocked: true,
    as_of: asOf,
    note: 'Google refused this lookup, as it does for a while after many lookups from one network. '
      + (old ? `The Google figures are the saved ones from ${asOf.slice(0, 10)}` : 'There are no Google figures, which does not mean zero Google ads')
      + ': say so, and try again in 15 minutes or later.',
  };
}

async function lookupGoogle(ctx, domain, top) {
  const { ads, total, blocked } = await scrapeGoogle(ctx, googleUrl(domain), 40, false);
  if (blocked) return { blocked };
  const active = ads.filter(a => a.active).sort((a, b) => (a.start ?? 0) - (b.start ?? 0));
  await fetchGoogleShown(ctx, active.slice(0, top));
  const formats = {};
  for (const a of ads) formats[a.format || 'ukendt'] = (formats[a.format || 'ukendt'] ?? 0) + 1;
  return {
    total_ads: total,
    fetched: ads.length,
    more_than_shown: total > ads.length,
    shown_in_last_week: active.length,
    see_all_url: googleUrl(domain),
    advertisers: [...new Set(ads.map(a => a.advertiser.slice(0, 150)))],
    formats,
    longest_running_active: active.slice(0, 6).map(a => ({
      started: day(a.start), days: a.days, format: a.format,
      impressions_dk: a.shown ? `${a.shown.low}-${a.shown.high}` : null, image: a.thumb || null, url: a.url,
    })),
    note: 'Google shows the domain, never the landing page.',
  };
}

// Opslaget gemmes som DATA/<domæne>/opslag.json, så programmet kan vise det bagefter.
export async function lookup(domain, top = 3, pageName) {
  const prev = await savedLookup(domain);
  const browser = await launchBrowser();
  let result;
  try {
    const ctx = await browser.newContext({ locale: 'da-DK', viewport: { width: 1280, height: 900 } });
    const [meta, google] = await Promise.all([lookupMeta(ctx, domain, top, pageName), lookupGoogle(ctx, domain, Math.min(top, 5))]);
    result = { domain, checked: new Date().toISOString(), facebook_page: pageName ?? null, meta, google: keepGoogle(google, prev, domain) };
    result.other_channels = { ...channelLinks(domain, result), note: 'LinkedIn and TikTok block automated reading: give these links, they open the platforms\' own ad libraries' };
  } finally {
    await browser.close();
  }
  // Historikken følger forbruget over tid; ét punkt pr. opslag, de seneste 52.
  const point = {
    checked: result.checked,
    est_monthly_dkk: result.meta.pages.reduce((s, p) => s + p.spend.est_monthly_dkk, 0),
    meta_active: result.meta.pages.reduce((s, p) => s + p.active_ads, 0),
    google_ads: result.google.total_ads,
  };
  result.history = [...(prev?.history ?? []), point].slice(-52);
  await fs.mkdir(path.join(DATA, domain), { recursive: true });
  const file = path.join(DATA, domain, 'opslag.json');
  await fs.writeFile(file + '.tmp', JSON.stringify(result, null, 1));
  await fs.rename(file + '.tmp', file);
  return result;
}

// En afbrudt skrivning må ikke vælte hele oversigten: en ulæselig fil regnes som intet opslag.
export async function savedLookup(domain) {
  try { return JSON.parse(await fs.readFile(path.join(DATA, domain, 'opslag.json'), 'utf8')); } catch { return null; }
}

// Den fulde rapport (skærmbilleder, alle annoncer) i DATA/<domæne>/<dato_tid>/. Siderne findes
// først, så selve rapporten kan køre i baggrunden: done er løftet om stien til index.html.
export async function startReport(domain, pageName, { open = false } = {}) {
  const browser = await launchBrowser();
  let pages;
  try {
    pages = await findMetaPages(await browser.newContext({ locale: 'da-DK' }), domain, pageName);
  } finally {
    await browser.close();
  }
  const urls = [...pages.slice(0, 3).map(p => metaUrl(p.id, 'all')), googleUrl(domain)];
  const done = run({ urls, max: 300, reachMax: 30, dir: path.join(DATA, domain) });
  if (open) done.then(openExternal, () => {});
  return { pages: pages.length, done };
}

// Virksomhederne: hvis konkurrenter (og egne sider) hvert domæne hører til, i DATA/virksomheder.json som
// { "Mit firma": { "egne": [...], "konkurrenter": [...] } }. En konkurrent kan høre til flere.
const COMPANIES = path.join(DATA, 'virksomheder.json');

export function cleanCompany(name) {
  const n = String(name ?? '').trim().replace(/\s+/g, ' ');
  return n.length >= 2 && n.length <= 60 ? n : null;
}

// Rent: giver en ny oversigt, hvor domænet står som egen side eller konkurrent hos virksomheden.
export function assignTo(companies, company, domain, own = false) {
  const v = companies[company] ?? { egne: [], konkurrenter: [] };
  const [to, from] = own ? ['egne', 'konkurrenter'] : ['konkurrenter', 'egne'];
  const next = { ...v, [from]: v[from].filter(d => d !== domain) };
  next[to] = v[to].includes(domain) ? v[to] : [...v[to], domain];
  return { ...companies, [company]: next };
}

export async function readCompanies() {
  return JSON.parse(await fs.readFile(COMPANIES, 'utf8').catch(() => '{}'));
}

// Én ændring ad gangen i denne proces, og en midlertidig fil pr. proces.
// shortcut: ingen lås mellem programmet og udvidelsen (to processer), så den sidste skrivning vinder. Tilføj en
// fillås, hvis de to begynder at rette virksomheder samtidig.
let companyWrites = Promise.resolve();
function updateCompanies(change) {
  const done = companyWrites.then(async () => {
    await fs.mkdir(DATA, { recursive: true });
    const next = change(await readCompanies());
    const tmp = `${COMPANIES}.${process.pid}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(next, null, 1));
    await fs.rename(tmp, COMPANIES);
    return next;
  });
  companyWrites = done.catch(() => {});
  return done;
}

// Rent: oversigten uden domænet hos virksomheden, eller uden hele virksomheden, når domænet udelades.
export function removeFrom(companies, company, domain) {
  const { [company]: v, ...rest } = companies;
  if (!v || domain === undefined) return rest;
  return { ...rest, [company]: { ...v, egne: v.egne.filter(d => d !== domain), konkurrenter: v.konkurrenter.filter(d => d !== domain) } };
}

// Rent: de af domænerne, som ingen virksomhed har. Kun deres mapper må slettes, og kun rigtige domæner,
// så en rettet virksomheder.json aldrig kan pege ud af datamappen.
export const orphans = (companies, domains) => domains.filter(d =>
  cleanDomain(d) === d && !Object.values(companies).some(v => v.egne.includes(d) || v.konkurrenter.includes(d)));

// Fjerner et domæne fra en virksomhed, eller hele virksomheden. Gemte opslag og rapporter slettes kun for de
// domæner, ingen anden virksomhed har. Giver de slettede domæner.
export async function remove(company, domain) {
  const v = company ? (await readCompanies())[company] : null;
  const touched = domain ? [domain] : [...(v?.egne ?? []), ...(v?.konkurrenter ?? [])];
  // Uden virksomhed (siden står under "Uden virksomhed") røres oversigten ikke.
  const gone = [];
  for (const d of orphans(await updateCompanies(c => (company ? removeFrom(c, company, domain) : c)), touched)) {
    const dir = path.join(DATA, d);
    // Kun mapper: virksomheder.json ligner selv et domæne og må aldrig slettes her.
    if (!(await fs.stat(dir).catch(() => null))?.isDirectory()) continue;
    await fs.rm(dir, { recursive: true, force: true });
    gone.push(d);
  }
  return gone;
}

export const assign = (company, domain, own) => updateCompanies(c => assignTo(c, company, domain, own));
export const addCompany = name => updateCompanies(c => (c[name] ? c : { ...c, [name]: { egne: [], konkurrenter: [] } }));

// Alle gemte konkurrenter med deres seneste opslag og seneste færdige rapport.
export async function listCompetitors() {
  const out = [];
  // Kun mapper: virksomheder.json ligner selv et domæne.
  for (const entry of await fs.readdir(DATA, { withFileTypes: true }).catch(() => [])) {
    const domain = entry.name;
    if (!entry.isDirectory() || cleanDomain(domain) !== domain) continue;
    const runs = (await fs.readdir(path.join(DATA, domain)).catch(() => [])).filter(n => /^\d{4}-\d\d-\d\d_\d{4}$/.test(n)).sort().reverse();
    let report = null;
    for (const r of runs) {
      if (await fs.access(path.join(DATA, domain, r, 'index.html')).then(() => true, () => false)) { report = r; break; }
    }
    const lookup = await savedLookup(domain);
    out.push({ domain, name: domainToUnicode(domain), lookup, report, links: channelLinks(domain, lookup) });
  }
  return out;
}
