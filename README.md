# دفتر الورشة — Dr Phone

Ledger for a phone-repair workshop: log each job with what the part cost and what the customer paid,
see the profit live, and keep daily / weekly / monthly totals. Everything stays on the device.

## Run it
Open `index.html` (or the GitHub Pages URL). No build step, no accounts, no network calls.
On iPhone: Safari → Share → Add to Home Screen. On Android: Chrome → Install app / Add to Home screen.

## Files
- `index.html` — the whole screen
- `styles.css` — dark theme, RTL, mobile first
- `app.js` — data, totals, chart, search, edit/delete
- `sw.js` — caches the shell so it opens with no internet after the first load
- `manifest.webmanifest`, `assets/` — home-screen icon and app metadata

## Data
Saved in `localStorage` under the key `drphone_ledger_v1`, on the device only. Nothing is uploaded.
Clearing the browser data / deleting the app removes the ledger, so it is worth exporting a backup
of that key if the phone is ever reset.

## Notes
- Currency: Egyptian pounds, numbers in Latin digits with the Arabic `ج.م.` label (e.g. `1,250 ج.م.`).
- "This week" starts on Saturday (the Egyptian work week).
- Chart: profit for the last 14 days; days with a loss drop below the baseline in red.
- All asset paths are relative, so it works from any GitHub Pages subpath (e.g. `/drphone-ledger/`).
