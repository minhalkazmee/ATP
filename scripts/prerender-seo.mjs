import { readFile, writeFile, mkdir } from 'node:fs/promises';

const inventory = [
  ['solar-panels', 'Solar Panels'], ['inverters', 'Inverters'], ['storage', 'Storage & Batteries'],
  ['racking', 'Racking & Mounts'], ['accessories', 'Solar Accessories'],
  ['diy', 'DIY & Smart Energy'], ['components', 'Components & Parts'], ['misc', 'EV Charging & Misc'],
];
const html = await readFile('dist/index.html', 'utf8');
const home = html
  .replace(/<title>[\s\S]*?<\/title>/, '<title>Solar Equipment Inventory | Sunhub ATP</title>')
  .replace(/<meta property="og:title" content="[^"]*"\s*\/>/, '<meta property="og:title" content="Solar Equipment Inventory | Sunhub ATP" />')
  .replace(/<meta name="twitter:title" content="[^"]*"\s*\/>/, '<meta name="twitter:title" content="Solar Equipment Inventory | Sunhub ATP" />')
  .replace('<div id="root"></div>', `<div id="root"><main style="font-family:Arial,sans-serif;max-width:1100px;margin:auto;padding:24px;color:#0B2545;line-height:1.6">
    <h1>Solar Equipment Inventory</h1><p>Explore current solar equipment and liquidation listings from Sunhub ATP.</p>
    <nav aria-label="Inventory categories"><ul>${inventory.map(([slug, name]) => `<li><a href="/inventory/${slug}">${name}</a></li>`).join('')}
    <li><a href="/liquidation">Solar equipment liquidation</a></li></ul></nav>
  </main></div>`);
await writeFile('dist/index.html', home);
await mkdir('dist/dashboard', { recursive: true });
await writeFile('dist/dashboard/index.html', html.replace('</head>', '<meta name="robots" content="noindex, nofollow" /></head>'));
console.log('SEO: added crawlable inventory navigation to homepage');
