# Purchase assistant — 30 December 2026

## Source map

- Asset search and selection: lib/portfolio/scripts/trades-profile.ts. Exact code/name or unique search (at least three characters) selects a catalogue result. A changed search clears stale selection. Existing holdings cannot be added again. Custom ticker inputs appear only when no catalogue result exists; the selected row replaces the duplicate preview.
- Form markup: lib/portfolio/views/purchase-calculator.ts, composed by developer-footer.ts.
- Browser enhancement: public/purchase-assistant.js and .css, loaded by head-links.ts in the shared authenticated/demo shell.
- Pure arithmetic and locale parsing: public/purchase-math.mjs.
- Public reference fee profiles: public/purchase-fees.json, each with dated official source and bilingual caveats. Recheck official terms before updating rates; do not add speculative defaults.

## Behavior and boundaries

Quantity and lots are linked (one Indonesian stock lot = 100 shares). The calculator supports quantity, asset amount before fees, and budget including fees. Budget estimates round stock quantities down to whole lots by default, with an explicit option for individual shares. Unspent money is shown separately and never stored as purchase capital. Crypto supports fractional units and fees deducted from the received asset. Mixed ID/EN number separators follow the selected language.

Prices use the existing application's quote cache/provider and retain source/time/delay labels. A reference is not an execution price. Users can enter the price on their receipt. Historical dates clear an untouched automatic price. Gold requires the actual retail purchase price because spot/buyback references are not store purchase prices.

Only published reference profiles are prefilled. Stockbit, Ajaib (including tiers/order types), Mandiri/MOST reference and IDR-pair Indodax plans have official links in the form. The Mandiri/MOST reference is not a verified personalized Growin tariff: promotions/account service levels can differ. Unknown providers require an explicit combined fee or the original manual receipt mode. Combined percentages must not have their included taxes added again. The calculator does not obtain account tariffs, tax invoices, broker statements, or execution prices through account integration.

The daily minimum input means the remaining unpaid minimum for that account/day. It defaults to the published plan minimum. Users must adjust it (including zero if already met) using their statement; existing ledger entries do not contain sufficient fee breakdown to infer it automatically. Daily stamp duties, monthly charges and non-percentage extras are not universally guessed; enter applicable extra charges manually.

Profiles checked 2026-12-30. Indodax IDR reference plans apply only from the published effective date 2026-11-25; older entries use manual fees. Fee tables are estimates, not invoices. Existing financial records are not recalculated. Manual mode preserves exact receipt quantity/total and also remains available if enhancement resources fail to load.

## Compatibility and validation

No backend, authentication, D1 bindings, Firebase, account sessions, financial schema or backup format changed. The existing purchase submit handler remains the sole ledger writer. All account types receive the same form enhancement; browser transaction tests used demo data only.

- 31 offline regressions, including actual picker rendering and purchase math: lot rounding, locale parsing, daily minima, fee tiers, crypto net units and budget boundaries.
- Browser checks in Indonesian and English: search BBRI/BTC, both calculation directions, provider changes, manual fallback, save through existing handler, resulting payload accepted by existing server financial validator.
- Viewports 320, 390, 768 and 1280 pixels: no horizontal overflow; modal scrolls on small screens.
- verify:project checks public scripts/assets/config. Application TypeScript is checked separately from unrelated ignored studio-ui experiments. Build must pass before release.

## Compact entry follow-up

The shared form now shows platform, entry method, price and one quantity/lot/budget field. Stocks start in lots mode; shares and lots never appear as two editable quantity fields together. Automatic totals appear in the summary rather than a duplicate editable total. Manual receipt mode exposes the original quantity and total fields. Date defaults to today; date/notes and detailed fee overrides stay in closed disclosure sections. Unknown tariffs still block automatic saving until explicitly supplied; no zero-fee assumption was added. Extra platform remains available in the existing platform dropdown. Original inputs/handlers and all financial arithmetic are retained.
