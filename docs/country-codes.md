# Country codes of the 178 real countries (Phase 1, step 3)

Made by `node scripts/codes-build.ts --ne data/raw/ne_10m_admin_0_countries.geojson --wb data/raw/wb_countries.json`
from Natural Earth admin-0 v5.1.1 (public domain) and the World Bank country list (CC BY 4.0). Do not edit by hand.

## Notes for the owner

- Andorra: Natural Earth WB_A3 ADO is not in the World Bank list
- France: Natural Earth ISO_A3 is -99; used ISO_A3_EH FRA
- Vatican City: not in the World Bank list (expected, contributes nothing)
- Norway: Natural Earth ISO_A3 is -99; used ISO_A3_EH NOR
- Slovakia: World Bank name "Slovak Republic" (SVK)
- Kosovo: ISO code set by the owner (XKX); Natural Earth ISO_A3 -99, ADM0_A3 KOS
- Kosovo: ISO XKX but Natural Earth ADM0_A3 KOS (not used)
- Kosovo: Natural Earth WB_A3 KSV is not in the World Bank list
- Romania: Natural Earth WB_A3 ROM is not in the World Bank list
- Russia: World Bank name "Russian Federation" (RUS)
- Turkey: World Bank name "Turkiye" (TUR)
- Palestine: ISO PSE but Natural Earth ADM0_A3 PSX (not used)
- Palestine: Natural Earth WB_A3 WBG is not in the World Bank list
- Palestine: World Bank name "West Bank and Gaza" (PSE)
- Syria: World Bank name "Syrian Arab Republic" (SYR)
- Yemen: World Bank name "Yemen, Rep." (YEM)
- Iran: World Bank name "Iran, Islamic Rep." (IRN)
- Kyrgyzstan: World Bank name "Kyrgyz Republic" (KGZ)
- South Korea: World Bank name "Korea, Rep." (KOR)
- North Korea: World Bank name "Korea, Dem. People's Rep." (PRK)
- Laos: World Bank name "Lao PDR" (LAO)
- Vietnam: World Bank name "Viet Nam" (VNM)
- Brunei: World Bank name "Brunei Darussalam" (BRN)
- Timor-Leste: Natural Earth WB_A3 TMP is not in the World Bank list
- Western Sahara: ISO ESH but Natural Earth ADM0_A3 SAH (not used)
- Western Sahara: not in the World Bank list (expected, contributes nothing)
- Egypt: World Bank name "Egypt, Arab Rep." (EGY)
- Gambia: World Bank name "Gambia, The" (GMB)
- Côte d'Ivoire: World Bank name "Cote d'Ivoire" (CIV)
- South Sudan: ISO SSD but Natural Earth ADM0_A3 SDS (not used)
- Somalia: World Bank name "Somalia, Fed. Rep." (SOM)
- São Tomé and Príncipe: World Bank name "Sao Tome and Principe" (STP)
- Republic of the Congo: World Bank name "Congo, Rep." (COG)
- DR Congo: Natural Earth WB_A3 ZAR is not in the World Bank list
- DR Congo: World Bank name "Congo, Dem. Rep." (COD)
- Bahamas: World Bank name "Bahamas, The" (BHS)
- Venezuela: World Bank name "Venezuela, RB" (VEN)

## Table

| Country | Map country | ISO3 | World Bank | World Bank name | Natural Earth name |
| --- | --- | --- | --- | --- | --- |
| Spain | spain | ESP | ESP | Spain | Spain |
| Andorra | spain | AND | AND | Andorra | Andorra |
| Portugal | portugal | PRT | PRT | Portugal | Portugal |
| France | france | FRA | FRA | France | France |
| Monaco | france | MCO | MCO | Monaco | Monaco |
| United Kingdom | uk | GBR | GBR | United Kingdom | United Kingdom |
| Ireland | ireland | IRL | IRL | Ireland | Ireland |
| Germany | germany | DEU | DEU | Germany | Germany |
| Netherlands | netherlands | NLD | NLD | Netherlands | Netherlands |
| Belgium | belgium-luxembourg | BEL | BEL | Belgium | Belgium |
| Luxembourg | belgium-luxembourg | LUX | LUX | Luxembourg | Luxembourg |
| Switzerland | switzerland | CHE | CHE | Switzerland | Switzerland |
| Liechtenstein | switzerland | LIE | LIE | Liechtenstein | Liechtenstein |
| Austria | austria | AUT | AUT | Austria | Austria |
| Italy | italy | ITA | ITA | Italy | Italy |
| San Marino | italy | SMR | SMR | San Marino | San Marino |
| Vatican City | italy | VAT | — | — | Vatican |
| Malta | italy | MLT | MLT | Malta | Malta |
| Norway | norway | NOR | NOR | Norway | Norway |
| Sweden | sweden | SWE | SWE | Sweden | Sweden |
| Denmark | denmark | DNK | DNK | Denmark | Denmark |
| Greenland | denmark | GRL | GRL | Greenland | Greenland |
| Finland | finland | FIN | FIN | Finland | Finland |
| Iceland | iceland | ISL | ISL | Iceland | Iceland |
| Poland | poland | POL | POL | Poland | Poland |
| Czechia | czechia | CZE | CZE | Czechia | Czechia |
| Slovakia | slovakia | SVK | SVK | Slovak Republic | Slovakia |
| Hungary | hungary | HUN | HUN | Hungary | Hungary |
| Estonia | estonia | EST | EST | Estonia | Estonia |
| Latvia | latvia | LVA | LVA | Latvia | Latvia |
| Lithuania | lithuania | LTU | LTU | Lithuania | Lithuania |
| Belarus | belarus | BLR | BLR | Belarus | Belarus |
| Ukraine | ukraine | UKR | UKR | Ukraine | Ukraine |
| Moldova | moldova | MDA | MDA | Moldova | Moldova |
| Slovenia | slovenia | SVN | SVN | Slovenia | Slovenia |
| Croatia | croatia | HRV | HRV | Croatia | Croatia |
| Bosnia and Herzegovina | bosnia | BIH | BIH | Bosnia and Herzegovina | Bosnia and Herzegovina |
| Serbia | central-balkans | SRB | SRB | Serbia | Republic of Serbia |
| Kosovo | central-balkans | XKX | XKX | Kosovo | Kosovo |
| North Macedonia | central-balkans | MKD | MKD | North Macedonia | North Macedonia |
| Montenegro | central-balkans | MNE | MNE | Montenegro | Montenegro |
| Albania | albania | ALB | ALB | Albania | Albania |
| Romania | romania | ROU | ROU | Romania | Romania |
| Bulgaria | bulgaria | BGR | BGR | Bulgaria | Bulgaria |
| Greece | greece | GRC | GRC | Greece | Greece |
| Russia | russia | RUS | RUS | Russian Federation | Russia |
| Turkey | turkey | TUR | TUR | Turkiye | Turkey |
| Georgia | georgia | GEO | GEO | Georgia | Georgia |
| Armenia | armenia | ARM | ARM | Armenia | Armenia |
| Azerbaijan | azerbaijan | AZE | AZE | Azerbaijan | Azerbaijan |
| Israel | levant | ISR | ISR | Israel | Israel |
| Palestine | levant | PSE | PSE | West Bank and Gaza | Palestine |
| Lebanon | levant | LBN | LBN | Lebanon | Lebanon |
| Syria | levant | SYR | SYR | Syrian Arab Republic | Syria |
| Jordan | jordan | JOR | JOR | Jordan | Jordan |
| Iraq | iraq | IRQ | IRQ | Iraq | Iraq |
| Saudi Arabia | saudi-arabia | SAU | SAU | Saudi Arabia | Saudi Arabia |
| Yemen | yemen | YEM | YEM | Yemen, Rep. | Yemen |
| United Arab Emirates | gulf-states | ARE | ARE | United Arab Emirates | United Arab Emirates |
| Qatar | gulf-states | QAT | QAT | Qatar | Qatar |
| Bahrain | gulf-states | BHR | BHR | Bahrain | Bahrain |
| Kuwait | gulf-states | KWT | KWT | Kuwait | Kuwait |
| Oman | oman | OMN | OMN | Oman | Oman |
| Iran | iran | IRN | IRN | Iran, Islamic Rep. | Iran |
| Kazakhstan | kazakhstan | KAZ | KAZ | Kazakhstan | Kazakhstan |
| Uzbekistan | uzbekistan | UZB | UZB | Uzbekistan | Uzbekistan |
| Turkmenistan | turkmenistan | TKM | TKM | Turkmenistan | Turkmenistan |
| Kyrgyzstan | kyrgyzstan | KGZ | KGZ | Kyrgyz Republic | Kyrgyzstan |
| Tajikistan | tajikistan | TJK | TJK | Tajikistan | Tajikistan |
| Pakistan | pakistan | PAK | PAK | Pakistan | Pakistan |
| Afghanistan | afghanistan | AFG | AFG | Afghanistan | Afghanistan |
| India | india | IND | IND | India | India |
| Sri Lanka | sri-lanka | LKA | LKA | Sri Lanka | Sri Lanka |
| Maldives | sri-lanka | MDV | MDV | Maldives | Maldives |
| Nepal | himalaya | NPL | NPL | Nepal | Nepal |
| Bhutan | himalaya | BTN | BTN | Bhutan | Bhutan |
| Bangladesh | bangladesh | BGD | BGD | Bangladesh | Bangladesh |
| China | china | CHN | CHN | China | China |
| Mongolia | mongolia | MNG | MNG | Mongolia | Mongolia |
| South Korea | korea | KOR | KOR | Korea, Rep. | South Korea |
| North Korea | korea | PRK | PRK | Korea, Dem. People's Rep. | North Korea |
| Japan | japan | JPN | JPN | Japan | Japan |
| Myanmar | myanmar | MMR | MMR | Myanmar | Myanmar |
| Thailand | thailand | THA | THA | Thailand | Thailand |
| Cambodia | cambodia | KHM | KHM | Cambodia | Cambodia |
| Laos | laos | LAO | LAO | Lao PDR | Laos |
| Vietnam | vietnam | VNM | VNM | Viet Nam | Vietnam |
| Malaysia | malaysia-singapore-brunei | MYS | MYS | Malaysia | Malaysia |
| Singapore | malaysia-singapore-brunei | SGP | SGP | Singapore | Singapore |
| Brunei | malaysia-singapore-brunei | BRN | BRN | Brunei Darussalam | Brunei |
| Indonesia | indonesia | IDN | IDN | Indonesia | Indonesia |
| Timor-Leste | indonesia | TLS | TLS | Timor-Leste | East Timor |
| Papua New Guinea | papua-new-guinea | PNG | PNG | Papua New Guinea | Papua New Guinea |
| Philippines | philippines | PHL | PHL | Philippines | Philippines |
| Morocco | morocco | MAR | MAR | Morocco | Morocco |
| Western Sahara | morocco | ESH | — | — | Western Sahara |
| Algeria | algeria | DZA | DZA | Algeria | Algeria |
| Tunisia | tunisia | TUN | TUN | Tunisia | Tunisia |
| Libya | libya | LBY | LBY | Libya | Libya |
| Egypt | egypt | EGY | EGY | Egypt, Arab Rep. | Egypt |
| Mauritania | mauritania | MRT | MRT | Mauritania | Mauritania |
| Mali | mali | MLI | MLI | Mali | Mali |
| Burkina Faso | burkina-faso | BFA | BFA | Burkina Faso | Burkina Faso |
| Niger | niger | NER | NER | Niger | Niger |
| Chad | chad | TCD | TCD | Chad | Chad |
| Senegal | senegal | SEN | SEN | Senegal | Senegal |
| Gambia | senegal | GMB | GMB | Gambia, The | Gambia |
| Cabo Verde | senegal | CPV | CPV | Cabo Verde | Cabo Verde |
| Guinea | guinea | GIN | GIN | Guinea | Guinea |
| Guinea-Bissau | guinea-bissau | GNB | GNB | Guinea-Bissau | Guinea-Bissau |
| Sierra Leone | sierra-leone | SLE | SLE | Sierra Leone | Sierra Leone |
| Liberia | liberia | LBR | LBR | Liberia | Liberia |
| Côte d'Ivoire | cote-divoire | CIV | CIV | Cote d'Ivoire | Ivory Coast |
| Ghana | ghana | GHA | GHA | Ghana | Ghana |
| Togo | togo | TGO | TGO | Togo | Togo |
| Benin | benin | BEN | BEN | Benin | Benin |
| Nigeria | nigeria | NGA | NGA | Nigeria | Nigeria |
| Sudan | sudan | SDN | SDN | Sudan | Sudan |
| South Sudan | south-sudan | SSD | SSD | South Sudan | South Sudan |
| Ethiopia | ethiopia | ETH | ETH | Ethiopia | Ethiopia |
| Eritrea | eritrea-djibouti | ERI | ERI | Eritrea | Eritrea |
| Djibouti | eritrea-djibouti | DJI | DJI | Djibouti | Djibouti |
| Somalia | somalia | SOM | SOM | Somalia, Fed. Rep. | Somalia |
| Cameroon | cameroon | CMR | CMR | Cameroon | Cameroon |
| Central African Republic | central-african-republic | CAF | CAF | Central African Republic | Central African Republic |
| Gabon | gabon | GAB | GAB | Gabon | Gabon |
| São Tomé and Príncipe | gabon | STP | STP | Sao Tome and Principe | São Tomé and Principe |
| Equatorial Guinea | equatorial-guinea | GNQ | GNQ | Equatorial Guinea | Equatorial Guinea |
| Republic of the Congo | congo | COG | COG | Congo, Rep. | Republic of the Congo |
| DR Congo | dr-congo | COD | COD | Congo, Dem. Rep. | Democratic Republic of the Congo |
| Kenya | kenya | KEN | KEN | Kenya | Kenya |
| Uganda | uganda | UGA | UGA | Uganda | Uganda |
| Rwanda | rwanda | RWA | RWA | Rwanda | Rwanda |
| Burundi | burundi | BDI | BDI | Burundi | Burundi |
| Tanzania | tanzania | TZA | TZA | Tanzania | United Republic of Tanzania |
| Madagascar | madagascar | MDG | MDG | Madagascar | Madagascar |
| Seychelles | madagascar | SYC | SYC | Seychelles | Seychelles |
| Comoros | madagascar | COM | COM | Comoros | Comoros |
| Mauritius | madagascar | MUS | MUS | Mauritius | Mauritius |
| Angola | angola | AGO | AGO | Angola | Angola |
| Namibia | namibia | NAM | NAM | Namibia | Namibia |
| Zambia | zambia | ZMB | ZMB | Zambia | Zambia |
| Malawi | malawi | MWI | MWI | Malawi | Malawi |
| Zimbabwe | zimbabwe | ZWE | ZWE | Zimbabwe | Zimbabwe |
| Mozambique | mozambique | MOZ | MOZ | Mozambique | Mozambique |
| South Africa | south-africa | ZAF | ZAF | South Africa | South Africa |
| Lesotho | south-africa | LSO | LSO | Lesotho | Lesotho |
| Eswatini | south-africa | SWZ | SWZ | Eswatini | eSwatini |
| Botswana | botswana | BWA | BWA | Botswana | Botswana |
| Canada | canada | CAN | CAN | Canada | Canada |
| United States | usa | USA | USA | United States | United States of America |
| Mexico | mexico | MEX | MEX | Mexico | Mexico |
| Guatemala | guatemala-belize | GTM | GTM | Guatemala | Guatemala |
| Belize | guatemala-belize | BLZ | BLZ | Belize | Belize |
| Honduras | honduras | HND | HND | Honduras | Honduras |
| El Salvador | el-salvador | SLV | SLV | El Salvador | El Salvador |
| Nicaragua | nicaragua | NIC | NIC | Nicaragua | Nicaragua |
| Costa Rica | costa-rica | CRI | CRI | Costa Rica | Costa Rica |
| Panama | panama | PAN | PAN | Panama | Panama |
| Cuba | caribbean | CUB | CUB | Cuba | Cuba |
| Jamaica | caribbean | JAM | JAM | Jamaica | Jamaica |
| Haiti | caribbean | HTI | HTI | Haiti | Haiti |
| Dominican Republic | caribbean | DOM | DOM | Dominican Republic | Dominican Republic |
| Bahamas | caribbean | BHS | BHS | Bahamas, The | The Bahamas |
| Colombia | colombia | COL | COL | Colombia | Colombia |
| Venezuela | venezuela | VEN | VEN | Venezuela, RB | Venezuela |
| Guyana | guyana | GUY | GUY | Guyana | Guyana |
| Suriname | suriname | SUR | SUR | Suriname | Suriname |
| Ecuador | ecuador | ECU | ECU | Ecuador | Ecuador |
| Peru | peru | PER | PER | Peru | Peru |
| Bolivia | bolivia | BOL | BOL | Bolivia | Bolivia |
| Chile | chile | CHL | CHL | Chile | Chile |
| Brazil | brazil | BRA | BRA | Brazil | Brazil |
| Argentina | argentina | ARG | ARG | Argentina | Argentina |
| Uruguay | uruguay | URY | URY | Uruguay | Uruguay |
| Paraguay | paraguay | PRY | PRY | Paraguay | Paraguay |
| Australia | australia | AUS | AUS | Australia | Australia |
| New Zealand | new-zealand | NZL | NZL | New Zealand | New Zealand |
