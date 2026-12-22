import { build } from 'esbuild';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const outfile = join(await mkdtemp(join(tmpdir(), 'atp-seo-live-')), 'seo.mjs');
await build({ entryPoints: ['api/seo.ts'], outfile, bundle: true, platform: 'node', format: 'esm' });
const { renderSeo } = await import(pathToFileURL(outfile).href);
const start = Date.now();
const sitemap = await renderSeo('/sitemap.xml');
if (sitemap.status !== 200) throw new Error(`Sitemap HTTP ${sitemap.status}`);
const paths = [...sitemap.body.matchAll(/<loc>https:\/\/sunhubatp\.com([^<]+)<\/loc>/g)].map(match => match[1]);
const categories = paths.filter(path => /^\/inventory\/[^/]+$/.test(path) || /^\/liquidation\/[^/]+$/.test(path));
const products = paths.filter(path => /^\/inventory\/[^/]+\/[^/]+$/.test(path) || /^\/liquidation\/[^/]+\/item\/[^/]+$/.test(path));
if (new Set(paths).size !== paths.length) throw new Error(`Duplicate sitemap URLs: ${paths.length - new Set(paths).size}`);
if (categories.length !== 13 || products.length === 0) throw new Error(`Coverage missing: ${categories.length} categories, ${products.length} products`);
const brokerCategories = [
  ['solar-panels', 'solar-panels'], ['inverters', 'inverters'], ['storage', 'batteries'],
  ['racking', 'racking'], ['accessories', 'solar-accessories'], ['diy', 'smart-energy-solutions'],
  ['components', 'components-parts'], ['misc', 'ev-charging-stations'],
];
const brokerCoverage = [];
for (const [slug, source] of brokerCategories) {
  const loadPage = async page => {
    const response = await fetch(`https://broker-api.sunhub.com/api/v1/listing/public/deals?limit=50&page=${page}&category=${source}`);
    if (!response.ok) throw new Error(`${source} HTTP ${response.status}`);
    return response.json();
  };
  const first = await loadPage(1);
  const others = await Promise.all(Array.from({ length: first.pagination.totalPages - 1 }, (_, i) => loadPage(i + 2)));
  const pages = [first, ...others];
  const rows = pages.flatMap(page => page.data);
  const unique = new Set(rows.map(row => row.listing_id));
  const active = new Set(rows.filter(row => row.status === 'Active').map(row => row.listing_id));
  const seoCount = products.filter(path => path.startsWith(`/inventory/${slug}/`)).length;
  if (pages.some(page => page.pagination.total !== first.pagination.total) || rows.length !== first.pagination.total || unique.size !== first.pagination.total || seoCount !== active.size) {
    throw new Error(`Broker coverage gap ${slug}: API total ${first.pagination.total}, rows ${rows.length}, unique ${unique.size}, active ${active.size}, SEO ${seoCount}`);
  }
  brokerCoverage.push({ slug, apiTotal: first.pagination.total, active: active.size, seo: seoCount });
}
for (const path of categories) {
  const category = await renderSeo(path);
  const listingsInHtml = (category.body.match(/<li style=/g) || []).length;
  const listingsInSitemap = products.filter(product => product.startsWith(`${path}/`)).length;
  if (category.status !== 200 || listingsInHtml !== listingsInSitemap) throw new Error(`Listing count mismatch: ${path}: HTML ${listingsInHtml}, sitemap ${listingsInSitemap}`);
  const first = products.find(product => product.startsWith(`${path}/`));
  if (first && (await renderSeo(first)).status !== 200) throw new Error(`Listing page failed: ${first}`);
}
for (const path of ['/liquidation/accessories/pegasus', products[0], products.at(-1)]) {
  const page = await renderSeo(path);
  if (page.status !== 200 || !page.body.includes('<h1>') || !page.body.includes(`href="https://sunhubatp.com${path}"`)) throw new Error(`Invalid HTML: ${path}`);
}
const pegasus = await renderSeo('/liquidation/accessories/pegasus');
const pegasusCount = (pegasus.body.match(/<li style=/g) || []).length;
console.log(JSON.stringify({ categoryPages: categories.length, productPages: products.length, pegasusListings: pegasusCount, brokerCoverage, seconds: Math.round((Date.now() - start) / 1000) }, null, 2));
