// How Natural Earth's names fit our countries, for map-build.ts (borders) and shapes-build.ts (shapes for the test page).

// Natural Earth names that differ from our country names.
export const ALIASES: Record<string, string> = {
  'United States of America': 'United States', 'Republic of Serbia': 'Serbia', 'Ivory Coast': "Côte d'Ivoire",
  'Democratic Republic of the Congo': 'DR Congo', 'United Republic of Tanzania': 'Tanzania', eSwatini: 'Eswatini',
  'East Timor': 'Timor-Leste', 'The Bahamas': 'Bahamas', Vatican: 'Vatican City',
  'São Tomé and Principe': 'São Tomé and Príncipe',
};
// Land drawn with a country although it is not one of the 178 (as KAJ's 100-turn map, scripts/map-shapes.ts).
export const EXTRA: Record<string, string> = {
  Somaliland: 'somalia', Aland: 'finland', 'Faroe Islands': 'denmark', 'Hong Kong S.A.R.': 'china',
  'Macao S.A.R': 'china', 'Siachen Glacier': 'india', 'Baykonur Cosmodrome': 'kazakhstan',
  'US Naval Base Guantanamo Bay': 'caribbean', 'Puerto Rico': 'caribbean', 'Trinidad and Tobago': 'caribbean',
  Gibraltar: 'spain', 'Isle of Man': 'uk', Jersey: 'uk', Guernsey: 'uk',
};
