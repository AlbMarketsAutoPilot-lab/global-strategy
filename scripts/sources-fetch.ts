// Phase 1, step 4: downloads the source files of section 4.2 and records them.
//   node scripts/sources-fetch.ts
// Downloads into data/raw/ (not committed) and writes data/sources.json (committed): for every file its
// data items, source, licence, year, URL, download date, size and SHA-256. The owner-supplied figures
// (uranium table, Kosovo farmland, coal and forest) are recorded without a file; their values are entered in step 5.
// Prints a short report: one line per file.
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';

const RAW = 'data/raw';
const OUT = 'data/sources.json';

interface Download {
  id: string;
  items: string[];
  source: string;
  licence: string;
  year: string;
  page: string;
  file: string;
  /** Direct URL, or a function that finds it (for files whose URL is not fixed). */
  url: string | (() => Promise<string>);
  notes?: string;
}

const WB_PAGE = 'https://datacatalog.worldbank.org/search/dataset/0037712/World-Development-Indicators';
const wb = (id: string, code: string, item: string, year: string, notes?: string): Download => ({
  id,
  items: [item],
  source: `World Bank WDI, ${code}`,
  licence: 'CC BY 4.0',
  year,
  page: WB_PAGE,
  file: `wb_${code}.zip`,
  // The World Bank's CSV download: all countries, all years. (The JSON API failed with 502 for some
  // years on 17 December 2026.)
  url: `https://api.worldbank.org/v2/en/indicator/${code}?downloadformat=csv`,
  ...(notes ? { notes } : {}),
});

const USGS_ITEM = '69837e43b66b01367d7ec7c7';
const USGS_FILE = 'MCS2026_Commodities_Data.csv';

const DOWNLOADS: Download[] = [
  wb('population', 'SP.POP.TOTL', 'Population (Kosovo included)', '2024'),
  wb('land-area', 'AG.LND.TOTL.K2', 'Land area', '2024'),
  wb('farmland', 'AG.LND.ARBL.HA', 'Farmland (arable land, FAO)', '2024'),
  wb('fresh-water', 'ER.H2O.INTR.K3', 'Fresh water (FAO AQUASTAT)', 'Latest, 2021–2022', 'All years downloaded; step 5 takes the latest value'),
  wb('fish', 'ER.FSH.CAPT.MT', 'Fish (capture, FAO)', '2024', 'Landlocked countries 0'),
  wb('timber', 'AG.LND.FRST.K2', 'Timber (forest area, FAO)', '2024', 'Converted to yearly timber by one fixed factor'),
  {
    id: 'natural-earth',
    items: ['Coastline', 'Area-centre coordinates'],
    source: 'Natural Earth 1:10m admin-0 countries, v5.1.1',
    licence: 'Public domain',
    year: '2022 shapes',
    page: 'https://www.naturalearthdata.com/about/terms-of-use/',
    file: 'ne_10m_admin_0_countries.geojson',
    url: 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.1/geojson/ne_10m_admin_0_countries.geojson',
    notes: 'Same file as steps 2 and 3',
  },
  {
    id: 'natural-earth-places',
    items: ['Capitals'],
    source: 'Natural Earth 1:10m populated places (simple), v5.1.1',
    licence: 'Public domain',
    year: '2022',
    page: 'https://www.naturalearthdata.com/about/terms-of-use/',
    file: 'ne_10m_populated_places_simple.geojson',
    url: 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.1/geojson/ne_10m_populated_places_simple.geojson',
    notes: 'Only for the map of the test page (Phase 12 step 5, scripts/capitals-build.ts)',
  },
  {
    id: 'eia',
    items: ['Oil', 'Natural gas', 'Coal'],
    source: 'EIA International Energy Statistics, bulk file INTL',
    licence: 'Public domain',
    year: '2024',
    page: 'https://www.eia.gov/international/data/',
    file: 'eia_INTL.zip',
    url: 'https://www.eia.gov/opendata/bulk/INTL.zip',
    notes: 'Production',
  },
  {
    id: 'usgs',
    items: ['Iron ore', 'Copper', 'Bauxite', 'Rare earths', 'Lithium'],
    source: 'USGS Mineral Commodity Summaries 2026 Data Release, Commodity Salient U.S. and World Statistics',
    licence: 'Public domain',
    year: '2024',
    page: `https://www.sciencebase.gov/catalog/item/${USGS_ITEM}`,
    file: USGS_FILE,
    url: async () => {
      const item = JSON.parse((await get(`https://www.sciencebase.gov/catalog/item/${USGS_ITEM}?format=json`)).text());
      const f = (item.files ?? []).find((x: any) => x.name === USGS_FILE);
      if (!f) throw new Error(`${USGS_FILE} not found in ScienceBase item ${USGS_ITEM}`);
      return f.url;
    },
    notes: 'Production; only named producers, all others 0',
  },
];

const OWNER_SUPPLIED = [
  {
    id: 'uranium',
    items: ['Uranium'],
    source: 'Owner-supplied list of 33 producing countries, figures credited to the World Nuclear Association',
    licence: 'Accepted by the owner',
    year: 'Cumulative to 2024–2025',
    file: null,
    notes: 'Table in docs/master-concept.md section 4.2; limit = cumulative production ÷ 50',
  },
  {
    id: 'kosovo-farmland',
    items: ['Farmland (Kosovo)'],
    source: 'Owner-supplied: 189,131 ha of arable land',
    licence: 'Accepted by the owner',
    year: '2025',
    file: null,
    notes: 'docs/master-concept.md section 4.2',
  },
  {
    id: 'kosovo-coal',
    items: ['Coal (Kosovo)'],
    source: 'Owner-supplied: 8.07 million tonnes of production',
    licence: 'Accepted by the owner',
    year: '2024',
    file: null,
    notes: 'docs/master-concept.md section 4.2',
  },
  {
    id: 'kosovo-forest',
    items: ['Timber (Kosovo forest area)'],
    source: 'Owner-supplied: 4,810 km² of forest',
    licence: 'Accepted by the owner',
    year: '2024',
    file: null,
    notes: 'docs/master-concept.md section 4.2; timber = forest km² × the timber factor, as for every country',
  },
];

interface Got { bytes: Buffer; lastModified: string | null; text(): string }

async function get(url: string): Promise<Got> {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const bytes = Buffer.from(await res.arrayBuffer());
      return { bytes, lastModified: res.headers.get('last-modified'), text: () => bytes.toString('utf8') };
    } catch (e) {
      if (attempt >= 4) throw new Error(`${url}: ${(e as Error).message}`);
      await new Promise((r) => setTimeout(r, 2000 * 2 ** attempt));
    }
  }
}

// A quick check that the file is what we expect; returns a short note for the report.
function check(d: Download, g: Got): string {
  if (d.file.endsWith('.geojson')) return `${JSON.parse(g.text()).features.length} shapes`;
  if (d.file.endsWith('.csv')) return `${g.text().split('\n').length - 1} lines`;
  if (g.bytes.subarray(0, 2).toString() !== 'PK') throw new Error(`${d.file}: not a zip file`);
  return 'zip';
}

mkdirSync(RAW, { recursive: true });
const today = new Date().toISOString().slice(0, 10);
const files = [];
for (const d of DOWNLOADS) {
  const url = typeof d.url === 'string' ? d.url : await d.url();
  const g = await get(url);
  const note = check(d, g);
  writeFileSync(`${RAW}/${d.file}`, g.bytes);
  const { url: _u, file, ...rest } = d;
  files.push({
    ...rest,
    file: `${RAW}/${file}`,
    url,
    downloaded: today,
    lastModified: g.lastModified,
    bytes: g.bytes.length,
    sha256: createHash('sha256').update(g.bytes).digest('hex'),
  });
  console.log(`${d.id.padEnd(14)} ${(g.bytes.length / 1e6).toFixed(1).padStart(6)} MB  ${note}`);
}

writeFileSync(OUT, JSON.stringify({ phase: 1, step: 4, files, ownerSupplied: OWNER_SUPPLIED }, null, 2) + '\n');
console.log(`Wrote ${OUT}: ${files.length} files, ${OWNER_SUPPLIED.length} owner-supplied entries.`);
