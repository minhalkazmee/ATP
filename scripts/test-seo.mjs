import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { mkdtemp } from 'node:fs/promises';
import { access } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const output = join(await mkdtemp(join(tmpdir(), 'atp-seo-')), 'seo.mjs');
await build({ entryPoints: ['api/seo.ts'], outfile: output, bundle: true, platform: 'node', format: 'esm' });
const { renderSeo, getInventory, liquidationEntries } = await import(pathToFileURL(output).href);
const realFetch = globalThis.fetch;
const realNow = Date.now;
let now = 1_000_000;
let revision = 1;
Date.now = () => now;
const json = data => ({ ok: true, json: async () => data });
globalThis.fetch = async url => {
  const address = new URL(url);
  if (address.hostname === 'sunhubatp.com' && address.pathname === '/api/liquidation') return json({
    residentialModules: [{ id: 'res-1', brand: 'Residential', partNum: `RES-${revision}`, power: '500W', totalWatts: '10000W' }],
    ciModules: [{ id: 'ci-1', brand: 'Commercial', partNum: `COM-${revision}`, power: '600W', totalWatts: '12000W' }],
    inverters: [{ id: 'inverters-1', type: 'String', brand: 'InverterBrand', model: `INV-${revision}`, power: '5kW' }],
    batteries: [{ id: 'batteries-1', type: 'Battery', brand: 'BatteryBrand', model: `BAT-${revision}`, capacity: '10 kWh' }],
    accessories: [{ id: 'accessories-1', type: 'Racking', brand: 'Pegasus', model: `PEG-${revision}`, notes: 'Tile flashing' }, { id: 'accessories-2', type: 'Racking', brand: 'Other', model: `OTH-${revision}`, notes: 'Mount' }],
  });
  if (address.hostname === 'broker-api.sunhub.com') {
    const category = address.searchParams.get('category');
    const page = Number(address.searchParams.get('page'));
    return json({ pagination: { totalPages: 2, total: 4 }, data: [
      { listing_id: category === 'duplicate-test' ? `${category}-same` : `${category}-${page}`, status: 'Active', title: `${category} listing ${page} revision ${revision}`, brand: 'Sunhub', part_no: `PART-${page}`, wattage: 500 },
      { listing_id: `${category}-inactive-${page}`, status: 'Inactive', title: 'Inactive item' },
    ] });
  }
  throw new Error(`Unexpected URL ${url}`);
};

try {
  const home = await renderSeo('/inventory/solar-panels');
  assert.equal(home.status, 200);
  assert.match(home.body, /solar-panels listing 1 revision 1/);
  assert.match(home.body, /solar-panels listing 2 revision 1/);
  assert.doesNotMatch(home.body, /Inactive item/);
  assert.match(home.body, /<link rel="canonical" href="https:\/\/sunhubatp.com\/inventory\/solar-panels"/);
  assert.match(home.body, /src="\/assets\/app.js"/);
  assert.match(home.body, /href="\/assets\/index.css"/);
  await access('dist/assets/app.js');
  await access('dist/assets/index.css');
  const detail = await renderSeo('/inventory/solar-panels/solar-panels-1');
  assert.equal(detail.status, 200);
  assert.match(detail.body, /<h1>solar-panels listing 1 revision 1<\/h1>/);
  assert.doesNotMatch(detail.body, /<script type="module"/);
  const pegasus = await renderSeo('/liquidation/accessories/pegasus');
  assert.equal(pegasus.status, 200);
  assert.match(pegasus.body, /PEG-1/);
  assert.doesNotMatch(pegasus.body, /OTH-1/);
  const sitemap = await renderSeo('/sitemap.xml');
  assert.equal(sitemap.status, 200);
  for (const slug of ['solar-panels', 'inverters', 'storage', 'racking', 'accessories', 'diy', 'components', 'misc']) {
    const category = await renderSeo(`/inventory/${slug}`);
    assert.equal(category.status, 200, slug);
    assert.match(category.body, /<h1>/);
    assert.ok(sitemap.body.includes(`/inventory/${slug}/`), `sitemap missing ${slug} listings`);
  }
  for (const slug of ['residential-modules', 'commercial-modules', 'inverters', 'batteries', 'accessories']) {
    const category = await renderSeo(`/liquidation/${slug}`);
    assert.equal(category.status, 200, slug);
    assert.match(category.body, /<h1>/);
    assert.ok(sitemap.body.includes(`/liquidation/${slug}/item/`), `sitemap missing ${slug} listings`);
  }
  assert.match(sitemap.body, /\/inventory\/solar-panels\/solar-panels-2/);
  assert.match(sitemap.body, /\/liquidation\/accessories\/pegasus/);
  assert.match(sitemap.body, /\/liquidation\/accessories\/item\//);
  assert.doesNotMatch(sitemap.body, /inactive/);
  assert.equal((await renderSeo('/inventory/solar-panels/missing')).status, 404);
  await assert.rejects(getInventory('duplicate-test'), /Incomplete broker pagination/);
  const source = [
    { id: 'ci-8', brand: 'Canadian Solar', partNum: 'CS7N-700', power: '700W', totalWatts: '16,882,600W', notes: 'Confirm' },
    { id: 'ci-13', brand: 'Canadian Solar', partNum: 'CS7N-700', power: '700W', totalWatts: '2,256,800W', notes: 'Confirm' },
    { id: 'ci-14', brand: 'Other', partNum: 'X1', power: '600W', totalWatts: '1,000W' },
  ];
  const before = liquidationEntries('commercial-modules', source);
  const after = liquidationEntries('commercial-modules', source.map(item => ({ ...item, totalWatts: 'NEW QUANTITY', notes: 'Updated' })));
  assert.equal(new Set(before.map(entry => entry.path)).size, source.length, 'distinct sheet rows must keep distinct URLs');
  assert.deepEqual(before.map(entry => entry.path), after.map(entry => entry.path), 'quantity and notes must not change URLs');
  const moved = liquidationEntries('commercial-modules', [{ ...source[0], id: 'ci-9' }, source[1], source[2]]);
  assert.notEqual(before[0].path, moved[0].path, 'duplicate model row position is a documented URL limitation');
  revision = 2;
  now += 301_000;
  const fresh = await renderSeo('/inventory/solar-panels');
  const freshPegasus = await renderSeo('/liquidation/accessories/pegasus');
  assert.match(fresh.body, /revision 2/);
  assert.match(freshPegasus.body, /PEG-2/);
  assert.doesNotMatch(freshPegasus.body, /PEG-1/);
  console.log('SEO checks passed: ATP categories, listing pages, Pegasus, sitemap, active-only filter, 5-minute freshness');
} finally {
  globalThis.fetch = realFetch;
  Date.now = realNow;
}
