# INS TEMPO County Tourism Data

## Tables
- TUR104F: Arrivals by accommodation type and tourist type (total/domestic/foreign), county × month
- TUR104H: Arrivals by establishment type, county × month
- TUR105G: Overnight stays by tourist type (total/domestic/foreign), county × month
- TUR105H: Overnight stays by establishment type, county × month
- TUR103E: Accommodation capacity in function (beds-days), county × month

## Scope
- Monthly data, 2022-2025, 42 counties (41 counties + Bucharest)
- Source: INS TEMPO (statistici.insse.ro:8077)
- Monthly coverage limited to establishments with 10+ bed-places
- Confidential/missing values preserved as null (never zero)

## Limitations
- INS monthly data covers establishments with 10+ bed-places; Eurostat may include smaller establishments
- Scope difference means INS and Eurostat should not be expected to match exactly
- Processing: 18,144 county rows across 5 tables, validation ok
