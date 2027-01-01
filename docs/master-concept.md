# Global Strategy — Master Concept

Dec 11, 2026 · @Lodi

## Document status

This is the single master description of the game. It replaces the earlier consolidated design and adds the decisions agreed on 11 December 2026: taxes and happiness, loans and debt, and the starting economy. On 23 December 2026 the owner replaced the old alliances (many countries acting as one power under a leader) with agreements between independent countries (Part VII); the old version is only in the Git history.

The game will be built in a new GitHub repository. From KAJ it takes only the 100-turn map. Nothing in KAJ is changed.

Every rule carries one of three labels:

| Label | Meaning |
| --- | --- |
| Agreed | Decided by the owner. Changed only by a new explicit decision. |
| Proposal | Working value, not yet final. |
| Open | Still needs a decision. |

A new decision is added to the decision register (Part XV) with its label. An agreed rule is never silently replaced.

## Part I — The game's identity

### 1. Central concept

A global, turn-based strategy and national-development simulation. The player governs a whole country, not cities. The central activity is developing national capabilities through mathematical decisions on budgets, taxes, workforce, resources, economy, industry, infrastructure, science, military, diplomacy, trade, intelligence, culture, alliances, loans and territory.

A country can become a global leader through economic, scientific, military, cultural or diplomatic development; conquering the world is not required. Each playthrough should produce a different history from player decisions, AI decisions and the simulation.

### 2. The governing principle: a mathematical simulation

The game does not reproduce real national histories or characteristics. Every country follows exactly the same rules. Starting differences come only from geography, population and natural resources. **Agreed.**

| Starting data | Initial value |
| --- | --- |
| Geography, borders, territory size | Real data |
| Coastline and position | Real data |
| Neighbours | Derived from the map |
| Population | Real starting data |
| Natural resources | Real starting data |
| GDP | 0 before turn 1, then calculated (section 7) |
| Industry, infrastructure, science, military, culture, diplomatic influence | 0 |
| Relationships, alliances, loans | None |
| Historical advantages, national personalities, doctrines | None |

Excluded: historical economy, military strength, alliances, political relationships and conflicts; predetermined personalities; inherited technology; national bonuses; AI cheating; outcomes not produced by game calculations.

Geography can make things possible or cheaper (a coastline allows maritime access), but only through explicit formulas, never as an unexplained bonus.

**Geography costs — Agreed (values to test).** Geography never gives a direct production bonus; it changes only costs and what is possible.

1. **Trade transport cost**, added to the price of what is bought: 2% + 0.001% per km between area centres. Neighbours pay a flat 2%. Landlocked countries pay +5% on trade with non-neighbours. Transport and logistics and Civil satellites research lower it.
2. **Infrastructure cost multiplier** = 0.75 + 0.25 × (area per person ÷ world average area per person), between 0.75 and 2.
3. **Coast** makes possible the fish resource, the sea war domain, and trade without transit cost.
4. **Neighbours** come from the map. Coastal areas whose nearest coasts are within **800 km** across sea are sea neighbours, so islands have neighbours (owner, 17 December 2026: measured coast to coast, not centre to centre; France and the Netherlands count only their European coasts; New Zealand–Australia added by hand; Georgia–Iran, Georgia–Kazakhstan, Jordan–Turkey, Kazakhstan–Turkey and Greece–Russia dropped because land lies between the coasts). Trade distances stay between area centres. List: `docs/sea140.md`.

| Example: a small coastal country buys oil from | Transport cost |
| --- | --- |
| Its neighbour | 2% |
| A country 9,000 km away | 11% |
| The same, if the buyer were landlocked | 16% |

Area-centre coordinates are needed for distances; they are calculated for the 140 countries in Phase 1 (section 4.2).

### 3. No city-building

The country is the unit of simulation. The player manages the national government, budget, taxes, workforce, development priorities and international relations.

### 4. The world map

The game reuses the KAJ 100-turn map. **One map area is one game country. Agreed.**

| KAJ 100-turn map | Value |
| --- | --- |
| Areas (game countries) | 126 in KAJ; 140 game countries in this game (section 4.2) |
| Real countries covered | 178 |
| Neighbour lists | Yes, per area |
| Ports marked | 23 |

Some areas group several real countries (for example Italy, San Marino, Vatican City and Malta form one area; Spain and Andorra another). In this game such an area is one country.

The KAJ map holds no population, resources, coastline or territory-size data. These come from the Phase 1 data sources in section 4.2.

The map renderer stays separate from the simulation engine. Proposed map modes: political, economic, population, resources, technology, military, diplomacy, alliances, trade, infrastructure, influence, happiness and debt.

### 4.1 Game mode and platform — Agreed

The game is **single-player only**: one human player against AI countries. There will never be multiplayer. It is built for the **web first**; Windows and Android versions follow in later stages, as with KAJ.

| Subject | Decision |
| --- | --- |
| Game name | **Global Strategy** |
| Language | English only |
| Difficulty | Changes only how well the AI plays (for example, an easy AI ignores spy reports and survival rules more often) and how many minister hints the player gets. The AI never cheats at any level. |
| Losing | The player loses when another country reaches a victory. A player whose country is conquered, by war or by absorption after a loan (section 29), has lost the game. |
| Endless game | Optional: the player can switch off the turn limit |

### 4.2 Phase 1 data sources — Agreed

The game has 140 countries, rebuilt from the 126 areas of the KAJ 100-turn map with the same 178 real countries and the same public border data (Natural Earth). Changes from KAJ: the six split real countries (USA, Canada, Russia, China, Brazil, Australia) are one country each; Himalaya = Nepal and Bhutan (two pieces on the map); Bangladesh alone; Central Balkans = Serbia, Kosovo, North Macedonia and Montenegro (now coastal); Bosnia and Herzegovina alone; and these splits: Estonia / Latvia / Lithuania, Slovenia / Croatia, Georgia / Armenia / Azerbaijan, Kyrgyzstan / Tajikistan, Mali / Burkina Faso, Niger / Chad, Guinea / Guinea-Bissau / Sierra Leone / Liberia, Ghana / Togo / Benin, Gabon with São Tomé / Equatorial Guinea, Uganda / Rwanda / Burundi, Zambia / Malawi / Zimbabwe, Honduras / El Salvador, Costa Rica / Panama, Venezuela / Guyana / Suriname. Every other area stays as in KAJ: contested countries stay in their KAJ area (Kosovo, Western Sahara, the Levant, Korea), and so do tiny and small island countries (for example Andorra, Monaco, Liechtenstein, San Marino, Malta, Luxembourg, Singapore, Brunei, Bahrain, Qatar, Djibouti, the Caribbean). Land neighbours come from shared borders, checked by the owner. Vatican City, Kosovo and Western Sahara stay in the country lists, as in KAJ (178 real countries), inside bigger areas. Vatican City contributes nothing to Italy. Western Sahara contributes nothing to Morocco & Western Sahara (its phosphate rock is not one of the 13 resources). Kosovo contributes to Central Balkans; its population comes from the World Bank (2024); its farmland is 189,131 ha of arable land (owner-supplied, 2025); its coal is 8.07 million tonnes of production (owner-supplied, 2024); its forest is 4,810 km² (owner-supplied).

| Data item | Source | Licence | Year | Notes |
| --- | --- | --- | --- | --- |
| Population | [World Bank WDI](https://datacatalog.worldbank.org/search/dataset/0037712/World-Development-Indicators), SP.POP.TOTL | CC BY 4.0 | 2024 | Based on UN figures |
| Land area | World Bank AG.LND.TOTL.K2 (FAO) | CC BY 4.0 | 2024 |  |
| Coastline | [Natural Earth](https://www.naturalearthdata.com/about/terms-of-use/) admin-0 shapes, v5.1.1 | Public domain | 2022 shapes | Coastal yes/no; length measured from the shapes, same method for all (the CIA World Factbook closed on 4 February 2026) |
| Area-centre coordinates | Natural Earth admin-0 shapes | Public domain | 2022 shapes | Calculated for the 140 countries; the KAJ centres (src/maps/centres.ts) are for its own areas |
| Farmland | World Bank AG.LND.ARBL.HA (arable land, FAO) | CC BY 4.0 | 2024 |  |
| Fresh water | World Bank ER.H2O.INTR.K3 (FAO AQUASTAT) | CC BY 4.0 | Latest, 2021–2022 | Long-term average |
| Fish | World Bank ER.FSH.CAPT.MT (capture, FAO) | CC BY 4.0 | 2024 | Landlocked countries 0 |
| Timber | World Bank AG.LND.FRST.K2 (forest area, FAO) | CC BY 4.0 | 2024 | Converted to yearly timber by one fixed factor: 100 m³ per km² of forest per year (owner, 17 December 2026) |
| Oil, natural gas, coal | [EIA International Energy Statistics](https://www.eia.gov/international/data/) | Public domain | 2024 | Production |
| Iron ore, copper, bauxite, rare earths, lithium | [USGS Mineral Commodity Summaries 2026](https://www.usgs.gov/centers/national-minerals-information-center/mineral-commodity-summaries) | Public domain | 2024 | Production; only named producers (9 to 18 per mineral), all others 0 |
| Uranium | Owner-supplied list of 33 producing countries, figures credited to the World Nuclear Association | Accepted by the owner | Cumulative to 2024–2025 | Limit = cumulative production ÷ 50 |

Basis: yearly output limits are real yearly production for 12 resources; uranium uses cumulative production ÷ 50, so former producers also get a limit. Countries not named by a source get 0.

Combining countries into one area:

- Added up: population, land area, coastline length and all 13 resource limits.
- Coastal: the area is coastal if any member country is.
- Centre: each country’s shape centre from Natural Earth, averaged with population as the weight (Denmark & Greenland sits near Denmark).

Uranium limits (tU per year), all other countries 0:

| Country | Cumulative production (tU) | Yearly limit (tU) |
| --- | --- | --- |
| Canada | 580,187 | 11,603.7 |
| Kazakhstan | 468,078 | 9,361.6 |
| United States | 377,428 | 7,548.6 |
| Australia | 249,531 | 4,990.6 |
| Germany | 219,796 | 4,395.9 |
| Russia | 187,073 | 3,741.5 |
| Namibia | 173,317 | 3,466.3 |
| Uzbekistan | 163,815 | 3,276.3 |
| South Africa | 162,402 | 3,248.0 |
| Niger | 158,469 | 3,169.4 |
| Ukraine | 135,735 | 2,714.7 |
| Czechia | 112,330 | 2,246.6 |
| China | 56,273 | 1,125.5 |
| DR Congo | 25,600 | 512.0 |
| Gabon | 25,403 | 508.1 |
| Hungary | 21,099 | 422.0 |
| Romania | 18,975 | 379.5 |
| Bulgaria | 16,347 | 326.9 |
| India | 15,861 | 317.2 |
| Spain | 5,028 | 100.6 |
| Brazil | 4,505 | 90.1 |
| Portugal | 3,720 | 74.4 |
| Argentina | 2,582 | 51.6 |
| Pakistan | 1,881 | 37.6 |
| Mongolia | 535 | 10.7 |
| Slovenia | 387 | 7.7 |
| Iran | 243 | 4.9 |
| Slovakia | 211 | 4.2 |
| Sweden | 200 | 4.0 |
| Zambia | 86 | 1.7 |
| Japan | 84 | 1.7 |
| Mexico | 49 | 1.0 |
| Finland | 30 | 0.6 |

Licences: closed by the owner on 17 December 2026. The FAO-based items and the uranium figures are used as listed. Agreed.

## Part II — National development

### 5. The country as the unit

Every country has its own territory, population, resources, economy, revenue, budget, taxes, happiness, workforce, infrastructure, science, military, culture, relationships, loans and obligations. A country stays fully independent in an alliance and as a vassal. A conquered country no longer exists as a country (section 29).

### 6. The economy

Sectors: agriculture, industry, manufacturing, energy, mining, services, tourism, trade, finance. Tourism is a normal economic sector, not a victory category.

The engine calculates production, consumption, GDP, government revenue, tax revenue, imports, exports, debt, employment, growth, resource demand, sector productivity, investment returns and shortages. Each sector has measurable inputs and outputs: money alone never raises production without workforce, energy, materials, infrastructure and capacity.

Countries can become dependent on imported resources, energy or goods. Importing versus producing at home is a real choice with calculated consequences.

**Production formula — Agreed (values to test).**

```latex
\text{Output} = A \times \text{Workers} \times \text{Capital boost} \times \text{Science boost} \times \text{Supply}
```

| Part | Meaning |
| --- | --- |
| A | Base output per worker, the starting labour constant, same for all: 1,000 money units per year (to test) |
| Workers | Effective workers: unskilled ×1, skilled ×2, expert ×3 |
| Capital boost | 1 + 2k ÷ (k + 1), where k = sector capital ÷ (A × Workers). No capital gives ×1, k = 1 gives ×2, never above ×3. Diminishing returns stop endless growth from investment alone. |
| Science boost | 1 + sector science level ÷ 10 |
| Supply | Share of needed resources and energy available, at most 1 |

GDP = the sum of all sectors' outputs, counted as value added, so nothing is counted twice.

| Sector | Needs resources | Needs capital for jobs |
| --- | --- | --- |
| Agriculture | Farmland, water, fish if coastal | No |
| Services | — | No |
| Mining | The resource mined, energy | Yes |
| Energy | Oil, gas, coal or uranium | Yes |
| Industry | Iron, copper, bauxite, timber, energy | Yes |
| Manufacturing | Industry products, rare earths, lithium, energy | Yes |
| Tourism, trade, finance | Energy | Yes |

- **Jobs:** agriculture and services can always take workers. Other sectors: jobs = capital ÷ (A × (1 + robotics level ÷ 10)).
- **Automation:** higher robotics raises output per worker but lowers jobs, and can create unemployment.
- **Food:** agriculture also produces food; each person needs a fixed amount; a shortfall feeds the population formula's food factor.
- **Capital wear:** 5% per turn, so capital must be renewed.
- **Public investment:** the economy budget, split by the player between sectors.
- **Private investment:** 15% of (GDP − taxes) each turn, spread across sectors by their output. Low taxes mean more private investment; high taxes mean more public money and services.

Turn 1 example: no capital, so everyone works in agriculture and services. Effective workers 4,063,656 × 1 + 456,591 × 2 + 45,659 × 3 = 5,113,815. GDP = 1,000 × 5,113,815 = 5.11 billion. A 20% tax gives a first budget of 1.02 billion.

Later example (industry): 500,000 effective workers, capital 750 million (k = 1.5, boost 2.2), science level 5 (boost 1.5), supply 0.8 from an oil shortage. Output = 500 million × 2.2 × 1.5 × 0.8 = 1.32 billion; 1.65 billion without the shortage.

**Food — Agreed (values to test).** Every person needs 1 food unit per turn, whatever their age. A soldier on the attack needs 1 more, 2 more across the sea (section 48).

```latex
\text{Food units} = \frac{\text{Agriculture output}}{250}
```

- At base level one farm worker feeds 4 people (1,000 ÷ 250). Capital and Agriculture science raise this.
- Food cannot exceed the country's yearly farmland limit (real data); Biotechnology raises the limit 10% per level. Coastal countries add fish up to their fish limit.
- A food unit's base price is 250; food trades through the price formula.
- Shortage = 1 − (food produced + food imported) ÷ food needed. It feeds the population formula and happiness.

Example: on turn 1, 10 million people need 10 million food units, which takes 2.5 million effective workers, about half of all labour. As capital and science grow, fewer farmers are needed. A crowded country with little farmland reaches its limit early and must import food or research Biotechnology.

**Tourism — Agreed (values to test).**

| Rule | Value |
| --- | --- |
| Culture drives tourism | Tourism output × (own culture per person ÷ world average), between 0.5× and 3× |
| Budget | 5% of tourism output goes straight into the national budget as tourist fees, on top of taxes |
| Infrastructure | 5% of tourism output is added to the infrastructure stock each turn, paid by tourists |
| Counter-spying | Counter-spying × (1 − tourism share of GDP ÷ 2); tourism at 10% of GDP gives −5% |
| Closing the borders | Single-Party State, Military Rule, and My own system if chosen, can close the borders: no tourism and no counter-spying loss |

### 7. Starting economy (bootstrap) — Agreed

GDP is 0 before turn 1. On turn 1 every worker produces a basic output (farming, simple services) from labour alone, using **one constant that is the same for every country**. That output is the first GDP; taxes turn it into the first national budget. From then on the economy runs on the normal rules.

- No country receives free wealth: the only difference is the size of the workforce.
- Natural resources produce nothing until the country builds extraction capacity.
- Loans are not part of the start: on turn 1 nobody has money to lend.

The constant is A in the production formula (section 6), starting at 1,000 money units per effective worker per year, set by testing on small and large populations. Fallback if testing shows the constant is not enough: every country, AI included, starts with the same budget per person, as if from a previous year. An equal budget per country is not used, because a small country would start far richer per person.

### 8. Population and workforce

Population is not workforce. The population model covers births, deaths, growth, immigration, emigration, brain drain and the effect of economic conditions and happiness.

Workers have three skill levels: unskilled, skilled and expert (formula below). Education and science raise the supply of qualified people.

Workforce is a resource separate from money. The player allocates it between industry, research, administration, military, agriculture and other activities. No country can allocate more people than it has, and moving workers creates shortages elsewhere.

**Population formula — Agreed (rates to test).** Population size is the only real input: no real birth rates or age structures are imported. Every country starts with the same age split and the same base rates; differences come only from happiness, food and health.

| Group | Starting share | Role |
| --- | --- | --- |
| Children (0–14) | 25% | Not workers yet |
| Working age (15–59) | 65% | Supply the workforce |
| Elderly (60+) | 10% | Not workers |

Each turn:

1. **Births** = working age × 2.6% × happiness factor × food factor.
   - Happiness factor = 1 + (H − 20) ÷ 200 when H is above +20, otherwise 1.
   - Food factor = food supply ÷ food needed, at most 1.
2. **Deaths** = each group × its base rate × health factor × famine factor.
   - Base rates: children 0.5%, working age 0.3%, elderly 6%.
   - Health factor = 1 ÷ (1 + health science level ÷ 10).
   - Famine factor = 1 + 2 × food shortage share.
3. **Ageing:** 1/15 of children become working age; 1/45 of working age become elderly.
4. **Emigration** (H below 0) = population × |H| ÷ 2,000. Skilled workers are twice as likely to leave as their share of the workforce (brain drain).
5. **Immigration** (H above +20): all of the world's emigrants that turn go to countries with H above +20, divided in proportion to (H − 20) × population. Migrants are working age and keep their skills. Nobody is created or lost.
   - **Border policy (owner, 24 December 2026, to test).** Every country chooses open doors or no immigration, and can change it every year. Without an order the doors are open. People can always leave. Who takes no immigrants is public. (Closing the borders to tourists and spies, section 46, is another rule.)
   - **At most 3% a year.** No country takes in more than 3% of its people in one year. Who does not fit goes to the other countries with open doors, in the same proportion; who finds no place anywhere stays home, the same share in every country that people leave.
   - **Fast immigration costs happiness.** Each percent above 1% in a year costs 5 points of happiness, in that year only (section 13).

Example: 10 million people, H = 40, enough food, health level 0, 20,000 immigrants.

|  | Children | Working age | Elderly | Total |
| --- | --- | --- | --- | --- |
| Start | 2,500,000 | 6,500,000 | 1,000,000 | 10,000,000 |
| Births | +185,900 |  |  |  |
| Deaths | −12,500 | −19,500 | −60,000 |  |
| Ageing | −166,667 | +166,667 / −144,444 | +144,444 |  |
| Immigration |  | +20,000 |  |  |
| End of turn | 2,506,733 | 6,522,723 | 1,084,444 | 10,113,900 |

**Quality of life (owner, 24 December 2026, to test).** The fewer people a country has, the better they live and the more each of them makes:

```latex
\text{Quality of life} = \left(\frac{57{,}842{,}090}{\text{population}}\right)^{0.1}, \quad \text{at most } 1.5
```

57,842,090 is the average population of the 140 countries at the start. The number is fixed for a year, from the people at its start. It multiplies the output per worker of every sector except agriculture, mining and energy, which depend on land, ore and power plants. India gets −28%, a country half as large as India −22%, an average country 0, Iceland +50%. It also gives or takes happiness (section 13). It lets small countries reach the top by good play, without changing their real people and resources.

Growth is +1.1% per year. Without wars or crises the elderly share rises slowly toward about 20%.

**Workforce and skills formula — Agreed (values to test).**

```latex
\text{Workforce} = \text{Working age} \times 70\%
```

Employed workers = the smaller of workforce and available jobs (jobs come from the production formula). Unemployment lowers the jobs input of happiness.

| Level | Can work as | Productivity |
| --- | --- | --- |
| Unskilled | Agriculture, basic industry, services, military | ×1 |
| Skilled | All of the above, administration, teachers for the skilled course | ×2 |
| Expert | Everything, including scientists, engineers, teachers for the expert course | ×3 |

A higher level can fill a lower job and keeps its productivity: skilled ×2 and expert ×3 count in every sector. Every country starts with 89% unskilled, 10% skilled and 1% expert workers, so that education has teachers from turn 1.

| Course | Students | Length | Cost per student per turn | Teachers |
| --- | --- | --- | --- | --- |
| Skilled | Unskilled workers | 4 turns | 30% of GDP per worker | 1 skilled per 20 students |
| Expert | Skilled workers | 6 turns | 60% of GDP per worker | 1 expert per 20 students |

- The education budget sets enrolment; teachers set the limit.
- Students and teachers leave the workforce while studying or teaching.
- Costs follow each country's own GDP per worker, so every country pays the same share.
- The player assigns workers by level to sectors, research, administration, military and teaching, never more than a level has.
- At most 20% of a sector's workers can move to another sector per turn.
- Skilled and expert workers retire with their age group and leave first through brain drain.

Example: 6,522,723 working age gives a workforce of 4,565,906: 4,063,656 unskilled, 456,591 skilled, 45,659 expert. Enrolling 100,000 in the skilled course needs 5,000 skilled teachers, so 105,000 stop working; from turn 5 about 25,000 skilled workers graduate each turn.

Personnel of the forces is set in the budget rules (section 11); automation is set in the production formula (section 6).

## Part III — Government, budgets, taxes and happiness

### 9. Budget allocation

The player splits the national budget between the departments of section 11 (economy, education, science, infrastructure, health, defense, culture, diplomacy, spying), then splits each department's budget between its branches. Branch percentages apply to the department's budget, not to the national budget. Example: 30% to science, then science divided between AI, medicine, robotics, energy, aerospace, materials and computing.

### 10. Money is not capability

Spending on defense does not create an army, and spending on science does not create breakthroughs. Money must be combined with workforce, skills, resources, industry, infrastructure, technology, administrative efficiency and equipment. The engine calculates what the inputs actually produce.

### 11. Revenue accounting

The engine keeps these values separate: GDP, government revenue, tax revenue, available budget, spending, debt repayments and vassal fees. A vassal fee comes from the national budget, never directly from GDP.

**Budget rules — Agreed (values to test).**

| Step | What happens |
| --- | --- |
| 1. Income | National budget = tax rate × last turn's GDP + interest received on loans + vassal fees received + tribute received + last turn's resource sales and tourist fees |
| 2. Loan instalment, automatic | Always first, before everything else |
| 3. Other fixed payments, automatic, in this order | Tribute paid, vassal fee (25% of the national budget, section 26), military upkeep |
| 4. Available money | National budget − fixed payments + reserve + any new loan received |
| 5. Allocation | The player splits available money between departments, then branches |
| 6. Unspent money | Kept as reserve for the next turn, without interest; inflation reduces it (see below) |

- Last turn's GDP is used because the budget is set before this turn's production. Turn 1 uses the labour-only GDP.
- **Loans come first**, after the taxes and before the departments: instalments, early repayments, then new loans are paid out. A loan and its repayment are no income: they are not in GDP, taxes or the national budget. Only the interest is income of the lender; it counts in its national budget of the next turn and is not taxed.
- **A reserve is optional.** A country may spend all its available money every turn, or keep some, as its strategy decides. Any reserve kept is used first if fixed payments exceed income.
- **Inflation on the reserve — Agreed (22 December 2026, value to test).** Full spending is the norm; a surplus in some years is allowed. At the start of each turn, before new taxes, the reserve loses reserve ÷ last turn's GDP, at most 50%. A reserve of 10% of GDP loses 10%, one of 40% loses 40%. Money that arrived during the last turn and could not be spent yet (resource sales, tourist fees) is not reduced that time. Interest received on loans arrives before the departments, so it can be spent the same turn, and what is left of it is reduced like any other reserve.
- If income plus any reserve cannot cover the loan instalment, the country pays all it has and gets a warning; after 3 missed instalments in a row the lender absorbs it (section 31). A missed instalment also starts a dark age.
- No deficit spending: the only way to spend more than is available is a loan (at most one).

**Budget efficiency** (applies to the player's spending, never to loan, tribute or vassal payments):

```latex
\text{Efficiency} = 80\% + 20\% \times \frac{\text{administration workers}}{\text{needed}} + 5\% \times \text{AI level} \quad (\text{at most } 100\%)
```

Needed = 1 skilled administration worker per 100 people.

| Department | What the money does |
| --- | --- |
| Economy | Public investment per sector (section 6) |
| Education | Student places (section 8) |
| Science | Funding per sub-branch (section 47) |
| Infrastructure | Infrastructure value, used by happiness |
| Health and social services | Services per person, used by happiness |
| Defense | New power of the seven forces = money ÷ price (section 48) |
| Culture | Culture points, wonders |
| Diplomacy, Spying | Money spent per chosen country (section 49) |

Allocations change once per turn; cutting a department is allowed, and its formulas slow down. Nothing is locked.

| Military cost | Value |
| --- | --- |
| One unit of power | 100 × A = 100,000 money units; drones and air defence 50,000; the largest ships 200,000 (section 48) |
| Upkeep | 10% of the price per turn, automatic; what cannot be paid is disbanded |
| Personnel | 10 workers per unit of ground forces, 6 per carrier (and battleship, until it is replaced), 3 of the others, from the workforce |

Example, a protected vassal: national budget 1,032 million (tax 1,022 + interest received 10); loan instalment −15; vassal fee 25% = −258; reserve +20; available 779 million; 701 million effective at 90% efficiency.

**Infrastructure and services — Agreed (values to test).**

```latex
\text{Infrastructure}_t = \text{Infrastructure}_{t-1} \times 95\% + \frac{\text{infrastructure budget} \times \text{efficiency}}{\text{geography cost multiplier}}
```

Infrastructure is a stock that wears 5% per turn. Infrastructure per person feeds the housing & infrastructure input of happiness. It does not add to production.

```latex
\text{Services per person} = \frac{(\text{health budget} + \text{education budget}) \times \text{efficiency} \times \text{staffing}}{\text{population}}
```

Staffing = health and teaching staff ÷ needed (1 skilled worker per 200 people), at most 1. Services are spent each turn, not stored, and feed the services input of happiness. Education money is spent once and has two effects: student places and services.

Example, 10 million people at 90% efficiency. Infrastructure: 500 million × 95% = 475 million, plus 100 million × 90% ÷ 1.25 = 72 million, gives 547 million (54.7 per person; ratio 1.09 to a world average of 50; score +4.5). Services: 100 million × 90% × staffing 0.8 = 72 million, 7.2 per person (ratio 1.2 to a world average of 6; score +9.1).

### 12. Taxes — Agreed

The player sets one tax rate for the whole population (no separate rates by income or sector). Taxes are the country's main source of revenue from turn 1.

### 13. Happiness and revolts — Agreed

Every country has a calculated **population happiness** value. Taxes are one input among many; others include public services, income, employment and other measurable conditions.

- A high tax rate does **not** automatically cause a revolt. High taxes with good services and income can still leave people satisfied.
- When happiness falls below the revolt threshold of the country's system of government, revolts can start.
- Revolts lower the economy in every direction: production, revenue, workforce and growth.

High happiness increases population growth and immigration, and so the workforce. Agreed. The formula below is agreed as a starting point, open to testing.

Happiness H runs from −100 to +100. Each input is scored from −100 to +100 and weighted:

| Input | Note |
| --- | --- |
| Food | Not enough food caps happiness at 0 |
| Income per person |  |
| Jobs |  |
| Taxes | Higher taxes lower the score |
| Health and education services |  |
| Housing and infrastructure |  |
| Security | War and paying tribute lower it |
| Culture | Wonders, artists |
| Freedom | Weighted by the country's system of government (section 46) |

Weights are set by testing.

**Happiness scoring — Agreed (values to test).** Each input is scored from −100 to +100.

Income, services, housing and culture, all per person, are compared with the world average:

```latex
\text{Score} = 100 \times \frac{\text{ratio} - 1}{\text{ratio} + 1}, \quad \text{ratio} = \frac{\text{own value}}{\text{world average}}
```

Equal to the world average gives 0; 1.5× gives +20; 2× gives +33; 3× gives +50; ⅓ gives −50.

| Input | Score | Weight |
| --- | --- | --- |
| Food | Fully fed +20; −5 per 1% shortage (minimum −100). Any shortage caps total happiness at 0. | 20 |
| Income per person | Ratio to world average | 15 |
| Jobs | 50 − 1,000 × unemployment rate (0% = +50, 5% = 0, 15% = −100) | 15 |
| Taxes | 50 − 2.5 × tax rate in % (0% = +50, 20% = 0, 60% = −100) | 10 |
| Health & education services | Ratio to world average | 10 |
| Housing & infrastructure | Ratio to world average | 10 |
| Security | Peace +20, or war −50; paying tribute 30 less (−10 in peace, −80 in a war) | 10 |
| Culture | Ratio to world average | 5 |
| Freedom | Market or Social Democracy +50, Autocracy 0, Single-Party State, Military Rule, AI Technocracy −50; My own system follows its rules | High 15, Medium 10, Low 5 |

```latex
\text{Happiness} = \frac{\sum (\text{weight} \times \text{score})}{\sum \text{weights}}
```

Direct modifiers are added afterwards: Wellbeing +1 per level, quality of life 10 × (factor − 1) (section 8; Iceland +5, India −3), fast immigration −5 for each percent of arrivals above 1% in that year (section 8), war weariness (section 48; all before the food cap), Public health +1.5 to the services score, spy actions, and events. Unrest from foreign agents (section 49) is taken off last, after the food cap, for that turn only; happiness never falls below −100.

Turn 1 (everything at world average, fed, no unemployment, 20% tax, peace): Market Democracy +19, Military Rule +11. Later example, Market Democracy with income 1.5×, unemployment 8%, tax 25%, services 1.2×, housing 0.8×, peace and culture 2×: happiness +11.1; the same country under Military Rule +2.2, still safe above its −30 revolt threshold.

- **H above +20:** higher birth rate and more immigration, so a larger workforce.
- **H below 0:** more emigration and brain drain.
- **Revolt threshold:** H below the system's revolt threshold (0, −10, −20 or −30, section 46) for 2 turns in a row.
- **Lost elections:** in the democracies, two lost elections in a row also start riots (section 46).
- **Revolt damage:** production, revenue and workforce fall by half of H (H = −30 gives −15%).
- **Revolt duration:** until H is back above the system's revolt threshold, plus 1 turn.
- **Conquered countries** have an uprising against the conqueror instead of a revolt (section 48).

## Parts IV–VI — Science, military, diplomacy, trade, culture, intelligence

### 14. Science and technology

Science starts at 0. There is no technology tree and players never choose a technology. Players invest budget in government branches and their sub-branches; the investment, with scientists and resources, produces discoveries that are announced, not chosen. Each discovery raises the level of the sub-branch it belongs to (details in section 47).

| Branch | Sub-branches |
| --- | --- |
| Military (4) | Land, Sea, Air, Military space |
| Economy (6) | Agriculture, Mining, Energy, Industry, Manufacturing, Services |
| Technology (8) | Robotics, Semiconductors, Artificial intelligence, Computing and networks, Materials science, Renewable energy, Civil satellites, Transport and logistics |
| Health (5) | Medicine, Public health, Biotechnology, Longevity, Wellbeing |

Effects of each sub-branch are in section 47.

A technology is a permission to build something, not the thing itself. Using a science or military achievement needs workforce, resources and money: money to build it and to keep it running each turn. Whether a country can afford to use a technology is a key decision.

### 15. Military

Military power starts at 0 and is built from money, personnel, training, technology, equipment, industry and logistics. The player is the head of state, not the general: nobody moves single units. The defence budget builds **seven forces** (ground forces, bombers, drones, air defence and three kinds of ships), each held as a power value (section 48).

The player's part in a war is what was built before it, one war plan a year, and spying on the enemy's plan. The war is seen on the map: the enemy country is lost wave by wave, and the last wave is its capital. Winning a battle does not mean holding the territory: a wave is only taken with enough ground forces.

### 16. Diplomacy

Countries start with no relationships. Relationships grow from actions and have several dimensions (for example strong trade but poor diplomatic relations). Tools: negotiations, treaties, cooperation, trade agreements, sanctions, international pressure, alliances, vassalage. Every country decides all of these for itself.

### 17. Trade

Imports, exports, resources, manufactured goods, trade agreements, international prices, restrictions and dependency. A country can only sell what it has or legitimately acquired.

**How trade happens — Agreed.** The player places each trade. The trade screen shows, for each resource and food: yearly limit, home need (sectors, food, military, research), surplus that can be exported, and shortage that must be bought. Only surplus can be offered.

- **Requests in:** other countries send buy or sell offers; the player accepts or refuses.
- **Player contacts others:** the player picks a country on the right-hand map and offers a quantity and price (default: world price). The AI accepts when the deal passes its trade rule.
- **Standing orders:** a trade can repeat every turn until cancelled.
- The buyer pays transport. Unsold surplus is not stored: mines simply produce less.
- **Trade alliances and vassals** have a first right to surplus (sections 22 and 26).

**Deals and trade agreements.** A country without its own orders refuses deals below a relation of −20. A trade agreement needs a relation of 20 and the consent of both; it ends below 10 or when either side cancels it.

**What a trade agreement gives — Agreed (1 January 2027, not built yet; today it halves the transport cost instead).**

- It no longer changes the transport cost, because the distance stays the same. Only the Trade alliance removes it (section 22).
- +5 in the relation target of the two while it lasts (section 49), so it is a step towards an alliance.
- First choice of scarce metals (iron ore, copper, bauxite, rare earths, lithium): agreement partners buy after protectors and trade allies and before the world market, at the world price.

**Sanctions — Agreed (23 December 2026).** Every country decides for itself to sanction another country. While a sanction lasts there is no trade at all between the two, and relations take −50, the same as war; two sanctions both ways count once. The country that imposed it can lift it at any time. All other countries are unaffected, except the vassals of the country that imposed it, which stop trading with the sanctioned country too (section 26). Allies must end their alliance before one sanctions the other. Only for atomic bombs the world sanctions a country automatically (section 48).

### 18. Culture and influence

Culture starts at 0 and grows from cultural production, education and international cooperation. It affects relationships, influence rankings and standing.

### 19. Intelligence and espionage

Starts at 0. Covers information gathering, discovering other countries' capabilities, technology theft and covert operations (no sabotage: 23 December 2026). Effectiveness depends on developed capability; every operation has a cost, a risk of detection (a failed attempt is always caught, a successful one never) and consequences. Rules and values: section 49.

## Part VII — Alliances, vassals and conquest

Decided by the owner on 23 December 2026. It replaces the old alliances with a leader, a common budget and common decisions. All values are to be tested.

### 20. The four links between two countries

| Link | What it means |
| --- | --- |
| Alliance (Research, Trade, Military or No spying) | Two equal partners, both fully independent |
| Vassalage | One country pays 25% of its budget to be protected; both stay countries |
| Loan | The borrower pays it back before anything else; after 3 missed instalments in a row the lender absorbs it (Part VIII) |
| Conquest | The country becomes part of the winner; only its memory stays, for a possible uprising |

**No link ever joins countries in their decisions — Agreed.** Taxes, budget, workforce, science, trade, sanctions, diplomacy, spying and war stay with each single country. There is no leader, no common budget, no contribution and no shared colour on the map. The choice is made when the link is signed: whoever signs a Military alliance has accepted the duty to defend, and whoever says yes to a common attack fights to its end; after that an ally has no separate say in the war plan or the peace (section 48). The only other limits are the vassal's: it cannot declare war, and it does not trade with a country its protector sanctions (section 26).

### 21. Alliances: the rules — Agreed

- An alliance is an agreement between **two** countries, as in Civilization 6. Both must agree.
- Only with a land or sea **neighbour**. A country that grows by conquest gets new neighbours, and so new possible allies.
- The relation between them must be at least 50, to start and to renew. The alliance ends when it falls below 40 (to test).
- It lasts 10 turns and can be renewed in its last 2 turns, without a gap, if both agree. Either side can end it earlier, without a cost or penalty.
- A proposal can be answered in the same turn or the next. A country may propose to several others; the first acceptance ends its other proposals of that type.
- Two countries have one alliance with each other at a time. A country has at most one alliance of each type.
- Allies cannot attack or sanction each other; they must end the alliance first, and can sanction from the next turn.
- When a country is conquered, all its alliances, vassal agreements, trade agreements, deals and sanctions end, and a vassal it protected is free.

### 22. Alliance types — Agreed

| Type | What both get | Built in |
| --- | --- | --- |
| Research | +10% research points | Phase 9 |
| Trade | No transport cost between the two; each can buy the other's surplus, food included, after agreed deals and before the world market; +10% output of the trade sector and its demand limit (to test) | Phase 9 |
| No spying | Neither spies on the other; missions already running stop at once, their money stays in the reserve, and they do not start again when the alliance ends; +10% counter-spying, each on its own money (to test) | Phase 11 |
| Military | The ally that is behind in Land, Sea, Air or Military space gets +50% on the points it spends there itself, until it has caught up (to test); and each defends the other when it is attacked (section 23); before one attacks somebody, it asks the other to join (section 48) | Phase 12 |

Research: the 10% is added to the research speed of the system and of artificial intelligence; the top speed stays and no more metals are needed. Trade: neighbours pay only 2% transport, so without the sector bonus the alliance would hardly be worth having (23 December 2026). Military: each of the four sciences counts by itself; the top speed stays, no level is given away, and the extra points never go to another science (25 December 2026).

### 23. The duty to defend — Agreed

It holds for military allies and for the protector of a vassal. It counts only when the ally or vassal **is attacked**, never when it attacks. It does not pass on: the allies of the country that helps do not have to join. Joining because of this duty is not a declaration of war, so the limits of a system of government (section 46) do not stop it.

**How it works (Agreed, 25 December 2026; built for Military alliances):**

- The ally joins in the same turn, by itself; it cannot refuse. The Military alliance must be in force at that moment: one that is agreed later does not count for this war.
- **It sends troops to the front of the attacked country.** It has no front of its own in this war, so it needs no border with the attacker, and its own land is not in danger. How its troops fight: section 48.
- A country without an army joins too. It sends nobody, but it is at war with the attacker: no trade with it, −50 in the relation target and the war points for happiness.
- The help lasts until this war ends, also if the alliance ends before. There are three exceptions: the helper's own army gives up; the attacked country uses atomic bombs first (not in its last stand and not as an answer); the helper is no country any more.
- An older peace or tribute between the helper and the attacker ends when the helper joins.
- The two that fight side by side cannot declare war on each other during that war, also when their alliance is over.
- The attacker may declare war on the helper too, if nobody else attacks it already (section 48). That is a normal war, and the helper's own military ally then joins it.

If your ally attacks another ally or vassal of yours, your alliance with the attacker ends at once. A Military alliance is the exception (25 December 2026): it stays, and you are not asked to join the attack. You defend the country that was attacked if your alliance with it is a Military alliance. If it is your vassal, the Military alliance with the attacker ends too, and you defend your vassal (section 26).

### 24. Resources — Agreed

A country never gives its resources away; export always means a sale. Every country uses its own resources first, and only its surplus can be sold. A trade ally or a protector can buy that surplus before others.

### 25. Vassals: how it starts and ends — Agreed and built (25 December 2026)

- Only by agreement of both. The protector must be a neighbour of the vassal, so that it can really help, and stronger.
- The relation between the two must be at least 50 first, as for an alliance. **As long as the vassalage lasts it never falls below 50**; it can still rise. When it ends, the relation moves by the normal rules again. So protection has to be prepared in time; it cannot be bought in the middle of a war.
- A vassal has one protector and cannot have vassals itself.
- A vassal can have Research, Trade and No spying alliances, but no Military alliance, because it could be drawn into a war with its protector.
- War between the two is forbidden while it lasts. Either side can end it; then one full turn must pass before one can attack the other.
- It suits small countries that have no money for an army.

**Details — approved by the owner, 25 December 2026 (values to test):**

- **Stronger** = more units that have their soldiers, counted only at the start. A country without an army can protect nobody.
- Either side proposes; the other answers in the same or the next year, and no answer is a no. Neither may be at war, and there may be no sanction between the two.
- **A protector cannot become a vassal**; it must let its own vassals go first. There is no limit on the number of vassals.
- **It has no end date.** Either side can end it in any year. If the vassal is attacked in that same year, the protector must still help until that war is over. After the end one full year must pass before one can attack the other (ended in year 20, war from year 22).
- It also ends when the vassal cannot pay the full fee (section 26), when one of the two is conquered, and when one of them uses atomic bombs first (section 48).
- The vassal's Military alliance ends when it becomes a vassal. The two cannot sanction each other. Everybody can see who protects whom.
- The vassalage goes on when the two stop being neighbours or the vassal's army becomes the larger one.
- Until the AI exists, a country without its own orders says yes as the protector; as the vassal only if another neighbour has at least twice its GDP. It never proposes and never ends one.

### 26. Vassals: what each side gets — Agreed (built on 25 and 31 December 2026, except the victory)

| | Vassal | Protector |
| --- | --- | --- |
| Pays or gets | Pays 25% of its national budget every turn, whatever the relation is | Gets it as income |
| War | Can never declare war | Must join the war when the vassal is attacked |
| Sanctions | Respects its protector's sanctions: no trade at all with a country the protector sanctions, as long as the sanction and the vassalage last. Its own relation with that country does not take the −50, because it was not its choice | Decides them alone; the vassal's own sanctions do not bind it |
| Resources | Covers its own needs first | Has the first right to the vassal's surplus, at half the world price and without transport cost |
| Intelligence | Gets nothing from its protector | Always sees the vassal's full data without spying, and every report the vassal's spies get, in the same turn (section 49) |
| Victory | — | Its vassals count for the Domination and the Diplomacy victory (section 54) |

The loan and then a tribute come before the fee. If the rest of a vassal's budget is not enough for the full 25%, it pays nothing, keeps its money, and the protection ends at once, without a warning. The fee is 25% of the vassal's national income of that year, paid from the year after the start on, and it counts in the protector's next national income, like interest. A vassal sets its own taxes, like every country.

**War (25 December 2026):** the protector helps by the same rules as a military ally (section 48, helpers). If its own military ally attacks its vassal, that alliance ends at once and the protector defends the vassal. If the protector is attacked, the vassal does not have to help. The protector can **ask** a vassal to attack together with it (section 48, "Allies in an attack"): it leads, and the vassal only sends units. The vassal may say no, and nothing happens to the protection; the protector can also attack without asking. If a military ally must be asked, it is asked, and no vassal.

**First right to the surplus (31 December 2026):**
- Half the world price and no transport cost hold for everything the protector buys from its vassal: its own orders, the food of its people, and the automatic purchases of science, the army and civil satellites. Only a deal at an own price between the two keeps the agreed price, also without transport.
- The protector comes before the vassal's trade ally and before the vassal's deals with others. Only the automatic purchases of science and the army, of all countries, come earlier; among these the protector is served first as well.
- With several vassals it takes from each in proportion to its surplus: 70 ordered, one has 80 and the other 60, so 40 and 30.
- It may sell again what it bought, as every country may, in the next year.
- The vassal's GDP and income count the half price it really got; the relation counts the full world price.

**The protector's sanctions (31 December 2026):** all trade between the vassal and the sanctioned country stops, in both directions: deals pause, a trade agreement and shared satellite images end. Alliances, loans and diplomacy go on. It does not pass on further, and a war of the protector alone stops nothing for the vassal; the protector can sanction its enemy as well.

### 27. Ways to conquer a country — Agreed (war is built; debt follows)

1. **War:** the country's capital falls (section 48).
2. **Debt:** 3 missed loan instalments in a row; the lender absorbs the borrower (section 31).

### 28. No other way to lose or win independence — Agreed

There is no forced membership and no independence by better indicators. A conquered country can become free again only by winning an uprising (section 48).

### 29. What conquest means — Agreed (built on 24 December 2026)

- The conquered country **no longer exists as a country**. Its people, territory, resources, taxes, output and everything else become part of the winner.
- Only its memory stays: its culture, its territory and its share of the people. It is a possible country, nothing more. An uprising can bring it back (section 48), then always run by the computer.
- **For a human player the game is lost.**
- The winner takes over its debt (section 35.3).
- Every conquest makes the winner stronger, so one country could swallow the world. Poor and unhappy new regions and uprisings must slow this down; the values are set in the military phase.

**How it works — Agreed (24 December 2026, to test).**

- The country is conquered at the end of the year in which its capital falls, after its last trade and taxes. Either side can be conquered, also the one that declared the war.
- **The winner gets** all people, workers in their jobs, students, money, stocks, machines, mines, infrastructure, satellites and the land with its yearly limits. It taxes the last year's output of the conquered country once. Captured money is no income.
- **The winner keeps** its own system of government, tax rate, science and orders.
- **The army** of the conquered country is disbanded; its soldiers become workers without a job.
- **Neighbours:** the winner now borders on all neighbours of the conquered country. Across the sea the nearest coast of all its parts counts.
- **What ends:** all alliances, trade agreements, deals, sanctions, tributes, relations, spying and shared satellites of the conquered country.
- **When a conqueror is conquered,** its regions go on to the new winner, with all the rest.
- **Its loans** go on under the new owner (section 35.3).
- **Absorption after missed instalments** (section 31) works in the same way, with the same unhappiness of the region, but without the conquest penalty.

## Part VIII — Loans and debt

All rules in this part are **Agreed**, except the values marked open.

### 30. Who can lend and borrow

Only countries lend and borrow, each for itself. Loans carry a **fixed interest rate** for simplicity: 7% (section 35.4).

**One open loan per country.** No country can take a second loan until the first is fully repaid with interest.

**Rules — Agreed on 23 December 2026 (to test).**

- Lender and borrower are land or sea neighbours.
- A country with an open loan cannot lend. A country that has lent can still borrow.
- Either side proposes an amount; the terms are fixed. The other can answer until the next turn, then the offer lapses. There is at most one open offer between two countries, and it can be taken back.
- A lender can promise at most its national budget of the year, all its open offers together. An offer is measured when it is made: if the lender's budget falls before the other accepts, the loan is still agreed. The loan is paid out at the start of the next turn; if the lender no longer has the full amount, it lapses.

### 31. When a country cannot pay — Agreed (23 December 2026)

- The loan is paid first, before protection and everything else in the budget.
- A country that cannot pay the full instalment pays **everything it has**. The rest stays owed and the 7% interest goes on, also on interest that was not paid.
- It gets a clear warning: "warning 1 of 3". It can save itself by raising its taxes or spending less.
- One full instalment ends the row, and the count starts again at 0.
- After **3 missed instalments in a row** the lender **absorbs** the country (section 29). For a human player the game is lost.
- It is absorbed at the end of that turn, **before the conquests by war** (built on 24 December 2026, to test):
  - With several lenders, only one that has missed 3 in a row can take it. If there are several, the one it owes the most takes it (if equal, the one with the oldest loan). That lender takes over its debts to the others.
  - If its capital falls in the same year, the lender still gets the country; the attacker gets nothing and the war ends. If lender and attacker are the same country, it counts as absorption, without a penalty.
  - A country that is absorbed conquers nobody, even if it took a capital that year.
  - A lender that is conquered in the same year absorbs first; then everything goes to its conqueror.
  - A lender can be at war with a third country. That war goes on, and the front stays at the same share of the country.

Example: 1,000 are owed, the instalment is 143 and the country has only 100. It pays 100: 70 of interest and 30 of the loan. It still owes 970, and this is warning 1 of 3.

### 32. What is paid first — Proposal, built to test

A payment covers the unpaid interest of earlier turns, then the interest of this turn, then the loan. The payment asked is never less than the interest of the turn, so a debt cannot grow while the country pays in full.

### 33. Taxes stay free

A country with a debt sets its own taxes, like every other. Nothing forces it to keep them high; it only risks being absorbed.

### 34. No other effect

A missed instalment changes no relation, agreement or deal. It starts a dark age (section 52, not built yet).

### 35. Accounting

Loan money, interest and repayments are each counted once. A country's debt is always exactly what it still owes: the rest of its loan and the interest it could not pay, without the interest to come. A loan and its repayment are no income; interest is (section 11).

### 35.1 Loans are independent of war and politics — Agreed

Loans have nothing to do with war or politics. They continue to be paid under the general rules, even between countries at war.

### 35.2 Loans, alliances and vassals — Agreed

A loan does not hinder an alliance or a vassalage, and neither changes a loan. Only a vassal's fee has to wait for the loan (section 26).

### 35.3 Conquest of a country with debt — Agreed (built on 24 December 2026, to test)

1. The winner takes over the debt of the conquered country and cannot refuse. It pays the lender by the same terms.
2. A debt taken over like this is the only exception to the one-open-loan rule.
3. If the winner misses its instalments, the normal rules hold: after 3 in a row the lender absorbs it.
4. If the conquered country owed money to the winner, that debt is gone.
5. What others owed the conquered country, they now owe the winner. Their count of missed instalments goes on.
6. So a country can have several debts, also two to the same lender and to countries that are not its neighbours. The oldest is paid first and in full, then the next; early repayments work the same way. Until all are repaid it can neither borrow nor lend.
7. A debt taken over starts with no missed instalments, because the winner has missed none. Unpaid interest stays owed.
8. Open offers, and loans that are agreed but not paid out yet, lapse.

### 35.4 Loan terms — Agreed

| Term | Value |
| --- | --- |
| Interest | 7% fixed, every year on what is still owed, rounded down |
| Length | 10 turns; the first instalment one turn after the loan is paid out |
| Payments | Every turn, equal instalments of 14.24% of the loan, rounded up (142% in total); the last one settles the rest |
| Early repayment | At any time, a part or everything, without a penalty; the instalment stays the same and the loan ends sooner |
| Missed instalment | Pays all it has; the rest stays owed with 7% interest; 3 in a row = absorbed (section 31) |
| Maximum size | 30% of the borrower's latest GDP, so no loans on turn 1 |

## Part IX — Artificial intelligence

### 36. Varied development in every game

AI countries must not split budgets equally or follow the same path each game. At the start of every game each AI country receives a randomized development model. The same country can get a different model next game. Models are mathematical priorities, not national personalities.

| Model | Priorities |
| --- | --- |
| A — Economic | Industry, manufacturing, agriculture, energy, trade, tourism |
| B — Scientific | Education, research, AI, robotics, research infrastructure |
| C — Military | Personnel, equipment, logistics, defense, military research |
| D — Resource independence | Extraction, energy, agriculture, processing, domestic production |
| E — Cultural and social | Education, culture, services, population, tourism |
| F — Balanced | Several sectors, not equally |
| G — International influence | Trade, diplomacy, scientific cooperation, culture |

Each AI country also receives a random system of government (section 46). The AI's decisions use the same recommendation math as the player's ministers (section 45).

### 37. How AI decides

Each model gives priority weights to branches (example for model A: industry 25%, manufacturing 20%, trade 15%, agriculture 10%, energy 10%, science 8%, education 5%, culture and tourism 7%; values not final).

The AI weighs available money, workforce, resources, existing capabilities, costs, shortages, opportunities, threats, happiness and its debt position. Two mechanisms work together: the randomized strategic model, and dynamic reactions to shortages, crises, threats, opportunities and diplomatic changes. The model sets priorities; it is not a fixed script.

**AI decision algorithm — Agreed (values to test).** The AI uses the same formulas and sees the same information as a player. Its character comes only from its starting weights; it reacts to the same minister reports.

**Identity at the start (seeded):** a development model (A–G) and a premade system of government. Each weight varies by up to ±20%, so two AIs with the same model behave differently.

| Model | Economy | Education | Science | Infrastructure | Health & services | Defense | Culture | Diplomacy & spying |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A Economic | 30 | 10 | 10 | 20 | 10 | 10 | 5 | 5 |
| B Scientific | 15 | 20 | 30 | 10 | 10 | 5 | 5 | 5 |
| C Military | 15 | 10 | 15 | 10 | 5 | 35 | 5 | 5 |
| D Resource independence | 30 (mining, energy, agriculture) | 10 | 10 | 20 | 10 | 10 | 5 | 5 |
| E Cultural & social | 10 | 20 | 10 | 10 | 20 | 5 | 20 | 5 |
| F Balanced | 15 | 15 | 15 | 15 | 15 | 10 | 10 | 5 |
| G International influence | 15 | 10 | 10 | 10 | 10 | 5 | 15 | 25 |

**Urgency (0–100), measured each turn by the ministers:** Economy (food, resource shortage, unemployment), Health & services (happiness near the revolt threshold), Defense (a neighbour's estimated strength above its own in a shared domain), Finance (default risk), Education (skilled or expert workers short of jobs).

```latex
\text{Department share} = \frac{\text{weight} \times (1 + \text{urgency} / 50)}{\text{sum over all departments}}
```

**Survival rules (override everything):** food shortage means agriculture is funded first; happiness within 10 points of the revolt threshold means taxes −2 points and more services; a risk of missing an instalment means no new spending and no new loan until fixed payments are safe.

| Decision | Rule |
| --- | --- |
| Taxes | Move ±2 points per turn toward the highest rate that keeps happiness at least 20 above the revolt threshold |
| Workers | Fill the jobs with the highest output per worker first; train skilled or expert workers where short |
| Research | Split by the model's priorities; never assign scientists beyond the speed cap; prefer sub-branches that fix its own shortages |
| Trade | Sell surplus at world price; buy a shortage if cheaper than the output it would lose |
| Loans | Only if the expected yearly return is above 7% and the instalment stays under 10% of the budget |
| Alliance with a neighbour, any type | Propose or accept if the relation is ≥ 50 and the calculated advantage is positive; end it when it costs more than it gives |
| Become a vassal (proposal) | If it is likely to be attacked and an army of its own would cost more than 25% of its budget |
| Protect a vassal (proposal) | If the fee, the first right to its surplus and its value for the Diplomacy victory outweigh the risk of war |
| Diplomacy money | To neighbours and trade partners, by their trade value and the chance of an alliance |
| Spying | Only on threatening neighbours or war targets, when estimated spying power beats estimated counter-spying |
| Declare war | Only if its system allows it; own strength at least 1.5× the target's with a spy report, 2× without; count the target's allies and protector; no second conquest within 10 turns, for every model (owner, 1 January 2027) |
| Ask for peace | Forces below 30% of the war's start and the enemy stronger |
| Accept peace | If the war would cost more than the tribute brings |

**Randomness:** options scoring within 5% of each other are chosen by the seeded random number. **Fairness:** the AI never sees hidden data; without a spy report it estimates like a player.

Example: Model A with a 10% food shortage (Economy urgency 60). Economy weight 30 × 2.2 = 66; total 136. Budget: Economy 48.5%, Infrastructure 14.7%, Education, Science, Health and Defense 7.4% each, Culture and Diplomacy 3.7% each. Agriculture is funded first inside Economy.

### 38. AI and alliances — Agreed

AI countries can and should make alliances, become or protect vassals, lend and borrow, **based on their calculated advantage**: for example more research, cheaper trade, or protection. The exact checks are set in the AI phase.

### 39. Fairness and reproducibility

AI follows exactly the same rules as the player, with no hidden advantages. Randomness changes decisions, never the rules. The random seed is recorded so a game can be reproduced.

## Parts X–XII — Victory, turns, mathematical rules

### 40. Victory and rankings

Conquest is not required. Proposed rankings: economic power, science, military, cultural influence, diplomatic influence, overall development, and possibly territorial influence. Tourism counts inside economic power. Victory conditions are in section 54.

### 41. Turn structure (agreed: one turn = one year)

1. National report: population, happiness, economy, resources, workforce, debt, capabilities.
2. Taxes and budget allocation to departments and branches.
3. Workforce allocation.
4. National development: production, consumption, investment, research, infrastructure, population.
5. Empty. Absorption after 3 missed instalments in a row happens at the end of the turn, like every conquest (from the military phase). The instalments themselves are paid in stage 2, before the departments share out the money (section 11).
6. International actions: diplomacy, trade, loans, intelligence, alliances, sanctions, permitted military actions.
7. AI decisions.
8. World simulation: trade, diplomacy, military interactions.
9. Annual results: GDP, new prices, happiness, relations and conquests, explaining why each significant change happened.

The exact order may change to avoid calculation dependencies and unfair timing.

### 42. The six mathematical rules — Agreed

1. **No unexplained bonuses.** No advantage from real history, identity or reputation.
2. **No free capabilities.** Population, money and resources are inputs; capabilities are built.
3. **Conservation and accounting.** Every amount of money, resource, worker and debt is accounted for; nothing is counted twice.
4. **Identical rules** for player and AI.
5. **Explainable results.** The game says why GDP, production, military, population, research, happiness or debt changed.
6. **Controlled, reproducible randomness.** Randomness never replaces the simulation; seeds are recorded.

## Part XII-B — Play, interface and new systems (agreed 16 December 2026)

### 43. Era and game length

The game starts in a neutral present day, shown as Year 1: modern technology, equal for everyone, no real calendar or history. One turn is one year. The game is open-ended with victory targets and a turn limit (section 54).

### 44. Game start and interface

1. As in KAJ, the player picks a continent, then zooms in and picks a country.
2. A popup replaces the KAJ passport: "You are chosen to lead your country", with flag, population and resources, and a short guide to what each means (for example, population is not manpower). The guide covers only what the game starts with. The popup also covers the game's loading time.
3. The player clicks Begin Game.

**The game screen — Agreed (owner, 23 December 2026; built in Phase 15).**

| Part | Shows | Allows |
| --- | --- | --- |
| Left, the big map (as in KAJ) | Own country and neighbours, with their capitals. Changes as borders change. In a war: the waves (section 48) and one army marker per side at the front line, which moves when the turn ends; the marker shows Land, Air, Sea and Space, of an attacking army only the forces at the front; the enemy's numbers only with a spy report. | Click a neighbour: alliance, trade, loan, spying, war. Click the enemy: this year's war plan. Only neighbours can be attacked. |
| Top right, the world map | Whole world, without capitals; can go full screen | Contact and trade with any country, from stage 3 |
| Bottom right, the capital | A view of the capital with the palace and a building for each ministry | Click a building: its data and decisions. Palace: budget, taxes, system of government; Defence: the seven forces; the others: their departments |

The view of the capital is a menu: the player places no buildings (section 3). On a phone one part is shown at a time.

**Open: the design of the capital.** It is decided in the design step before Phase 15. Ideas to decide on then: ministries that grow and shrink with their results (for example Defence with the strength of the forces); about 7 building styles by region; houses by population and tall buildings by wealth; a palace that follows the system of government; smoke in a war and protesters in a revolt. A test on 23 December 2026 showed that code can draw this without pictures, at no cost.

**Neighbour rules.** A country can attack only a neighbour, and can have alliances only with neighbours, and a vassal's protector must be its neighbour. Conquest changes who the neighbours are. Eight areas have no land neighbours (Iceland, Sri Lanka, Japan, Philippines, Madagascar, Caribbean, Australia, New Zealand), so coastal areas get **sea neighbours** whose nearest coasts are within 800 km across sea (section 2). The Americas connect with the rest of the world from the start through Russia–United States (Bering Strait) and Canada–Denmark & Greenland. A country can borrow only from a neighbour.

**Turns.** Each turn shows tasks (set taxes, spread the budget and others). As in Civilization 6, a turn cannot end until every task is done. Each task opens a popup with a guide and the actions it allows. Budget, culture, science and the other areas can be opened at any time. Taxes and budget change once per turn.

**Step-by-step unlock.** At the start the game is simple, like a small kingdom without ministries. Advanced options are visible but greyed out with a note: "Not enough budget for this". As the budget grows they unlock, each with its own guide, so players learn one element at a time. The engine has every layer from the start; only the display unlocks.

**Unlock stages — Agreed (values to test).** Unlocks are measured by budget per person, so countries of every size start at the same level (about 100 per person).

| Stage | Budget per person | Unlocks |
| --- | --- | --- |
| 1. Kingdom (start) | \~100 | Taxes; budget for Economy, Education (skilled course), Health, Defense, Diplomacy and Spying; workforce; the world market; contact and deals with immediate neighbours only (land or sea); war with neighbours; alliances and vassalage |
| 2 | 200 | Science research, culture and generic wonders, loans; contact and deals with every country on the same continent |
| 3 | 400 | Ministries and ministers' reports, graphs and data; contact and deals with any country in the world |
| 4 | 800 | Expert education course, spy actions, advanced system-of-government rules |
| 5 | 1,600 | World Wonder and "Discovery of eternal life" (each also keeps its own conditions) |

Once unlocked, always unlocked. The same thresholds apply to the AI. Exception: one general counselor advises on everything from turn 1; the special ministers come with stage 3 (section 45). With 3–5% growth, stage 3 comes around turn 35, stage 4 around turn 55 and stage 5 around turn 75.

**Reach of contact by stage — Agreed (owner, 17 December 2026).** In stage 1 the map is greyed out and a player can communicate only with its immediate neighbours, land or sea (as KAJ's walking moves). In stage 2 a player can communicate with every country on the same continent (continents split as in KAJ). Only in stage 3 can a player communicate with any country in the world.

**What the reach limits (changed by the owner, 1 January 2027, not built yet).** It is a real rule of the game, the same for the player and the AI, and it limits only direct actions: deals, trade agreements, diplomacy money, spying. The world market stays open to everybody from turn 1 ("merchants bring goods from far away"), because most trade is food. To be tested with the AI.

**Data and graphs.** Every turn is recorded (needed anyway for explainable results), so players get Capitalism Lab-style graphs and tables to manage by data.

### 45. Ministers

Each country has a minister per ministry (science, military, culture and others) who reports and recommends, which also serves as a guide. Until stage 3 one general counselor does this for all areas, crises and wars included (owner, 1 January 2027); then the special ministers take over (section 44). The reports also give advice on alliances and vassalage. Recommendations are probability-based. The AI uses the same recommendation math.

**Popups only in a crisis (owner, 24 December 2026).** Normal reports never open a popup: the player reads them by clicking a ministry in the capital, at the bottom right (section 44). Only a crisis opens one. Then the minister or counsellor (the title depends on the system of government) says what is wrong and suggests solutions; the player decides. The AI uses the same calculation. In AI Technocracy the suggestions are applied automatically.

Proposed limits, to be approved and tested when it is built:

| Area | Crisis |
| --- | --- |
| Food | 1% or more of the food is missing (from there happiness cannot be above 0) |
| Happiness | Below the revolt threshold, so that a revolt starts next turn |
| Work | 10% or more of the workforce has no job |
| Energy and materials | A sector stands still by 25% or more because something is missing |
| Money | A loan instalment or tribute could not be paid in full |
| War (built) | War is declared on the country, only the wave of its capital is left (and, if it was attacked, whether it may now use atomic bombs without a penalty), atomic bombs fell on it, or its enemy has some; also in peace: spies found that a country has started to build atomic bombs |
| Army (built) | Part of the upkeep could not be paid; during a war also: 10% or more of the soldiers or of the food and oil of an attack is missing, or 25% or more of a material for new forces |
| Culture | A neighbour can propose a referendum (section 51) |
| Immigration (built, on the test page) | More than 1% of the people arrived in a year: keep the doors open, or close them (section 8). It returns only if this is still happening 5 years later |

Science has no crisis, so it never opens a popup. A crisis opens a popup once, when it starts, and again only if it has doubled or is still there after 5 turns. Every area has its own popup with the same weight, also during a war: a crisis of the army is never hidden behind one of the war. Several crises of the same area share one popup (changed by the owner, 24 December 2026).

**Minister of Defence — Agreed (24 December 2026, values to test).** The generals report through him, so there is one place for everything about the army: the Ministry of Defence.

- **After every year of war** he reports, without a popup; in peace he speaks only in a crisis. The last report comes when the war is over.
- **Several wars (25 December 2026):** one report for each of them. His popup also says when our military ally is attacked and we must join. Before a player declares war he says which military ally of the target must then fight against us, and which of our own alliances would end.
- **Winner and loser (25 December 2026; built):** he tells an attacker that a war without the land or a tribute is a defeat. If the enemy has an older war, he says who would get its land, and advises a tribute instead of waiting for the capital. Before a player attacks such a country he explains this in a popup and asks "Are you still sure you want to declare this war?"; without a yes nothing is declared.
- **He uses only what the country knows:** what the own troops saw (the forces that fought them last year, rounded to the first digit), what spies and satellites found, and what everybody knows. For each force the best source counts: exact satellites, spies, rounded satellites, own troops.
- **He suggests** a plan for next year, attack or strong defence, the force in which new money helps most, and what to propose or answer about peace. He works out next year's battle with the rules of section 48 for every plan the enemy can choose, all equally likely.
- An attack is suggested when the front would move by at least 3% of a country on average and 90% of its supplies are there; peace when 2 waves are lost or the will to fight will be below 60%; a tribute when 2 waves are held, unless the enemy's capital would fall next year.
- He only informs. Nothing is ordered by itself (except in AI Technocracy, once the AI exists).

### 46. Systems of government

At the start every player either picks a premade system or builds **My own system** by picking each rule from the full list. Both options are open to every player and to the AI from the start, so the choice is fair.

| System | Note |
| --- | --- |
| Market Democracy | Premade rules |
| Social Democracy | Premade rules |
| Single-Party State | Premade rules |
| Military Rule | Premade rules |
| Autocracy | Premade rules |
| AI Technocracy | Premade rules |
| My own system | Player picks every rule; can change any rule at any time |

Systems use generic names; no real country is named as an example. A premade system can be changed only after a revolt. Open: the range of each rule in My own system.

**Rules of the premade systems — Agreed (values to test).** "My own system" sets each of the same eight rules within a range.

| Rule | Market Democracy | Social Democracy | Single-Party State | Military Rule | Autocracy | AI Technocracy |
| --- | --- | --- | --- | --- | --- | --- |
| Maximum tax rate | 40% | 60% | 70% | 60% | 50% | 50% |
| Economic productivity | +10% | 0 | −5% | −10% | 0 | +5% |
| Public services efficiency | 0 | +10% | 0 | −10% | 0 | +10% |
| Research speed | +5% | +5% | 0 | 0 | 0 | +10% |
| Military production | 0 | −5% | +5% | +15% | +5% | 0 |
| Weight of freedom in happiness | High | High | Low | Low | Medium | Low |
| Revolt threshold (happiness) | 0 | 0 | −20 | −30 | −10 | −10 |
| Declaring war | Needs happiness above 0 | Needs happiness above 0 | Free | Free | Free | Free |

Systems with lower revolt thresholds suffer bigger revolt damage when a revolt comes. In AI Technocracy the ministers' recommendations are applied automatically.

**Elections in the democracies — Agreed (owner, 23 December 2026; values to test; built after culture and the military).** In Market Democracy and Social Democracy the people vote every 5 turns. The vote is calculated from three things: happiness, culture and economy, each with its own threshold. If a threshold is not reached, the government loses the election.

- **First loss:** budget limits for the next 5 turns, until the next vote: a minimum share for the departments that improve what was below its threshold, and a highest share for the military.
- **Second loss in a row:** the limits stay and riots break out, by the rules of a revolt (section 13). As after every revolt, the country can then change its system.
- A won election ends the limits and sets the count of losses to 0.
- **War:** the vote is postponed, and the limits do not apply, only while the country is at war because it was attacked. A war it declared itself changes nothing, so nobody can start a war to avoid elections.
- So a democracy cannot put its budget into the military and ignore its people, unless it is attacked or changes system.
- The same rules apply to the AI. The other systems have no elections.
- The yearly report shows the three values, their thresholds and the turns left until the vote.

### 47. Science by investment

Players split the science budget between branches and sub-branches; they never pick a technology. Discoveries arrive from the investment and are announced by name. Each raises its sub-branch's level only. Where the budget goes has strategic consequences: investing in sea power instead of land power, or in oil instead of minerals, makes a country strong in one place and weak in another.

Research takes years. Many projects can run at once if the budget allows, but none can be sped up.

**Research formula — Agreed (values to test).** 23 sub-branches, each with a level from 0 to 20. Each sub-branch has its own effect and trade-off, so countries choose different directions.

| Sub-branch | Effect per level | Trade-off or use |
| --- | --- | --- |
| Land, Sea, Air | +10% strength of their forces (section 48) | Air counts for bombers, drones and air defence |
| Military space | Missiles (level 3), military satellites (level 3, with Semiconductors 2), atomic bombs (level 8, with Air 8); a higher level wins in space | It has no force of its own |
| Agriculture, Mining, Energy, Industry, Manufacturing, Services | +10% output of that sector | — |
| Robotics | +10% output per worker in mining, industry, manufacturing | Fewer jobs, possible unemployment |
| Semiconductors | +10% manufacturing output, +3% air strength | Needs rare earths |
| Artificial intelligence | +5% research points, +5% budget efficiency | Never passes the minimum-time cap |
| Computing and networks | +10% services, trade and finance output, +5% counter-spying | Helps service economies, not industry |
| Materials science | Capital wear lowered by 0.2 points per level, wonders 3% cheaper | Slow but lasting |
| Renewable energy | +10% energy output from lithium and capital, no oil, gas or coal needed | Frees countries without oil; needs lithium |
| Civil satellites | +5% spying power; transport cost per km ÷ (1 + 0.03 × level), added to Transport and logistics; from level 3, with Semiconductors 2, civil satellites can be built (section 48), whose benefits are added to these effects | Expensive early levels |
| Transport and logistics | Transport cost per km ÷ (1 + 0.05 × level), +5% new military power per budget | Favours far-trading countries |
| Medicine | Fewer deaths in all age groups: ÷ (1 + 0.1 × level) | Faster population growth |
| Public health | Fewer child deaths (added to Medicine in the same formula), +1.5 points to the services input of happiness | Happier, younger population |
| Biotechnology | +10% food per farmland | For countries short of farmland |
| Longevity | Fewer elderly deaths (added to Medicine in the same formula); fewer people move from working age to elderly | More workers, more elderly |
| Wellbeing | +1 happiness point | Stability without more services spending |

```latex
\text{Points per turn} = \text{Scientists} \times \text{Funding} \times \text{Supply}
```

- Scientists: expert workers assigned to the sub-branch, 1 point each per turn.
- Funding: budget ÷ (scientists × GDP per worker), at most 1.
- Supply: share of needed rare earths, lithium and copper available, at most 1.

```latex
\text{Cost}_n = 500 \times 1.3^{\,n-1} \qquad \text{Minimum time}_n = 2 + \lceil n/2 \rceil \text{ turns}
```

**Land, Sea, Air and Military space** get points only when the country's own order names them: without an order the points go equally to the 19 civil sub-branches, and points that the others cannot take never go to these four. They count for the 300 levels of the Science victory, and a country without a coast may research Sea (Agreed, 23 December 2026).

Points per turn can never exceed cost ÷ minimum time; anything above is wasted. This is the rule that research cannot be sped up.

| Level | Cost (points) | Minimum turns | Points per turn for top speed |
| --- | --- | --- | --- |
| 1 | 500 | 3 | 167 |
| 5 | 1,428 | 5 | 286 |
| 10 | 5,302 | 7 | 757 |
| 15 | 19,687 | 10 | 1,969 |
| 20 | 73,095 | 12 | 6,091 |

Level 20 takes at least 150 turns in a sub-branch. Each level reached is announced as a discovery with a generic name; names and order come from the recorded seed.

**Research alliance:** both countries get +10% research points (section 22). Each keeps its own points, levels, scientists and money.

Example: Land from level 5 to 6 (cost 1,857, minimum 5 turns, cap 371 points per turn). 300 scientists at 80% funding make 240 points and need 8 turns. 600 fully funded scientists make 600, capped at 371, and need the minimum 5 turns.

### 48. Military power and war

Changed by the owner on 23 December 2026: seven forces (three of them ships), war plans and a front in waves replace the war of units per domain. All values are to be tested.

**Forces — Agreed.** The defence budget is split between seven forces. They are power numbers, not units that are built or moved one by one. Every country has the same kinds of forces; only the investment differs.

| Force | Good against | Weak against | Science | Price of one unit of power |
| --- | --- | --- | --- | --- |
| Ground forces | Take and hold land | Bombers, drones | Land | 100,000 |
| Bombers | Ground forces, economy | Air defence | Air | 100,000 |
| Drones | Ground forces | Air defence | Air | 50,000 |
| Air defence (jets, anti-aircraft, anti-drone) | Bombers, drones | Does nothing on the ground | Air | 50,000 |
| Destroyers | Strongest at sea for their price; protect carriers | Do nothing on land | Sea | 100,000 |
| Battleships | Fight at sea and bombard ground forces near the coast | Expensive; destroyers | Sea | 200,000 |
| Carriers | Carry ground forces, bombers and drones across the sea | Weak at sea; need a destroyer each | Sea | 200,000 |

Ships need a coast.

**Submarines instead of battleships, and a new role for drones — Agreed (owner, 1 January 2027, not built yet; the table above is the game as it is now).** Battleships are obsolete. There are still seven forces. The values come from a trial.

| Force | Hits | Is hit by |
| --- | --- | --- |
| Submarines (sea only) | All ships, other submarines too | Submarines; destroyers, but only weakly |
| Destroyers | Ships at sea, submarines only weakly; with cruise missiles also ground forces near the coast | Submarines, drones, destroyers |
| Carriers | Little; they bring ground forces and planes across the sea | Submarines, destroyers |
| Drones (land, sea and sky) | Ground forces; at sea only destroyers, never submarines; in the sky only other drones, never bombers | Air defence, drones |

- **Submarines cannot open the way for a landing.** They only sink ships, so they are a good defence for small coastal countries, by the same rule for all.
- **Cruise missiles** of destroyers take the place of the guns of battleships: about half the effect of a bomber (to test), and only until the first wave has fallen.
- **Drones are cheap to build and weak.** Few of them achieve almost nothing on land, at sea or in the sky; only very many together raise their success, and their damage stays far below that of missiles and cruise missiles. Each drone fights in one place a year; they are split by the enemy's forces or by order.
- **Destroyers hit submarines weakly**, so that a country with many submarines cannot block every landing for ever. In a fight between the two the submarine has the advantage.
- **Drones never hit bombers:** cheap drones must not stop expensive planes. That stays the job of air defence.
- Open, decided with the trial: all prices and how strong each effect is.

Upkeep is 10% of the price a year. One unit of ground forces needs 10 soldiers, a battleship or carrier 6, one of the others 3. Military space level 3 opens missiles: bombers do 50% more damage for one year, for 20,000 per bomber.

**Military satellites — Agreed (24 December 2026, values to test).** They are no force like the others but a few single objects with a very high price, so only strong countries can have them.

| | |
| --- | --- |
| Price | 2 billion each (20,000 units of ground forces), paid from the defence money in one year |
| Upkeep | 15% of the price a year; a satellite whose upkeep is not paid is lost |
| Science | Military space level 3 and Semiconductors level 2 |
| Materials | 40,000 rare earths, 20,000 lithium, 100,000 bauxite, 100,000 oil, bought a year ahead |
| Soldiers | None, and nobody dies with a satellite. Space colonization may change this later, because it brings astronauts |

- **They see** the forces, satellites and atomic bombs of other countries as they are now, never the war plan, soldiers, science, budget, happiness or whether atomic bombs are being built: with 1 satellite those of the neighbours in rounded numbers, with 2 exactly, with 3 those of the whole world in rounded numbers, with 5 exactly.
- **In a war** each satellite adds 2% to the strength of all own forces, at most 10%, in attack and defence, and stops 5% of the atomic bombs, at most 25%.
- **War in space** happens only between two countries at war, before the battle of the year, also when both armies stay at home. The yearly order says how many satellites attack. Each one is used up and destroys own Military space level ÷ the enemy's level satellites, only whole ones; no more are used than needed. Both sides strike at the same time.
- Satellites built this year see at once, but help and fight only from the next year.
- A country orders how many it wants; the order stands, so lost ones are replaced when money and materials allow. Without orders a country has none.

**Sharing and selling what satellites see — Agreed (24 December 2026, values to test).** A country may let another one see what its military satellites see, for free or for a price per year.

- **Offer:** only the owner of the satellites offers, to any country; the other answers yes or no. No answer by the end of the next turn means no. Either side can end it at any time, without a penalty.
- **What it sees:** everything the giver's satellites see now, just as exactly, except the giver's own forces. Views do not add up: the best single one counts. The receiver cannot pass it on.
- **Limit:** each satellite serves one other country, open offers included. When satellites are lost, open offers end first, then the newest agreements. Nothing is paid back.
- **Free:** +10 in the relation target of the two while it lasts (section 49), and later culture for the giver, once culture exists.
- **Sale:** from 1 to 100 million a year. The seller can ask less, never more, so that small countries can pay it too. The buyer's spying department pays at once and then every year in advance, before its spies; if it cannot pay in full, the sale ends. The seller can spend the money from the next turn on; it is part of its national income, but not of GDP.
- **End:** a war or a sanction between the two ends it at once.
- Only the two countries know about it. Countries without orders accept every gift, never buy and never offer.

**Civil satellites — Agreed (24 December 2026, values to test).** They are real objects too, built and kept like the military ones, but they help the economy.
- **Cost:** 2 billion each, an upkeep of 15% a year (300 million) and the same materials, bought a year ahead. They need Civil satellites level 3 and Semiconductors level 2. The economy department pays the price and the materials; the upkeep is paid like that of the military ones, and a satellite whose upkeep is not paid is lost.
- **Each one adds, from the year after it is built:** 1% food per hectare (weather), 1% output of services, trade and finance and of the limits of their demand (communication), and 5% to what lowers the transport cost per km (navigation).
- **At most 5 count,** own and received ones together. The effects of the science level stay and are added.
- **Sharing and selling:** the rules above, with two differences: the buyer pays from its economy department at the start of every year in which the satellite helps, and the help starts in the year after the agreement. Each satellite serves its owner and at most one other country, which gets the help of one satellite. Sharing both kinds for free improves relations only once.
- **War:** they cannot be attacked. A war or a sanction between the two ends the sharing; what is paid for this year goes on to its end.

**Strength** = power × (1 + science level ÷ 10) × morale × effect of the war plan × 1.2 for the defender at home × satellites (up to 1.1).

**Morale (changed on 24 December 2026, values to test)** starts at 100%, and these points are added; it never falls below 10%:

| Part | Points |
| --- | --- |
| Military science | +3 per level, at most +60 |
| Happiness | −20 to +20 |
| Culture | up to +10 |
| Won the last year's battle | +10 for one year |
| War weariness | −2 for each of the first 4 years, −15 for each year after, × the factor of the system (see below) |
| Missing supplies of an attack | up to −40 (see below) |

**War plan — Agreed.** Each side secretly chooses one plan a year; there are no dice. The better plan gives +25% strength, the worse −20%, the same plan nothing. A successful spy sees the enemy's forces and its plan. A country without orders chooses strong defence.

| Plan | What it does | Beats |
| --- | --- | --- |
| Fast attack | The front moves 1.25 times as far, own ground losses × 1.25 | Bombing campaign |
| Bombing campaign | Bombers also destroy the enemy's economy, the front moves half as far; needs 10% of the power in bombers and drones | Strong defence |
| Strong defence | Own ground losses × 0.5; wins back lost ground but never crosses the border | Fast attack |

An order is for one year. Spies only inform: the army always uses the plan that was ordered.

**Attack or stay home — Agreed (24 December 2026).** The yearly order also says which share of each force attacks; without it, all attack.

- On foreign land, and at the border or the coast, only the forces that attack fight. What stays at home has no losses and needs no supplies. On its own land a country always fights with everything.
- At the border and the coast a country with a strong defence stays at home. If both stay at home there is no battle that year. If both want to attack across a land border, the country that declared the war does; across the sea, the stronger fleet, the attacked country only with carriers.
- If all stay at home while a country holds foreign land, its army goes back to the border.
- A country without orders keeps a strong defence and never attacks.

**Supplies of an attack — Agreed (24 December 2026, values to test).** Every soldier on the attack needs supplies each year; soldiers at home need nothing extra.

| Per attacking soldier | On land | Across the sea |
| --- | --- | --- |
| Food, beside the normal food | 1 | 2 |
| Oil | 5 | 10 |

- **Oil:** the defence department buys it a year ahead, 5% more than the need that the own mines do not cover, before it builds new forces. If its money is not enough, the economy department pays when it has more left; without this the first year of a war could not be supplied. Power plants do not burn this oil.
- **Food** is added to what the country eats, and its people pay for imports. If the country lacked food last year, the attackers lack the same share.
- Missing supplies lower morale by up to 40 points, by the shorter of the two.

**The battle — Agreed (23 December 2026, values to test).** Only power with soldiers fights. "Share" is a side's part of the two strengths that meet.

- Air defence shoots down 80% × its share of the drones, but only 40% × its share of the bombers and 20% × of those with missiles (changed by the owner, 24 December 2026; before: 80% of all).
- The survivors destroy 70% × their share of the ground forces, and half of the drones used are gone.
- Ground forces lose 30% × the enemy's share.
- **Economy (value to test):** only a bombing campaign hits it. Every bomber that survives the air defence destroys 100,000 (its own price) × its air strength of machines, mines and infrastructure, missiles add 50%; at most 10% of the enemy's a year.

Across the sea (ships do nothing in a war on land):

- The fleets fight first. At sea a destroyer and a battleship count 1, a carrier 0.25. Each fleet loses 30% × the enemy's share; a carrier without a destroyer beside it loses twice as much.
- Only the stronger fleet crosses. The part of its carriers and battleships that gets through is its lead: all against no fleet, half against a fleet half as strong.
- A carrier carries 8 units of ground forces, bombers or drones. Up to 400 km from coast to coast planes fly from land and the carriers take only ground forces; farther away planes need places on the carriers too, and all share them in proportion.
- Battleships that get through hit the ground forces like bombers, but only until the first wave has fallen.
- The defender's planes always fly, because they fight at home.
- The front stops at the coast for that year; the next year the side with the stronger fleet can land, if it has carriers.

**The front and the waves — Agreed.** Every country is divided into four waves. The first three go from the attacker's border across the country; the fourth is always the area around the capital. A lost wave turns red on the map, and green again when it is won back.

1. War is declared in one turn; the first battle is a turn later. The first war is possible from turn 11, because no country can have allies or protection earlier.
2. Each year air defence hits bombers and drones, the survivors hit the ground forces, then the ground forces push the front. New forces join after the battle.
3. The front moves by 4 × (own share of the strength of both sides − 50%) of the country, so a strong army takes several waves in a year. If both sides have nothing, it does not move.
4. To hold a wave the winner needs ground forces: 1 unit per 2,000 people for the whole country, a quarter of that per wave.
5. An army that is pushed back stops at the border for that year. The next year the attacked side can cross it, and then the waves of the attacker's own country fall.
6. **When the fourth wave falls, the capital is lost and the country is conquered** (section 29). Debt can also end a country (section 27).
7. Each lost wave costs the country 10% of its output while it is red. It works like a strike: every sector stands still by that share from the next year, and those workers are not unemployed.
8. With several enemies each has its own front (see below).
9. Between sea neighbours the front starts at the nearest coast.

With twice the strength an attacker wins in about 2 years, with three times in 1 or 2.

**Length and peace — Agreed (changed on 24 December 2026).** A war has no fixed end. It ends when a capital falls, when both sides agree on peace, or when an army gives up. When a capital falls the country is conquered at the end of that year. In every peace all waves go back.

| Who | Can offer |
| --- | --- |
| The side on foreign land | Withdrawal, the other pays tribute; or withdrawal without conditions |
| The other side, and at the border both | The end of the war, it pays tribute itself; or the end of the war without conditions |

- **One side proposes, the other must answer yes or no.** No means that the war goes on, and either side can propose again. An offer comes before the year's battle, so an agreed peace stops that battle.
- One proposal a year in each war; if both sides propose in the same year, the one of the attacked country counts.
- In an alliance only the country that was attacked proposes and answers. When the war ends, it ends for all its allies (built). Tribute is only between the attacker and the attacked country. The attacker and a helper that goes home may not attack each other for 10 turns either.
- **An army gives up** when its morale without science is below 50% after the battle. On foreign land it goes home and nobody pays; otherwise its country pays tribute. If both would give up, the one with the lower morale does. A country in this state cannot declare a war.
- After every peace neither may attack the other for 10 turns, or until the tribute is paid if that takes longer.

**War weariness — Agreed (24 December 2026, values to test).** Every country counts its years of war weariness.

- One more after each year of battle for the side on foreign land, or, with the front at the border, for the country that declared the war; at most 15. When the front crosses the border the other side starts to count, and the first keeps its years.
- In peace half a year fades each year, during a war nothing. So one war after another hurts more.
- Happiness falls by 1 point for each of the first 5 years and by 4 for each year after, × 1.5 in the democracies, 1 in Autocracy and AI Technocracy, 0.75 in a Single-Party State, 0.5 under Military Rule (after 8 years −25.5, −17, −12.75 and −8.5).
- It also lowers morale, by the same factors. Without victories or other losses an army gives up after about 6 years in the democracies, 7 in Autocracy and AI Technocracy, 8 in a Single-Party State and 11 under Military Rule. So a war between equal armies is over after about 10 years.

**Tribute:** 10% of the loser's budget each turn for 10 turns. The loan is paid first, then the tribute. A country that cannot pay the full tribute pays what it has left, and that turn does not count towards the 10. After 3 such turns in a row the peace ends, and the winner may attack again at once; before that neither may attack the other. A missed tribute alone never conquers a country. Tribute is not a loan and does not count toward the one-loan limit. The budget is the national income of the turn, without the reserve; a year without income counts as missed; missed money is not owed later. The winner can spend it at once, and it counts in its national budget of the next turn. Of several tributes the oldest is paid first.

**During a war** the two do not trade, and their trade agreement and deals end. Loans go on. The people behind lost forces die. A war and a sanction together lower the relation target by 50, not by 100.

**Who fights:** every country fights with its own forces. Military allies and the protector of a vassal must join when the ally or vassal is attacked (section 23).

**Several enemies (Agreed, 25 December 2026; built):**

- **Only one country can attack another at a time (Agreed, 25 December 2026; built).** Whoever comes later is told: "Austria is already attacked by Germany". Such a refusal costs nothing. When that war is over, the next one may attack.
- If two countries that are not allies declare war on the same country in the same year, the one whose capital is nearer to the capital of the target gets the war; the other is refused.
- A country that attacks somebody can be attacked itself, so nobody is safe because of a war of its own. A country may attack as many neighbours as it wants; the limit is on the target, not on the attacker (owner, 1 January 2027, not built yet: today it leads only one war that it declared itself; 1, 2 and unlimited are compared first). So a country has several enemies when it attacks several, when another attacks it, or when it or an ally of its enemy has to help.
- An ally that said yes to several attacks of the same partner splits its army over them like its own fronts; the least part of one half then counts for all of them together (proposal, 1 January 2027).
- Its forces are split over its fronts in proportion to the armies of the enemies there, seen in round numbers (the first digit), or by its own order. Ships only go to wars across the sea. One plan counts for all fronts, or a different one for each enemy.
- Every front has its own waves, its own winner of last year and its own peace. The lost shares of all fronts are added: for the lost output (10% per wave) and for the fall of the capital.
- Supplies come from one stock and are short everywhere alike. War weariness grows by one year at most in a year; new (agreed 1 January 2027, not built yet): every further war that the country declared itself adds another year, but not wars in which it is attacked or helps an ally. The war counts once for happiness, and all enemies together bomb at most 10% of the economy in a year.
- **Who gets a fallen country:** the enemy in its oldest war gets everything, however much land others hold, also when that enemy holds none (changed on 25 December 2026). If that war ends before, the next oldest counts. A helper never gets it. If two countries fall in the same year, the one that lost more falls first, if equal the one that declared the war; what it had taken is saved.

**Winner and loser (Agreed, 25 December 2026; built, values to test):**

- A country that declared a war wins only if it gets the other country, or a tribute. In every other case it is the loser: after a peace without tribute, when it pays itself, when its army gives up, or when somebody else gets the country. An ally that attacked with it loses too.
- The army of the loser has 10 points less morale for 10 years, in every battle, and gives up sooner. Several lost wars do not add up; the 10 years start again. Winning another war does not end them. A conqueror does not take them over. The attacked country never gets this penalty.
- The attacked country learns, if the attacker is the loser and its own army attacked in at least one battle: one level more in Land and in Air, and in Sea after a war across the sea, each only where the attacker is ahead. As with stolen technology it is the next level, and points collected for it are lost. Not Military space, and nothing for helpers.
- Everybody knows who lost a war and for how long. The new levels stay secret, as all science.
- When the culture phase comes, the loser also loses a part of its culture for 10 years (the number is open).

**Allies in an attack (Agreed, 25 December 2026; built).** Example: Germany wants to attack Austria, and Italy is its military ally.

- **Ask first.** Germany must ask Italy and wait for the answer. Until then it cannot declare the war, so it always knows who fights before it decides.
- **Yes:** if Germany starts the war, Italy fights in it to the end. Neither can choose to leave early (only an army that gives up goes home); they win or lose together. If they lose, both armies get the 10 points less morale. Only Germany gets the land.
- **No, or no answer:** the Military alliance ends; alliances of other types go on. Germany then decides: attack alone, or not at all.
- **Italy cannot attack a friend.** If it has a peace or an alliance with Austria, it is not asked, and the alliance with Germany stays. Germany can still attack alone.
- **Germany leads.** Its war plan counts for both armies. Italy sends at least half of its army and pays for its own food and oil. It has no war of its own and needs no border with Austria. The map shows only Germany, with both armies together.
- **The question is secret.** Austria learns of it only if its spies in Germany or Italy are stronger than the counter-spying there. Then its Minister of Defence warns it. Otherwise the war is a surprise.
- Everything else is as for allies who defend. In its last stand Austria may also strike Italy with atomic bombs without a price.

**Helpers (Agreed, 25 December 2026; built):**

- A helper sends at least half of its forces (to test); more by order. If it has a war of its own, there is no least part and the normal split counts.
- Its troops fight beside those of the attacked country, with their own science, morale and losses, but without the 20% bonus of the home army. The plan of the attacked country counts for both. It needs no carriers to reach its ally; its ships fight in a war across the sea.
- They only defend, unless the helper orders them to cross the border, and then only in a year in which the attacked country attacks. Only then they need supplies and get weary.

**Atomic bombs — Agreed (a rare and expensive deterrent; changed by the owner, 24 December 2026; values to test).** Built, kept and lost like military satellites (single objects, a number wanted that stands until changed).

| | |
| --- | --- |
| Science | Air level 8 and Military space level 8 |
| Price | 5 billion each; only the richest few countries can pay it |
| Upkeep | 10% of the price a year (500 million); a bomb whose upkeep is not paid is lost |
| Materials | 2,000 units of uranium (section 53), bought a year ahead; power plants do not burn it |

- **Use:** only on the enemy of a war, from its first year of battle on, at any distance, also when both armies stay at home. Each bomb needs a bomber that can fight and is used up. A bomb built this year can be used from the next.
- **Order of a year:** new bombs are built, peace, spies, battle in space, the bombs of both sides at the same time, the normal battle with what is left, conquest. If a capital falls the winner inherits the ruins; the bombs of a conquered country are destroyed.
- **No dice:** air defence stops 10% × its share, and the bomber is lost too; each military satellite of the target stops 5% of the rest, at most 25%. Then whole bombs arrive.
- **Each bomb that arrives** takes, of what is still there: 30% of all forces with their soldiers; 10% of all workers outside farms and the army, with the people of working age who belong to them; 3% of the children and the elderly; 30% of all machines, mines and infrastructure. Nobody bombs farms: farmland, farmers and farm machines are not hit.
- **Retaliation:** a standing order, "answer with up to N bombs". It starts in the same year, also if no bomb of the enemy arrives and even if the country is being destroyed. A country that strikes by order and is struck sends the larger number.
- **The first user pays:** −100 in the relation target with every country for 30 turns, on top of the −50 for the war; −60 happiness for 15 turns, so nearly every country falls into revolt; all its alliances and vassalages end at once; no Diplomacy and no Culture victory, for ever; and a huge loss of culture (owner, 25 December 2026; the number is set when culture is built). A second use starts the years again but adds nothing.
- **Sanctions of the world, automatic:** nobody trades with the first user for 10 turns, from the year of the strike on, old allies neither. Nobody orders or can lift them, and they add no −50 of their own. After them it never gets foreign uranium again.
- **Caught while preparing:** when the spies of any country find that a country without atomic bombs has started its first one, nobody sells it uranium any more, for ever. With its own mines and what it has in store it can go on. The ban is public.
- **Two uses without any price:** an answer to a strike of the same year; and the **last stand**: a country that was attacked and has only the wave of its capital left may use its bombs to survive, as long as that lasts. The attacker never has this right, also when its own capital is in danger.
- **World:** from the third bomb that arrives within 10 turns, each one lowers the harvests of the whole world by 1% in the 5 years after it.
- **Who knows it:** spies see the bombs, the new ones a country has started to build, and the number that answers a strike. Military satellites see only the number of bombs (rounded or exact, as with forces), never whether new ones are started. Every use is public.
- **The Minister of Defence** shows in a war how many of our bombs would arrive and what is known of the enemy's, and suggests retaliation, satellites or air defence. He never suggests to strike first, but he tells the player in the last stand that the bombs have no price this year. Four crises open his popup: the last stand with a bomb that can start; bombs fell on us; the enemy of a war has bombs; our spies found, also in peace, that a country has started to build some.
- **Before a human player strikes (owner, 25 December 2026):** as soon as the player orders bombs, the minister shows the whole price of a first use in a popup and asks "Are you still sure you want to use atomic bombs?". Without a yes nothing is ordered. In the last stand he says that there is no price this year, and asks the same. Bombs that only answer a strike are not asked about.
- **With helpers (Agreed, 25 December 2026; built):** each side may bomb any country of the other side, a helper too, always at the full price of a first use. When one of two partners is struck, both may answer without a price, up to the number in their standing order for each country that strikes, as far as their bombs go. The last stand counts the waves of all wars in which the country was attacked, and only against those that attacked it; a helper never has it. If the attacked country uses bombs first, its helper goes home and the popup says so.
- **The AI (owner, 25 December 2026)** strikes first only in its last stand; it may always answer a strike.

**Conquest and peace — Agreed.** In a war a country is conquered only when its capital falls. The only other way is absorption after 3 missed loan instalments in a row (section 27). A war settled by a peace agreement means no conquest: the loser stays independent.

**Conquest penalty.** A country that conquers another through war gets −5 points in the relation target with every other country for 10 turns. Two or more conquests within 10 turns make the penalty permanent. Each conquest adds its own −5, also on top of the −50 for a war or a sanction (24 December 2026, to test). Absorption after missed loan instalments is not war and carries no penalty.

**Uprising in a conquered country — Agreed (built on 31 December 2026, values to test).** A conquered country exists only as a memory (section 29), but its people can rise and fight the conqueror. This is the only way back to independence. Every conquered country can rise, after a war or a debt. If a person played it, the computer runs the freed country and the person has still lost.

- **Region:** the conquered country is merged into the winner; the game remembers only its territory and its share of the people, so an uprising can free them again. The region is 40 points less happy than the rest, and this lowers the happiness of the whole country: by 40 × the region's share of all people, at once and without fading (until culture is built). A region with a tenth of the people costs 4 points, one with half of them 20.
- **Start:** happiness of the region below −40 for 2 turns in a row, whatever the system of government. The first battle is one year later. Several regions of one conqueror can fight at the same time. When the conqueror is conquered itself, its uprisings end and the 2 years start again under the new owner.
- **Fighters:** half of the happiness value is the share of the region's workforce that fights (−50 gives 25%). They are counted once, at the start; none come later. 20 fighters make one unit of ground forces.
- **War:** ground forces only, without bombers and drones, on a front inside the old country. The uprising starts with two of the four waves. **Morale:** the fighters' strength is multiplied by 2 from the start; they have no science. The conqueror has its normal morale and its Land science. Nobody has a bonus at home, a plan, supplies or war weariness.
- **Troops of the conqueror:** if it also has wars or other uprisings, its ground forces are split by the strength of its enemies, or as the player orders. Example: an enemy army of 40,000 and fighters worth 10,000 units: a fifth of the ground forces goes to the uprising.
- **An inner affair:** no ally or protector helps, atomic bombs cannot be used, and trade and security do not change. Others see that people fight, but not the numbers.
- **Finances:** only the fighters' own output is lost; there is no other damage.
- **Losses:** fallen fighters are lost from the population.
- **Victory** (the fighters hold all four waves): the country exists again. The survivors go back to work.
  - It gets its share of the people, workers, students, machines and infrastructure, all of its own land, and its part of the mines. It gets no money, stocks, satellites, army or loans. Its first tax comes the next year.
  - Countries that it had once conquered itself stay with the old conqueror.
  - It starts with Autocracy and 20% tax, like every country on turn 1, and may change its system freely for 3 turns.
  - Its relation is −50 with the old conqueror and 0 with all others, and there is no war between the two for 10 turns. The conquest penalty for this country ends.
- **Defeat** (the fighters have no wave left, or 5 years have passed): nothing changes, and no new uprising can start in this region for 10 turns.
- Old debts and credits stay with the conqueror. The freed country has the science levels of the conqueror.

### 49. Diplomacy and spying

Both exist from the start. Each budget is spread across chosen countries: for example 200 million for diplomacy spread over 20 countries, and 200 million for spying all on one country.

- Culture and trade raise diplomacy.
- The spying budget is split between spying and counter-spying.
- If a country's spying power on a target is higher than the target's counter-spying, it gets yearly information on the target, or can pay for actions (raise unhappiness, steal technology).
- If the target's counter-spying is stronger, the attempt fails and relations between the two drop.
- Spying must never be worth more than diplomacy: in normal play (outside war) diplomacy has priority because it drives trade and makes alliances possible. Discovered spying damages both.

**Diplomacy and spying formula — Agreed (values to test).** Diplomacy and spying money is spent by a country from its own budget on a chosen country (missions, embassies, agents). The other country receives nothing; the money is simply spent.

**Relations.** Every pair of countries has one relation score R from −100 to +100, starting at 0. Each turn R moves 20% of the way toward a target:

```latex
\text{Target} = \text{Diplomacy score} + \text{Trade score} + \text{Culture score} + \text{Shared satellites} - \text{Penalties}
```

| Part | Formula | Maximum |
| --- | --- | --- |
| Diplomacy score | 4,000 × (diplomacy money spent on that country ÷ its national budget) | 40 |
| Trade score | 300 × (trade between the two ÷ the smaller GDP of the two) | 30 |
| Culture score | 20 × (own culture ÷ the world's highest culture) | 20 |
| Trade agreement | 5 while it lasts (agreed 1 January 2027, not built yet) | 5 |
| Shared satellites | 10 while one of the two shares a military satellite's view or the help of a civil satellite for free (section 48); once per pair, both kinds together, nothing for a sale | 10 |
| Penalties | War −50 while it lasts; spying caught: R itself drops by 10 at once and recovers by the normal 20% a turn (about 1 point is left after 10 turns); sanction −50 while it lasts; first use of atomic bombs −100 for 30 turns (section 48); conquest penalty −5 | — |

Money is measured against the target's budget, so the same effort works on big and small countries. While one country is the vassal of the other, R between them never falls below 50 (section 25). Relations decide whether an alliance or a vassalage is possible (R of 50 or more), whether a trade agreement is (20 or more), and AI decisions on trade, loans and war.

**Spying.**

```latex
\text{Spying power} = \text{spying money spent on the target} \times (1 + 0.05 \times \text{Civil satellites level})
```

```latex
\text{Counter-spying} = \text{counter-spying money} \times (1 + 0.05 \times \text{Computing and networks level})
```

Counter-spying protects the whole country against all spies. Each turn, for each target:

| Result | Effect |
| --- | --- |
| Spying power higher than counter-spying | Success: full report on the target (the seven forces, soldiers, military satellites, war plan and which forces attack, atomic bombs, those just started and the order for retaliation, science levels, budget, happiness), and actions can be bought that turn |
| Equal or lower | Caught: the relation with the target drops by 10 at once |

- **Raise unhappiness:** the target loses 1,000 × (money spent ÷ target's budget) happiness points for one turn, at most 10 per target and turn from all spies together.
- **Steal technology:** +1 level in a sub-branch where the target is ahead, for half the research price in money, at most once per target every 5 turns and at most one stolen level a turn per country. It is always the next level; points already collected for it are lost.
- **Weaker theft (agreed 1 January 2027, not built yet):** a theft gives only half of the points of the next level, and only if the target is at least 2 levels ahead. Why: theft brought far more than the same money in science, and a higher price hardly changed that.
- Without a success only public data is visible: population, GDP, alliances, relations, system of government, tax rate, sanctions (also those for atomic bombs) and trade agreements. Military strength stays hidden, except from military satellites, own ones or those of a country that shares or sells what they see (section 48).

**Agreed on 23 December 2026 (values to test):**

- The spying department starts with 1% of the budget, taken from health. Budget efficiency applies. It also pays for satellite images bought from another country (section 48), before its spies and without loss.
- Each country splits it between counter-spying, target countries and money kept for actions. Without orders everything goes to counter-spying.
- Tourism lowers counter-spying (section 6). There is no spying staff and no luck.
- A successful attempt stays secret. A victim of unrest sees "unrest from foreign agents", but not who sent them.
- A report is exact. It is valid in the turn it is made and the next one.
- A report on a country also shows a question about a common attack, asked or answered, but only to the country that would be attacked (section 48).
- In a war with several enemies the report also shows the plan and the part of the forces at each front. Who helps whom is public. So is who lost a war that it had declared, and for how long its army has less morale. A secret question to an ally about a common attack (step 9c, section 48) can be found by spies. An attacked country and its helper see each other's troops at their common front, and share nothing else (25 December 2026).
- "Budget" in a report means this year's national income, the money in the treasury, the debt and the department shares. Science levels include this year's discoveries; happiness is last year's.
- If both countries catch each other's spies in the same turn, the relation drops by 20.
- A caught spy and its victim both learn of the attempt and each other's name, but not each other's power.
- Without a report, loans, deals and open proposals stay hidden too.
- Money for actions does not count as spying power and is spent only after a success.
- **Actions** are ordered for one turn at a time. Without an order the money stays in the reserve. Budget efficiency applies. Thefts are paid first; if the rest is too little for all the unrest ordered, all of it is cut alike.
- "Target's budget" in the unrest formula is its national income this turn. If all spies together would take more than 10 points, all are cut alike, and the money that saves stays in the reserve.
- **Price of a theft** = ½ × points of the level (section 47) × own population ÷ 500,000 × own GDP per worker. Research speed does not lower it. A stolen level counts at once.
- A victim of theft learns nothing. Military science can be stolen like any other, also by a country that does not research it.
- Actions against allies are allowed, except with a No spying alliance.

Countries with a No spying alliance do not spy on each other (section 22).

**Vassals share intelligence one way — Agreed on 23 December 2026 (built on 31 December 2026).** The protector sees its vassal's full data and all reports of the vassal's spies; the vassal gets nothing back. Only information is shared, never money, spying power or counter-spying, and the protector cannot buy actions with the vassal's success. The protector does not get reports on a country with which it has a No spying alliance itself. The sharing ends with the vassalage. The protector sees a report as long as the vassal does, this year and the next, and loses all of them at once when the vassalage ends; if both have a report on a country, the newest counts. If the vassal's spies have success against the protector itself, the protector finds out by the same way, without a penalty. It does not see through the vassal's satellites.

Example, diplomacy: A spends 0.5 million on B (B's budget 100 million) for a diplomacy score of 20; trade 5% of the smaller GDP gives 15; A's culture at 60% of the world's highest gives 12. Target 47; R moves from 10 to 17.4 next turn.

Example, spying: A spends 2 million with Civil satellites level 4 (power 2.4 million) against B's counter-spying of 3 million. A is caught: −10 relation.

### 50. Who decides what — Agreed (23 December 2026)

Every country decides everything for itself: diplomacy, spying, sanctions, war, trade, science, culture, taxes and its budget. Nothing is pooled between countries. An alliance or a vassalage adds only what sections 20 to 26 say; a vassal also respects its protector's sanctions (section 26).

### 51. Culture, wonders and great people

Culture has a yearly budget; extra culture budget can be spent to build a wonder, as in KAJ. Culture raises relations, and so makes alliances possible.

| Content | Number | Effect |
| --- | --- | --- |
| Wonders | 40 generic wonders from stage 2, each needing iron ore or timber, plus one World Wonder for the culture victory | Culture |
| Artists (music, painting, film, theatre and others) | At least 3 per country | Temporary culture boost during their lifetime |
| Great scientists | At least 1 per country | Temporary science boost |
| National heroes | At least 1 per country | Temporary military-research boost during their lifetime |

Great people appear at random times (seeded), not in historical order. Only people who have died, each checked as undisputed and as neutral as possible.

| Great person | Lifetime | Effect while alive |
| --- | --- | --- |
| Artist | 10 turns | +20% culture points |
| Great scientist | 5 turns | +20% research points in all sub-branches (the speed cap still applies) |
| National hero | 10 turns | +20% research points in Land, Sea, Air and Military space |

**First version (agreed):** the mechanic only, with generic announcements such as "A great scientist appears in Albania", and generic wonders only (no KAJ wonders). Real names for great people come later as a content pack.

**Culture points formula — corrected (owner, 1 January 2027; values to test).** Culture is a stock that fades 5% per turn, so a country must keep investing.

```latex
\text{Culture}_{t} = \text{Culture}_{t-1} \times 95\% + \text{new points}
```

```latex
\text{New points} = \left( 45 \times \frac{\text{culture budget} \times \text{efficiency}}{1\% \text{ of last turn's GDP}} + 15 \times \text{wonders owned} \right) \times (1 + \text{boosts})
```

- **The size of a country does not count:** the same share of its own GDP gives every country the same culture, and wonders cost a share of the own GDP. The first formula divided by GDP per worker and favoured big countries: on turn 20, 1% of GDP gave India 6,611 points and Iceland 1.8, and the World Wonder cost India 0.15% of one year's GDP and Iceland 5.7 years of it.
- **Generic wonders:** each buildable once in the world; first to finish owns it. Cost about 1% of a year's GDP, at least 5 turns. Each gives +15 points every turn, forever.
- **Boosts, added together:** active artist +20% for 10 turns; golden age +5%, dark age −5%. The bonus for the top countries by budget and army is dropped (1 January 2027), because it rewards the biggest.
- Culture feeds relations (20 × own culture ÷ world's highest), the happiness culture input and tourism. Since culture no longer grows with size, these two must compare it with the average country, not per person as sections 6 and 13 say (to check in the first culture step).
- Culture is national and never pooled.
- **World Wonder:** can start when culture is at least 80% of the world's highest; pauses below it. Cost about 22% of a year's GDP (to test), at least 20 turns.

The numbers 45, 1% and 22% are what the first formula gave to a country of average size. Example: 1% of GDP gives 45 points; with one wonder 60; with an active artist 72 per turn. Kept steady, culture settles near 1,440.

**New ideas for culture (owner, 24 December 2026; direction agreed, nothing decided in detail; more to be discussed).**

- **Branches:** culture gets branches such as music, cinema and books. A branch can become popular in other countries. The more countries, the more the culture of its home country grows; this counts for the culture victory.
- **Language:** plays the part that religion has in Civilization 6. A language spreads when other countries use it between them. This counts for the culture victory too, and films, songs and books succeed more easily where their language is used.
- **Atomic bombs (owner, 25 December 2026):** a first use costs a huge part of the user's culture and the culture victory for ever (section 48). An answer to a strike and the last stand cost nothing. Open: how much culture is lost.
- **Culture in a conquered country:** the people keep their own culture and are assimilated only slowly. The less they are assimilated, the more of them join an uprising (section 48).
- **World Wonder:** it stays the culture victory. To start it a country needs enough culture and enough popularity: culture as in section 54, and branches that are popular in enough other countries (number open).
- **Referendum (the owner's idea; the details are a proposal):** a country with much higher culture can unite with a neighbour without a war, only between democracies.
  1. *Influence* of a country on a neighbour, from 0 to 100, grows with the gap in culture, the popularity of its branches and the use of its language; it falls when the neighbour invests in its own culture.
  2. From 50, with a relation of at least 70 and no war, it can propose a first referendum: the neighbour becomes its vassal (section 26).
  3. After at least 10 turns as a vassal, and from an influence of 80, it can propose a second one: the two unite for good, as in a conquest (section 29) but without penalty, unhappy region or uprising.
  4. The vote is calculated, without dice: influence, income per person compared with the neighbour, and happiness (unhappy people vote yes more often). Yes needs 60%. After a no, 10 turns without a new vote.
  5. The government can refuse to hold the vote and pays for it with happiness. So a human player never loses the game by a vote that they could not stop.
  6. To check: section 28 says there is no other way to lose independence and must change.
- **Countries won by culture never count for the Domination victory (owner, 24 December 2026),** neither united ones nor vassals won by a vote. They only make the culture grow, on the way to the World Wonder. Proposal: they are no conquest for the Diplomacy victory either.
- **Cultural revolt in non-democracies (owner, 24 December 2026; agreed on the same day also: immunity has a price, force works once, and the brake; the numbers are open).** It balances the limits that only democracies have: war only with happiness above 0, a revolt threshold of 0, faster war weariness, elections.
  - The influence of a neighbouring democracy with a strong culture works much more strongly on a country that is not a democracy. The higher it is, the greater the danger of a cultural revolt. Calculated, without dice.
  - Only spies of democracies can push such a revolt, and only in non-democracies. The small unrest of section 49 (at most 10 points) stays open to every country (agreed).
  - AI Technocracy is immune to both, and pays for this with half the culture points (to test), because otherwise it has the best bonuses and no weakness.
  - When the protests start, the government decides: **change to a democracy**, and there is no assimilation; or **use force**.
  - Force works once and ends the protests for some turns, but influence rises sharply; at the next revolt the country is assimilated. If force always lost the country at once, nobody would choose it.
  - Brake: at least 10 turns (to test) between two countries won by the same neighbour, and new regions keep their own culture at first.
  - Whether this balances the systems must be measured: games with every system, with and without a strong democracy next door.
- **Languages (1 January 2027):** every country starts with one own language; real ones would favour countries that share one.
- **To decide:** the list of branches; a brake, because language helps the branches and the branches help the language; how fast assimilation goes; the numbers of the referendum.

### 52. Golden and dark ages

- Two great people in one country within 10 turns: a golden age for the next 10 turns, +5% in every area.
- A revolt or a bankruptcy (a missed loan payment): a dark age for 10 turns, −5% in every area.
- A golden age and a dark age at the same time cancel each other out.

### 53. Resources and trade

| Rule | Decision |
| --- | --- |
| Quantity | Resources never run out, but each has a yearly output limit per country. Home use first; only the surplus can be exported. |
| Agriculture | Farmland is a resource; food is produced from farmland and workers. Everyone needs food. |
| Links | Resources are needed by military, science, industry and wonders, so they shape decisions. |
| Price | Set by scarcity: rarer resources cost more on the world market. |
| Transport | Cost per km of distance; neighbours are cheapest. |

**Resource list — Agreed (13).** Real quantities per country come from the sources named in section 4.2.

| Resource | Feeds |
| --- | --- |
| Farmland | Agriculture, food |
| Fresh water | Agriculture, population, industry |
| Fish (coastal only) | Food |
| Oil | Energy, military, industry |
| Natural gas | Energy, industry |
| Coal | Energy, industry |
| Uranium | Energy, military science |
| Iron ore | Industry, military, wonders |
| Copper | Industry, science |
| Bauxite (aluminium) | Industry, military (air) |
| Rare earths | Science, military, technology |
| Lithium | Energy storage, science |
| Timber | Industry, wonders |

**Resource price formula — Agreed (values to test).**

```latex
\text{Base price} = \frac{K}{\text{world yearly output limit of the resource}}
```

```latex
\text{Price} = \text{Base price} \times \frac{\text{world demand}}{\text{world supply}} \quad (\text{between } 0.5\times \text{ and } 3\times \text{ base})
```

- K is one constant for all resources, set so a typical resource costs about A per unit. Rarer resources have higher base prices.
- Demand is what all sectors needed last turn; supply is what was actually extracted last turn. Last turn's figures make the price known before decisions.
- The buyer pays price + transport; trade allies pay no transport between them (section 22). The seller's earnings count in its sector output and GDP. Home use comes first; only surplus is sold.
- When world demand exceeds supply, every buyer gets the same share of what it asked for, and its production runs at that supply.
- Food is traded with the same formula.

| Oil example | Demand ÷ supply | Price |
| --- | --- | --- |
| Normal (base 100) | 1.0 | 100 |
| A big producer at war | 1.2 | 120 |
| Many countries switch to renewables | 0.6 | 60 |
| Extreme crisis | 4.0 | 300 (capped at 3×) |

**Resource use — Agreed (values to test).** Per 1,000 output (one base worker-year):

| Sector | Needs |
| --- | --- |
| Agriculture | Water 1 (farmland sets the food limit) |
| Mining | Energy 0.5 |
| Energy | Fuel 1: oil, gas or coal; or uranium 0.1; or lithium 0.2 with Renewable energy |
| Industry | Iron 1, copper 0.3, bauxite 0.3, timber 0.3, energy 1 |
| Manufacturing | Rare earths 0.1, lithium 0.1, energy 0.5 |
| Tourism, trade, finance | Energy 0.2 |
| Services | Nothing |

| Other use | Needs |
| --- | --- |
| Unit of ground forces or destroyers | Iron 2, oil 1 |
| Battleship or carrier | Iron 4, oil 2 |
| Unit of bombers or air defence | Bauxite 1, oil 1 |
| Unit of drones | Rare earths 0.5, bauxite 0.5 |
| Soldier on the attack, per year | Food 1, oil 5; across the sea twice as much (section 48) |
| Research, per 100 points | Rare earths 0.1, lithium 0.1, copper 0.2 |
| One generic wonder | 500 iron or timber |

**Phosphate and gold — Agreed (owner, 1 January 2027, not built yet; built before culture).** Two more resources, 15 in all. As with every other one, only countries with real production can mine them, up to a yearly limit; the others can only buy. No nickel: iron and lithium already stand for steel and batteries.

| | Phosphate | Gold |
| --- | --- | --- |
| Use | Fertiliser: up to +20% food per farmland (to test). Today's harvest counts as the one without it, so nobody goes hungry on turn 1 | A reserve that inflation does not touch; also a little for manufacturing and for wonders (to test), so that it has a price |
| Storage | As the others | The only resource that can be kept for years, worth at most 10% of a year's GDP (to test) |
| In GDP | As the others | Owning it adds nothing; selling it counts like any resource |
| Data | USGS Mineral Commodity Summaries 2026 (the file already used), 2024: 24 producers; 0.3% of the world not named | USGS Minerals Yearbook 2022, table 8, 2022: about 90 producers, because the 2026 summary names only 13 and leaves out 31% of the world. Doubtful values, such as Togo (mostly transit), are shown to the owner first |

Energy units are the energy sector's output ÷ 1,000. Real resource data is converted into these units in Phase 1.

### 53.1 Randomness — Agreed

Randomness decides only who chooses what and when; results always come from the math. Every random input uses a recorded seed, so a game can be replayed.

| Random (seeded) | Never random |
| --- | --- |
| AI development model and system of government at the start | Economy, taxes, happiness, revolts |
| When great people appear | Combat and losses |
| AI choices between options of similar value | Spying success (power against counter-spying) |
| AI choices of an alliance partner among equally good ones | Loans, missed payments, tribute |
| Names and order of announced discoveries | Research progress, victory checks, starting data |

### 53.2 Random world events — Agreed (values to test)

World events are the one agreed exception to the never-random list above: the seed decides which events happen and when; the damage itself is pure formula.

- Each game, **half of the events happen**: 3 of the 6 below, picked from the recorded seed.
- **No event in the first 50 turns.** No two events within 20 turns of each other.
- **Every country is hit on the same turn with exactly the same effect.** Research does not reduce the damage: more developed countries already have an advantage.
- Events are not announced in advance. Ministers report the damage when it hits. The first event of a game opens a guide popup.

| Event | Effect on every country | Length |
| --- | --- | --- |
| Pandemic | Deaths ×2, workforce −10% | 3 turns |
| Global drought | Farmland output −30% | 3 turns |
| Financial crisis | Private investment stops; no new loans | 3 turns |
| Internet cable cut | Services, trade and finance output −30% | 2 turns |
| Nuclear accident | Energy output from uranium −50%; happiness −5 | 5 turns |
| Oil shock | World oil supply −40% (prices rise through the price formula) | 3 turns |

The same percentage hits every country, but the real damage follows each country's own choices: a cable cut hurts a service economy more than a farming one.

### 54. Victory by score

The game is open-ended with five victory targets. The first country to reach one wins. A victory always goes to one country. **Agreed.**

| Victory | Condition | Winner |
| --- | --- | --- |
| Domination | The country, the countries it has conquered and its vassals are 90% of the 140 countries (126) | Country |
| Diplomacy | A relation of 50 or more with two thirds of the countries that still exist, and no conquered country; never for a country that has used atomic bombs first (section 48) | Country |
| Economy | Any country that holds 30% of world GDP | Country |
| Science | Finish the ultimate project "Discovery of eternal life" | Country |
| Culture | Finish the World Wonder | Country |
| Score (fallback) | No target reached by the turn limit | Highest final score |

- **Domination:** vassals count, so nobody has to start a war only to win. A vassal counts together with the countries it has conquered itself.
- **Diplomacy (changed by the owner, 1 January 2027, to test):** two thirds of the countries that still exist, rounded, but never fewer than 30. No war declared in the last 50 turns. Vassals count, because their relation never falls below 50, but fill at most a quarter of the number. A high relation costs diplomacy money for every single country, so test it again after culture.
- **Economy, second way (to test, 1 January 2027):** a GDP per person of 2 times the world average, held for 10 years, because small countries can practically never hold 30% of world GDP. Measured with the test plan: 1.85 times at most on turn 40, so 3 times is out of reach.
- **Science:** The project can start only after reaching level 20 in all 5 health sub-branches and 300 total levels across all sub-branches (of 460 possible). It needs 300,000 research points and at least 20 turns. It is very expensive in money, scientists and rare resources, takes many turns and cannot be sped up. "Colonize space" is one of the normal discoveries, not a victory.
- **Culture:** one World Wonder, open to every country, built by a country (culture is a country responsibility). A country that has used atomic bombs first can never win this way (section 48). It can start only when the country's culture is above a high threshold; if culture falls below it, building pauses. Very expensive, many turns, cannot be sped up.
- **Turn limit:** 500 turns (owner, 1 January 2027); the player can switch it off for an endless game. Level 20 in a science needs at least 150 turns and the project 20 more, so Science cannot win before about turn 170. At the limit the final score decides: each country gets 0–100 in each ranking (economy, science, military, culture, diplomacy, happiness), scaled against the world's best; the score is the average, equal weights.
- **One score (direction agreed, 1 January 2027; decided in Phase 14):** these six parts with the definitions of the fair score below; the military part counts half the whole army and half the army per person, and must not reward only big warmongers.
- **Fair score (owner, 24 December 2026; shown as a ranking on the test page, decides no victory yet).** Economy counts total GDP and GDP per person half each, so that a small country can lead too; science counts the sum of all levels; relations count the countries with a relation of 50 or more. Below 0 counts as 0. Military and culture join in their phases.

The percentages (90%, two thirds, 30%) and the thresholds for the two projects are starting values, set by testing.

## Part XIII — Development roadmap

Fifteen phases and some added ones, each designed, built and tested before the next. The economy is tested for at least 20 simulated years before warfare is added.

| Phase | Content | Acceptance test |
| --- | --- | --- |
| 1. World data | Import the KAJ 100-turn map (126 areas, rebuilt as 140 countries) into the new repository; add population, resources, coastline, territory size and area-centre coordinates per area; initial world state | Every area has correct data; no historical economy or military imported |
| 2. Simulation foundation | Turn system, country state, calculation order, accounting, rounding, random seeds, calculation log, explainable reports | Turns advance with no unexplained changes |
| 3. Population and workforce | Demographics, workforce categories, education, allocation, migration, brain drain | No country allocates more people than it has |
| 4. Resources | Categories, extraction capacity (starts at 0), consumption, reserves, trade, prices | No extracting, using or selling what a country does not have |
| 5. Economy | Starting output, sectors, production, GDP, taxes, revenue, trade, tourism, budget | A country starting at GDP 0 develops by valid rules |
| 6. Government, taxes, happiness | Budget allocation, tax rate, happiness, revolts, investment effectiveness | Every unit of spending is accounted for and explained |
| 7. Science | Branches, requirements, progress, unlocks, effects, cooperation, theft | No technology without its requirements |
| 8. Diplomacy and trade | Relationships, treaties, trade agreements, sanctions, pressure | Relationships come only from in-game actions |
| 8b. Test page (added by the owner, 22 December 2026) | A simple page on GitHub Pages: the map, a "next turn" button and each country's numbers; not the real interface (Phase 15) and not announced | The page runs the same game as the tests in a browser, and its speed is measured |
| 9. Alliances (new, 23 December 2026) | Agreements between two countries: Research and Trade alliances | Every country keeps all its own decisions, money and resources; an alliance gives only its bonus |
| 10. Loans and debt | Lending rules, fixed rate, one open loan, missed instalments, warnings | Every loan, payment and missed instalment resolves consistently |
| 11. Intelligence | Investment, personnel, accuracy, operations, risk, detection, No spying alliances | Effectiveness depends only on developed capability |
| 12. Military | Seven forces, personnel, equipment, war plans, the front in waves, atomic bombs, conquest (also after 3 missed instalments), uprisings, vassals, Military alliances | No starting military; every action has a measurable cost |
| 12b. Changes before the AI (added by the owner, 1 January 2027) | Submarines, destroyers, drones; several wars at once with more weariness; trade agreements; phosphate and gold | Each change is measured before and after; same rules for every country |
| 12c. Culture (own phase, 1 January 2027) | Culture points, wonders, great people, golden and dark ages; branches and language; influence and assimilation; referendum, elections and cultural revolts only if the rest measures well | Size gives no advantage in culture; every effect comes from a formula |
| 13. AI | Same rules as player, random models, decisions on budget, taxes, workforce, trade, loans, alliances, vassals, war | Identical treatment, varied outcomes, reproducible by seed |
| 13b. Fun check (added by the owner, 24 December 2026) | Many AI-only games measured with the standards of KAJ: empty turns, lead changes, close finishes, fairness, skill, no stuck countries, every tool used | Every target is met, or the owner accepts the result; a missed target means changing rules before the real interface is built |
| 14. Rankings and victory | Ranking formulas, periods, tie-breaks, history | Every ranking comes from game data |
| 15. Interface and balancing | Map modes, dashboards, annual reports; full AI-only and one-human simulations over decades | No broken calculations or unexplained advantages over decades |

Recommended order of mathematical design: world data, starting economy, population, workforce, resources, production, sectors, GDP and taxes, happiness, budget, science, infrastructure, AI models, trade and diplomacy, loans, alliances, intelligence, military, vassals, conquest, uprisings, rankings.

## Part XIV — Open gaps

These must be decided before the system they belong to is built. Most urgent first.

| # | Gap | Questions |
| --- | --- | --- |
| 1 | Starting output | A = 1,000 to confirm by testing (sections 6–7); fallback is an equal budget per person |
| 2 | Geography | Decided (section 2); values to set by testing |
| 3 | Population | Decided (section 8); rates to set by testing |
| 4 | Workforce and skills | Decided (section 8); automation and shortage effects belong to the production formula |
| 5 | Resources | Decided (sections 6 and 53); real quantities from a data source in Phase 1 |
| 6 | Production | Decided (section 6); values to set by testing |
| 7 | Taxes | Decided (sections 6 and 12) |
| 8 | Happiness | Decided (section 13); weights and values to set by testing |
| 9 | Budget rules | Decided (section 11); values to set by testing |
| 10 | Loans | Decided (section 35.4) |
| 11 | Debt and conquest | Decided (sections 31 and 35.3); built in the military phase |
| 12 | Research | Decided (section 47); values to set by testing |
| 13 | Military | Decided (sections 11 and 48); a conquered country becomes part of the winner (section 29); values to set by testing |
| 14 | AI algorithm | Decided (Part IX); values to set by testing |
| 15 | Alliances | Decided (Part VII); length, bonus and the relation needed to set by testing |
| 16 | Vassals | Decided (sections 25 and 26); values to set by testing |
| 17 | Independence | Only by an uprising (section 48); values to set by testing |
| 18 | War | Decided (section 48); strength of the forces, plans and front to set by testing |
| 19 | Victory | Decided (section 54); turn limit, percentages and project thresholds to set by testing |
| 20 | Randomness | Decided (section 53.1) |
| 21 | Elections | Decided (section 46). Open: the three thresholds and how economy and culture are measured, the budget limits, the damage of riots when happiness is not below 0, elections in "My own system", and the phase (culture is Phase 12c) |
| 22 | View of the capital | Open: decided in the design step before Phase 15; ideas in section 44 |

Data sources for Phase 1: agreed on 16 December 2026 (section 4.2).

## Part XV — Decision register

### Agreed

| Subject | Decision |
| --- | --- |
| Game type | Global strategy and national-development simulation |
| Repository | New GitHub repository; only the map is taken from KAJ |
| Map | KAJ 100-turn map |
| Unit of play | One map area = one country; 140 countries rebuilt from the KAJ 100-turn map |
| City-building | None |
| Starting data | Geography, population, natural resources; everything else 0 or calculated |
| Starting economy | GDP 0 before turn 1; labour-only basic output with one constant for all; taxes make the first budget |
| History and personalities | Excluded |
| Rules | Identical for every country and for AI |
| Tourism | Part of the economy |
| Population vs workforce | Separate |
| Taxes | Set by the player |
| Happiness | Calculated from many inputs; high taxes alone do not cause revolt |
| Revolts | Possible below the threshold of the system of government (0, −10, −20 or −30); damage the economy in every direction |
| Science | Unlocks real capabilities |
| Military, intelligence, culture | Start at 0 |
| Alliances | Agreements between two independent neighbours: Research, Trade, Military, No spying; no leader, no common budget (23 December 2026) |
| Decisions | Sanctions, war, spying, diplomacy and trade stay with each single country |
| Vassals | By agreement: 25% of the budget for protection by a stronger neighbour; a vassal cannot declare war; the relation must be 50 first and never falls below 50 while it lasts |
| Duty to defend | Only when the ally or vassal is attacked; it does not pass on; the helper sends at least half of its forces to the front of its ally (25 December 2026) |
| War | Seven forces, one secret war plan a year, a front in four waves with the capital last; no fixed end: a war ends when a capital falls, by agreed peace, or when an army worn out by war weariness gives up (24 December 2026); atomic bombs as a rare deterrent (23 December 2026; 5 billion each and much more damage to the economy and the workers, but not to farms, 24 December 2026) |
| Game screen | Neighbours on the big map, the world map and a view of the capital beside it; the design of the capital is open (section 44) |
| Conquest | By war or after 3 missed loan instalments in a row: the country becomes part of the winner; a human player has lost |
| Independence | Only by an uprising; the freed country is always run by the computer |
| Loans | Only between neighbouring countries; fixed rate; one open loan per country, except debts taken over by a conquest; paid before everything else |
| Missed instalment | The country pays all it has; the rest stays owed with interest; warnings 1 and 2, absorbed at 3 in a row |
| AI | Randomized models plus dynamic decisions; makes alliances on calculated advantage |
| Victory | Multiple measurable rankings |
| Results | Significant changes are explained |

Also agreed (Part VIII): loans run independently of war and politics; the winner takes over a conquered country's debt and cannot refuse.

Also agreed on 16 December 2026 (Part XII-B, sections 43–54): Year 1 neutral present day; KAJ-style start popup with guide; a screen in three parts: the big map, the world map and the capital (section 44); attack only neighbours, sea neighbours for islands; borrowing only from neighbours; all tasks done before ending a turn; step-by-step unlock by budget; graphs and data; ministers; premade systems or My own system, open to all from the start; science by investment with announced discoveries, no tree, no speed-up; seven forces (23 December 2026); spying and counter-spying; wonders and great people; golden and dark ages; conquest penalty; resources with yearly output limits, farmland and food, scarcity prices and distance costs; final score as the average of six rankings.

Also agreed: one turn = one year; a vassal pays 25% of its national budget.

Also agreed: AI uses seven development models (A to G) combined with a random system of government; the economy is tested for at least 20 simulated years before warfare is added.

Also agreed: victory model of section 54 (domination 90% with conquered countries and vassals, diplomacy a relation of 50 with two thirds of the countries that still exist, economy 30% of world GDP by any country, science "Discovery of eternal life", culture World Wonder, score at the turn limit of 500 turns); the winner is always a country; generic wonders only, no KAJ wonders.

Also agreed: one tax rate; loan terms (7%, 10 turns, payments every turn, maximum 30% of GDP); resources never given free; war on a front in four waves without a fixed end, peace with 10-turn tribute (23 December 2026); premade system rules; 13 resources; randomness rules.

Also agreed on 1 January 2027 (built in Phases 12b, 12c and 13): submarines instead of battleships, cruise missiles on destroyers, cheap and weak drones on land, at sea and in the sky (section 48); a country may attack several neighbours, each further war that it declared adds a year of weariness (section 48); trade agreements give +5 relation and first choice of scarce metals, not cheaper transport (section 17); phosphate and gold (section 53); culture without an advantage for size (section 51); weaker theft (section 49); limits of contact for player and AI alike, with an open world market (section 44); no second conquest within 10 turns for any AI (section 37); alliances stay at a relation of 50.

Rejected on 25 December 2026 and 1 January 2027: a stronger home defence, or an easier relation for alliances, only for small countries (all countries follow the same rules); more unhappiness in conquered regions (did not slow conquest and cost 15 to 23% of world GDP); nickel; a special war loan.

### Proposals (not final)

| Subject | Proposal |
| --- | --- |
| Starting economy fallback | Same budget per person for every country (section 7) |

Also proposed, open to testing: the equal-budget-per-person fallback for the starting economy (section 7).

### Open

See Part XIV for the open gaps. The most urgent is the value of the starting-output constant.
