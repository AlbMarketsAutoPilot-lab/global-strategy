// Made by scripts/table-build.ts from the files in data/sources.json. Do not edit by hand.
// The 178 real countries in real units, year 2024 (review: docs/countries-raw.md). null = missing, listed for the owner.

export interface CountryRaw {
  iso3: string;
  name: string;
  /** The map country (of 140) it belongs to. */
  mapId: string;
  /** people */
  population: number | null;
  /** land area, km² */
  landKm2: number | null;
  /** arable land, ha */
  farmlandHa: number | null;
  /** renewable internal fresh water, km³ per year (latest year) */
  waterKm3: number | null;
  /** capture fisheries, tonnes */
  fishT: number | null;
  /** forest area, km² (timber factor still open) */
  forestKm2: number | null;
  /** crude oil incl. lease condensate, thousand barrels per day */
  oilKbd: number | null;
  /** dry natural gas, billion m³ */
  gasBcm: number | null;
  /** coal, thousand tonnes */
  coalKt: number | null;
  /** iron ore (usable ore), thousand tonnes */
  ironOreKt: number | null;
  /** copper mine production, thousand tonnes */
  copperKt: number | null;
  /** bauxite, thousand dry tonnes */
  bauxiteKt: number | null;
  /** rare earths mine production, tonnes */
  rareEarthsT: number | null;
  /** lithium mine production, tonnes */
  lithiumT: number | null;
  /** uranium limit, tU per year (cumulative ÷ 50) */
  uraniumTu: number | null;
  /** has coast */
  coastal: boolean;
  /** coastline, km (Natural Earth 1:10m) */
  coastlineKm: number;
  /** centre latitude */
  centreLat: number;
  /** centre longitude */
  centreLon: number;
}

export const countriesRaw: readonly CountryRaw[] = [
  { iso3: "ESP", name: "Spain", mapId: "spain", population: 48848840, landKm2: 499685.509, farmlandHa: 11384222, waterKm3: 111.2, fishT: 764462.163, forestKm2: 191026.4, oilKbd: 0.012, gasBcm: 0.029, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 100.56, coastal: true, coastlineKm: 5009, centreLat: 40.334, centreLon: -3.571 },
  { iso3: "AND", name: "Andorra", mapId: "spain", population: 81938, landKm2: 468, farmlandHa: 144.3, waterKm3: 0.316, fishT: 0, forestKm2: 182.1, oilKbd: 0, gasBcm: 0, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: false, coastlineKm: 0, centreLat: 42.541, centreLon: 1.561 },
  { iso3: "PRT", name: "Portugal", mapId: "portugal", population: 10694681, landKm2: 91605.6, farmlandHa: 854519.3, waterKm3: 38, fishT: 237008.239, forestKm2: 33569.8, oilKbd: 0, gasBcm: 0, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 380, uraniumTu: 74.4, coastal: true, coastlineKm: 2125, centreLat: 39.653, centreLon: -7.982 },
  { iso3: "FRA", name: "France", mapId: "france", population: 68551653, landKm2: 538950, farmlandHa: 16881995, waterKm3: 200, fishT: 480653.078, forestKm2: 177056, oilKbd: 10.995, gasBcm: 0.013, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 6296, centreLat: 46.542, centreLon: 2.461 },
  { iso3: "MCO", name: "Monaco", mapId: "france", population: 38631, landKm2: 2.084, farmlandHa: null, waterKm3: null, fishT: 1, forestKm2: null, oilKbd: 0, gasBcm: 0, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 7, centreLat: 43.74, centreLon: 7.399 },
  { iso3: "GBR", name: "United Kingdom", mapId: "uk", population: 69281000, landKm2: 241930, farmlandHa: 6124410.5, waterKm3: 145, fishT: 755323.079, forestKm2: 32654, oilKbd: 593.887, gasBcm: 30.818, coalKt: 106.51, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 11850, centreLat: 53.823, centreLon: -2.423 },
  { iso3: "IRL", name: "Ireland", mapId: "ireland", population: 5395790, landKm2: 68890, farmlandHa: 433000, waterKm3: 49, fishT: 245629.359, forestKm2: 8249.4, oilKbd: 0, gasBcm: 1.099, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 3457, centreLat: 53.159, centreLon: -8.146 },
  { iso3: "DEU", name: "Germany", mapId: "germany", population: 83516593, landKm2: 349430, farmlandHa: 11656000, waterKm3: 107, fishT: 186393, forestKm2: 114766, oilKbd: 28.724, gasBcm: 4.128, coalKt: 91940.857, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 4395.92, coastal: true, coastlineKm: 2662, centreLat: 51.013, centreLon: 10.353 },
  { iso3: "NLD", name: "Netherlands", mapId: "netherlands", population: 17993485, landKm2: 33670, farmlandHa: 1003000, waterKm3: 11, fishT: 296838.057, forestKm2: 3688.8, oilKbd: 23.857, gasBcm: 10.025, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 1139, centreLat: 52.274, centreLon: 5.63 },
  { iso3: "BEL", name: "Belgium", mapId: "belgium-luxembourg", population: 11858610, landKm2: 30494.22, farmlandHa: 863291.3, waterKm3: 12, fishT: 17068, forestKm2: 6705.2, oilKbd: 0, gasBcm: 0.015, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 94, centreLat: 50.633, centreLon: 4.647 },
  { iso3: "LUX", name: "Luxembourg", mapId: "belgium-luxembourg", population: 677012, landKm2: 2574.46, farmlandHa: 61284, waterKm3: 1, fishT: 0, forestKm2: 887, oilKbd: 0, gasBcm: 0, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: false, coastlineKm: 0, centreLat: 49.766, centreLon: 6.072 },
  { iso3: "CHE", name: "Switzerland", mapId: "switzerland", population: 9005582, landKm2: 39509.63, farmlandHa: 398374.9, waterKm3: 40.4, fishT: 0, forestKm2: 12651.9, oilKbd: 0, gasBcm: 0, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: false, coastlineKm: 0, centreLat: 46.796, centreLon: 8.213 },
  { iso3: "LIE", name: "Liechtenstein", mapId: "switzerland", population: 40450, landKm2: 160, farmlandHa: 1730, waterKm3: null, fishT: 0, forestKm2: 58.9, oilKbd: 0, gasBcm: 0, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: false, coastlineKm: 0, centreLat: 47.138, centreLon: 9.541 },
  { iso3: "AUT", name: "Austria", mapId: "austria", population: 9177982, landKm2: 82520, farmlandHa: 1320841.6, waterKm3: 55, fishT: 0, forestKm2: 39010.9, oilKbd: 8.901, gasBcm: 0.537, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: false, coastlineKm: 0, centreLat: 47.579, centreLon: 14.115 },
  { iso3: "ITA", name: "Italy", mapId: "italy", population: 58952704, landKm2: 295720, farmlandHa: 6949250, waterKm3: 182.5, fishT: 134075.957, forestKm2: 94094.7, oilKbd: 84.875, gasBcm: 2.62, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 6029, centreLat: 43.446, centreLon: 12.303 },
  { iso3: "SMR", name: "San Marino", mapId: "italy", population: 33977, landKm2: 61.2, farmlandHa: 1256.9, waterKm3: null, fishT: 0, forestKm2: 10, oilKbd: 0, gasBcm: 0, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: false, coastlineKm: 0, centreLat: 43.936, centreLon: 12.442 },
  { iso3: "VAT", name: "Vatican City", mapId: "italy", population: 0, landKm2: 0, farmlandHa: 0, waterKm3: 0, fishT: 0, forestKm2: 0, oilKbd: 0, gasBcm: 0, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: false, coastlineKm: 0, centreLat: 41.903, centreLon: 12.453 },
  { iso3: "MLT", name: "Malta", mapId: "italy", population: 568847, landKm2: 315.15, farmlandHa: 6981, waterKm3: 0.051, fishT: 1804.448, forestKm2: 4.7, oilKbd: 0, gasBcm: 0, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 108, centreLat: 35.891, centreLon: 14.441 },
  { iso3: "NOR", name: "Norway", mapId: "norway", population: 5572279, landKm2: 364270, farmlandHa: 805000, waterKm3: 382, fishT: 2329284.866, forestKm2: 121110.7, oilKbd: 1790.511, gasBcm: 130.653, coalKt: 119.903, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 27456, centreLat: 63.655, centreLon: 12.285 },
  { iso3: "SWE", name: "Sweden", mapId: "sweden", population: 10569709, landKm2: 407270, farmlandHa: 2518000, waterKm3: 171, fishT: 139591.456, forestKm2: 279340, oilKbd: 0, gasBcm: 0, coalKt: 0, ironOreKt: 25000, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 4, coastal: true, coastlineKm: 6538, centreLat: 62.411, centreLon: 16.266 },
  { iso3: "DNK", name: "Denmark", mapId: "denmark", population: 5976992, landKm2: 40000, farmlandHa: 2354000, waterKm3: 6, fishT: 467775.089, forestKm2: 6405.9, oilKbd: 59.964, gasBcm: 2.25, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 4374, centreLat: 56.215, centreLon: 9.366 },
  { iso3: "GRL", name: "Greenland", mapId: "denmark", population: 56836, landKm2: 410449, farmlandHa: null, waterKm3: null, fishT: 331285, forestKm2: 2.2, oilKbd: 0, gasBcm: 0, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 43767, centreLat: 72.91, centreLon: -41.831 },
  { iso3: "FIN", name: "Finland", mapId: "finland", population: 5619911, landKm2: 304000, farmlandHa: 2240000, waterKm3: 107, fishT: 111335, forestKm2: 225430, oilKbd: 0, gasBcm: 0, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0.6, coastal: true, coastlineKm: 3603, centreLat: 64.249, centreLon: 26.214 },
  { iso3: "ISL", name: "Iceland", mapId: "iceland", population: 386506, landKm2: 100830, farmlandHa: 121000, waterKm3: 170, fishT: 1008804, forestKm2: 605.2, oilKbd: 0, gasBcm: 0, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 5201, centreLat: 64.98, centreLon: -18.601 },
  { iso3: "POL", name: "Poland", mapId: "poland", population: 36559233, landKm2: 306070, farmlandHa: 11187000, waterKm3: 53.6, fishT: 140740.716, forestKm2: 94888.4, oilKbd: 16.081, gasBcm: 5.205, coalKt: 85159.604, ironOreKt: 0, copperKt: 400, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 678, centreLat: 52.082, centreLon: 19.423 },
  { iso3: "CZE", name: "Czechia", mapId: "czechia", population: 10905028, landKm2: 77155.54, farmlandHa: 2525359, waterKm3: 13.15, fishT: 0, forestKm2: 29593.2, oilKbd: 1.382, gasBcm: 0.182, coalKt: 25031.997, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 2246.6, coastal: false, coastlineKm: 0, centreLat: 49.727, centreLon: 15.321 },
  { iso3: "SVK", name: "Slovakia", mapId: "slovakia", population: 5422069, landKm2: 48080, farmlandHa: 1304000, waterKm3: 12.6, fishT: 0, forestKm2: 19386.4, oilKbd: 0.025, gasBcm: 0.038, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 4.22, coastal: false, coastlineKm: 0, centreLat: 48.702, centreLon: 19.47 },
  { iso3: "HUN", name: "Hungary", mapId: "hungary", population: 9562065, landKm2: 91260, farmlandHa: 4128391, waterKm3: 6, fishT: 0, forestKm2: 20813, oilKbd: 21.229, gasBcm: 1.724, coalKt: 3890, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 421.98, coastal: false, coastlineKm: 0, centreLat: 47.155, centreLon: 19.381 },
  { iso3: "EST", name: "Estonia", mapId: "estonia", population: 1372341, landKm2: 42730, farmlandHa: 705000, waterKm3: 12.71, fishT: 65354.119, forestKm2: 24461.7, oilKbd: 0, gasBcm: 0, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 1490, centreLat: 58.677, centreLon: 25.837 },
  { iso3: "LVA", name: "Latvia", mapId: "latvia", population: 1866124, landKm2: 62230, farmlandHa: 1356000, waterKm3: 16.94, fishT: 56367.744, forestKm2: 34603.9, oilKbd: 0, gasBcm: 0, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 523, centreLat: 56.845, centreLon: 24.917 },
  { iso3: "LTU", name: "Lithuania", mapId: "lithuania", population: 2888278, landKm2: 62590, farmlandHa: 2296000, waterKm3: 15.46, fishT: 77303.019, forestKm2: 22135.1, oilKbd: 0.7, gasBcm: 0, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 212, centreLat: 55.317, centreLon: 23.904 },
  { iso3: "BLR", name: "Belarus", mapId: "belarus", population: 9132629, landKm2: 202976, farmlandHa: 5520300, waterKm3: 34, fishT: 0, forestKm2: 89489.3, oilKbd: 27.602, gasBcm: 0.069, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: false, coastlineKm: 0, centreLat: 53.501, centreLon: 28.015 },
  { iso3: "UKR", name: "Ukraine", mapId: "ukraine", population: 37860221, landKm2: 579400, farmlandHa: 32924000, waterKm3: 55.1, fishT: 34914.349, forestKm2: 100520, oilKbd: 31.545, gasBcm: 18.166, coalKt: 19769, ironOreKt: 54700, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 2714.7, coastal: true, coastlineKm: 1977, centreLat: 49.117, centreLon: 31.317 },
  { iso3: "MDA", name: "Moldova", mapId: "moldova", population: 2402306, landKm2: 32930, farmlandHa: 1857000, waterKm3: 1.62, fishT: 0, forestKm2: 3708.8, oilKbd: 0, gasBcm: 0, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: false, coastlineKm: 0, centreLat: 47.185, centreLon: 28.47 },
  { iso3: "SVN", name: "Slovenia", mapId: "slovenia", population: 2127400, landKm2: 20134.5, farmlandHa: 177370, waterKm3: 18.67, fishT: 223.273, forestKm2: 12436.1, oilKbd: 0, gasBcm: 0.003, coalKt: 2169.201, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 7.74, coastal: true, coastlineKm: 27, centreLat: 46.114, centreLon: 14.804 },
  { iso3: "HRV", name: "Croatia", mapId: "croatia", population: 3866200, landKm2: 55960, farmlandHa: 852000, waterKm3: 37.7, fishT: 42856.925, forestKm2: 19448.8, oilKbd: 9.651, gasBcm: 0.651, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 2736, centreLat: 45.146, centreLon: 16.414 },
  { iso3: "BIH", name: "Bosnia and Herzegovina", mapId: "bosnia", population: 3164253, landKm2: 51200, farmlandHa: 411110, waterKm3: 35.5, fishT: 305, forestKm2: 21610.4, oilKbd: 0, gasBcm: 0, coalKt: 11798, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 18, centreLat: 44.165, centreLon: 17.779 },
  { iso3: "SRB", name: "Serbia", mapId: "central-balkans", population: 6586476, landKm2: 87588.7, farmlandHa: 2540763.1, waterKm3: 8.407, fishT: 0, forestKm2: 34355.2, oilKbd: 12.316, gasBcm: 0.322, coalKt: 31249.44, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: false, coastlineKm: 0, centreLat: 44.208, centreLon: 20.806 },
  { iso3: "XKX", name: "Kosovo", mapId: "central-balkans", population: 1594353, landKm2: null, farmlandHa: 189131, waterKm3: null, fishT: 0, forestKm2: null, oilKbd: null, gasBcm: 0, coalKt: 8070, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: false, coastlineKm: 0, centreLat: 42.572, centreLon: 20.874 },
  { iso3: "MKD", name: "North Macedonia", mapId: "central-balkans", population: 1824359, landKm2: 25220, farmlandHa: 408000, waterKm3: 5.4, fishT: 0, forestKm2: 10293.4, oilKbd: 0, gasBcm: 0, coalKt: 3234.187, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: false, coastlineKm: 0, centreLat: 41.593, centreLon: 21.682 },
  { iso3: "MNE", name: "Montenegro", mapId: "central-balkans", population: 623525, landKm2: 13450, farmlandHa: 9691.6, waterKm3: null, fishT: 854.06, forestKm2: 8270, oilKbd: 0, gasBcm: 0, coalKt: 1624.8, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 169, centreLat: 42.784, centreLon: 19.238 },
  { iso3: "ALB", name: "Albania", mapId: "albania", population: 2377128, landKm2: 27400, farmlandHa: 589660, waterKm3: 26.9, fishT: 9074, forestKm2: 9410, oilKbd: 13.04, gasBcm: 0.054, coalKt: 256.452, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 456, centreLat: 41.134, centreLon: 20.056 },
  { iso3: "ROU", name: "Romania", mapId: "romania", population: 19051804, landKm2: 230080, farmlandHa: 8380660, waterKm3: 42.38, fishT: 5758.09, forestKm2: 69515.1, oilKbd: 55.297, gasBcm: 9.04, coalKt: 12590, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 379.5, coastal: true, coastlineKm: 470, centreLat: 45.831, centreLon: 24.983 },
  { iso3: "BGR", name: "Bulgaria", mapId: "bulgaria", population: 6441421, landKm2: 108560, farmlandHa: 3492000, waterKm3: 21, fishT: 6862.19, forestKm2: 39464, oilKbd: 1, gasBcm: 0.009, coalKt: 14992.782, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 326.94, coastal: true, coastlineKm: 339, centreLat: 42.76, centreLon: 25.211 },
  { iso3: "GRC", name: "Greece", mapId: "greece", population: 10405134, landKm2: 128900, farmlandHa: 1834520, waterKm3: 58, fishT: 56044.1, forestKm2: 47628, oilKbd: 1.497, gasBcm: 0.002, coalKt: 6317.072, ironOreKt: 0, copperKt: 0, bauxiteKt: 970, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 9498, centreLat: 39.45, centreLon: 22.563 },
  { iso3: "RUS", name: "Russia", mapId: "russia", population: 143669648, landKm2: 16376870, farmlandHa: 121649000, waterKm3: 4312, fishT: 5018709.595, forestKm2: 8317903.8, oilKbd: 9891.875, gasBcm: 642.041, coalKt: 476207.873, ironOreKt: 91000, copperKt: 1020, bauxiteKt: 5470, rareEarthsT: 2600, lithiumT: 0, uraniumTu: 3741.46, coastal: true, coastlineKm: 75390, centreLat: 60.145, centreLon: 95.328 },
  { iso3: "TUR", name: "Turkey", mapId: "turkey", population: 85518661, landKm2: 769630, farmlandHa: 20224000, waterKm3: 227, fishT: 355994.5, forestKm2: 226886.8, oilKbd: 101.993, gasBcm: 2.259, coalKt: 78997.959, ironOreKt: 17000, copperKt: 0, bauxiteKt: 3660, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 5868, centreLat: 38.963, centreLon: 35.414 },
  { iso3: "GEO", name: "Georgia", mapId: "georgia", population: 3812518, landKm2: 69490, farmlandHa: 274480, waterKm3: 58.13, fishT: 200606, forestKm2: 31005, oilKbd: 0.24, gasBcm: 0.01, coalKt: 177.786, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 308, centreLat: 42.163, centreLon: 43.524 },
  { iso3: "ARM", name: "Armenia", mapId: "armenia", population: 3033500, landKm2: 28199.4, farmlandHa: 441600, waterKm3: 6.859, fishT: 0, forestKm2: 3340.8, oilKbd: 0, gasBcm: 0, coalKt: 0.06, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: false, coastlineKm: 0, centreLat: 40.283, centreLon: 44.94 },
  { iso3: "AZE", name: "Azerbaijan", mapId: "azerbaijan", population: 10202830, landKm2: 82650, farmlandHa: 2093200, waterKm3: 8.115, fishT: 64021.7, forestKm2: 12031.7, oilKbd: 591.136, gasBcm: 37.875, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 726, centreLat: 40.338, centreLon: 47.666 },
  { iso3: "ISR", name: "Israel", mapId: "levant", population: 10002200, landKm2: 21640, farmlandHa: 257400, waterKm3: 0.75, fishT: 2065, forestKm2: 1480, oilKbd: 18, gasBcm: 26.768, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 201, centreLat: 31.438, centreLon: 34.993 },
  { iso3: "PSE", name: "Palestine", mapId: "levant", population: 5289152, landKm2: 6025, farmlandHa: 41900, waterKm3: 0.812, fishT: 250, forestKm2: 111, oilKbd: 0, gasBcm: 0, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 41, centreLat: 31.947, centreLon: 35.25 },
  { iso3: "LBN", name: "Lebanon", mapId: "levant", population: 5805962, landKm2: 10230, farmlandHa: 110340, waterKm3: 4.8, fishT: 2705, forestKm2: 1412.2, oilKbd: 0, gasBcm: 0, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 227, centreLat: 33.918, centreLon: 35.877 },
  { iso3: "SYR", name: "Syria", mapId: "levant", population: 24672760, landKm2: 183630, farmlandHa: 4400000, waterKm3: 7.132, fishT: 4835, forestKm2: 5277.8, oilKbd: 54.153, gasBcm: 3.818, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 178, centreLat: 35.007, centreLon: 38.484 },
  { iso3: "JOR", name: "Jordan", mapId: "jordan", population: 11552876, landKm2: 88794, farmlandHa: 201000, waterKm3: 0.682, fishT: 695, forestKm2: 707, oilKbd: 0.02, gasBcm: 0.229, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 27, centreLat: 31.234, centreLon: 36.757 },
  { iso3: "IRQ", name: "Iraq", mapId: "iraq", population: 46042015, landKm2: 434130, farmlandHa: 4903800, waterKm3: 35.2, fishT: 41100, forestKm2: 6991.5, oilKbd: 4458.705, gasBcm: 11.32, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 91, centreLat: 32.993, centreLon: 43.776 },
  { iso3: "SAU", name: "Saudi Arabia", mapId: "saudi-arabia", population: 35300280, landKm2: 2149690, farmlandHa: 4300000, waterKm3: 2.4, fishT: 85324.373, forestKm2: 27740.5, oilKbd: 9208.667, gasBcm: 122.945, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 5500, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 4035, centreLat: 24.021, centreLon: 44.678 },
  { iso3: "YEM", name: "Yemen", mapId: "yemen", population: 40583164, landKm2: 527968, farmlandHa: 1140790, waterKm3: 2.1, fishT: 152430, forestKm2: 5490, oilKbd: 15, gasBcm: 0.01, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 2542, centreLat: 15.925, centreLon: 47.523 },
  { iso3: "ARE", name: "United Arab Emirates", mapId: "gulf-states", population: 10986400, landKm2: 71020, farmlandHa: 56244.1, waterKm3: 0.15, fishT: 58165, forestKm2: 3242.4, oilKbd: 3674.869, gasBcm: 59.987, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 1251, centreLat: 23.897, centreLon: 54.3 },
  { iso3: "QAT", name: "Qatar", mapId: "gulf-states", population: 2857822, landKm2: 11490, farmlandHa: 20930, waterKm3: 0.056, fishT: 20377, forestKm2: 14, oilKbd: 1293.501, gasBcm: 168.264, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 545, centreLat: 25.312, centreLon: 51.187 },
  { iso3: "BHR", name: "Bahrain", mapId: "gulf-states", population: 1588670, landKm2: 800, farmlandHa: 2100, waterKm3: 0.004, fishT: 15100, forestKm2: 38.9, oilKbd: 173.945, gasBcm: 18.382, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 246, centreLat: 26.053, centreLon: 50.547 },
  { iso3: "KWT", name: "Kuwait", mapId: "gulf-states", population: 4897263, landKm2: 17820, farmlandHa: 8000, waterKm3: 0, fishT: 2451, forestKm2: 63, oilKbd: 2549.18, gasBcm: 19.912, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 485, centreLat: 29.318, centreLon: 47.566 },
  { iso3: "OMN", name: "Oman", mapId: "oman", population: 5281538, landKm2: 309500, farmlandHa: 93320, waterKm3: 1.4, fishT: 727005.478, forestKm2: 16, oilKbd: 992.589, gasBcm: 45.316, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 2294, centreLat: 20.546, centreLon: 56.056 },
  { iso3: "IRN", name: "Iran", mapId: "iran", population: 91567738, landKm2: 1622500, farmlandHa: 15699000, waterKm3: 128.5, fishT: 789228.993, forestKm2: 107510, oilKbd: 3946.525, gasBcm: 276.653, coalKt: 1971.055, ironOreKt: 90000, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 4.86, coastal: true, coastlineKm: 3398, centreLat: 32.447, centreLon: 54.424 },
  { iso3: "KAZ", name: "Kazakhstan", mapId: "kazakhstan", population: 20592571, landKm2: 2699700, farmlandHa: 30543500, waterKm3: 64.35, fishT: 45024.7, forestKm2: 35066.1, oilKbd: 1800.033, gasBcm: 29.264, coalKt: 112888.131, ironOreKt: 37000, copperKt: 724, bauxiteKt: 4780, rareEarthsT: 0, lithiumT: 0, uraniumTu: 9361.56, coastal: true, coastlineKm: 2096, centreLat: 47.977, centreLon: 67.274 },
  { iso3: "UZB", name: "Uzbekistan", mapId: "uzbekistan", population: 36361859, landKm2: 438510, farmlandHa: 4046700, waterKm3: 16.34, fishT: 0, forestKm2: 38531.5, oilKbd: 31.104, gasBcm: 43.168, coalKt: 6286.117, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 3276.3, coastal: false, coastlineKm: 0, centreLat: 41.706, centreLon: 63.299 },
  { iso3: "TKM", name: "Turkmenistan", mapId: "turkmenistan", population: 7494498, landKm2: 469930, farmlandHa: 1640010, waterKm3: 1.405, fishT: 15955, forestKm2: 23300, oilKbd: 190.658, gasBcm: 77.6, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 1890, centreLat: 39.08, centreLon: 59.454 },
  { iso3: "KGZ", name: "Kyrgyzstan", mapId: "kyrgyzstan", population: 7221868, landKm2: 191800, farmlandHa: 1287500, waterKm3: 48.93, fishT: 0, forestKm2: 12554.2, oilKbd: 5.946, gasBcm: 0.031, coalKt: 4396.322, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: false, coastlineKm: 0, centreLat: 41.448, centreLon: 74.51 },
  { iso3: "TJK", name: "Tajikistan", mapId: "tajikistan", population: 10590927, landKm2: 138790, farmlandHa: 845300, waterKm3: 63.46, fishT: 0, forestKm2: 4242, oilKbd: 0.316, gasBcm: 0.018, coalKt: 2408.81, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: false, coastlineKm: 0, centreLat: 38.518, centreLon: 71.03 },
  { iso3: "PAK", name: "Pakistan", mapId: "pakistan", population: 251269164, landKm2: 770880, farmlandHa: 30690000, waterKm3: 55, fishT: 536745.001, forestKm2: 31716.7, oilKbd: 65.873, gasBcm: 23.986, coalKt: 15075.234, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 37.62, coastal: true, coastlineKm: 1451, centreLat: 29.836, centreLon: 69.181 },
  { iso3: "AFG", name: "Afghanistan", mapId: "afghanistan", population: 42647492, landKm2: 652230, farmlandHa: 7811000, waterKm3: 47.15, fishT: 0, forestKm2: 12094.4, oilKbd: 0, gasBcm: null, coalKt: 1175.999, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: false, coastlineKm: 0, centreLat: 33.784, centreLon: 65.936 },
  { iso3: "IND", name: "India", mapId: "india", population: 1450935791, landKm2: 2973190, farmlandHa: 153809668, waterKm3: 1446, fishT: 6356491.714, forestKm2: 726530, oilKbd: 589.974, gasBcm: 35.954, coalKt: 1012945.838, ironOreKt: 282000, copperKt: 27, bauxiteKt: 25000, rareEarthsT: 2900, lithiumT: 0, uraniumTu: 317.22, coastal: true, coastlineKm: 11061, centreLat: 22.697, centreLon: 79.528 },
  { iso3: "LKA", name: "Sri Lanka", mapId: "sri-lanka", population: 21916000, landKm2: 61860, farmlandHa: 1372000, waterKm3: 52.8, fishT: 355901.5, forestKm2: 21256.3, oilKbd: 0, gasBcm: 0, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 1993, centreLat: 7.607, centreLon: 80.706 },
  { iso3: "MDV", name: "Maldives", mapId: "sri-lanka", population: 527799, landKm2: 298, farmlandHa: 3900, waterKm3: 0.03, fishT: 107413.781, forestKm2: 37.2, oilKbd: 0, gasBcm: 0, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 547, centreLat: 4.191, centreLon: 73.508 },
  { iso3: "NPL", name: "Nepal", mapId: "himalaya", population: 29651054, landKm2: 143350, farmlandHa: 1803800, waterKm3: 198.2, fishT: 0, forestKm2: 62496.7, oilKbd: 0, gasBcm: 0, coalKt: 2.869, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: false, coastlineKm: 0, centreLat: 28.24, centreLon: 83.948 },
  { iso3: "BTN", name: "Bhutan", mapId: "himalaya", population: 791524, landKm2: 38140, farmlandHa: 100000, waterKm3: 78, fishT: 0, forestKm2: 26832.2, oilKbd: 0, gasBcm: 0, coalKt: 169.489, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: false, coastlineKm: 0, centreLat: 27.42, centreLon: 90.407 },
  { iso3: "BGD", name: "Bangladesh", mapId: "bangladesh", population: 173562364, landKm2: 130170, farmlandHa: 7877000, waterKm3: 105, fishT: 2040419, forestKm2: 18744.1, oilKbd: 3, gasBcm: 21.042, coalKt: 907.131, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 3150, centreLat: 23.87, centreLon: 90.237 },
  { iso3: "CHN", name: "China", mapId: "china", population: 1408975000, landKm2: 9388210, farmlandHa: 108465620, waterKm3: 2812.9, fishT: 13262322.001, forestKm2: 2255420, oilKbd: 4234.027, gasBcm: 258.444, coalKt: 4402501.222, ironOreKt: 293000, copperKt: 1840, bauxiteKt: 80500, rareEarthsT: 270000, lithiumT: 41400, uraniumTu: 1125.46, coastal: true, coastlineKm: 16419, centreLat: 35.964, centreLon: 103.161 },
  { iso3: "MNG", name: "Mongolia", mapId: "mongolia", population: 3524788, landKm2: 1558500.846, farmlandHa: 1123166, waterKm3: 34.8, fishT: 0, forestKm2: 141783.3, oilKbd: 14.375, gasBcm: 0, coalKt: 82637.775, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 10.7, coastal: false, coastlineKm: 0, centreLat: 46.734, centreLon: 103.139 },
  { iso3: "KOR", name: "South Korea", mapId: "korea", population: 51751065, landKm2: 97600, farmlandHa: 1302000, waterKm3: 64.85, fishT: 1273390.617, forestKm2: 62829, oilKbd: 0, gasBcm: 0, coalKt: 544, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 4877, centreLat: 36.447, centreLon: 127.865 },
  { iso3: "PRK", name: "North Korea", mapId: "korea", population: 26498823, landKm2: 120410, farmlandHa: 2295000, waterKm3: 67, fishT: 208365, forestKm2: 77165.7, oilKbd: 0, gasBcm: 0, coalKt: 23004.557, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 2149, centreLat: 40.13, centreLon: 127.154 },
  { iso3: "JPN", name: "Japan", mapId: "japan", population: 123975371, landKm2: 364500, farmlandHa: 4023000, waterKm3: 430, fishT: 2848387.355, forestKm2: 249102, oilKbd: 3.172, gasBcm: 1.903, coalKt: 518.222, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 1.68, coastal: true, coastlineKm: 15508, centreLat: 36.603, centreLon: 137.866 },
  { iso3: "MMR", name: "Myanmar", mapId: "myanmar", population: 54500091, landKm2: 652670, farmlandHa: 11026148.8, waterKm3: 1002.8, fishT: 1736760, forestKm2: 273850.3, oilKbd: 5.725, gasBcm: 12.871, coalKt: 3507.968, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 27000, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 6341, centreLat: 21.132, centreLon: 96.487 },
  { iso3: "THA", name: "Thailand", mapId: "thailand", population: 71668011, landKm2: 510890, farmlandHa: 15728810, waterKm3: 224.51, fishT: 1653591.61, forestKm2: 197855, oilKbd: 153.031, gasBcm: 26.984, coalKt: 12812, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 2100, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 3881, centreLat: 15.092, centreLon: 101.01 },
  { iso3: "KHM", name: "Cambodia", mapId: "cambodia", population: 17638801, landKm2: 176520, farmlandHa: 4120140, waterKm3: 120.6, fishT: 606654, forestKm2: 66419, oilKbd: 0, gasBcm: 0, coalKt: 28.815, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 796, centreLat: 12.714, centreLon: 104.904 },
  { iso3: "LAO", name: "Laos", mapId: "laos", population: 7769819, landKm2: 230800, farmlandHa: 1224000, waterKm3: 190.4, fishT: 0, forestKm2: 130713.7, oilKbd: 0, gasBcm: 0, coalKt: 20168.913, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: false, coastlineKm: 0, centreLat: 18.477, centreLon: 103.774 },
  { iso3: "VNM", name: "Vietnam", mapId: "vietnam", population: 100987686, landKm2: 313429, farmlandHa: 6728480, waterKm3: 359.42, fishT: 3433838.54, forestKm2: 147675.1, oilKbd: 162.81, gasBcm: 5.996, coalKt: 44648.584, ironOreKt: 0, copperKt: 0, bauxiteKt: 3710, rareEarthsT: 300, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 5794, centreLat: 16.549, centreLon: 106.352 },
  { iso3: "MYS", name: "Malaysia", mapId: "malaysia-singapore-brunei", population: 35557673, landKm2: 328550, farmlandHa: 850400, waterKm3: 580, fishT: 1405587.33, forestKm2: 189447.4, oilKbd: 478.344, gasBcm: 81.569, coalKt: 3331.192, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 140, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 5278, centreLat: 3.612, centreLon: 114.715 },
  { iso3: "SGP", name: "Singapore", mapId: "malaysia-singapore-brunei", population: 6036860, landKm2: 724.8, farmlandHa: 560, waterKm3: 0.6, fishT: 373.95, forestKm2: 158, oilKbd: 0, gasBcm: 0, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 97, centreLat: 1.359, centreLon: 103.813 },
  { iso3: "BRN", name: "Brunei", mapId: "malaysia-singapore-brunei", population: 462721, landKm2: 5270, farmlandHa: 4000, waterKm3: 8.5, fishT: 16386.5, forestKm2: 3800, oilKbd: 94.324, gasBcm: 10.379, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 184, centreLat: 4.493, centreLon: 114.598 },
  { iso3: "IDN", name: "Indonesia", mapId: "indonesia", population: 283487931, landKm2: 1892410.1, farmlandHa: 17693660, waterKm3: 2018.7, fishT: 7817069.965, forestKm2: 958878.2, oilKbd: 581.981, gasBcm: 68.448, coalKt: 836000, ironOreKt: 0, copperKt: 1010, bauxiteKt: 9900, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 52569, centreLat: -0.191, centreLon: 114.02 },
  { iso3: "TLS", name: "Timor-Leste", mapId: "indonesia", population: 1400638, landKm2: 14870, farmlandHa: 111500, waterKm3: 8.215, fishT: 7875.81, forestKm2: 10551.8, oilKbd: 2, gasBcm: 0, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 702, centreLat: -8.804, centreLon: 125.937 },
  { iso3: "PNG", name: "Papua New Guinea", mapId: "papua-new-guinea", population: 10576502, landKm2: 452860, farmlandHa: 330000, waterKm3: 801, fishT: 342808.244, forestKm2: 340327.1, oilKbd: 32.279, gasBcm: 11.407, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 11264, centreLat: -6.605, centreLon: 144.239 },
  { iso3: "PHL", name: "Philippines", mapId: "philippines", population: 115843670, landKm2: 298170, farmlandHa: 5590000, waterKm3: 479, fishT: 1626912.599, forestKm2: 73961.9, oilKbd: 0.518, gasBcm: 1.843, coalKt: 14939.452, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 17397, centreLat: 15.942, centreLon: 121.423 },
  { iso3: "MAR", name: "Morocco", mapId: "morocco", population: 38081173, landKm2: 446300, farmlandHa: 7067620, waterKm3: 29, fishT: 1426660.849, forestKm2: 56950.3, oilKbd: 0.025, gasBcm: 0.043, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 2715, centreLat: 29.708, centreLon: -8.665 },
  { iso3: "ESH", name: "Western Sahara", mapId: "morocco", population: 0, landKm2: 0, farmlandHa: 0, waterKm3: 0, fishT: 0, forestKm2: 0, oilKbd: 0, gasBcm: 0, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 75, centreLat: 24.204, centreLon: -12.265 },
  { iso3: "DZA", name: "Algeria", mapId: "algeria", population: 46814308, landKm2: 2381740, farmlandHa: 7531000, waterKm3: 11.247, fishT: 91272.208, forestKm2: 16920.3, oilKbd: 1119.617, gasBcm: 103.679, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 1204, centreLat: 27.977, centreLon: 2.644 },
  { iso3: "TUN", name: "Tunisia", mapId: "tunisia", population: 12277109, landKm2: 155360, farmlandHa: 2772200, waterKm3: 4.195, fishT: 86030, forestKm2: 6897.9, oilKbd: 26.984, gasBcm: 1.054, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 1388, centreLat: 34.086, centreLon: 9.553 },
  { iso3: "LBY", name: "Libya", mapId: "libya", population: 7381023, landKm2: 1759540, farmlandHa: 1720000, waterKm3: 0.7, fishT: 33098.863, forestKm2: 2056.6, oilKbd: 1163.273, gasBcm: 11.418, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 1780, centreLat: 26.947, centreLon: 18.057 },
  { iso3: "EGY", name: "Egypt", mapId: "egypt", population: 116538258, landKm2: 995450, farmlandHa: 3274000, waterKm3: 1, fishT: 425501, forestKm2: 41, oilKbd: 536.85, gasBcm: 47.425, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 4074, centreLat: 26.427, centreLon: 29.882 },
  { iso3: "MRT", name: "Mauritania", mapId: "mauritania", population: 5169395, landKm2: 1030700, farmlandHa: 450000, waterKm3: 0.4, fishT: 640321.907, forestKm2: 10165, oilKbd: 0, gasBcm: 0, coalKt: 0, ironOreKt: 14300, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 1014, centreLat: 20.198, centreLon: -10.362 },
  { iso3: "MLI", name: "Mali", mapId: "mali", population: 24478595, landKm2: 1220190, farmlandHa: 6707554.3, waterKm3: 60, fishT: 0, forestKm2: 105798, oilKbd: 0, gasBcm: 0, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 770, uraniumTu: 0, coastal: false, coastlineKm: 0, centreLat: 17.279, centreLon: -3.603 },
  { iso3: "BFA", name: "Burkina Faso", mapId: "burkina-faso", population: 23548781, landKm2: 273600, farmlandHa: 7907390, waterKm3: 12.5, fishT: 0, forestKm2: 33568.3, oilKbd: 0, gasBcm: 0, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: false, coastlineKm: 0, centreLat: 12.264, centreLon: -1.761 },
  { iso3: "NER", name: "Niger", mapId: "niger", population: 27032412, landKm2: 1266700, farmlandHa: 17723210, waterKm3: 3.5, fishT: 0, forestKm2: 10600.2, oilKbd: 30.568, gasBcm: 0.027, coalKt: 193.632, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 3169.38, coastal: false, coastlineKm: 0, centreLat: 17.377, centreLon: 9.325 },
  { iso3: "TCD", name: "Chad", mapId: "chad", population: 20299123, landKm2: 1259200, farmlandHa: 5300000, waterKm3: 15, fishT: 0, forestKm2: 37392.3, oilKbd: 127.254, gasBcm: 0, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: false, coastlineKm: 0, centreLat: 15.262, centreLon: 18.626 },
  { iso3: "SEN", name: "Senegal", mapId: "senegal", population: 18501984, landKm2: 192530, farmlandHa: 3830000, waterKm3: 25.8, fishT: 500076.971, forestKm2: 86648.6, oilKbd: 36.38, gasBcm: 0.035, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 1259, centreLat: 14.362, centreLon: -14.467 },
  { iso3: "GMB", name: "Gambia", mapId: "senegal", population: 2759988, landKm2: 10120, farmlandHa: 588000, waterKm3: 3, fishT: 55075, forestKm2: 2160, oilKbd: 0, gasBcm: 0, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 498, centreLat: 13.45, centreLon: -15.398 },
  { iso3: "CPV", name: "Cabo Verde", mapId: "senegal", population: 524877, landKm2: 4030, farmlandHa: 72430, waterKm3: 0.3, fishT: 5546.933, forestKm2: 504.4, oilKbd: 0, gasBcm: 0, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 852, centreLat: 15.082, centreLon: -23.637 },
  { iso3: "GIN", name: "Guinea", mapId: "guinea", population: 14754785, landKm2: 245720, farmlandHa: 6070500, waterKm3: 226, fishT: 384261, forestKm2: 49243.1, oilKbd: 0, gasBcm: 0, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 142000, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 884, centreLat: 10.43, centreLon: -10.937 },
  { iso3: "GNB", name: "Guinea-Bissau", mapId: "guinea-bissau", population: 2201352, landKm2: 28120, farmlandHa: 453350, waterKm3: 16, fishT: 54110, forestKm2: 21038.3, oilKbd: 0, gasBcm: 0, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 1927, centreLat: 12.056, centreLon: -14.929 },
  { iso3: "SLE", name: "Sierra Leone", mapId: "sierra-leone", population: 8642022, landKm2: 72180, farmlandHa: 1584000, waterKm3: 160, fishT: 208810, forestKm2: 24560, oilKbd: 0, gasBcm: 0, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 977, centreLat: 8.571, centreLon: -11.787 },
  { iso3: "LBR", name: "Liberia", mapId: "liberia", population: 5612817, landKm2: 96320, farmlandHa: 500000, waterKm3: 200, fishT: 26764.442, forestKm2: 63671, oilKbd: 0, gasBcm: 0, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 606, centreLat: 6.45, centreLon: -9.318 },
  { iso3: "CIV", name: "Côte d'Ivoire", mapId: "cote-divoire", population: 31934230, landKm2: 318000, farmlandHa: 4980080, waterKm3: 76.84, fishT: 85494.248, forestKm2: 38549.5, oilKbd: 36.207, gasBcm: 2.686, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 1275, centreLat: 7.623, centreLon: -5.57 },
  { iso3: "GHA", name: "Ghana", mapId: "ghana", population: 34427414, landKm2: 227533, farmlandHa: 4709900, waterKm3: 30.3, fishT: 496158.661, forestKm2: 70206.4, oilKbd: 187.751, gasBcm: 3.416, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 590, centreLat: 7.947, centreLon: -1.216 },
  { iso3: "TGO", name: "Togo", mapId: "togo", population: 8406558, landKm2: 54390, farmlandHa: 2650000, waterKm3: 11.5, fishT: 20322.521, forestKm2: 12214.2, oilKbd: 0, gasBcm: 0, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 50, centreLat: 8.522, centreLon: 0.964 },
  { iso3: "BEN", name: "Benin", mapId: "benin", population: 14462724, landKm2: 112760, farmlandHa: 3646250, waterKm3: 10.3, fishT: 61561.1, forestKm2: 31706.5, oilKbd: 0, gasBcm: 0, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 122, centreLat: 9.634, centreLon: 2.328 },
  { iso3: "NGA", name: "Nigeria", mapId: "nigeria", population: 232679478, landKm2: 910770, farmlandHa: 37184030, waterKm3: 221, fishT: 855310, forestKm2: 172568.4, oilKbd: 1488.87, gasBcm: 39.089, coalKt: 1262.105, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 1500, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 2192, centreLat: 9.582, centreLon: 8.078 },
  { iso3: "SDN", name: "Sudan", mapId: "sudan", population: 50448963, landKm2: 1868000, farmlandHa: 20995000, waterKm3: 4, fishT: 42060, forestKm2: 221545.4, oilKbd: 37.489, gasBcm: 0, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 769, centreLat: 15.922, centreLon: 29.89 },
  { iso3: "SSD", name: "South Sudan", mapId: "south-sudan", population: 11943408, landKm2: 631930, farmlandHa: 2394700, waterKm3: 26, fishT: 0, forestKm2: 71585, oilKbd: 78.907, gasBcm: 0, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: false, coastlineKm: 0, centreLat: 7.276, centreLon: 30.308 },
  { iso3: "ETH", name: "Ethiopia", mapId: "ethiopia", population: 132059767, landKm2: 1122134.8, farmlandHa: 16399970, waterKm3: 122, fishT: 0, forestKm2: 267510.2, oilKbd: 0, gasBcm: 0, coalKt: 1073.389, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: false, coastlineKm: 0, centreLat: 8.603, centreLon: 39.604 },
  { iso3: "ERI", name: "Eritrea", mapId: "eritrea-djibouti", population: 3535603, landKm2: 120800, farmlandHa: 690000, waterKm3: 2.8, fishT: 2459.396, forestKm2: 14480, oilKbd: 0, gasBcm: 0, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 1425, centreLat: 15.349, centreLon: 38.857 },
  { iso3: "DJI", name: "Djibouti", mapId: "eritrea-djibouti", population: 1168722, landKm2: 23180, farmlandHa: 3617, waterKm3: 0.3, fishT: 3386.9, forestKm2: 59.2, oilKbd: 0, gasBcm: 0, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 319, centreLat: 11.749, centreLon: 42.566 },
  { iso3: "SOM", name: "Somalia", mapId: "somalia", population: 19009151, landKm2: 627340, farmlandHa: 1100000, waterKm3: 6, fishT: 97871, forestKm2: 49057, oilKbd: 0, gasBcm: 0, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 2445, centreLat: 4.732, centreLon: 45.68 },
  { iso3: "CMR", name: "Cameroon", mapId: "cameroon", population: 29123744, landKm2: 472710, farmlandHa: 6200000, waterKm3: 273, fishT: 236100, forestKm2: 192601.8, oilKbd: 61.497, gasBcm: 2.488, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 790, centreLat: 5.681, centreLon: 12.73 },
  { iso3: "CAF", name: "Central African Republic", mapId: "central-african-republic", population: 5330690, landKm2: 622980, farmlandHa: 1800000, waterKm3: 141, fishT: 0, forestKm2: 451413.9, oilKbd: 0, gasBcm: 0, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: false, coastlineKm: 0, centreLat: 6.561, centreLon: 20.459 },
  { iso3: "GAB", name: "Gabon", mapId: "gabon", population: 2538952, landKm2: 257670, farmlandHa: 325000, waterKm3: 164, fishT: 30140, forestKm2: 235620.4, oilKbd: 215.027, gasBcm: 0.477, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 508.06, coastal: true, coastlineKm: 1901, centreLat: -0.591, centreLon: 11.791 },
  { iso3: "STP", name: "São Tomé and Príncipe", mapId: "gabon", population: 235536, landKm2: 960, farmlandHa: 4000, waterKm3: 2.18, fishT: 5730.473, forestKm2: 552.5, oilKbd: 0, gasBcm: 0, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 185, centreLat: 0.236, centreLon: 6.608 },
  { iso3: "GNQ", name: "Equatorial Guinea", mapId: "equatorial-guinea", population: 1892516, landKm2: 28051.5, farmlandHa: 53000, waterKm3: 26, fishT: 7253.452, forestKm2: 24149.8, oilKbd: 86.727, gasBcm: 6.651, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 495, centreLat: 1.565, centreLon: 10.467 },
  { iso3: "COG", name: "Republic of the Congo", mapId: "congo", population: 6332961, landKm2: 341500, farmlandHa: 550000, waterKm3: 222, fishT: 53691.387, forestKm2: 218398, oilKbd: 247.123, gasBcm: 1.472, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 176, centreLat: -0.838, centreLon: 15.223 },
  { iso3: "COD", name: "DR Congo", mapId: "dr-congo", population: 109276265, landKm2: 2267050, farmlandHa: 16515660, waterKm3: 900, fishT: 265975, forestKm2: 1394719.4, oilKbd: 17, gasBcm: 0, coalKt: 0, ironOreKt: 0, copperKt: 2990, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 512, coastal: true, coastlineKm: 211, centreLat: -2.861, centreLon: 23.624 },
  { iso3: "KEN", name: "Kenya", mapId: "kenya", population: 56432944, landKm2: 580880, farmlandHa: 6687840, waterKm3: 20.7, fishT: 139793.439, forestKm2: 38493.4, oilKbd: 0, gasBcm: 0, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 827, centreLat: 0.551, centreLon: 37.82 },
  { iso3: "UGA", name: "Uganda", mapId: "uganda", population: 50015092, landKm2: 200520, farmlandHa: 8751320, waterKm3: 39, fishT: 0, forestKm2: 23957.7, oilKbd: 0, gasBcm: 0, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: false, coastlineKm: 0, centreLat: 1.275, centreLon: 32.366 },
  { iso3: "RWA", name: "Rwanda", mapId: "rwanda", population: 14256567, landKm2: 23762.988, farmlandHa: 1162418, waterKm3: 9.5, fishT: 0, forestKm2: 6200.7, oilKbd: 0, gasBcm: 0.021, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: false, coastlineKm: 0, centreLat: -1.993, centreLon: 29.919 },
  { iso3: "BDI", name: "Burundi", mapId: "burundi", population: 14047786, landKm2: 25680, farmlandHa: 1121130, waterKm3: 10.06, fishT: 0, forestKm2: 2796.4, oilKbd: 0, gasBcm: 0, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: false, coastlineKm: 0, centreLat: -3.357, centreLon: 29.875 },
  { iso3: "TZA", name: "Tanzania", mapId: "tanzania", population: 68560157, landKm2: 884000, farmlandHa: 13701800, waterKm3: 84, fishT: 530932.607, forestKm2: 438690, oilKbd: 0, gasBcm: 1.549, coalKt: 930.551, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 1916, centreLat: -6.262, centreLon: 34.785 },
  { iso3: "MDG", name: "Madagascar", mapId: "madagascar", population: 31964956, landKm2: 581800, farmlandHa: 3000000, waterKm3: 337, fishT: 149869.43, forestKm2: 100463.6, oilKbd: 0, gasBcm: 0, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 1400, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 5453, centreLat: -19.314, centreLon: 46.738 },
  { iso3: "SYC", name: "Seychelles", mapId: "madagascar", population: 121354, landKm2: 457, farmlandHa: 150, waterKm3: null, fishT: 135662.615, forestKm2: 267.4, oilKbd: 0, gasBcm: 0, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 394, centreLat: -4.676, centreLon: 55.467 },
  { iso3: "COM", name: "Comoros", mapId: "madagascar", population: 866628, landKm2: 1869.7, farmlandHa: 55350, waterKm3: 1.2, fishT: 17727.789, forestKm2: 332.7, oilKbd: 0, gasBcm: 0, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 344, centreLat: -11.655, centreLon: 43.34 },
  { iso3: "MUS", name: "Mauritius", mapId: "madagascar", population: 1245779, landKm2: 2000, farmlandHa: 70620, waterKm3: 2.751, fishT: 38021.932, forestKm2: 382.9, oilKbd: 0, gasBcm: 0, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 251, centreLat: -20.279, centreLon: 57.57 },
  { iso3: "AGO", name: "Angola", mapId: "angola", population: 37885849, landKm2: 1246700, farmlandHa: 4567300, waterKm3: 148, fishT: 610036.39, forestKm2: 637723.6, oilKbd: 1135.795, gasBcm: 5.93, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 1892, centreLat: -12.293, centreLon: 17.57 },
  { iso3: "NAM", name: "Namibia", mapId: "namibia", population: 3030131, landKm2: 823290, farmlandHa: 798490, waterKm3: 6.16, fishT: 381230.096, forestKm2: 80436, oilKbd: 0, gasBcm: 0, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 3466.34, coastal: true, coastlineKm: 1511, centreLat: -22.053, centreLon: 17.196 },
  { iso3: "ZMB", name: "Zambia", mapId: "zambia", population: 21314956, landKm2: 743390, farmlandHa: 3800000, waterKm3: 80.2, fishT: 0, forestKm2: 449714.5, oilKbd: 0, gasBcm: 0, coalKt: 2019.196, ironOreKt: 0, copperKt: 823, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 1.72, coastal: false, coastlineKm: 0, centreLat: -13.438, centreLon: 27.812 },
  { iso3: "MWI", name: "Malawi", mapId: "malawi", population: 21655286, landKm2: 94280, farmlandHa: 4000000, waterKm3: 16.14, fishT: 0, forestKm2: 20737, oilKbd: 0, gasBcm: 0, coalKt: 32.495, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: false, coastlineKm: 0, centreLat: -13.204, centreLon: 34.283 },
  { iso3: "ZWE", name: "Zimbabwe", mapId: "zimbabwe", population: 16634373, landKm2: 386850, farmlandHa: 4020410, waterKm3: 12.26, fishT: 0, forestKm2: 138190.1, oilKbd: 0, gasBcm: 0, coalKt: 5692.731, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 20000, uraniumTu: 0, coastal: false, coastlineKm: 0, centreLat: -18.987, centreLon: 29.85 },
  { iso3: "MOZ", name: "Mozambique", mapId: "mozambique", population: 34631766, landKm2: 786380, farmlandHa: 8279500, waterKm3: 100.3, fishT: 495725.06, forestKm2: 325099.3, oilKbd: 0, gasBcm: 10.447, coalKt: 16187.106, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 3851, centreLat: -17.177, centreLon: 35.598 },
  { iso3: "ZAF", name: "South Africa", mapId: "south-africa", population: 64007187, landKm2: 1213090, farmlandHa: 12000000, waterKm3: 44.8, fishT: 521938.107, forestKm2: 227938.5, oilKbd: 0.454, gasBcm: 0.058, coalKt: 235966.335, ironOreKt: 64000, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 3248.04, coastal: true, coastlineKm: 3070, centreLat: -28.912, centreLon: 25.187 },
  { iso3: "LSO", name: "Lesotho", mapId: "south-africa", population: 2337423, landKm2: 30360, farmlandHa: 577000, waterKm3: 5.23, fishT: 0, forestKm2: 345.2, oilKbd: 0, gasBcm: 0, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: false, coastlineKm: 0, centreLat: -29.578, centreLon: 28.23 },
  { iso3: "SWZ", name: "Eswatini", mapId: "south-africa", population: 1242822, landKm2: 17200, farmlandHa: 177000, waterKm3: 2.64, fishT: 0, forestKm2: 4345.7, oilKbd: 0, gasBcm: 0, coalKt: 354.063, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: false, coastlineKm: 0, centreLat: -26.561, centreLon: 31.48 },
  { iso3: "BWA", name: "Botswana", mapId: "botswana", population: 2521139, landKm2: 566730, farmlandHa: 260000, waterKm3: 2.4, fishT: 0, forestKm2: 157302, oilKbd: 0, gasBcm: 0, coalKt: 2679.6, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: false, coastlineKm: 0, centreLat: -22.154, centreLon: 23.81 },
  { iso3: "CAN", name: "Canada", mapId: "canada", population: 41262329, landKm2: 8788700, farmlandHa: 38064000, waterKm3: 2850, fishT: 681733.093, forestKm2: 3688286.7, oilKbd: 4776.393, gasBcm: 198.952, coalKt: 42983.31, ironOreKt: 70000, copperKt: 515, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 4820, uraniumTu: 11603.74, coastal: true, coastlineKm: 137002, centreLat: 56.795, centreLon: -98.944 },
  { iso3: "USA", name: "United States", mapId: "usa", population: 340003797, landKm2: 9147420, farmlandHa: 151553420, waterKm3: 2818, fishT: 4213780, forestKm2: 3089670, oilKbd: 13266.821, gasBcm: 1068.251, coalKt: 464968.761, ironOreKt: 45100, copperKt: 1050, bauxiteKt: null, rareEarthsT: 45500, lithiumT: null, uraniumTu: 7548.56, coastal: true, coastlineKm: 68197, centreLat: 39.122, centreLon: -98.92 },
  { iso3: "MEX", name: "Mexico", mapId: "mexico", population: 130861007, landKm2: 1943950, farmlandHa: 20000788.3, waterKm3: 409, fishT: 1920827.116, forestKm2: 663933.6, oilKbd: 1841.778, gasBcm: 31.284, coalKt: 5692.772, ironOreKt: 7800, copperKt: 717, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0.98, coastal: true, coastlineKm: 15614, centreLat: 23.782, centreLon: -102.141 },
  { iso3: "GTM", name: "Guatemala", mapId: "guatemala-belize", population: 18406359, landKm2: 107160, farmlandHa: 1875930, waterKm3: 109.2, fishT: 14207.616, forestKm2: 35488.4, oilKbd: 5.817, gasBcm: 0.072, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 404, centreLat: 15.69, centreLon: -90.362 },
  { iso3: "BLZ", name: "Belize", mapId: "guatemala-belize", population: 417072, landKm2: 22810, farmlandHa: 104000, waterKm3: 15.26, fishT: 208919.405, forestKm2: 13225.8, oilKbd: 0.787, gasBcm: 0, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 786, centreLat: 17.199, centreLon: -88.705 },
  { iso3: "HND", name: "Honduras", mapId: "honduras", population: 10825703, landKm2: 111890, farmlandHa: 1018000, waterKm3: 90.66, fishT: 21603.652, forestKm2: 59115.5, oilKbd: 0, gasBcm: 0, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 1506, centreLat: 14.817, centreLon: -86.628 },
  { iso3: "SLV", name: "El Salvador", mapId: "el-salvador", population: 6338193, landKm2: 20720, farmlandHa: 721000, waterKm3: 15.63, fishT: 57123.15, forestKm2: 6840, oilKbd: 0, gasBcm: 0, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 458, centreLat: 13.736, centreLon: -88.872 },
  { iso3: "NIC", name: "Nicaragua", mapId: "nicaragua", population: 6916140, landKm2: null, farmlandHa: null, waterKm3: 156.21, fishT: 58165, forestKm2: null, oilKbd: 0, gasBcm: 0, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 1374, centreLat: 12.841, centreLon: -85.036 },
  { iso3: "CRI", name: "Costa Rica", mapId: "costa-rica", population: 5129910, landKm2: 50560, farmlandHa: 167133.4, waterKm3: 113, fishT: 32140.308, forestKm2: 29861.2, oilKbd: 0, gasBcm: 0, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 1458, centreLat: 9.974, centreLon: -84.19 },
  { iso3: "PAN", name: "Panama", mapId: "panama", population: 4515577, landKm2: 74180, farmlandHa: 498049.4, waterKm3: 136.6, fishT: 276798.857, forestKm2: 46176.2, oilKbd: 0, gasBcm: 0, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 3395, centreLat: 8.522, centreLon: -80.107 },
  { iso3: "CUB", name: "Cuba", mapId: "caribbean", population: 10979783, landKm2: 103800, farmlandHa: 2908600, waterKm3: 38.12, fishT: 8682.5, forestKm2: 36201.9, oilKbd: 28.236, gasBcm: 0.97, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 5723, centreLat: 21.608, centreLon: -78.928 },
  { iso3: "JAM", name: "Jamaica", mapId: "caribbean", population: 2839175, landKm2: 10830, farmlandHa: 125000, waterKm3: 10.823, fishT: 12769.824, forestKm2: 6124.2, oilKbd: 0, gasBcm: 0, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 5890, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 642, centreLat: 18.155, centreLon: -77.318 },
  { iso3: "HTI", name: "Haiti", mapId: "caribbean", population: 11772557, landKm2: 27560, farmlandHa: 1005000, waterKm3: 13.007, fishT: 16430, forestKm2: 3707, oilKbd: 0, gasBcm: 0, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 1478, centreLat: 18.933, centreLon: -72.679 },
  { iso3: "DOM", name: "Dominican Republic", mapId: "caribbean", population: 11427557, landKm2: 48198.02, farmlandHa: 1043770, waterKm3: 23.5, fishT: 19844.363, forestKm2: 22508.4, oilKbd: 0, gasBcm: 0, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 1296, centreLat: 18.898, centreLon: -70.5 },
  { iso3: "BHS", name: "Bahamas", mapId: "caribbean", population: 401283, landKm2: 10010, farmlandHa: 8000, waterKm3: 0.7, fishT: 8880, forestKm2: 5098.6, oilKbd: 0, gasBcm: 0, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 3810, centreLat: 24.703, centreLon: -78.04 },
  { iso3: "COL", name: "Colombia", mapId: "colombia", population: 52886363, landKm2: 1109500, farmlandHa: 2944240, waterKm3: 2145, fishT: 493550, forestKm2: 595901.4, oilKbd: 772.693, gasBcm: 10.595, coalKt: 57360.409, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 3567, centreLat: 3.895, centreLon: -73.087 },
  { iso3: "VEN", name: "Venezuela", mapId: "venezuela", population: 28405543, landKm2: 882050, farmlandHa: 2600000, waterKm3: 805, fishT: 202663.118, forestKm2: 471375.3, oilKbd: 863.47, gasBcm: 25.43, coalKt: 314.734, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 5489, centreLat: 7.105, centreLon: -66.167 },
  { iso3: "GUY", name: "Guyana", mapId: "guyana", population: 831087, landKm2: 211140, farmlandHa: 94830, waterKm3: 241, fishT: 36920, forestKm2: 183848.2, oilKbd: 617.35, gasBcm: 0, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 827, centreLat: 4.788, centreLon: -58.977 },
  { iso3: "SUR", name: "Suriname", mapId: "suriname", population: 634431, landKm2: 160507.61, farmlandHa: 55000, waterKm3: 99, fishT: 32146.927, forestKm2: 146924.5, oilKbd: 13.011, gasBcm: 0.007, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 609, centreLat: 4.13, centreLon: -55.911 },
  { iso3: "ECU", name: "Ecuador", mapId: "ecuador", population: 18135478, landKm2: 248360, farmlandHa: 929403.8, waterKm3: 442.4, fishT: 784914.818, forestKm2: 123404.7, oilKbd: 475.284, gasBcm: 0.305, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 2600, centreLat: -1.448, centreLon: -78.387 },
  { iso3: "PER", name: "Peru", mapId: "peru", population: 34217848, landKm2: 1280000, farmlandHa: 3916850, waterKm3: 1641, fishT: 5764700.904, forestKm2: 674591, oilKbd: 40.631, gasBcm: 14.448, coalKt: 1904.536, ironOreKt: 19800, copperKt: 2740, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 2653, centreLat: -9.098, centreLon: -74.402 },
  { iso3: "BOL", name: "Bolivia", mapId: "bolivia", population: 12413315, landKm2: 1087959.02, farmlandHa: 6053650, waterKm3: 303.5, fishT: 0, forestKm2: 546100.3, oilKbd: 20.707, gasBcm: 10.858, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: false, coastlineKm: 0, centreLat: -16.662, centreLon: -64.704 },
  { iso3: "CHL", name: "Chile", mapId: "chile", population: 19764771, landKm2: 742031.98, farmlandHa: 1409900, waterKm3: 885, fishT: 2527787.393, forestKm2: 181667.8, oilKbd: 2.107, gasBcm: 1.466, coalKt: 24.27, ironOreKt: 18000, copperKt: 5510, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 48900, uraniumTu: 0, coastal: true, coastlineKm: 31347, centreLat: -34.1, centreLon: -70.881 },
  { iso3: "BRA", name: "Brazil", mapId: "brazil", population: 211998573, landKm2: 8358140, farmlandHa: 55642000, waterKm3: 5661, fishT: 720403.886, forestKm2: 4893426.9, oilKbd: 3356.467, gasBcm: 22.136, coalKt: 6078.811, ironOreKt: 428000, copperKt: 0, bauxiteKt: 33000, rareEarthsT: 560, lithiumT: 10200, uraniumTu: 90.1, coastal: true, coastlineKm: 18760, centreLat: -10.583, centreLon: -53.281 },
  { iso3: "ARG", name: "Argentina", mapId: "argentina", population: 45696159, landKm2: 2736690, farmlandHa: 46841935, waterKm3: 292, fishT: 905929.907, forestKm2: 467775.2, oilKbd: 700.779, gasBcm: 46.78, coalKt: 2, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 13800, uraniumTu: 51.64, coastal: true, coastlineKm: 5916, centreLat: -34.476, centreLon: -64.762 },
  { iso3: "URY", name: "Uruguay", mapId: "uruguay", population: 3386588, landKm2: 175016, farmlandHa: 2169092, waterKm3: 92.2, fishT: 48354.921, forestKm2: 20056.1, oilKbd: 0, gasBcm: 0, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 868, centreLat: -32.784, centreLon: -56.025 },
  { iso3: "PRY", name: "Paraguay", mapId: "paraguay", population: 6929153, landKm2: 396012.03, farmlandHa: 4561000, waterKm3: 117, fishT: 0, forestKm2: 144611, oilKbd: 0, gasBcm: 0, coalKt: 0, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: false, coastlineKm: 0, centreLat: -23.195, centreLon: -58.445 },
  { iso3: "AUS", name: "Australia", mapId: "australia", population: 27194286, landKm2: 7688287, farmlandHa: 31265000, waterKm3: 492, fishT: 227276.61, forestKm2: 1335075, oilKbd: 270.393, gasBcm: 152.176, coalKt: 455759.71, ironOreKt: 982000, copperKt: 765, bauxiteKt: 100000, rareEarthsT: 29000, lithiumT: 82700, uraniumTu: 4990.62, coastal: true, coastlineKm: 33974, centreLat: -25.279, centreLon: 134.184 },
  { iso3: "NZL", name: "New Zealand", mapId: "new-zealand", population: 5290000, landKm2: 263310, farmlandHa: 522000, waterKm3: 327, fishT: 324446.638, forestKm2: 102354.8, oilKbd: 6.824, gasBcm: 3.344, coalKt: 2509.426, ironOreKt: 0, copperKt: 0, bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0, coastal: true, coastlineKm: 10038, centreLat: -43.944, centreLon: 170.603 },
];

/** Values the sources should have but do not; the owner decides each one. */
export const missingValues: readonly { name: string; field: string; source: string; hint: string }[] = [
  {
    "name": "Monaco",
    "field": "farmlandHa",
    "source": "World Bank AG.LND.ARBL.HA",
    "hint": "no value in any year"
  },
  {
    "name": "Monaco",
    "field": "waterKm3",
    "source": "World Bank ER.H2O.INTR.K3",
    "hint": "no value in any year"
  },
  {
    "name": "Monaco",
    "field": "forestKm2",
    "source": "World Bank AG.LND.FRST.K2",
    "hint": "latest: 0 (2023)"
  },
  {
    "name": "Liechtenstein",
    "field": "waterKm3",
    "source": "World Bank ER.H2O.INTR.K3",
    "hint": "no value in any year"
  },
  {
    "name": "San Marino",
    "field": "waterKm3",
    "source": "World Bank ER.H2O.INTR.K3",
    "hint": "no value in any year"
  },
  {
    "name": "Greenland",
    "field": "farmlandHa",
    "source": "World Bank AG.LND.ARBL.HA",
    "hint": "no value in any year"
  },
  {
    "name": "Greenland",
    "field": "waterKm3",
    "source": "World Bank ER.H2O.INTR.K3",
    "hint": "no value in any year"
  },
  {
    "name": "Kosovo",
    "field": "landKm2",
    "source": "World Bank AG.LND.TOTL.K2",
    "hint": "no value in any year"
  },
  {
    "name": "Kosovo",
    "field": "waterKm3",
    "source": "World Bank ER.H2O.INTR.K3",
    "hint": "no value in any year"
  },
  {
    "name": "Kosovo",
    "field": "forestKm2",
    "source": "World Bank AG.LND.FRST.K2",
    "hint": "no value in any year"
  },
  {
    "name": "Kosovo",
    "field": "oilKbd",
    "source": "EIA 57-1 (no 2024)",
    "hint": ""
  },
  {
    "name": "Montenegro",
    "field": "waterKm3",
    "source": "World Bank ER.H2O.INTR.K3",
    "hint": "no value in any year"
  },
  {
    "name": "Afghanistan",
    "field": "gasBcm",
    "source": "EIA 26-1 (NA)",
    "hint": "latest: 0.0802000755985266 (2020)"
  },
  {
    "name": "Seychelles",
    "field": "waterKm3",
    "source": "World Bank ER.H2O.INTR.K3",
    "hint": "no value in any year"
  },
  {
    "name": "United States",
    "field": "bauxiteKt",
    "source": "USGS MCS 2026 (value \"W\")",
    "hint": "withheld by USGS"
  },
  {
    "name": "United States",
    "field": "lithiumT",
    "source": "USGS MCS 2026 (value \"W\")",
    "hint": "withheld by USGS"
  },
  {
    "name": "Nicaragua",
    "field": "landKm2",
    "source": "World Bank AG.LND.TOTL.K2",
    "hint": "latest: 120,340 (2023)"
  },
  {
    "name": "Nicaragua",
    "field": "farmlandHa",
    "source": "World Bank AG.LND.ARBL.HA",
    "hint": "latest: 1,503,000 (2022)"
  },
  {
    "name": "Nicaragua",
    "field": "forestKm2",
    "source": "World Bank AG.LND.FRST.K2",
    "hint": "latest: 31,075.3 (2023)"
  }
];
