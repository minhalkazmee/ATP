// Vercel serverless function — fetches liquidation inventory from Google Sheets

const SHEET_ID = '1P-vFwxjM9DOfSDW_w-rSqpW4tqxHqnFh1XF0e4vSqLM';
const TABS = {
  residentialModules: '1610220700',
  ciModules: '765662736',
  inverters: '801981164',
  batteries: '1257060803',
  accessories: '1382719208',
};

// The visualization API drops mixed text/numeric values in the capacity column.
async function readTab(tab: keyof typeof TABS) {
  const response = await fetch(`https://docs.google.com/spreadsheets/d/${SHEET_ID}/export?format=csv&gid=${TABS[tab]}`);
  if (!response.ok) throw new Error(`${tab} export failed (${response.status})`);
  return parseCSV(await response.text());
}

function parseCSV(csv: string): string[][] {
  const rows: string[][] = [];
  let current = '';
  let inQuotes = false;
  let row: string[] = [];

  for (let i = 0; i < csv.length; i++) {
    const ch = csv[i];
    if (inQuotes) {
      if (ch === '"' && csv[i + 1] === '"') {
        current += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        current += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(current.trim());
        current = '';
      } else if (ch === '\n' || (ch === '\r' && csv[i + 1] === '\n')) {
        row.push(current.trim());
        current = '';
        if (row.some(c => c !== '')) rows.push(row);
        row = [];
        if (ch === '\r') i++;
      } else {
        current += ch;
      }
    }
  }
  row.push(current.trim());
  if (row.some(c => c !== '')) rows.push(row);
  return rows;
}

type Rows = string[][];

function parseModules(rows: Rows, offset: number, prefix: string) {
  const cells = rows.map(row => row.slice(offset));
  const header = cells.findIndex(([brand, part]) => brand === 'MFG' && part === 'Part #');
  if (header < 0) throw new Error(`Missing ${prefix} module headers`);
  return cells.flatMap(([brand, partNum, watts = '', totalWatts = '', notes = ''], i) => {
    if (i <= header || !brand || !partNum || brand === 'MFG' || brand === 'Column 1') return [];
    const power = /^\d+(?:\.\d+)?$/.test(watts) ? watts + 'W' : watts;
    return [{ id: prefix + '-' + i, brand, partNum, power, totalWatts, notes }];
  });
}

function parseEquipment(rows: Rows, tab: 'inverters' | 'batteries' | 'accessories') {
  const cells = rows.map(row => row.slice(tab === 'inverters' ? 2 : 0));
  const header = cells.findIndex(([, brand, model]) => brand === 'Brand' && model === 'Model');
  if (header < 0) throw new Error(`Missing ${tab} headers`);
  return cells.flatMap(([type, brand, model, fourth = '', fifth = ''], i) => {
    if (i <= header || !brand || !model || (brand === 'Brand' && model === 'Model')) return [];
    return [{
      id: tab + '-' + i, type, brand, model,
      power: tab === 'inverters' ? fourth : '',
      capacity: tab === 'batteries' ? fourth : '',
      notes: tab === 'accessories' ? fourth : fifth,
    }];
  });
}

// Cache: 5 minutes
let cache: { data: any; ts: number } | null = null;
const CACHE_TTL = 5 * 60 * 1000;

export async function getLiquidationData() {
  if (cache && Date.now() - cache.ts < CACHE_TTL) return cache.data;
    const [residential, commercial, inverters, batteries, accessories] = await Promise.all([
      readTab('residentialModules'), readTab('ciModules'), readTab('inverters'),
      readTab('batteries'), readTab('accessories'),
    ]);
    const data = {
      residentialModules: parseModules(residential, 3, 'res'),
      ciModules: parseModules(commercial, 0, 'ci'),
      inverters: parseEquipment(inverters, 'inverters'),
      batteries: parseEquipment(batteries, 'batteries'),
      accessories: parseEquipment(accessories, 'accessories'),
    };

    cache = { data, ts: Date.now() };
    return data;
}

export default async function handler(req: any, res: any) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();

  try {
    res.status(200).json(await getLiquidationData());
  } catch (err: any) {
    console.error('[/api/liquidation]', err?.message);
    res.status(500).json({ error: 'Failed to fetch liquidation data' });
  }
}
