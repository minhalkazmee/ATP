import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';

const config = JSON.parse(await readFile('vercel.json', 'utf8'));
const rewrites = new Map(config.rewrites.map(rule => [rule.source, rule.destination]));
const expected = {
  '/sitemap.xml': '/api/seo?path=/sitemap.xml',
  '/inventory/:category/:id': '/api/seo?path=/inventory/:category/:id',
  '/inventory/:category': '/api/seo?path=/inventory/:category',
  '/liquidation/:category/item/:id': '/api/seo?path=/liquidation/:category/item/:id',
  '/liquidation/:category/pegasus': '/api/seo?path=/liquidation/:category/pegasus',
  '/liquidation/:category': '/api/seo?path=/liquidation/:category',
  '/liquidation': '/api/seo?path=/liquidation',
  '/dashboard': '/index.html',
};
for (const [source, destination] of Object.entries(expected)) assert.equal(rewrites.get(source), destination, source);
assert.equal(config.trailingSlash, false);
assert.equal(config.rewrites.at(-1).destination, '/api/seo?path=/$1');
assert.equal(config.functions['api/seo.ts'].includeFiles, 'index.html');
const home = await readFile('dist/index.html', 'utf8');
const seoSource = await readFile('api/seo.ts', 'utf8');
assert.ok(!/from\s+['"]\.\//.test(seoSource), 'SEO function must not have unresolved relative imports in Vercel runtime');
for (const path of ['/inventory/solar-panels', '/inventory/misc', '/liquidation']) assert.ok(home.includes(`href="${path}"`));
const dashboard = await readFile('dist/dashboard/index.html', 'utf8');
assert.match(dashboard, /name="robots" content="noindex, nofollow"/);
assert.ok(config.headers.some(rule => rule.source === '/dashboard' && rule.headers.some(header => header.key === 'X-Robots-Tag' && header.value.includes('noindex'))));
await assert.rejects(access('dist/sitemap.xml'));
console.log('Routing checks passed: SEO rewrites, SPA dashboard, generated homepage, dynamic sitemap, noindex');
