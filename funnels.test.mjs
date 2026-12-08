import test from 'node:test';
import assert from 'node:assert/strict';
import { normalize, landingsOf, slim, groupByLanding, compare, googleAd, isGoogle, monthlyReach, NO_LINK } from './funnels.mjs';

test('monthlyReach giver samme forbrug som Marketing Spend Intelligence for en kendt annonce', () => {
  // Aflæst på marketing-spend.com 2026-11-21: 322.562 nået på 156 dage = 744 USD om måneden ved 12 USD CPM.
  assert.equal(Math.round(monthlyReach({ reach: 322562, days: 156 }) * 12 / 1000), 744);
  assert.equal(monthlyReach({ reach: null, days: 10 }), null);
  assert.equal(monthlyReach({ reach: 100, days: 0 }), null);
});
import { cleanDomain } from './mcp.mjs';
import { assignTo, channelLinks, cleanCompany, orphans, removeFrom } from './lookup.mjs';

test('sletning: en side fjernes kun fra den ene virksomhed, og kun sider uden virksomhed må slettes fra disken', () => {
  let c = assignTo(assignTo({}, 'Kunde A', 'konkurrent.dk'), 'Kunde B', 'konkurrent.dk');
  c = assignTo(c, 'Kunde A', 'kunde-a.dk', true);
  const a = removeFrom(c, 'Kunde A', 'konkurrent.dk');
  assert.deepEqual(a['Kunde A'], { egne: ['kunde-a.dk'], konkurrenter: [] });
  assert.deepEqual(orphans(a, ['konkurrent.dk']), []); // Kunde B har den stadig
  assert.deepEqual(orphans(removeFrom(a, 'Kunde B', 'konkurrent.dk'), ['konkurrent.dk']), ['konkurrent.dk']);
  // Hele virksomheden: kun dens egne sider bliver forældreløse.
  const uden = removeFrom(c, 'Kunde A');
  assert.deepEqual(Object.keys(uden), ['Kunde B']);
  assert.deepEqual(orphans(uden, ['kunde-a.dk', 'konkurrent.dk']), ['kunde-a.dk']);
  assert.deepEqual(removeFrom(c, 'Findes ikke', 'konkurrent.dk'), c);
  // Aldrig andet end et rent domæne: intet der kan pege ud af datamappen.
  assert.deepEqual(orphans({}, ['../..', 'virksomheder.json/..', 'Eksempel.dk', '', 'eksempel.dk']), ['eksempel.dk']);
});

test('channelLinks søger på Facebook-sidens navn, ellers på domænets første led', () => {
  const a = channelLinks('eksempel.dk', { meta: { pages: [{ page: 'Eksempel.io' }] } });
  assert.equal(a.name, 'Eksempel');
  assert.equal(a.linkedin, 'https://www.linkedin.com/ad-library/search?accountOwner=Eksempel');
  assert.match(a.tiktok, /^https:\/\/library\.tiktok\.com\/ads\?region=DK&start_time=\d+&end_time=\d+&adv_name=Eksempel&/);
  assert.equal(channelLinks('xn--blbrgrd-fxak7p.dk', null).name, 'blåbærgrød');
});

test('assignTo flytter et domæne mellem egne sider og konkurrenter og lader andre virksomheder være', () => {
  let c = assignTo({}, 'Kunde A', 'konkurrent.dk');
  c = assignTo(c, 'Kunde A', 'kunde-a.dk', true);
  c = assignTo(c, 'Mit firma', 'konkurrent.dk');
  assert.deepEqual(c['Kunde A'], { egne: ['kunde-a.dk'], konkurrenter: ['konkurrent.dk'] });
  c = assignTo(c, 'Kunde A', 'konkurrent.dk', true);
  assert.deepEqual(c['Kunde A'], { egne: ['kunde-a.dk', 'konkurrent.dk'], konkurrenter: [] });
  assert.deepEqual(c['Mit firma'].konkurrenter, ['konkurrent.dk']);
  assert.deepEqual(assignTo(c, 'Kunde A', 'kunde-a.dk', true), c); // samme igen giver ingen dublet
  assert.equal(cleanCompany('  Mit   firma '), 'Mit firma');
  assert.equal(cleanCompany('x'), null);
});

test('cleanDomain tager kun et domæne og aldrig en lokal adresse', () => {
  assert.equal(cleanDomain('https://www.Eksempel.dk/da/demo?x=1'), 'eksempel.dk');
  assert.equal(cleanDomain('firma.dk'), 'firma.dk');
  assert.equal(cleanDomain('lynggaardjardim.dk:443'), 'lynggaardjardim.dk');
  assert.equal(cleanDomain('blåbærgrød.dk'), 'xn--blbrgrd-fxak7p.dk');
  for (const bad of ['localhost', '127.0.0.1', 'http://10.0.0.1/', 'Eksempel ApS', '']) assert.equal(cleanDomain(bad), null);
});

test('googleAd læser Googles annonceliste og samler under domænet', () => {
  // Formen på et element fra Ads Transparency Centers SearchCreatives (2026-11-20), med opdigtede id'er.
  const c = { 1: 'AR00000000000000000001', 2: 'CR00000000000000000002',
    3: { 3: { 2: '<img src="https://tpc.googlesyndication.com/archive/simgad/1234567890" height="600" width="397.5">' } },
    4: 2, 6: { 1: '1771837673' }, 7: { 1: '1795176135' }, 12: 'Eksempel ApS', 13: 247 };
  const ad = googleAd(c, 'eksempel.dk', 'DK', 1795176135 + 3600);
  assert.equal(ad.active, true);
  assert.equal(ad.format, 'billede');
  assert.equal(ad.days, 270);
  assert.equal(ad.thumb, 'https://tpc.googlesyndication.com/archive/simgad/1234567890');
  assert.deepEqual(ad.landings, ['google:eksempel.dk']);
  assert.equal(ad.url, 'https://adstransparency.google.com/advertiser/AR00000000000000000001/creative/CR00000000000000000002?region=DK');
  assert.equal(googleAd(c, 'eksempel.dk', 'DK', 1795176135 + 8 * 86400).active, false);
  assert.ok(isGoogle('https://adstransparency.google.com/?region=DK&domain=eksempel.dk'));
  assert.ok(!isGoogle('https://www.facebook.com/ads/library/?id=1'));
});

test('compare markerer nye, stoppede og vækst; en gammel annonce der manglede sidst, er ikke ny', () => {
  const prevMade = '2026-11-20T12:00:00Z', day = 86400, t = Date.parse(prevMade) / 1000;
  const ad = (id, active, landing, reach, start) => ({ id, advertiser: 'Firma', active, landings: [landing], reach, start, copies: 1 });
  const prev = [ad('1', true, 'https://m.dk/video', 1000, t - 30 * day), ad('2', true, 'https://m.dk/webinar', 500, t - 9 * day)];
  const now = [ad('1', true, 'https://m.dk/video', 1600, t - 30 * day), ad('2', false, 'https://m.dk/webinar', null, t - 9 * day),
    ad('3', true, 'https://m.dk/quiz', 40, t + day), ad('4', true, 'https://m.dk/gammel', 70, t - 60 * day)];
  const c = compare(now, prev, prevMade);
  assert.deepEqual(c, { fresh: 1, stopped: 1, newPages: ['https://m.dk/quiz'] });
  assert.equal(now[0].reachBefore, 1000);
  assert.ok(now[1].stoppedSince);
  assert.ok(now[2].isNew);
  assert.equal(now[3].isNew, undefined);
  const video = groupByLanding(now).find(g => g.url === 'https://m.dk/video');
  assert.equal(video.reach, 1600);
  assert.equal(video.grew, 600);
});

test('normalize fjerner sporing og samler varianter af samme side', () => {
  assert.equal(normalize('http://www.Example.com/side/?utm_source=fb&id=2&adid={{ad.id}}#top'), 'https://example.com/side?id=2');
  assert.equal(normalize('https://example.com'), 'https://example.com/');
  assert.equal(normalize('https://example.com/a?fbclid=x'), 'https://example.com/a');
  assert.equal(normalize(null), null);
  assert.equal(normalize('fb://profile'), null);
});

test('landingsOf: karrusel-kort vinder, DPA bruger hovedlinket, intet link får sin egen gruppe', () => {
  const card = u => ({ link_url: u });
  assert.deepEqual(landingsOf({ display_format: 'CAROUSEL', link_url: 'https://a.dk/', cards: [card('https://a.dk/produkt'), card('https://a.dk/produkt?utm_x=1')] }), ['https://a.dk/produkt']);
  assert.deepEqual(landingsOf({ display_format: 'DPA', link_url: 'https://a.dk/', cards: [card('https://a.dk/p1'), card('https://a.dk/p2')] }), ['https://a.dk/']);
  assert.deepEqual(landingsOf({ display_format: 'IMAGE', link_url: null, cards: [] }), [NO_LINK]);
  assert.deepEqual(landingsOf({ display_format: 'IMAGE', link_url: 'http://fb.me/', cards: [] }), [NO_LINK]);
  assert.deepEqual(landingsOf({ display_format: 'IMAGE', link_url: 'https://m.me/firma', cards: [] }), [NO_LINK]);
});

test('groupByLanding tæller kopier og aktive og sorterer længst kørende øverst', () => {
  const raw = (id, active, start, copies) => ({ ad_archive_id: id, is_active: active, start_date: start, end_date: start + 86400, collation_count: copies,
    snapshot: { page_name: 'Firma', display_format: 'IMAGE', link_url: 'https://firma.dk/tilbud?utm_source=fb', cards: [] } });
  const now = 1_000 * 86400;
  const ads = [raw('1', true, now - 10 * 86400, 3), raw('2', false, now - 50 * 86400, null), raw('3', true, now - 40 * 86400, 1)].map(a => slim(a, now));
  const [g] = groupByLanding(ads);
  assert.equal(g.url, 'https://firma.dk/tilbud');
  assert.equal(g.count, 5);
  assert.equal(g.active, 4);
  assert.equal(g.since, now - 50 * 86400);
  assert.deepEqual(g.ads.map(a => a.id), ['3', '1', '2']);
});
