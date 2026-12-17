# The 140 map countries, real units (Phase 1, step 6)

Made by `node scripts/merge-build.ts` from `src/data/countries-raw.ts` and `src/maps/map140.ts`. Full values: `src/data/countries140.ts`.

**Totals:** 140 countries · 22 combined · 118 single-member · 109 coastal · world population 8,097,892,629

## Method (section 4.2)

- Added up: population, land area, coastline and the 13 resource values (forest in km²; timber = forest × the timber factor in src/game/settings.ts).
- Coastal: yes if any member country is coastal.
- Centre: members' centres averaged with population as the weight (no combined country crosses the 180° line).
- Vatican City and Western Sahara contribute nothing; Western Sahara's 75 km of coastline is left out too (owner, 17 December 2026).

## Combined countries (22)

| Country | Members | Population | Land km² | Coastal | Coast km | Centre |
| --- | --- | --- | --- | --- | --- | --- |
| Spain | Spain, Andorra | 48,930,778 | 500,153.509 | yes | 5,009 | 40.338, -3.562 |
| France | France, Monaco | 68,590,284 | 538,952.084 | yes | 6,303 | 46.54, 2.464 |
| Belgium & Luxembourg | Belgium, Luxembourg | 12,535,622 | 33,068.68 | yes | 94 | 50.586, 4.724 |
| Switzerland & Liechtenstein | Switzerland, Liechtenstein | 9,046,032 | 39,669.63 | no | 0 | 46.798, 8.219 |
| Italy | Italy, San Marino, Vatican City, Malta | 59,555,528 | 296,096.35 | yes | 6,137 | 43.374, 12.324 |
| Denmark & Greenland | Denmark, Greenland | 6,033,828 | 450,449 | yes | 48,141 | 56.372, 8.884 |
| Central Balkans | Serbia, Kosovo, North Macedonia, Montenegro | 10,628,713 | 137,145.7 | yes | 169 | 43.43, 20.875 |
| Levant | Israel, Palestine, Lebanon, Syria | 45,770,074 | 221,525 | yes | 647 | 33.735, 37.017 |
| Gulf States | United Arab Emirates, Qatar, Bahrain, Kuwait | 20,330,155 | 101,130 | yes | 2,527 | 25.57, 51.947 |
| Sri Lanka & Maldives | Sri Lanka, Maldives | 22,443,799 | 62,158 | yes | 2,540 | 7.527, 80.537 |
| Himalaya | Nepal, Bhutan | 30,442,578 | 181,490 | no | 0 | 28.219, 84.116 |
| Korea | South Korea, North Korea | 78,249,888 | 218,010 | yes | 7,026 | 37.694, 127.624 |
| Malaysia, Singapore & Brunei | Malaysia, Singapore, Brunei | 42,057,254 | 334,544.8 | yes | 5,559 | 3.298, 113.149 |
| Indonesia & Timor-Leste | Indonesia, Timor-Leste | 284,888,569 | 1,907,280.1 | yes | 53,271 | -0.233, 114.079 |
| Morocco & Western Sahara | Morocco, Western Sahara | 38,081,173 | 446,300 | yes | 2,715 | 29.708, -8.665 |
| Senegal, Gambia & Cabo Verde | Senegal, Gambia, Cabo Verde | 21,786,849 | 206,680 | yes | 2,609 | 14.264, -14.806 |
| Eritrea & Djibouti | Eritrea, Djibouti | 4,704,325 | 143,980 | yes | 1,744 | 14.455, 39.778 |
| Gabon & São Tomé | Gabon, São Tomé and Príncipe | 2,774,488 | 258,630 | yes | 2,086 | -0.521, 11.351 |
| Madagascar & Islands | Madagascar, Seychelles, Comoros, Mauritius | 34,198,717 | 586,126.7 | yes | 6,442 | -19.103, 47.077 |
| South Africa | South Africa, Lesotho, Eswatini | 67,587,432 | 1,260,650 | yes | 3,070 | -28.892, 25.408 |
| Guatemala & Belize | Guatemala, Belize | 18,823,431 | 129,970 | yes | 1,190 | 15.723, -90.325 |
| Caribbean | Cuba, Jamaica, Haiti, Dominican Republic, Bahamas | 37,420,355 | 200,398.02 | yes | 12,949 | 19.71, -74.257 |

## Single-member countries (118), values as in the 178-country table

| Country | Members | Population | Land km² | Coastal | Coast km | Centre |
| --- | --- | --- | --- | --- | --- | --- |
| Portugal | Portugal | 10,694,681 | 91,605.6 | yes | 2,125 | 39.653, -7.982 |
| United Kingdom | United Kingdom | 69,281,000 | 241,930 | yes | 11,850 | 53.823, -2.423 |
| Ireland | Ireland | 5,395,790 | 68,890 | yes | 3,457 | 53.159, -8.146 |
| Germany | Germany | 83,516,593 | 349,430 | yes | 2,662 | 51.013, 10.353 |
| Netherlands | Netherlands | 17,993,485 | 33,670 | yes | 1,139 | 52.274, 5.63 |
| Austria | Austria | 9,177,982 | 82,520 | no | 0 | 47.579, 14.115 |
| Norway | Norway | 5,572,279 | 364,270 | yes | 27,456 | 63.655, 12.285 |
| Sweden | Sweden | 10,569,709 | 407,270 | yes | 6,538 | 62.411, 16.266 |
| Finland | Finland | 5,619,911 | 304,000 | yes | 3,603 | 64.249, 26.214 |
| Iceland | Iceland | 386,506 | 100,830 | yes | 5,201 | 64.98, -18.601 |
| Poland | Poland | 36,559,233 | 306,070 | yes | 678 | 52.082, 19.423 |
| Czechia | Czechia | 10,905,028 | 77,155.54 | no | 0 | 49.727, 15.321 |
| Slovakia | Slovakia | 5,422,069 | 48,080 | no | 0 | 48.702, 19.47 |
| Hungary | Hungary | 9,562,065 | 91,260 | no | 0 | 47.155, 19.381 |
| Estonia | Estonia | 1,372,341 | 42,730 | yes | 1,490 | 58.677, 25.837 |
| Latvia | Latvia | 1,866,124 | 62,230 | yes | 523 | 56.845, 24.917 |
| Lithuania | Lithuania | 2,888,278 | 62,590 | yes | 212 | 55.317, 23.904 |
| Belarus | Belarus | 9,132,629 | 202,976 | no | 0 | 53.501, 28.015 |
| Ukraine | Ukraine | 37,860,221 | 579,400 | yes | 1,977 | 49.117, 31.317 |
| Moldova | Moldova | 2,402,306 | 32,930 | no | 0 | 47.185, 28.47 |
| Slovenia | Slovenia | 2,127,400 | 20,134.5 | yes | 27 | 46.114, 14.804 |
| Croatia | Croatia | 3,866,200 | 55,960 | yes | 2,736 | 45.146, 16.414 |
| Bosnia and Herzegovina | Bosnia and Herzegovina | 3,164,253 | 51,200 | yes | 18 | 44.165, 17.779 |
| Albania | Albania | 2,377,128 | 27,400 | yes | 456 | 41.134, 20.056 |
| Romania | Romania | 19,051,804 | 230,080 | yes | 470 | 45.831, 24.983 |
| Bulgaria | Bulgaria | 6,441,421 | 108,560 | yes | 339 | 42.76, 25.211 |
| Greece | Greece | 10,405,134 | 128,900 | yes | 9,498 | 39.45, 22.563 |
| Russia | Russia | 143,669,648 | 16,376,870 | yes | 75,390 | 60.145, 95.328 |
| Turkey | Turkey | 85,518,661 | 769,630 | yes | 5,868 | 38.963, 35.414 |
| Georgia | Georgia | 3,812,518 | 69,490 | yes | 308 | 42.163, 43.524 |
| Armenia | Armenia | 3,033,500 | 28,199.4 | no | 0 | 40.283, 44.94 |
| Azerbaijan | Azerbaijan | 10,202,830 | 82,650 | yes | 726 | 40.338, 47.666 |
| Jordan | Jordan | 11,552,876 | 88,794 | yes | 27 | 31.234, 36.757 |
| Iraq | Iraq | 46,042,015 | 434,130 | yes | 91 | 32.993, 43.776 |
| Saudi Arabia | Saudi Arabia | 35,300,280 | 2,149,690 | yes | 4,035 | 24.021, 44.678 |
| Yemen | Yemen | 40,583,164 | 527,968 | yes | 2,542 | 15.925, 47.523 |
| Oman | Oman | 5,281,538 | 309,500 | yes | 2,294 | 20.546, 56.056 |
| Iran | Iran | 91,567,738 | 1,622,500 | yes | 3,398 | 32.447, 54.424 |
| Kazakhstan | Kazakhstan | 20,592,571 | 2,699,700 | yes | 2,096 | 47.977, 67.274 |
| Uzbekistan | Uzbekistan | 36,361,859 | 438,510 | no | 0 | 41.706, 63.299 |
| Turkmenistan | Turkmenistan | 7,494,498 | 469,930 | yes | 1,890 | 39.08, 59.454 |
| Kyrgyzstan | Kyrgyzstan | 7,221,868 | 191,800 | no | 0 | 41.448, 74.51 |
| Tajikistan | Tajikistan | 10,590,927 | 138,790 | no | 0 | 38.518, 71.03 |
| Pakistan | Pakistan | 251,269,164 | 770,880 | yes | 1,451 | 29.836, 69.181 |
| Afghanistan | Afghanistan | 42,647,492 | 652,230 | no | 0 | 33.784, 65.936 |
| India | India | 1,450,935,791 | 2,973,190 | yes | 11,061 | 22.697, 79.528 |
| Bangladesh | Bangladesh | 173,562,364 | 130,170 | yes | 3,150 | 23.87, 90.237 |
| China | China | 1,408,975,000 | 9,388,210 | yes | 16,419 | 35.964, 103.161 |
| Mongolia | Mongolia | 3,524,788 | 1,558,500.846 | no | 0 | 46.734, 103.139 |
| Japan | Japan | 123,975,371 | 364,500 | yes | 15,508 | 36.603, 137.866 |
| Myanmar | Myanmar | 54,500,091 | 652,670 | yes | 6,341 | 21.132, 96.487 |
| Thailand | Thailand | 71,668,011 | 510,890 | yes | 3,881 | 15.092, 101.01 |
| Cambodia | Cambodia | 17,638,801 | 176,520 | yes | 796 | 12.714, 104.904 |
| Laos | Laos | 7,769,819 | 230,800 | no | 0 | 18.477, 103.774 |
| Vietnam | Vietnam | 100,987,686 | 313,429 | yes | 5,794 | 16.549, 106.352 |
| Papua New Guinea | Papua New Guinea | 10,576,502 | 452,860 | yes | 11,264 | -6.605, 144.239 |
| Philippines | Philippines | 115,843,670 | 298,170 | yes | 17,397 | 15.942, 121.423 |
| Algeria | Algeria | 46,814,308 | 2,381,740 | yes | 1,204 | 27.977, 2.644 |
| Tunisia | Tunisia | 12,277,109 | 155,360 | yes | 1,388 | 34.086, 9.553 |
| Libya | Libya | 7,381,023 | 1,759,540 | yes | 1,780 | 26.947, 18.057 |
| Egypt | Egypt | 116,538,258 | 995,450 | yes | 4,074 | 26.427, 29.882 |
| Mauritania | Mauritania | 5,169,395 | 1,030,700 | yes | 1,014 | 20.198, -10.362 |
| Mali | Mali | 24,478,595 | 1,220,190 | no | 0 | 17.279, -3.603 |
| Burkina Faso | Burkina Faso | 23,548,781 | 273,600 | no | 0 | 12.264, -1.761 |
| Niger | Niger | 27,032,412 | 1,266,700 | no | 0 | 17.377, 9.325 |
| Chad | Chad | 20,299,123 | 1,259,200 | no | 0 | 15.262, 18.626 |
| Guinea | Guinea | 14,754,785 | 245,720 | yes | 884 | 10.43, -10.937 |
| Guinea-Bissau | Guinea-Bissau | 2,201,352 | 28,120 | yes | 1,927 | 12.056, -14.929 |
| Sierra Leone | Sierra Leone | 8,642,022 | 72,180 | yes | 977 | 8.571, -11.787 |
| Liberia | Liberia | 5,612,817 | 96,320 | yes | 606 | 6.45, -9.318 |
| Côte d'Ivoire | Côte d'Ivoire | 31,934,230 | 318,000 | yes | 1,275 | 7.623, -5.57 |
| Ghana | Ghana | 34,427,414 | 227,533 | yes | 590 | 7.947, -1.216 |
| Togo | Togo | 8,406,558 | 54,390 | yes | 50 | 8.522, 0.964 |
| Benin | Benin | 14,462,724 | 112,760 | yes | 122 | 9.634, 2.328 |
| Nigeria | Nigeria | 232,679,478 | 910,770 | yes | 2,192 | 9.582, 8.078 |
| Sudan | Sudan | 50,448,963 | 1,868,000 | yes | 769 | 15.922, 29.89 |
| South Sudan | South Sudan | 11,943,408 | 631,930 | no | 0 | 7.276, 30.308 |
| Ethiopia | Ethiopia | 132,059,767 | 1,122,134.8 | no | 0 | 8.603, 39.604 |
| Somalia | Somalia | 19,009,151 | 627,340 | yes | 2,445 | 4.732, 45.68 |
| Cameroon | Cameroon | 29,123,744 | 472,710 | yes | 790 | 5.681, 12.73 |
| Central African Republic | Central African Republic | 5,330,690 | 622,980 | no | 0 | 6.561, 20.459 |
| Equatorial Guinea | Equatorial Guinea | 1,892,516 | 28,051.5 | yes | 495 | 1.565, 10.467 |
| Republic of the Congo | Republic of the Congo | 6,332,961 | 341,500 | yes | 176 | -0.838, 15.223 |
| DR Congo | DR Congo | 109,276,265 | 2,267,050 | yes | 211 | -2.861, 23.624 |
| Kenya | Kenya | 56,432,944 | 580,880 | yes | 827 | 0.551, 37.82 |
| Uganda | Uganda | 50,015,092 | 200,520 | no | 0 | 1.275, 32.366 |
| Rwanda | Rwanda | 14,256,567 | 23,762.988 | no | 0 | -1.993, 29.919 |
| Burundi | Burundi | 14,047,786 | 25,680 | no | 0 | -3.357, 29.875 |
| Tanzania | Tanzania | 68,560,157 | 884,000 | yes | 1,916 | -6.262, 34.785 |
| Angola | Angola | 37,885,849 | 1,246,700 | yes | 1,892 | -12.293, 17.57 |
| Namibia | Namibia | 3,030,131 | 823,290 | yes | 1,511 | -22.053, 17.196 |
| Zambia | Zambia | 21,314,956 | 743,390 | no | 0 | -13.438, 27.812 |
| Malawi | Malawi | 21,655,286 | 94,280 | no | 0 | -13.204, 34.283 |
| Zimbabwe | Zimbabwe | 16,634,373 | 386,850 | no | 0 | -18.987, 29.85 |
| Mozambique | Mozambique | 34,631,766 | 786,380 | yes | 3,851 | -17.177, 35.598 |
| Botswana | Botswana | 2,521,139 | 566,730 | no | 0 | -22.154, 23.81 |
| Canada | Canada | 41,262,329 | 8,788,700 | yes | 137,002 | 56.795, -98.944 |
| United States | United States | 340,003,797 | 9,147,420 | yes | 68,197 | 39.122, -98.92 |
| Mexico | Mexico | 130,861,007 | 1,943,950 | yes | 15,614 | 23.782, -102.141 |
| Honduras | Honduras | 10,825,703 | 111,890 | yes | 1,506 | 14.817, -86.628 |
| El Salvador | El Salvador | 6,338,193 | 20,720 | yes | 458 | 13.736, -88.872 |
| Nicaragua | Nicaragua | 6,916,140 | 120,340 | yes | 1,374 | 12.841, -85.036 |
| Costa Rica | Costa Rica | 5,129,910 | 50,560 | yes | 1,458 | 9.974, -84.19 |
| Panama | Panama | 4,515,577 | 74,180 | yes | 3,395 | 8.522, -80.107 |
| Colombia | Colombia | 52,886,363 | 1,109,500 | yes | 3,567 | 3.895, -73.087 |
| Venezuela | Venezuela | 28,405,543 | 882,050 | yes | 5,489 | 7.105, -66.167 |
| Guyana | Guyana | 831,087 | 211,140 | yes | 827 | 4.788, -58.977 |
| Suriname | Suriname | 634,431 | 160,507.61 | yes | 609 | 4.13, -55.911 |
| Ecuador | Ecuador | 18,135,478 | 248,360 | yes | 2,600 | -1.448, -78.387 |
| Peru | Peru | 34,217,848 | 1,280,000 | yes | 2,653 | -9.098, -74.402 |
| Bolivia | Bolivia | 12,413,315 | 1,087,959.02 | no | 0 | -16.662, -64.704 |
| Chile | Chile | 19,764,771 | 742,031.98 | yes | 31,347 | -34.1, -70.881 |
| Brazil | Brazil | 211,998,573 | 8,358,140 | yes | 18,760 | -10.583, -53.281 |
| Argentina | Argentina | 45,696,159 | 2,736,690 | yes | 5,916 | -34.476, -64.762 |
| Uruguay | Uruguay | 3,386,588 | 175,016 | yes | 868 | -32.784, -56.025 |
| Paraguay | Paraguay | 6,929,153 | 396,012.03 | no | 0 | -23.195, -58.445 |
| Australia | Australia | 27,194,286 | 7,688,287 | yes | 33,974 | -25.279, 134.184 |
| New Zealand | New Zealand | 5,290,000 | 263,310 | yes | 10,038 | -43.944, 170.603 |
