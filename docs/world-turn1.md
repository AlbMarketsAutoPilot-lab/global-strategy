# Turn-1 world state (Phase 1 step 9)

Made by `scripts/world-build.ts`. Do not edit by hand. The world is built by `src/game/world-turn1.ts` from
`src/data/countries140.ts`, `src/maps/map140.ts`, `src/maps/sea140.ts`, `src/maps/distance.ts` and
`src/game/settings.ts`; it is not stored, so changing a setting changes the world. Sections 2, 7 and 8.

## Settings

| Setting | Value | Status |
| --- | --- | --- |
| Constant A (money units per effective worker per year, section 7) | 1,000 | OPEN — to test |
| Age split: children / working age / elderly (section 8) | 25% / 65% / 10% | OPEN — to test |
| Workforce share of working age (section 8) | 70% | OPEN — to test |
| Workers: unskilled / skilled / expert (section 8) | 89% / 10% / 1% | Fixed by the owner |
| Timber factor: m³ of timber per km² of forest per year (section 4.2) | 100 | Fixed by the owner |
| Alliance contribution: voluntary / forced member, share of national budget (section 25) | 25% / 50% | Fixed by the owner |

Rounding: people are whole numbers. Each group is rounded down and the people left over go to the groups with
the largest remainders, so the groups add up exactly to the population and to the workforce.

## World totals

| Item | Value |
| --- | --- |
| Turn | 1 |
| Countries | 140 |
| Population | 8,097,892,629 |
| Children / working age / elderly | 2,024,473,155 / 5,263,630,212 / 809,789,262 |
| Workforce | 3,684,541,082 |
| Unskilled / skilled / expert | 3,279,241,559 / 368,454,106 / 36,845,417 |
| Timber, m³ per year | 4,128,194,650 |
| Neighbour links (land + sea) | 491 |
| Shortest / longest neighbour distance, km | 152 / 8,900 |
| GDP, industry, infrastructure, science, military, culture, diplomatic influence, extraction capacity, money, debt, stocks | all 0 |
| Relationships, alliances, loans | none |

## Sample countries

| Country | Population | Children | Working age | Elderly | Workforce | Unskilled | Skilled | Expert | Land / sea neighbours |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| India | 1,450,935,791 | 362,733,948 | 943,108,264 | 145,093,579 | 660,175,784 | 587,556,448 | 66,017,578 | 6,601,758 | 5 / 5 |
| China | 1,408,975,000 | 352,243,750 | 915,833,750 | 140,897,500 | 641,083,625 | 570,564,426 | 64,108,363 | 6,410,836 | 13 / 2 |
| Ecuador | 18,135,478 | 4,533,869 | 11,788,061 | 1,813,548 | 8,251,642 | 7,343,961 | 825,164 | 82,517 | 2 / 2 |
| Iceland | 386,506 | 96,626 | 251,229 | 38,651 | 175,860 | 156,515 | 17,586 | 1,759 | 0 / 3 |
