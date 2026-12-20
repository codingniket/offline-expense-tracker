# Splitly

Split shared purchases among groups from one browser. One organizer records purchases and repayments on behalf of everyone. Splitly stores records in the browser’s built-in IndexedDB. No account or database server is required.

## Run locally

Use Node.js 22.18 or newer and npm.

```sh
npm ci
npm run dev
```

Open [the local app](http://127.0.0.1:3000). The first visit includes three editable example groups and five expenses in Goa Trip. To start fresh, create a new group or use the three dots on a group to clear its transactions or delete it.

## Using the tracker

1. Choose **New group**, choose a currency, and enter names separated by commas. The organizer appears as **You**.
2. Choose **Add expense**. Enter a description, amount and payer. **Split with** starts with everyone selected. Choose at least one person to share the cost equally. The payer can be outside that selection. Tap an expense to edit its split.
3. Review **Balances** or choose **Simplify** to see the transfers. After paying outside the app, choose **Mark as done**. Use **Undo** to reverse a mistaken entry. Editing an expense preserves completed payments.
4. Groups, expenses, selected participants, payments and the profile survive refreshes and closing the app. Each device, browser profile and origin (scheme, host and port) has its own records. If another tab makes changes, reload before editing.

## Data & backup

Open **Data & backup** from the top bar or your profile. Exports are unencrypted. Store them privately outside the browser.

- **Export backup** downloads all groups, ledgers, the active group and display name in a versioned JSON file. Keep a recent copy before clearing site data, changing devices or moving to a new domain.
- **Import backup** validates a Splitly JSON file locally and shows the record counts. Confirming replaces all existing records in this browser in one transaction. Cancel to keep the current records. Restoring a file does not enable sync.
- **Export CSV** downloads one row per expense or completed payment. Filter by type and currency before summing. CSV is for spreadsheets. Use JSON to restore the app.
- **Reset data** requires typing `RESET`. It leaves an empty tracker, including after refresh. Other sites and downloaded files are untouched.
- **Request persistent storage** is available in supported browsers. The browser decides whether to grant it. Clearing site data, using private browsing or browser cleanup can cause data loss.

## Offline use

Run `npm run build` and `npm start` or deploy the project with `npm run build` on HTTPS. Open it online once and wait for **Ready offline**. You can then reopen the same address offline while its cached files remain available. On iPhone, open the installed Home Screen app online first. It may have separate storage from a Safari tab. Use a backup to transfer records.

The production build generates `public/sw.js` with a list of static app files. Records stay in IndexedDB. The worker updates when an online visit detects a new build and old tabs close. The development server skips offline caching. Use different ports for production and development during testing.

## Design

- `lib/ledger.ts` uses integer minor units. Amounts for the same participants are summed before rounding. Any remainder goes to members in group order, one minor unit each. Payments adjust balances separately from purchases.
- With up to 16 nonzero balances, the solver finds a partition with the maximum number of independent zero-sum sets, minimizing the number of transfers. For larger groups it matches opposite amounts first and then pairs the largest balances. This keeps processing responsive but can require extra transfers.
- `lib/store.ts` saves one versioned snapshot per browser through Dexie. A revision check rejects stale writes. Existing groups and profile settings migrate from `splitly.groups.v1` after a successful commit. Transactions cleared by the earlier version cannot be recovered.
- `lib/backup.ts` checks backup versions, group membership, IDs, dates, currencies and amounts. The CSV writer quotes fields and guards against spreadsheet formula interpretation.
- `app/page.tsx` manages the dashboard and actions. `app/components.tsx` contains the forms and shared controls. Both the font and illustrations are served locally.

## Verify

```sh
npm test
npm run typecheck
npm run test:e2e
npm run build
```

Browser tests use Microsoft Edge on Windows. On other platforms install the Playwright browser with `npx playwright install chromium`. To select a different installed browser, set `BROWSER_CHANNEL`. Tests run on desktop and phone viewports using isolated browser contexts.

To include offline tests, run `npm run build`, set `SPLITLY_PRODUCTION=1` in your shell environment and run `npm run test:e2e`. Playwright starts the production server on port 3189.
