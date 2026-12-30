import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createHash } from 'node:crypto';

const SITE = 'https://sunhubatp.com';
const BROKER = 'https://broker-api.sunhub.com/api/v1/listing/public/deals';
const inventoryCategories = [
  { slug: 'solar-panels', api: 'solar-panels', title: 'Solar Panels' },
  { slug: 'inverters', api: 'inverters', title: 'Solar Inverters' },
  { slug: 'storage', api: 'batteries', title: 'Solar Batteries & Storage' },
  { slug: 'racking', api: 'racking', title: 'Solar Racking & Mounts' },
  { slug: 'accessories', api: 'solar-accessories', title: 'Solar Accessories' },
  { slug: 'diy', api: 'smart-energy-solutions', title: 'DIY & Smart Energy' },
  { slug: 'components', api: 'components-parts', title: 'Solar Components & Parts' },
  { slug: 'misc', api: 'ev-charging-stations', title: 'EV Chargers & Other Equipment' },
] as const;
const liquidationCategories = [
  { slug: 'residential-modules', key: 'residentialModules', title: 'Residential Solar Module Liquidation' },
  { slug: 'commercial-modules', key: 'ciModules', title: 'Commercial Solar Module Liquidation' },
  { slug: 'inverters', key: 'inverters', title: 'Liquidation Solar Inverters' },
  { slug: 'batteries', key: 'batteries', title: 'Liquidation Batteries' },
  { slug: 'accessories', key: 'accessories', title: 'Liquidation Solar Accessories' },
] as const;
type Deal = { listing_id?: string; status?: string; title?: string; brand?: string; part_no?: string; wattage?: number; quantity?: number; totalQty?: number; state?: string; sub_category?: string };
type LiquidationItem = { id: string; brand?: string; partNum?: string; model?: string; power?: string; capacity?: string; totalWatts?: string; notes?: string; type?: string };
type LiquidationFeed = Record<string, LiquidationItem[]> & { unavailable?: string[] };
const memory = new Map<string, { until: number; items: Deal[] }>();
let liquidationCache: { until: number; data: LiquidationFeed } | undefined;

async function getLiquidationData(): Promise<LiquidationFeed> {
  if (liquidationCache && liquidationCache.until > Date.now()) return liquidationCache.data;
  const response = await fetch(`${SITE}/api/liquidation`, { signal: AbortSignal.timeout(12000) });
  if (!response.ok) throw new Error(`Liquidation API HTTP ${response.status}`);
  const data = await response.json();
  if (!liquidationCategories.every(category => Array.isArray(data[category.key]))) throw new Error('Invalid liquidation API response');
  if (!data.unavailable?.length) liquidationCache = { until: Date.now() + 60_000, data };
  return data;
}

function esc(value: unknown): string {
  return String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!);
}
function encode(value: string): string { return encodeURIComponent(value); }
function dealName(item: Deal): string { return item.title?.trim() || [item.brand, item.part_no].filter(Boolean).join(' ') || item.listing_id || 'Solar equipment'; }
function liquidationName(item: LiquidationItem): string { return [item.brand, item.partNum || item.model].filter(Boolean).join(' ') || item.id; }
function inventoryPath(category: string, item: Deal): string { return `/inventory/${category}/${encode(item.listing_id!)}`; }
function liquidationBaseId(item: LiquidationItem): string {
  // The sheet has no durable record ID. Keep quantities and free-text notes out of identity.
  return createHash('sha1').update([item.type, item.brand, item.partNum, item.model, item.power, item.capacity]
    .map(value => (value || '').trim().toLowerCase()).join('|')).digest('hex').slice(0, 16);
}
export function liquidationEntries(category: string, items: LiquidationItem[]) {
  const counts = new Map<string, number>();
  for (const item of items) {
    const key = liquidationBaseId(item);
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  return items.map(item => {
    const base = liquidationBaseId(item);
    // Indistinguishable models need the source row position as a tie-breaker.
    const id = counts.get(base)! > 1 ? `${base}-${item.id}` : base;
    return { item, path: `/liquidation/${category}/item/${encode(id)}` };
  });
}
const inventoryNav = inventoryCategories.map(c => `<a href="/inventory/${c.slug}">${esc(c.title)}</a>`).join(' ');
const liquidationNav = liquidationCategories.map(c => `<a href="/liquidation/${c.slug}">${esc(c.title)}</a>`).join(' ');
const nav = `<nav aria-label="Catalog navigation" style="display:flex;flex-wrap:wrap;gap:12px;margin-bottom:25px"><a href="/">Home</a>${inventoryNav}<a href="/liquidation">Liquidation</a>${liquidationNav}<a href="/liquidation/accessories/pegasus">Pegasus</a></nav>`;

async function brokerPage(category: string, page: number) {
  const url = `${BROKER}?limit=50&page=${page}&category=${encode(category)}`;
  const response = await fetch(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(12000) });
  if (!response.ok) throw new Error(`Broker inventory HTTP ${response.status}`);
  const result = await response.json();
  if (!Array.isArray(result.data) || !Number.isFinite(result.pagination?.totalPages) || !Number.isFinite(result.pagination?.total)) throw new Error('Invalid broker inventory response');
  return result as { data: Deal[]; pagination: { totalPages: number; total: number } };
}
export async function getInventory(category: string): Promise<Deal[]> {
  const cached = memory.get(category);
  if (cached && cached.until > Date.now()) return cached.items;
  for (let attempt = 0; attempt < 3; attempt++) {
    const first = await brokerPage(category, 1);
    const totalPages = first.pagination.totalPages;
    if (totalPages < 0 || totalPages > 500) throw new Error('Unexpected broker pagination');
    const pages = Array.from({ length: totalPages - 1 }, (_, i) => i + 2);
    const batches: Awaited<ReturnType<typeof brokerPage>>[] = [];
    for (let i = 0; i < pages.length; i += 5) {
      batches.push(...await Promise.all(pages.slice(i, i + 5).map(page => brokerPage(category, page))));
    }
    const responses = [first, ...batches];
    const rows = responses.flatMap(result => result.data);
    const ids = new Set(rows.map(item => item.listing_id));
    const complete = responses.every(result => result.pagination.total === first.pagination.total)
      && rows.length === first.pagination.total && ids.size === first.pagination.total && !ids.has(undefined);
    if (!complete) {
      console.warn(`[seo] Incomplete broker pagination for ${category}, attempt ${attempt + 1}: ${rows.length} rows, ${ids.size} unique IDs, ${first.pagination.total} expected`);
      continue;
    }
    const items = rows.filter(item => item.status === 'Active');
    memory.set(category, { items, until: Date.now() + 60_000 });
    return items;
  }
  throw new Error(`Incomplete broker pagination for ${category}`);
}

async function template() {
  // A source file is bundled with the function. Build output is not reliably available there.
  return (await readFile(join(process.cwd(), 'index.html'), 'utf8'))
    .replace('<script type="module" src="/src/main.tsx"></script>', '<script type="module" src="/assets/app.js"></script>')
    .replace('</head>', '<link rel="stylesheet" href="/assets/index.css" /></head>');
}
async function page(path: string, title: string, description: string, body: string, interactive = true) {
  let html = await template();
  const fullTitle = `${title} | Sunhub ATP`;
  html = html.replace(/<title>[\s\S]*?<\/title>/, `<title>${esc(fullTitle)}</title>`)
    .replace(/<meta name="description" content="[^"]*"\s*\/>/, `<meta name="description" content="${esc(description)}" />`)
    .replace(/<link rel="canonical" href="[^"]*"\s*\/>/, `<link rel="canonical" href="${esc(SITE + path)}" />`)
    .replace(/<meta property="og:url" content="[^"]*"\s*\/>/, `<meta property="og:url" content="${esc(SITE + path)}" />`)
    .replace(/<meta property="og:title" content="[^"]*"\s*\/>/, `<meta property="og:title" content="${esc(fullTitle)}" />`)
    .replace(/<meta property="og:description" content="[^"]*"\s*\/>/, `<meta property="og:description" content="${esc(description)}" />`)
    .replace(/<meta name="twitter:title" content="[^"]*"\s*\/>/, `<meta name="twitter:title" content="${esc(fullTitle)}" />`)
    .replace(/<meta name="twitter:description" content="[^"]*"\s*\/>/, `<meta name="twitter:description" content="${esc(description)}" />`);
  if (!interactive) html = html.replace(/<script type="module"[^>]*><\/script>/g, '');
  const start = html.indexOf('<div id="root">');
  const end = html.indexOf('</div>', start) + 6;
  if (start < 0 || end < 6) throw new Error('Missing app root in HTML template');
  return html.slice(0, start) + `<div id="root"><main style="font-family:Inter,Arial,sans-serif;max-width:1100px;margin:auto;padding:24px;color:#0B2545;line-height:1.55">${nav}${body}</main></div>` + html.slice(end);
}
function list(items: { name: string; path: string; detail: string }[]) {
  if (!items.length) return '<p>No current listings in this category. Check back soon.</p>';
  return `<ul style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:12px;list-style:none;padding:0">${items.map(item => `<li style="border:1px solid #e5e7eb;border-radius:8px;padding:14px"><a href="${esc(item.path)}"><strong>${esc(item.name)}</strong></a><p>${esc(item.detail)}</p></li>`).join('')}</ul>`;
}
function xml(urls: string[]) {
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(path => `<url><loc>${esc(SITE + path)}</loc></url>`).join('\n')}\n</urlset>`;
}
export async function renderSeo(path: string): Promise<{ status: number; type: string; body: string }> {
  const segments = path.split('/').filter(Boolean).map(decodeURIComponent);
  if (path === '/sitemap.xml') {
    const [allInventory, liquidation] = await Promise.all([
      Promise.all(inventoryCategories.map(async category => ({ category, items: await getInventory(category.api) }))),
      getLiquidationData(),
    ]);
    const urls = ['/', ...inventoryCategories.map(c => `/inventory/${c.slug}`), '/liquidation', ...liquidationCategories.map(c => `/liquidation/${c.slug}`), '/liquidation/accessories/pegasus'];
    for (const { category, items } of allInventory) urls.push(...items.map(item => inventoryPath(category.slug, item)));
    for (const category of liquidationCategories) urls.push(...liquidationEntries(category.slug, liquidation[category.key] as LiquidationItem[]).map(entry => entry.path));
    return { status: 200, type: 'application/xml; charset=utf-8', body: xml([...new Set(urls)]) };
  }
  if (segments[0] === 'inventory' && segments.length >= 2 && segments.length <= 3) {
    const category = inventoryCategories.find(c => c.slug === segments[1]);
    if (!category) return { status: 404, type: 'text/plain', body: 'Not found' };
    const items = await getInventory(category.api);
    if (segments.length === 2) {
      const body = `<h1>${esc(category.title)}</h1><p>Browse ${items.length} current ${esc(category.title.toLowerCase())} listings. Contact Sunhub to confirm pricing and availability.</p><h2>Current listings</h2>${list(items.map(item => ({ name: dealName(item), path: inventoryPath(category.slug, item), detail: [item.brand, item.part_no, item.wattage ? `${item.wattage} W` : '', item.state].filter(Boolean).join(' · ') })))}`;
      return { status: 200, type: 'text/html; charset=utf-8', body: await page(path, `${category.title} Inventory`, `Browse current ${category.title.toLowerCase()} listings from Sunhub ATP. Compare models and inquire about availability.`, body) };
    }
    const item = items.find(item => item.listing_id === segments[2]);
    if (!item) return { status: 404, type: 'text/plain', body: 'Listing not found' };
    const name = dealName(item);
    const detail = [item.brand, item.part_no, item.sub_category, item.wattage ? `${item.wattage} W` : '', item.state].filter(Boolean).join(' · ');
    const body = `<p><a href="/inventory/${category.slug}">${esc(category.title)}</a> / ${esc(name)}</p><h1>${esc(name)}</h1><p>${esc(detail)}</p><p>Contact Sunhub for current quantity, price and availability.</p><p><a href="mailto:sales@sunhub.com?subject=${encode(`ATP inquiry: ${name}`)}">Inquire about this listing</a></p><p><a href="/inventory/${category.slug}">Explore more ${esc(category.title.toLowerCase())}</a></p>`;
    return { status: 200, type: 'text/html; charset=utf-8', body: await page(path, name, `${name}. ${detail}. Contact Sunhub for current quantity, price and availability.`, body, false) };
  }
  if (segments[0] === 'liquidation') {
    const data = await getLiquidationData();
    if (segments.length === 1) {
      const body = `<h1>Solar Equipment Liquidation</h1><p>Browse current liquidation listings by category.</p><ul>${liquidationCategories.map(c => `<li><a href="/liquidation/${c.slug}">${esc(c.title)}</a> — ${data.unavailable?.includes(c.key) ? 'Temporarily unavailable' : data[c.key].length + ' listings'}</li>`).join('')}</ul><p><a href="/liquidation/accessories/pegasus">Pegasus accessories</a></p>`;
      return { status: 200, type: 'text/html; charset=utf-8', body: await page(path, 'Solar Equipment Liquidation', 'Browse current solar module, inverter, battery and accessory liquidation listings from Sunhub.', body) };
    }
    const category = liquidationCategories.find(c => c.slug === segments[1]);
    if (!category) return { status: 404, type: 'text/plain', body: 'Not found' };
    if (data.unavailable?.includes(category.key)) {
      return { status: 503, type: 'text/html; charset=utf-8', body: '<p>This category is temporarily unavailable. <a href="/liquidation">Browse other liquidation listings</a></p>' };
    }
    const all = liquidationEntries(category.slug, data[category.key] as LiquidationItem[]);
    if (segments.length === 3 && segments[2] === 'pegasus' && category.slug === 'accessories') {
      const items = all.filter(entry => entry.item.brand?.trim().toLowerCase() === 'pegasus');
      const body = `<p><a href="/liquidation/accessories">Liquidation accessories</a> / Pegasus</p><h1>Pegasus Solar Racking and Accessories</h1><p>${items.length} current Pegasus listings.</p>${list(items.map(({ item, path }) => ({ name: liquidationName(item), path, detail: [item.type, item.power, item.notes].filter(Boolean).join(' · ') })))}`;
      return { status: 200, type: 'text/html; charset=utf-8', body: await page(path, 'Pegasus Solar Racking and Accessories', 'Browse current Pegasus solar racking, mounting and accessory liquidation listings at Sunhub.', body) };
    }
    if (segments.length === 2) {
      const body = `<p><a href="/liquidation">Liquidation</a> / ${esc(category.title)}</p><h1>${esc(category.title)}</h1><p>${all.length} current listings.</p>${category.slug === 'accessories' ? '<p><a href="/liquidation/accessories/pegasus">Browse Pegasus accessories</a></p>' : ''}${list(all.map(({ item, path }) => ({ name: liquidationName(item), path, detail: [item.type, item.power, item.capacity, item.totalWatts, item.notes].filter(Boolean).join(' · ') })))}`;
      return { status: 200, type: 'text/html; charset=utf-8', body: await page(path, category.title, `Browse current ${category.title.toLowerCase()} listings from Sunhub. Contact us for availability and pricing.`, body) };
    }
    if (segments.length === 4 && segments[2] === 'item') {
      const entry = all.find(entry => entry.path.endsWith(`/${encode(segments[3])}`));
      if (!entry) return { status: 404, type: 'text/plain', body: 'Listing not found' };
      const item = entry.item;
      const name = liquidationName(item);
      const detail = [item.type, item.power, item.capacity, item.totalWatts, item.notes].filter(Boolean).join(' · ');
      const body = `<p><a href="/liquidation/${category.slug}">${esc(category.title)}</a> / ${esc(name)}</p><h1>${esc(name)}</h1><p>${esc(detail)}</p><p>Contact Sunhub for current quantity, price and availability.</p><p><a href="mailto:sales@sunhub.com?subject=${encode(`Liquidation inquiry: ${name}`)}">Inquire about this listing</a></p><p><a href="/liquidation/${category.slug}">More ${esc(category.title.toLowerCase())}</a></p>`;
      return { status: 200, type: 'text/html; charset=utf-8', body: await page(path, name, `${name}. ${detail}. Inquire with Sunhub for current liquidation availability.`, body, false) };
    }
  }
  return { status: 404, type: 'text/plain', body: 'Not found' };
}

export default async function handler(req: any, res: any) {
  if (req.method !== 'GET') return res.status(405).end();
  const path = String(req.query.path || '/').replace(/\/+$/, '') || '/';
  try {
    const result = await renderSeo(path);
    res.setHeader('Content-Type', result.type);
    if (result.status === 200) res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=60');
    else res.setHeader('X-Robots-Tag', 'noindex');
    return res.status(result.status).send(result.body);
  } catch (error) {
    console.error('[seo]', error);
    res.setHeader('X-Robots-Tag', 'noindex');
    res.setHeader('Cache-Control', 'no-store');
    return res.status(503).send('Inventory temporarily unavailable');
  }
}
