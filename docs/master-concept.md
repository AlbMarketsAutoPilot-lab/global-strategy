# Global Strategy — Master Concept

Dec 11, 2026 · @Lodi

## Document status

This is the single master description of the game. It replaces the earlier consolidated design and adds the decisions agreed on 11 December 2026: taxes and happiness, loans and debt, alliance sharing, expelling members, and the starting economy.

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

1. **Trade transport cost**, added to the price of what is bought: 2% + 0.001% per km between area centres. Neighbours pay a flat 2%. Landlocked countries pay +5% on trade with non-neighbours. Transport and logistics and Space and satellites research lower it.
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
| Losing | The player loses when another country reaches a victory. A captured player’s country keeps playing as a forced member and can work toward independence. |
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

Every country has its own territory, population, resources, economy, revenue, budget, taxes, happiness, workforce, infrastructure, science, military, culture, relationships, loans and obligations. A country stays a country inside an alliance and after being captured.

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

**Food — Agreed (values to test).** Every person needs 1 food unit per turn, whatever their age.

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

Example: 10 million people, H = 40, enough food, health level 0, 20,000 immigrants.

|  | Children | Working age | Elderly | Total |
| --- | --- | --- | --- | --- |
| Start | 2,500,000 | 6,500,000 | 1,000,000 | 10,000,000 |
| Births | +185,900 |  |  |  |
| Deaths | −12,500 | −19,500 | −60,000 |  |
| Ageing | −166,667 | +166,667 / −144,444 | +144,444 |  |
| Immigration |  | +20,000 |  |  |
| End of turn | 2,506,733 | 6,522,723 | 1,084,444 | 10,113,900 |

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

A higher level can fill a lower job, but its extra productivity is wasted. Every country starts with 89% unskilled, 10% skilled and 1% expert workers, so that education has teachers from turn 1.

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

Personnel per military unit is set in the budget rules (section 11); automation is set in the production formula (section 6).

## Part III — Government, budgets, taxes and happiness

### 9. Budget allocation

The player splits the national budget between departments (economy, education, science, infrastructure, defense, culture, diplomacy, other), then splits each department's budget between its branches. Branch percentages apply to the department's budget, not to the national budget. Example: 30% to science, then science divided between AI, medicine, robotics, energy, aerospace, materials and computing.

### 10. Money is not capability

Spending on defense does not create an army, and spending on science does not create breakthroughs. Money must be combined with workforce, skills, resources, industry, infrastructure, technology, administrative efficiency and equipment. The engine calculates what the inputs actually produce.

### 11. Revenue accounting

The engine keeps these values separate: GDP, government revenue, tax revenue, available budget, spending, debt repayments, alliance contribution and alliance income share. Alliance contributions come from the national budget, never directly from GDP.

**Budget rules — Agreed (values to test).**

| Step | What happens |
| --- | --- |
| 1. Income | National budget = tax rate × last turn's GDP + alliance income share + interest received on loans + tribute received |
| 2. Alliance contribution | 25% (voluntary) or 50% (forced) of the national budget |
| 3. Fixed payments, automatic | Loan instalment, tribute paid, military upkeep |
| 4. Available money | National budget − contribution − fixed payments + reserve + any new loan received |
| 5. Allocation | The player splits available money between departments, then branches |
| 6. Unspent money | Kept as reserve for the next turn, without interest; inflation reduces it (see below) |

- Last turn's GDP is used because the budget is set before this turn's production. Turn 1 uses the labour-only GDP.
- **Loans come after the contribution and before the departments**, in this order: instalments, early repayments, then new loans are paid out. Only then do alliances and departments split their money. A loan and its repayment are no income: they are not in GDP, taxes, the national budget or contributions. Only the interest is income of the lender; it counts in its national budget of the next turn and is not taxed. If the lender is an alliance, its members share the interest (section 24).
- **Money withheld after a default** (section 33) never reaches the borrower: it is not in its national budget, and it pays no contribution on it. A lending country gets it at the end of the turn; only the interest is its income.
- The contribution is calculated before loans, so borrowed money is never counted twice. It comes from the income only: this turn's tax, last turn's resource sales, tourist fees and interest received, and the income share; not from the reserve, and not from contributions that came back (section 24).
- **A reserve is optional.** A country may spend all its available money every turn, or keep some, as its strategy decides. Any reserve kept is used first if fixed payments exceed income.
- **Inflation on the reserve — Agreed (22 December 2026, value to test).** Full spending is the norm; a surplus in some years is allowed. At the start of each turn, before new taxes, the reserve loses reserve ÷ last turn's GDP, at most 50%. A reserve of 10% of GDP loses 10%, one of 40% loses 40%. Money that arrived during the last turn and could not be spent yet (resource sales, tourist fees, returned contributions) is not reduced that time. The reserve of an alliance loses in the same way, measured against the GDP of its members.
- A default happens only if income plus any reserve, after the contribution, cannot cover fixed payments. Then nothing is taken, and the loan is in default the same turn (section 31). It also starts a dark age.
- No deficit spending: the only way to spend more than is available is a loan (at most one).

**Budget efficiency** (applies to the player's spending, never to loan, tribute or contribution payments):

```latex
\text{Efficiency} = 80\% + 20\% \times \frac{\text{administration workers}}{\text{needed}} + 5\% \times \text{AI level} \quad (\text{at most } 100\%)
```

Needed = 1 skilled administration worker per 100 people.

| Department | What the money does |
| --- | --- |
| Economy | Public investment per sector (section 6) |
| Education | Student places (section 8) |
| Science | Funding per sub-branch (section 47) |
| Infrastructure | Infrastructure value, used by happiness and independence |
| Health and social services | Services per person, used by happiness |
| Defense | New units = money ÷ unit cost (section 48) |
| Culture | Culture points, wonders |
| Diplomacy, Spying | Money spent per chosen country (section 49) |

Alliance members do not fund Defense, Diplomacy or Spying. Allocations change once per turn; cutting a department is allowed, and its formulas slow down. Nothing is locked.

| Military cost | Value |
| --- | --- |
| One power unit | 100 × A = 100,000 money units |
| Upkeep | 10% of unit cost per turn, automatic |
| Personnel | 10 workers per unit, from the workforce |

Example, voluntary member: national budget 1,032 million (tax 1,022 + share 10); contribution 25% = −258; loan instalment −15; reserve +20; available 779 million; 701 million effective at 90% efficiency.

**Infrastructure and services — Agreed (values to test).**

```latex
\text{Infrastructure}_t = \text{Infrastructure}_{t-1} \times 95\% + \frac{\text{infrastructure budget} \times \text{efficiency}}{\text{geography cost multiplier}}
```

Infrastructure is a stock that wears 5% per turn. Infrastructure per person feeds the housing & infrastructure input of happiness and independence indicator 6. It does not add to production.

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
| Security | War, occupation, forced membership lower it |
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
| Security | Peace +20, war −50, paying tribute −30, forced member −30, voluntary alliance member +10, added together | 10 |
| Culture | Ratio to world average | 5 |
| Freedom | Market or Social Democracy +50, Autocracy 0, Single-Party State, Military Rule, AI Technocracy −50; My own system follows its rules | High 15, Medium 10, Low 5 |

```latex
\text{Happiness} = \frac{\sum (\text{weight} \times \text{score})}{\sum \text{weights}}
```

Direct modifiers are added afterwards: Wellbeing +1 per level, Public health +1.5 to the services score, spy actions, and events.

Turn 1 (everything at world average, fed, no unemployment, 20% tax, peace): Market Democracy +19, Military Rule +11. Later example, Market Democracy with income 1.5×, unemployment 8%, tax 25%, services 1.2×, housing 0.8×, peace and culture 2×: happiness +11.1; the same country under Military Rule +2.2, still safe above its −30 revolt threshold.

- **H above +20:** higher birth rate and more immigration, so a larger workforce.
- **H below 0:** more emigration and brain drain.
- **Revolt threshold:** H below the system's revolt threshold (0, −10, −20 or −30, section 46) for 2 turns in a row.
- **Revolt damage:** production, revenue and workforce fall by half of H (H = −30 gives −15%).
- **Revolt duration:** until H is back above the system's revolt threshold, plus 1 turn.
- **Occupied countries** have an uprising against the occupier instead of a revolt (section 48).

## Parts IV–VI — Science, military, diplomacy, trade, culture, intelligence

### 14. Science and technology

Science starts at 0. There is no technology tree and players never choose a technology. Players invest budget in government branches and their sub-branches; the investment, with scientists and resources, produces discoveries that are announced, not chosen. Each discovery raises the level of the sub-branch it belongs to (details in section 47).

| Branch | Sub-branches |
| --- | --- |
| Military (4) | Land, Sea, Air, Space |
| Economy (6) | Agriculture, Mining, Energy, Industry, Manufacturing, Services |
| Technology (8) | Robotics, Semiconductors, Artificial intelligence, Computing and networks, Materials science, Renewable energy, Space and satellites, Transport and logistics |
| Health (5) | Medicine, Public health, Biotechnology, Longevity, Wellbeing |

Effects of each sub-branch are in section 47.

A technology is a permission to build something, not the thing itself. Using a science or military achievement needs workforce, resources and money: money to build it and to keep it running each turn. This applies the same way to a country and to an alliance. Whether a country can afford to use a technology is a key decision. This matters for alliance sharing (section 23).

### 15. Military

Military power starts at 0 and is built from money, personnel, training, technology, equipment, industry and logistics. The military builds no units: budget, military science, manpower and resources produce a power value per domain: land, sea, air and space (section 48).

Military capability is several values, not one: development, defense, offense, ability to attack, to occupy, to hold an occupation, and to integrate captured territory. Combat is resolved mathematically from readiness, personnel, equipment, technology, logistics, geography, attrition and economic support. Winning a battle does not mean holding the territory.

### 16. Diplomacy

Countries start with no relationships. Relationships grow from actions and have several dimensions (for example strong trade but poor diplomatic relations). Tools: negotiations, treaties, cooperation, trade agreements, sanctions, international pressure, alliance membership.

### 17. Trade

Imports, exports, resources, manufactured goods, trade agreements, international prices, restrictions and dependency. A country can only sell what it has or legitimately acquired.

**How trade happens — Agreed.** The player places each trade. The trade screen shows, for each resource and food: yearly limit, home need (sectors, food, military, research), surplus that can be exported, and shortage that must be bought. Only surplus can be offered.

- **Requests in:** other countries send buy or sell offers; the player accepts or refuses.
- **Player contacts others:** the player picks a country on the right-hand map and offers a quantity and price (default: world price). The AI accepts when the deal passes its trade rule.
- **Standing orders:** a trade can repeat every turn until cancelled.
- The buyer pays transport. Unsold surplus is not stored: mines simply produce less.
- **Alliance priority:** a member's request for your surplus at world price without transport cannot be refused while you have that surplus.

**Sanctions — Agreed.** Only an alliance, through its leader, can sanction another alliance or a country. While a sanction lasts there is no trade at all between the alliance's members and the target, and relations take −50, the same as war. Members must obey. The leader can lift it at any time. Countries outside both sides are unaffected. A sanction against a member of an alliance is a sanction against its whole alliance (section 50).

### 18. Culture and influence

Culture starts at 0 and grows from cultural production, education and international cooperation. It affects relationships, influence rankings and standing.

### 19. Intelligence and espionage

Starts at 0. Covers information gathering, discovering other countries' capabilities, technology theft, sabotage and covert operations. Effectiveness depends on developed capability; every operation has a cost, a risk of detection and consequences.

## Part VII — Alliances

### 20. One alliance type

There is exactly one alliance type. It covers economy, military, science, resources, diplomacy, culture and intelligence. On the map an alliance is shown as one political territory, but every member country keeps its own population, resources, economy, statistics, government and identity.

### 21. Creating and leading

An alliance needs a founder and at least one willing member. The founder is the leader. There is no voting.

The leader controls: the alliance budget, common priorities, collective military decisions, war and peace, collective diplomacy, and expelling members.

### 22. What an alliance cannot do — Agreed

**An alliance never manages a member's economy.** Every member, the leader's own country included, manages only its own population, resources, taxes, budget and workforce. The leader does not manage other members' economies.

The **decisions a member gives up are diplomacy (spying included) and the military, which pass to the alliance (section 50)**. A member that wants to stay must obey the alliance's diplomacy; for example, it may not trade with a country under alliance sanctions.

### 23. Shared breakthroughs — Agreed

- A science or military breakthrough made by any member becomes valid for every member, however small.
- A breakthrough made at alliance level (paid from the alliance budget) is also valid for every member.
- Each member still needs its own workforce, resources and money to use the technology.
- A member behind the best one gains one level per sub-branch and turn, without its own research. The common research and its rules are in section 47.

### 24. Alliance budget and income — Agreed

Members contribute a percentage of their national budget. The leader decides how the alliance budget is spent. The alliance can lend from its whole budget, before the split below (Part VIII); it needs no reserve for that.

**All alliance income** (for example interest from loans) **is split equally among member countries**, whatever their size. A member's share is paid into its national budget as normal budget money; the contribution percentage then applies to it like any other budget money. Each amount is counted once.

**The budget each turn — Agreed (22 December 2026, values to test).**

- Members pay after their taxes and before their departments split the money. Budget efficiency takes nothing.
- Then loans are repaid to the alliance and new ones are paid out (section 11). Repaid money comes back into the budget: it can be lent again in the same turn, is spent, or goes back to the members.
- Interest is never lent or split. At the end of the turn it is shared equally (above).
- The leader splits the whole budget, an old reserve and repaid loans included: diplomacy 12%, science 0% and reserve 0% until changed. The split stands until the leader changes it.
- At the end of the turn, what was not spent or kept as reserve goes back to the members in proportion to their national income. It is not income: no tax and no second contribution on it.
- Only members that paid this turn and are still members get returned money and income shares.
- A member in default on a loan gets neither until its debt is paid: both go to its lender (section 33).
- A member that leaves loses what it paid that turn. A member that is expelled gets its part of the whole budget at once.
- When the leader dissolves the alliance, every country that goes free gets its part of the whole budget. When only the leader is left, it gets all of it.

An alliance has a budget, never a GDP. Its other statistics are derived from members without double-counting. Contributions are money only: the alliance never receives a second copy of a member's GDP or resources.

### 25. Membership types

| Rule | Voluntary member | Forced member |
| --- | --- | --- |
| Country continues to exist, own government | Yes | Yes |
| Manages its own economy | Yes | Yes |
| Obeys alliance diplomacy | Yes | Yes |
| Contribution of national budget | 25% (agreed) | 50% (agreed) |
| Receives breakthroughs and income share | Yes, while contributing | Yes, while contributing; no income share while in default (section 33) |
| Can leave freely | Yes | No |
| Must meet development conditions to leave | No | Yes |

Voluntary members can join, leave at any time, become independent or join another alliance. Joining should bring calculated diplomatic gains; leaving, calculated losses.

### 26. Ways to become a forced member — Agreed

1. **Capture.** A captured country is not eliminated. It becomes a forced member of the captor: of a new alliance led by the captor country, or of the captor's alliance.
2. **Default on a loan** (Part VIII).

### 27. Expelling members — Agreed

The leader can expel any member. Expelling has a real cost: **any unpaid loan of the expelled country is written off as a loss for the alliance.** The expelled country receives no more breakthroughs or income share.

Purpose: a member whose contribution has fallen to almost nothing still takes an equal income share. Expelling lets the alliance stop that, but only when the member costs more than the debt written off.

### 28. Leaving forced membership

A forced member becomes eligible to leave only after reaching sufficient development compared with the leader's country, using normalized indicators (raw GDP favours large populations).

The 8 indicators and how they are compared are set out under "Independence indicators" below. Option A (majority) is agreed.

| Option | Condition |
| --- | --- |
| A (earlier recommendation) | Better than the leader in a majority, e.g. 5 of 8 |
| B | Better in every indicator |
| C | A weighted index higher than the leader's |

The condition must hold for several consecutive turns. Eligibility gives a choice, not automatic independence. On independence the contribution stops, the full budget returns, the territory separates on the map, relationships change and the former leader may suffer calculated consequences. Independence must never be mathematically impossible. A country captured by war can also free itself by winning an uprising (section 48).

**Independence rule — Agreed.** A forced member becomes eligible when it is at least **10% better than the leader in 5 of the 8 indicators** for **10 turns in a row**. Happiness is always one of the 8 compared, but does not have to be among the 5 won. Independence is allowed during a war. It is never allowed while the country has an open loan.

**Independence indicators — Agreed (margins to test).** Every indicator is measured per person, per worker or as a share, never as a total, so countries of any size compare fairly.

| # | Indicator | Measured as | Better means |
| --- | --- | --- | --- |
| 1 | Happiness | Score from −100 to +100 | At least 10 points higher than the leader |
| 2 | GDP per person | GDP ÷ population | At least 10% higher |
| 3 | Productivity | GDP ÷ employed workers | At least 10% higher |
| 4 | Revenue per person | Government revenue ÷ population, before the alliance contribution | At least 10% higher |
| 5 | Science | Scientists per 1,000 people | At least 10% higher |
| 6 | Infrastructure | Infrastructure value ÷ population | At least 10% higher |
| 7 | Education | Skilled workers ÷ total workforce | At least 10% higher |
| 8 | Economic growth | Average GDP growth over the last 10 turns | At least 1 percentage point higher |

- Science counts the country's own scientists, not its science level, because alliances share breakthroughs and levels would always be equal.
- Happiness and growth use points, because they can be zero or negative.
- Revenue is measured before the contribution, so the contribution itself does not block independence.

Each turn the forced member is compared with the leader country (not the alliance). Winning 5 or more of the 8 adds 1 to its counter; otherwise the counter returns to 0. At 10 the country is eligible and may choose independence, if it has no open loan.

Example: leader with 3 million people, forced member with 10 million.

| Indicator | Leader | Forced member | Needed | Won |
| --- | --- | --- | --- | --- |
| Happiness | 30 | 42 | 40 | Yes |
| GDP per person | 12,000 | 12,500 | 13,200 | No |
| Productivity | 25,000 | 28,000 | 27,500 | Yes |
| Revenue per person | 3,000 | 3,400 | 3,300 | Yes |
| Scientists per 1,000 | 4.0 | 4.5 | 4.4 | Yes |
| Infrastructure per person | 20,000 | 21,000 | 22,000 | No |
| Skilled share | 40% | 45% | 44% | Yes |
| Growth (10-turn average) | 3.0% | 3.5% | 4.0% | No |

The forced member wins 5 of 8, so this turn counts toward the 10.

**Details — Agreed (22 December 2026, values to test).**

- The comparison is made at the end of every turn, from the turn the country becomes a forced member. One bad turn sets the counter back to 0, also when it was 10.
- When both have 0, nobody wins that indicator. Employed workers are the workforce without students and unemployed. Education counts skilled and expert workers. Revenue leaves out shares of the alliance's income.
- Growth is averaged over the years both have, at most 10, counted from the start of the forced membership.
- Independence is an order. The country gets its part of the alliance's budget at once, keeps its science levels and relations, and can join the same leader again after 5 turns.
- When the leader dissolves the alliance, forced members that meet the rule go free too. If nobody would go free, it cannot be dissolved.

### 29. When an alliance captures a country

The same rules apply. Example: the alliance of Albania, Greece and Italy captures France. France becomes a forced member, keeps its population, resources and government, pays the forced contribution, and cannot leave until it meets the independence conditions.

## Part VIII — Loans and debt

All rules in this part are **Agreed**, except the values marked open.

### 30. Who can lend and borrow

| Borrower | May borrow from |
| --- | --- |
| Independent country | Another country or an alliance |
| Alliance member (voluntary or forced) | **Only its own alliance's budget.** Not from other members, other countries or other alliances. To borrow outside, it must leave the alliance first. |

Loans carry a **fixed interest rate** for simplicity: 7% (section 35.4).

**One open loan per country.** No country can take a second loan until the first is fully repaid with interest.

**Rules for loans between countries — Agreed on 23 December 2026 (to test).**

- Lender and borrower are land or sea neighbours. Neither is in an alliance when they agree; a country that joins one later keeps the loans it gave.
- A country with an open loan cannot lend, cannot found an alliance and can join only the alliance of its lender. A country that has lent can still borrow.
- Either side proposes an amount; the terms are fixed. The other can answer until the next turn, then the offer lapses. There is at most one open offer between two countries, and it can be taken back.
- A lender can promise at most its national budget of the year, all its open offers together. The loan is paid out at the start of the next turn; if the lender no longer has the full amount, it lapses.

**Rules for loans from an alliance — Agreed on 23 December 2026 (to test).** As above, except:

- The leader decides alone. It offers a loan or answers a request; nobody else in the alliance can lend its money.
- It lends to its own members, voluntary or forced, and to independent countries that border any member. The leader itself cannot borrow.
- It can promise at most what its members of today would contribute from their national budgets of the year, plus the reserve it keeps, all its open offers together. The loan is paid out at the start of the next turn from the whole budget, without the interest of that turn; if that is not enough, it lapses.
- An open offer ends when the alliance ends.

### 31. What a default is

A default is **one missed payment**: the country's money after the contribution is less than the instalment. Nothing is taken then. The default follows in stage 5 of the same turn; nobody can pay in between.

### 32. What a default causes

| Borrower | Lender | Result of default |
| --- | --- | --- |
| Independent country | A country in no alliance | Becomes a forced member under that country, which founds an alliance and leads it |
| Independent country | A country that has joined an alliance since, as leader or member | Becomes a forced member of that alliance, under its leader |
| Independent country | An alliance | Becomes a forced member of that alliance, under its leader |
| Voluntary alliance member | Its own alliance, or a country | Becomes a forced member of the same alliance: can no longer leave, contribution rises from 25% to 50% |
| Forced alliance member | Its own alliance, or a country | Stays forced; withholding below applies |

**Rules — Agreed on 23 December 2026 (to test).**

- **The debt is fixed:** what is still owed plus the interest of this year. It does not grow any more and there are no more compulsory instalments. Example: 1,000 still owed becomes 1,070.
- Until all is paid, the country cannot borrow, lend or become independent. After that it stays a forced member until it meets the independence rule (section 28).
- Neighbours, waiting times and the relation do not matter for this kind of membership. The relation stays as it is.
- Open invitations, offers, trade agreements, deals between the new allies and sanctions between the two end by their own rules in the same turn.
- A country that was independent pays its first contribution next turn. A new alliance has no money in its first turn.
- If a lender is in default in the same turn, it comes first; its borrower then joins the same alliance.
- A country can lend first and borrow later. If its borrower then defaults, it founds an alliance although it has a loan itself. This is the only way to lead with a loan; it cannot take new members until it has repaid.
- Until the rules for captors exist (section 35.3), a leader that defaults goes on leading; what its alliance would pay it repays its debt.

### 33. Withheld income after a default inside an alliance

A member that defaults receives **no alliance income share and no returned contribution until its debt, including interest, is fully paid.** Both are withheld at the end of each turn and **counted automatically as repayment** of the debt: the income share first, then the returned contribution, and always the unpaid interest before the loan. What is above the debt is paid out as usual.

- **The alliance is the lender:** the other members get the money in the same turn. The interest is income and is shared equally; the rest is returned money and goes by national income.
- **A country is the lender:** it gets the money, wherever it is now. Only the interest is its income.
- Members that are in default themselves get nothing of what is withheld from others. If every member is in default, the leader gets it.
- A country that was a voluntary member has already paid this turn, so its money is withheld from the same turn on. One that was independent starts next turn.
- From the next turn on, the country can also pay from its own budget, as much as it wants.

Example: Greece defaults on an alliance loan of which 1 billion is still owed. With this year's 7% it owes 1,070 million. Each turn its alliance would pay it 10 million of income and 240 million of returned contribution. In the first turn, 70 million of this pay the interest and 180 million the loan, so 820 million are left. Greece cannot take a new loan until all is paid.

In a trial with 270 countries, a full loan missed at the first instalment was repaid this way in about 4 years, at most 7. If the leader keeps the contributions as a reserve, there is less to withhold and it takes longer; the country can then pay by itself.

Why automatic repayment: a forced member pays 50% of its budget and receives nothing back. If the withheld money did not reduce the debt, a weak country could be trapped forever, which breaks the rule that forced membership must never be inescapable.

### 34. Expulsion and debt

If the leader expels a member with an unpaid loan, the unpaid amount is written off as an alliance loss (section 27).

### 35. Accounting

Loan money, interest, repayments and withheld shares are each counted once. A country's debt is always exactly what it still owes on its loan, without the interest to come; after a default it includes the interest of that year. A loan and its repayment are no income; interest is (section 11). Interest received by an alliance is alliance income and is split equally among members, a member that borrowed included unless it is in default (sections 24 and 33); what is repaid is not, and comes back into its budget.

### 35.1 Loans are independent of war and politics — Agreed

Loans have nothing to do with war or politics. They continue to be paid under the general rules, even between countries or alliances at war.

### 35.2 No leaving while a loan is open — Agreed

No country can leave an alliance while it has an open loan. This applies to voluntary members and to forced members that meet the independence conditions: **no independence in any case while a loan is involved.** No country is trapped, because a defaulter's withheld income share and returned contribution pay the debt down automatically (section 33).

### 35.3 Capture of a country with debt — Agreed

1. The capturing alliance pays the captured country's debt and cannot refuse. If the captor is a single country, the captor country's budget pays, as leader of the new forced alliance.
2. The captured country then owes the captor. The captor pays the original lender; the captured country repays the captor. Its withheld income share counts as repayment.
3. A debt taken over through capture is the only exception to the one-open-loan rule.
4. If the captor misses a payment on the debt it took over, that is a normal default: the captor (or its alliance's leader country) becomes a forced member under the lender.
5. If the captured country owed money to the captor, the loan continues unchanged inside the new alliance.
6. If the captured country owed money to its former alliance, the captor now pays that former alliance.

### 35.4 Loan terms — Agreed

| Term | Value |
| --- | --- |
| Interest | 7% fixed, every year on what is still owed, rounded down |
| Length | 10 turns; the first instalment one turn after the loan is paid out |
| Payments | Every turn, equal instalments of 14.24% of the loan, rounded up (142% in total); the last one settles the rest |
| Early repayment | At any time, a part or everything, without a penalty; the instalment stays the same and the loan ends sooner |
| After a default | What is still owed + that year's interest, fixed; no more instalments (sections 32 and 33) |
| Maximum size | 30% of the borrower's latest GDP, so no loans on turn 1 |
| Alliance lending outside | Allowed, to independent countries that border any member; a default makes the borrower a forced member of that alliance |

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

Alliance members do not fund Defense or Diplomacy & spying; those weights move to the other departments.

**Urgency (0–100), measured each turn by the ministers:** Economy (food, resource shortage, unemployment), Health & services (happiness near the revolt threshold), Defense (a neighbour's estimated strength above its own in a shared domain), Finance (default risk), Education (skilled or expert workers short of jobs).

```latex
\text{Department share} = \frac{\text{weight} \times (1 + \text{urgency} / 50)}{\text{sum over all departments}}
```

**Survival rules (override everything):** food shortage means agriculture is funded first; happiness within 10 points of the revolt threshold means taxes −2 points and more services; default risk means no new spending and no new loan until fixed payments are safe.

| Decision | Rule |
| --- | --- |
| Taxes | Move ±2 points per turn toward the highest rate that keeps happiness at least 20 above the revolt threshold |
| Workers | Fill the jobs with the highest output per worker first; train skilled or expert workers where short |
| Research | Split by the model's priorities; never assign scientists beyond the speed cap; prefer sub-branches that fix its own shortages |
| Trade | Sell surplus at world price; buy a shortage if cheaper than the output it would lose |
| Loans | Only if the expected yearly return is above 7% and the instalment stays under 10% of the budget |
| Join an alliance | If income share + research gain + security value > contribution, and relation ≥ 20. Accepting an invitation also needs all of: relation with the inviter ≥ 50; of its own culture, military and science, two are lower than the inviter’s, culture always one of them; the third is at most 20% higher than the inviter’s (compared on the 0–100 ranking values). Then the acceptance chance (R − 20) ÷ 80 applies, raised by culture |
| Invite a neighbour | If relation ≥ 20 and the neighbour adds more than it takes |
| Leave an alliance | If membership costs more than it gives for 5 turns in a row, and no open loan |
| Expel a member (leader) | If the member takes more than it contributes for 5 turns, and that loss exceeds the debt written off |
| Diplomacy money | To neighbours and trade partners, by their trade and alliance value |
| Spying | Only on threatening neighbours or war targets, when estimated spying power beats estimated counter-spying |
| Declare war | Only if its system allows it; own strength in the domain at least 1.5× the target's with a spy report, 2× without; no second capture within 10 turns unless a Military model |
| Ask for peace | Units below 30% of the war's start and the enemy stronger |
| Accept peace | If the war would last more than 5 more turns, or cost more than the tribute brings |
| Independence | Declare when eligible, unless the alliance's benefits are worth more |

**Randomness:** options scoring within 5% of each other are chosen by the seeded random number. **Fairness:** the AI never sees hidden data; without a spy report it estimates like a player.

Example: Model A with a 10% food shortage (Economy urgency 60). Economy weight 30 × 2.2 = 66; total 136. Budget: Economy 48.5%, Infrastructure 14.7%, Education, Science, Health and Defense 7.4% each, Culture and Diplomacy 3.7% each. Agriculture is funded first inside Economy.

### 38. AI and alliances — Agreed

AI countries can and should create alliances, join them, lend and borrow, **based on their calculated advantage**: for example the equal income share, shared breakthroughs, access to alliance loans, or protection.

### 39. Fairness and reproducibility

AI follows exactly the same rules as the player, with no hidden advantages. Randomness changes decisions, never the rules. The random seed is recorded so a game can be reproduced.

## Parts X–XII — Victory, turns, mathematical rules

### 40. Victory and rankings

Conquest is not required. Proposed rankings: economic power, science, military, cultural influence, diplomatic influence, overall development, and possibly territorial influence. Tourism counts inside economic power. Victory conditions are in section 54.

### 41. Turn structure (agreed: one turn = one year)

1. National report: population, happiness, economy, resources, workforce, debt, capabilities.
2. Taxes and budget allocation to departments and branches.
3. Workforce allocation.
4. National development: production, consumption, investment, research, infrastructure, population, happiness.
5. Default check. The instalments themselves are paid in stage 2, before the departments share out the money (section 11).
6. International actions: diplomacy, trade, loans, intelligence, alliance actions, permitted military actions.
7. AI decisions.
8. World simulation: trade, alliances, alliance income split, diplomacy, military interactions.
9. Annual results, explaining why each significant change happened.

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

**Two maps.**

| Map | Shows | Allows |
| --- | --- | --- |
| Left (as in KAJ) | Own country and neighbours; once in an alliance, the whole alliance as one big country. Changes as borders change. | Military actions. Only neighbours can be attacked. |
| Right (as in KAJ) | Whole world | Contact and trade with any country |

**Neighbour rules.** A country can attack only a neighbour, and can join or form an alliance only with neighbours (neighbour of any member). Alliances that border each other can attack each other, even if the leader countries do not border. Eight areas have no land neighbours (Iceland, Sri Lanka, Japan, Philippines, Madagascar, Caribbean, Australia, New Zealand), so coastal areas get **sea neighbours** whose nearest coasts are within 800 km across sea (section 2). The Americas connect with the rest of the world from the start through Russia–United States (Bering Strait) and Canada–Denmark & Greenland. An independent country can borrow only from a neighbour or from an alliance it borders.

**Turns.** Each turn shows tasks (set taxes, spread the budget and others). As in Civilization 6, a turn cannot end until every task is done. Each task opens a popup with a guide and the actions it allows. Budget, culture, science and the other areas can be opened at any time. Taxes and budget change once per turn.

**Step-by-step unlock.** At the start the game is simple, like a small kingdom without ministries. Advanced options are visible but greyed out with a note: "Not enough budget for this". As the budget grows they unlock, each with its own guide, so players learn one element at a time. The engine has every layer from the start; only the display unlocks.

**Unlock stages — Agreed (values to test).** Unlocks are measured by budget per person, so countries of every size start at the same level (about 100 per person).

| Stage | Budget per person | Unlocks |
| --- | --- | --- |
| 1. Kingdom (start) | \~100 | Taxes; budget for Economy, Education (skilled course), Health, Defense, Diplomacy and Spying; workforce; trade and contact with immediate neighbours only (land or sea); war with neighbours; alliances (creating, joining, and forced membership by capture or default) |
| 2 | 200 | Science research, culture and generic wonders, loans; trade and contact with every country on the same continent |
| 3 | 400 | Ministries and ministers' reports, graphs and data; trade and contact with any country in the world |
| 4 | 800 | Expert education course, spy actions, advanced system-of-government rules |
| 5 | 1,600 | World Wonder and "Discovery of eternal life" (each also keeps its own conditions) |

Once unlocked, always unlocked. The same thresholds apply to the AI. With 3–5% growth, stage 3 comes around turn 35, stage 4 around turn 55 and stage 5 around turn 75.

**Reach of contact by stage — Agreed (owner, 17 December 2026).** In stage 1 the map is greyed out and a player can communicate only with its immediate neighbours, land or sea (as KAJ's walking moves). In stage 2 a player can communicate with every country on the same continent (continents split as in KAJ). Only in stage 3 can a player communicate with any country in the world, for trade and everything else.

**Data and graphs.** Every turn is recorded (needed anyway for explainable results), so players get Capitalism Lab-style graphs and tables to manage by data.

### 45. Ministers

Each country has a minister per ministry (science, military, culture and others) who reports and recommends, which also serves as a guide. An alliance leader gets reports at two levels, alliance and country. A member that is not the leader gets advice on joining or leaving alliances and on inviting neighbours that might join. Recommendations are probability-based. The AI uses the same recommendation math.

### 46. Systems of government

At the start every player either picks a premade system or builds **My own system** by picking each rule from the full list. Both options are open to every player and to the AI from the start, so the choice is fair.

| System | Note |
| --- | --- |
| Market Democracy | Premade rules |
| Social Democracy | Premade rules |
| Single-Party State | Premade rules |
| Military Rule | Premade rules |
| Autocracy | Premade rules |
| AI Technocracy | Rules to be decided |
| My own system | Player picks every rule; can change any rule at any time |

Systems use generic names; no real country is named as an example. A premade system can be changed only after a revolt or after being captured. The rule list for each system is open.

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

### 47. Science by investment

Players split the science budget between branches and sub-branches; they never pick a technology. Discoveries arrive from the investment and are announced by name. Each raises its sub-branch's level only. Where the budget goes has strategic consequences: investing in sea power instead of land power, or in oil instead of minerals, makes a country strong in one place and weak in another.

Research takes years. Many projects can run at once if the budget allows, but none can be sped up.

**Research formula — Agreed (values to test).** 23 sub-branches, each with a level from 0 to 20. Each sub-branch has its own effect and trade-off, so countries choose different directions.

| Sub-branch | Effect per level | Trade-off or use |
| --- | --- | --- |
| Land, Sea, Air, Space | +10% strength in that domain | Kept at unit level: each is a war domain |
| Agriculture, Mining, Energy, Industry, Manufacturing, Services | +10% output of that sector | — |
| Robotics | +10% output per worker in mining, industry, manufacturing | Fewer jobs, possible unemployment |
| Semiconductors | +10% manufacturing output, +3% air strength | Needs rare earths |
| Artificial intelligence | +5% research points, +5% budget efficiency | Never passes the minimum-time cap |
| Computing and networks | +10% services, trade and finance output, +5% counter-spying | Helps service economies, not industry |
| Materials science | Capital wear lowered by 0.2 points per level, wonders 3% cheaper | Slow but lasting |
| Renewable energy | +10% energy output from lithium and capital, no oil, gas or coal needed | Frees countries without oil; needs lithium |
| Space and satellites | +5% spying power, +5% space strength, −3% transport cost per km | Expensive early levels |
| Transport and logistics | −5% transport cost per km, +5% new military units per budget | Favours far-trading countries |
| Medicine | −10% deaths in all age groups | Faster population growth |
| Public health | −10% child deaths, +1.5 points to the services input of happiness | Happier, younger population |
| Biotechnology | +10% food per farmland | For countries short of farmland |
| Longevity | −10% elderly deaths; fewer people move from working age to elderly | More workers, more elderly |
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

Points per turn can never exceed cost ÷ minimum time; anything above is wasted. This is the rule that research cannot be sped up.

| Level | Cost (points) | Minimum turns | Points per turn for top speed |
| --- | --- | --- | --- |
| 1 | 500 | 3 | 167 |
| 5 | 1,428 | 5 | 286 |
| 10 | 5,302 | 7 | 757 |
| 15 | 19,687 | 10 | 1,969 |
| 20 | 73,095 | 12 | 6,091 |

Level 20 takes at least 150 turns in a sub-branch. Each level reached is announced as a discovery with a generic name; names and order come from the recorded seed.

**Alliances:** members' points in the same sub-branch are pooled toward one shared level. The alliance budget can fund any member's scientists. A country that leaves or is expelled keeps the levels it has but gets no new ones from the alliance.

**Research of an alliance — Agreed (22 December 2026, values to test).**

- The points of all members in a sub-branch are added before the population scale, then divided by the population of the largest member. A sub-branch never gets less than its best member would reach alone.
- The points go towards the level above the highest one any member has. The top speed holds once, for the whole alliance. When the level is reached, every member at the highest level gets it.
- Each member decides its own research split.
- A new member shares from the next turn. Who leaves keeps its levels and the progress towards the next one.
- The leader may use a part of the alliance budget (0% at the start) for members' scientists. Without an order it goes to members whose own science money is too small. The member pays first and always buys its own metals; the efficiency is the member's own. What is not used goes back to the members in the same turn.
- This money is no income of the member and is not in its GDP.
- Forced members get the same as voluntary ones.

Example: Land from level 5 to 6 (cost 1,857, minimum 5 turns, cap 371 points per turn). 300 scientists at 80% funding make 240 points and need 8 turns. 600 fully funded scientists make 600, capped at 371, and need the minimum 5 turns.

### 48. Military power and war

The military builds no units. Each year's military budget, with military science level, manpower and resources, gives a power value per domain (land, sea, air, space). Every country has the same kinds of forces; only the investment differs.

- Power is held as **power units** per domain (land, sea, air, space), produced from budget, not built one by one.
- **Strength = units × military science level** in that domain.
- War is declared through diplomacy ("Declare war"). An attack happens in one domain: land needs a land border, sea needs both sides to have a coast, air and space work for any neighbour. The defender fights in the same domain.
- **Each turn, each side loses units in proportion to the enemy's strength.** Example: 10 land units against 8 with more advanced land science can give losses of 2 to 1, so 8 against 7 the next turn. Each turn's military budget adds new units. If one side is much stronger, the war can end in a single turn.
- **A side at 0 units loses** and is captured. If both reach 0 in the same turn, the defender wins.
- **Peace:** a side can ask for peace at any time, which admits defeat. The winner can accept or refuse and keep fighting. If accepted, the loser pays **tribute of 10% of its budget each turn for 10 turns**. A missed tribute payment is a default: the loser becomes a forced member under the winner. Tribute is not a loan and does not count toward the one-loan limit.
- Alliances fight with pooled power, so a member cannot be captured alone: a lost war is a conquest of the whole alliance.
- No dice: uncertainty comes from not knowing the enemy's strength, which only spying reveals.

**War loss formula — Agreed (values to test).**

```latex
\text{Strength} = \text{Units} \times \left(1 + \frac{\text{Science level}}{10}\right)
```

```latex
\text{Loss}_A = 0.1 \times \text{Strength}_B \qquad \text{Loss}_B = 0.1 \times \text{Strength}_A
```

Each science level adds 10% strength; level 0 still fights at full unit value. 0.1 is the war speed, set by testing.

Each turn, in order:

1. Both sides lose units at the same time by the formula.
2. Each side adds new units from that turn's military budget (cost per unit open).
3. A side at 0 units or fewer loses; if both, the defender wins.
4. Either side can ask for peace before the next turn.

Example without new units: A has 10 units at level 0 (strength 10); B has 8 units at level 15 (strength 20).

| Turn | A loses | B loses | A units left | B units left |
| --- | --- | --- | --- | --- |
| 1 | 2.0 | 1.0 | 8.0 | 7.0 |
| 2 | 1.75 | 0.8 | 6.25 | 6.2 |
| 3 | 1.55 | 0.62 | 4.7 | 5.58 |
| 4 | 1.39 | 0.47 | 3.31 | 5.11 |
| 5 | 1.28 | 0.33 | 2.03 | 4.77 |
| 6 | 1.19 | 0.2 | 0.84 | 4.57 |
| 7 | 1.14 | 0.08 | 0 | 4.49 |

A loses in turn 7. A much stronger side can end a war in one turn: strength 200 against 15 units destroys 20 units in turn 1.

**Capture and peace — Agreed.** A country is captured only when its units reach 0, so a captured country has no units left to transfer. A war settled by a peace agreement means no occupation ever happens: the loser stays independent and pays tribute. Only a missed tribute payment turns into forced membership, as a default.

**Capture penalty.** A country or alliance that captures another through war gets −5% relations with every country outside its alliance for 10 turns. Two or more captures within 10 turns make the penalty permanent. Forced membership through loan default is not war and carries no penalty.

**Uprising in an occupied country — Agreed on 22 December 2026 (values to test; built in the military phase).** A country captured by war does not have the normal revolt of section 13: part of its workforce becomes an army and fights the occupier. Forced members through a loan default or a missed tribute payment are not occupied and keep the normal revolt.

- **Occupation:** an occupied country has −25 happiness, on top of the security score of a forced member.
- **Start:** happiness below −30 for 2 turns in a row, whatever its system of government.
- **Fighters:** half of the happiness value is the share of the workforce that fights (−40 gives 20%). How many workers make one land unit is open, and is set together with the cost per unit.
- **War:** land domain, with the war loss formula above. **Morale:** the fighters' strength is multiplied by 2. An occupying alliance fights with its pooled power, so a single occupier is easier to beat.
- **Finances:** only the fighters' own output is lost; there is no other damage. The contribution to the occupier falls with it.
- **Losses:** fallen fighters are lost from the population.
- **Victory** (the occupier's land units in this war reach 0): the country is free, its contribution stops, the survivors go back to work, and it may change its system of government. This is an exception to the independence rule (section 28) and to the rule that nobody leaves with an open loan: the loan stays and must still be repaid.
- **Defeat** (the fighters reach 0): the country stays a forced member, and no new uprising can start for 10 turns.

Example without new units: 9 fighter units at science level 0 have strength 18 and narrowly beat 10 occupier units at level 5 (strength 15).

**Alliances merging.** Alliances can merge by agreement (same rules as countries joining) or by conquest (one alliance beats the other's power).

### 49. Diplomacy and spying

Both exist from the start. Each budget is spread across chosen countries: for example 200 million for diplomacy spread over 20 countries, and 200 million for spying all on one country.

- Culture and trade raise diplomacy.
- The spying budget is split between spying and counter-spying.
- If a country's spying power on a target is higher than the target's counter-spying, it gets yearly information on the target, or can pay for actions (raise unhappiness, steal technology).
- If the target's counter-spying is stronger, the attempt fails and relations between the two drop.
- Spying must never be worth more than diplomacy: in normal play (outside war) diplomacy has priority because it drives trade and alliance chances. Discovered spying damages trade and alliance chances.

**Diplomacy and spying formula — Agreed (values to test).** Diplomacy and spying money is spent by a country from its own budget on a chosen country (missions, embassies, agents). The other country receives nothing; the money is simply spent.

**Relations.** Every pair of countries has one relation score R from −100 to +100, starting at 0. Each turn R moves 20% of the way toward a target:

```latex
\text{Target} = \text{Diplomacy score} + \text{Trade score} + \text{Culture score} - \text{Penalties}
```

| Part | Formula | Maximum |
| --- | --- | --- |
| Diplomacy score | 4,000 × (diplomacy money spent on that country ÷ its national budget) | 40 |
| Trade score | 300 × (trade between the two ÷ the smaller GDP of the two) | 30 |
| Culture score | 20 × (own culture ÷ the world's highest culture) | 20 |
| Penalties | War −50 while it lasts; spying caught −10, fading over 10 turns; capture penalty −5 | — |

Money is measured against the target's budget, so the same effort works on big and small countries. Relations decide the chance an alliance invitation is accepted, (R − 20) ÷ 80 (none below 20, certain at 100; the AI also checks its calculated advantage), and AI decisions on trade, loans and war.

**Spying.**

```latex
\text{Spying power} = \text{spying money spent on the target} \times (1 + 0.05 \times \text{Space and satellites level})
```

```latex
\text{Counter-spying} = \text{counter-spying money} \times (1 + 0.05 \times \text{Computing and networks level})
```

Counter-spying protects the whole country against all spies. Each turn, for each target:

| Result | Effect |
| --- | --- |
| Spying power higher than counter-spying | Success: full report on the target (military units per domain, science levels, budget, happiness), and actions can be bought that turn |
| Equal or lower | Caught: −10 relation with the target, −2 with its alliance members |

- **Raise unhappiness:** the target loses 1,000 × (money spent ÷ target's budget) happiness points, at most 10 per turn.
- **Steal technology:** +1 level in a sub-branch where the target is ahead, for half the research price in money, at most once per target every 5 turns.
- Without a success only public data is visible: population, GDP, alliance and relations. Military strength stays hidden.

Alliances pool diplomacy money, spying power and counter-spying (3 + 3 = 6 beats 4). Spying on a member means beating the alliance's pooled counter-spying.

Example, diplomacy: A spends 0.5 million on B (B's budget 100 million) for a diplomacy score of 20; trade 5% of the smaller GDP gives 15; A's culture at 60% of the world's highest gives 12. Target 47; R moves from 10 to 17.4 next turn.

Example, spying: A spends 2 million with satellites level 4 (power 2.4 million) against B's counter-spying of 3 million. A is caught: −10 relation.

### 50. What an alliance controls

Diplomacy (spying included) and the military pass to the alliance; the leader decides their priorities. Science, culture, the economy, taxes and everything else stay with each country. Inside an alliance all diplomacy is the alliance's: war or a sanction against one member is against the whole alliance.

- A member stops funding diplomacy, spying and the military; the alliance contribution funds them.
- Alliance power = the sum of each member's brought-in power + power funded by the alliance itself. Example: a country's spying 3 + alliance spying 3 = 6 on the same target, which beats counter-spying 4.
- A member that leaves takes back its own current share, and the same amount leaves the alliance.

**Alliance diplomacy — Agreed (22 December 2026, values to test).**

- One alliance is one side: the money it spends counts for the relation of every member, and whoever spends on a member spends on the whole alliance, measured against the national income of all its members together. The limit of 40 points counts for both sides together.
- The alliance pays from its budget, at the budget efficiency of the leader's country. The leader decides which countries get the money; until then it goes to the neighbours and trade partners of all members.
- A member's own diplomacy share goes to its other departments in proportion and comes back when it leaves. In the turn it joins, the money its department still has is spent for the alliance.
- Voluntary allies have the full 40 diplomacy points with each other without paying, until one of them leaves. A forced member has none with its allies.
- Trade, trade agreements, deals and the relation itself stay with each pair of countries.

**Resources inside an alliance — Agreed.** A country never gives its resources away, even within an alliance; export always means a sale. Each member uses its own resources first. Its surplus is offered to alliance members that lack that resource before it goes to export, at the world price with no transport cost.

**Leadership — Agreed.** A leader that becomes weaker than a member changes nothing, as long as members choose to stay. The leader cannot be captured separately (pooled military). The leader can dissolve its alliance at any time: voluntary members go free; forced members go free only if they meet the independence rule, otherwise they stay forced members under the former leader.

### 51. Culture, wonders and great people

Culture has a yearly budget; extra culture budget can be spent to build a wonder, as in KAJ. Culture raises the chance of receiving and being accepted in alliance invitations.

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
| National hero | 10 turns | +20% research points in Land, Sea, Air and Space |

**First version (agreed):** the mechanic only, with generic announcements such as "A great scientist appears in Albania", and generic wonders only (no KAJ wonders). Real names for great people come later as a content pack.

**Culture points formula — Agreed (values to test).** Culture is a stock that fades 5% per turn, so a country must keep investing.

```latex
\text{Culture}_{t} = \text{Culture}_{t-1} \times 95\% + \text{new points}
```

```latex
\text{New points} = \left( \frac{\text{culture budget}}{1{,}000 \times \text{GDP per worker}} + 15 \times \text{wonders owned} \right) \times (1 + \text{boosts})
```

- Dividing by GDP per worker gives every country the same culture for the same share of its economy.
- **Generic wonders:** each buildable once in the world; first to finish owns it. Cost 50,000 × GDP per worker, at least 5 turns. Each gives +15 points every turn, forever.
- **Boosts, added together:** active artist +20% for 10 turns; top-country bonus +2% (top 20 by budget), +5% (top 7), +3% (top 3 by army); golden age +5%, dark age −5%.
- Culture feeds relations (20 × own culture ÷ world's highest), alliance chances, and the happiness culture input (culture per person against the world average).
- Culture is national and never pooled in an alliance.
- **World Wonder:** can start when culture is at least 80% of the world's highest; pauses below it. Cost 1,000,000 × GDP per worker, at least 20 turns.

Example: GDP per worker 1,120 and a culture budget of 50 million give 44.6 points; with one wonder 59.6; with an active artist 71.5 per turn. Kept steady, culture settles near 1,430. The World Wonder would cost this country 1.12 billion, about a full year of its budget.

**Top-country culture bonus** (small, added together): top 20 by budget +2%, top 7 by budget +5%, top 3 by army power +3%.

### 52. Golden and dark ages

- Two great people in one country or alliance within 10 turns: a golden age for the next 10 turns, +5% in every area.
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
- The buyer pays price + transport; alliance members buy a member's surplus at world price without transport. The seller's earnings count in its sector output and GDP. Home use comes first; only surplus is sold.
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
| Services, tourism, trade, finance | Energy 0.2 |

| Other use | Needs |
| --- | --- |
| Military unit, land or sea | Iron 2, oil 1 |
| Military unit, air | Bauxite 1, oil 1 |
| Military unit, space | Rare earths 0.5, bauxite 0.5 |
| Research, per 100 points | Rare earths 0.1, lithium 0.1, copper 0.2 |
| One generic wonder | 500 iron or timber |

Energy units are the energy sector's output ÷ 1,000. Real resource data is converted into these units in Phase 1.

### 53.1 Randomness — Agreed

Randomness decides only who chooses what and when; results always come from the math. Every random input uses a recorded seed, so a game can be replayed.

| Random (seeded) | Never random |
| --- | --- |
| AI development model and system of government at the start | Economy, taxes, happiness, revolts |
| When great people appear | Combat and losses |
| AI choices between options of similar value | Spying success (power against counter-spying) |
| AI accepting alliance invitations (chance raised by culture) | Loans, defaults, tribute |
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

The game is open-ended with five victory targets. The first country to reach one wins. A victory always goes to a country, never to an alliance: building an alliance is the founder country's merit. **Agreed.**

| Victory | Condition | Winner |
| --- | --- | --- |
| Domination | The player's alliance holds 90% of the 140 countries, voluntary and forced members together | Leader country |
| Diplomacy | The player's alliance holds two thirds of the countries (94 of 140), all voluntary; no forced members at all, whether from war or loan default | Leader country |
| Economy | The player's own country holds 30% of world GDP (alliances have no GDP) | Country |
| Science | Finish the ultimate project "Discovery of eternal life" | Country |
| Culture | Finish the World Wonder | Country |
| Score (fallback) | No target reached by the turn limit | Highest final score |

- **Diplomacy:** to qualify, a leader with forced members must first expel them (any unpaid loan is written off) or wait for their independence.
- **Science:** The project can start only after reaching level 20 in all 5 health sub-branches and 300 total levels across all sub-branches (of 460 possible). It needs 300,000 research points and at least 20 turns. It is very expensive in money, scientists and rare resources, takes many turns and cannot be sped up. "Colonize space" is one of the normal discoveries, not a victory.
- **Culture:** one World Wonder, open to every country, built by a country (culture is a country responsibility). It can start only when the country's culture is above a high threshold; if culture falls below it, building pauses. Very expensive, many turns, cannot be sped up.
- **Turn limit:** 250 turns as a starting value, open for testing; the player can switch it off for an endless game. At the limit the final score decides: each country gets 0–100 in each ranking (economy, science, military, culture, diplomacy, happiness), scaled against the world's best; the score is the average, equal weights.

The percentages (90%, two thirds, 30%) and the thresholds for the two projects are starting values, set by testing.

## Part XIII — Development roadmap

Fifteen phases, each designed, built and tested before the next. The economy is tested for at least 20 simulated years before warfare is added.

| Phase | Content | Acceptance test |
| --- | --- | --- |
| 1. World data | Import the KAJ 100-turn map (126 areas, rebuilt as 140 countries) into the new repository; add population, resources, coastline, territory size and area-centre coordinates per area; initial world state | Every area has correct data; no historical economy or military imported |
| 2. Simulation foundation | Turn system, country and alliance state, calculation order, accounting, rounding, random seeds, calculation log, explainable reports | Turns advance with no unexplained changes |
| 3. Population and workforce | Demographics, workforce categories, education, allocation, migration, brain drain | No country allocates more people than it has |
| 4. Resources | Categories, extraction capacity (starts at 0), consumption, reserves, trade, prices | No extracting, using or selling what a country does not have |
| 5. Economy | Starting output, sectors, production, GDP, taxes, revenue, trade, tourism, budget | A country starting at GDP 0 develops by valid rules |
| 6. Government, taxes, happiness | Budget allocation, tax rate, happiness, revolts, investment effectiveness | Every unit of spending is accounted for and explained |
| 7. Science | Branches, requirements, progress, unlocks, effects, cooperation, theft | No technology without its requirements |
| 8. Diplomacy and trade | Relationships, treaties, trade agreements, sanctions, pressure | Relationships come only from in-game actions |
| 8b. Test page (added by the owner, 22 December 2026) | A simple page on GitHub Pages: the map, a "next turn" button and each country's numbers; not the real interface (Phase 15) and not announced | The page runs the same game as the tests in a browser, and its speed is measured |
| 9. Alliances | Creation, leadership, contributions, budget, shared breakthroughs, equal income split, diplomacy-only control, expulsion, forced membership, independence, map display | Alliances work without merging or managing member economies; nothing counted twice |
| 10. Loans and debt | Lending rules, fixed rate, one open loan, default, withheld income as repayment, write-off on expulsion | Every loan, payment and default resolves consistently |
| 11. Intelligence | Investment, personnel, accuracy, operations, risk, detection | Effectiveness depends only on developed capability |
| 12. Military | Branches, personnel, equipment, logistics, readiness, combat, attrition, occupation, capture into forced membership | No starting military; every action has a measurable cost |
| 13. AI | Same rules as player, random models, decisions on budget, taxes, workforce, trade, loans, alliances, war | Identical treatment, varied outcomes, reproducible by seed |
| 14. Rankings and victory | Ranking formulas, periods, tie-breaks, history | Every ranking comes from game data |
| 15. Interface and balancing | Map modes, dashboards, annual reports; full AI-only and one-human simulations over decades | No broken calculations or unexplained advantages over decades |

Recommended order of mathematical design: world data, starting economy, population, workforce, resources, production, sectors, GDP and taxes, happiness, budget, science, infrastructure, AI models, trade and diplomacy, alliances, loans, intelligence, military, capture, independence, rankings.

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
| 11 | Debt and alliances | Decided: see sections 35.1–35.3 |
| 12 | Research | Decided (section 47); values to set by testing |
| 13 | Military | Decided (sections 11 and 48); capture means forced membership |
| 14 | AI algorithm | Decided (Part IX); values to set by testing |
| 15 | Alliance resources | Decided (section 50) |
| 16 | Independence | Decided (section 28); margins to set by testing |
| 17 | Leadership | Decided (section 50) |
| 18 | War | Decided (section 48); war speed and cost per unit to set by testing |
| 19 | Victory | Decided (section 54); turn limit, percentages and project thresholds to set by testing |
| 20 | Randomness | Decided (section 53.1) |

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
| Revolts | Possible below zero happiness; damage the economy in every direction |
| Science | Unlocks real capabilities |
| Military, intelligence, culture | Start at 0 |
| Alliances | One type, covering all systems |
| Alliance map | One territory; members stay separate inside |
| Leadership | Founder leads; no voting |
| Alliance control | Diplomacy only; never manages any member's economy |
| Member obligations | Obey alliance diplomacy, including sanctions |
| Shared breakthroughs | Any member's or the alliance's breakthrough is valid for all; using it needs own workforce, resources and money |
| Alliance income | Split equally among members, paid into national budgets, counted once |
| Forced members' benefits | Breakthroughs and income share while contributing |
| Expulsion | Leader can expel any member; unpaid loan written off as alliance loss |
| Capture | Creates forced membership, not elimination |
| Loans for members | Only from own alliance's budget |
| Loans for independents | From countries or alliances |
| Interest | Fixed rate |
| Loan limit | One open loan per country |
| Default | One missed payment |
| Default by independent | Forced member under the lender: its alliance, or a new one it leads |
| Default by voluntary member | Forced member of the same alliance, whoever lent; contribution 25% to 50% |
| After a default in an alliance | No income share and no returned contribution until debt plus interest is paid; both count as repayment, interest first |
| AI | Randomized models plus dynamic decisions; creates and joins alliances on calculated advantage |
| Victory | Multiple measurable rankings |
| Results | Significant changes are explained |

Also agreed (Part VIII, sections 35.1–35.3): loans run independently of war and politics; no country leaves an alliance or gains independence while it has an open loan; a captor pays the captured country's debt, cannot refuse, and is repaid by the captured country.

Also agreed on 16 December 2026 (Part XII-B, sections 43–54): Year 1 neutral present day, 100 turns; KAJ-style start popup with guide; left map for military, right map for world trade; attack and alliances only with neighbours, sea neighbours for islands; borrowing only from neighbours or bordering alliances; all tasks done before ending a turn; step-by-step unlock by budget; graphs and data; ministers; premade systems or My own system, open to all from the start; science by investment with announced discoveries, no tree, no speed-up; military power per domain, defender wins ties; spying and counter-spying; alliance controls diplomacy, spying and military; culture helps alliance chances; wonders and great people; golden and dark ages; capture penalty; resources with yearly output limits, farmland and food, scarcity prices and distance costs; final score as the average of six rankings.

Also agreed: one turn = one year; voluntary member contribution 25% of the national budget; forced member contribution 50% of the national budget.

Also agreed: independence requires beating the leader in a majority of normalized indicators (e.g. 5 of 8), held for several turns, and **happiness is always one of the indicators**; AI uses seven development models (A to G) combined with a random system of government; the economy is tested for at least 20 simulated years before warfare is added.

Also agreed: victory model of section 54 (domination 90%, diplomacy two thirds all voluntary, economy 30% of world GDP by own country, science "Discovery of eternal life", culture World Wonder, score at the turn limit); the winner is always a country; alliances have a budget but no GDP; generic wonders only, no KAJ wonders.

Also agreed: one tax rate; loan terms (7%, 10 turns, payments every turn, maximum 30% of GDP, alliances may lend to bordering outsiders); resources never given free, surplus offered to alliance members first at world price without transport cost; independence at 10% better in 5 of 8 indicators for 10 turns, happiness among the 8, allowed during war; leader may dissolve the alliance; war by turn-by-turn attrition of power units, peace with 10-turn tribute; premade system rules; 13 resources; randomness rules.

Also agreed on 16 December 2026: an AI country accepts an alliance invitation only if relation ≥ 50, two of its culture, military and science are lower than the inviter’s (culture always one of them) and the third is at most 20% higher; this comes on top of the advantage check and the acceptance chance (R − 20) ÷ 80. It is a rule of yes/no checks, not a new formula.

### Proposals (not final)

| Subject | Proposal |
| --- | --- |
| Happiness formula | Inputs, weights, revolt threshold and damage (section 13), to be tested |
| Starting economy fallback | Same budget per person for every country (section 7) |

Also proposed, open to testing: the happiness formula, weights, revolt threshold and damage (section 13); the equal-budget-per-person fallback for the starting economy (section 7).

### Open

See Part XIV for the twenty open gaps. The most urgent is the value of the starting-output constant.
