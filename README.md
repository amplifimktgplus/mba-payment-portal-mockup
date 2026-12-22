# MBA Collections payment portal: interactive mockup

A clickable one-page mockup of the MBA Collections payment portal. A switch at the top moves between two views:

- **Borrower view:** what a borrower sees after opening a payment link. They confirm who they are with a one-time code, review what's due, and pay.
- **MBA view:** the back office. Every menu is clickable: Dashboard, Creditors, Portfolios, Accounts, Arrangements, Payment requests, Transactions, Reconciliation, Reports, Remittances and Settings. A role switcher shows what an agent, supervisor, finance user or admin can each do.

**Live preview:** https://amplifimktgplus.github.io/mba-payment-portal-mockup/

> **Demo only.** All names, accounts and amounts are made up, and no real payments are taken. Everything runs in your browser: the page doesn't contact any server or payment service. The payment step simulates a PayMongo test-mode checkout. PayMongo is the planned payment gateway; this mockup isn't connected to it.

## Run it locally

The build produces one self-contained HTML file that works offline.

```bash
npm install
npm run build      # writes dist/index.html
open dist/index.html
```

Demo changes are saved in your browser. To start over, use **Demo tools → Reset demo**.

**Two looks.** The demo opens in **Midnight**: deep navy, frosted glass and slow aurora light. **Classic**, the earlier MBA-site look, is one click away under **Demo tools → Look**. Your browser remembers the choice, and adding `?look=classic` or `?look=midnight` to the address overrides it for one visit.

## Portal only (V3)

The borrower's side on its own: a landing page, the code check, the loans and the payment, with no back office. Nothing is saved in the browser, and **Demo tools → Show data flow** shows what would pass between the portal, MBA's CRM and PayMongo.

**Live preview:** https://amplifimktgplus.github.io/mba-payment-portal-mockup/v3/

```bash
npm run build:v3   # writes dist/v3/index.html
npm run e2e:v3     # browser walkthroughs of it
```

Two redesign concepts use the same payment flow with a different landing page: **A · Spotlight** (`npm run build:v3-a`, `src/portal/conceptA.js`) and **B · Live Wave** (`npm run build:v3-b`, `src/portal/conceptB.js`). Check one with `node verify/e2e.mjs --file dist/v3-a/index.html`.

## Portal only, new design (V4)

The same payment flow as V3 with a new landing page: a 3D phone made in code (`src/portal/phone3d.js`, three.js), steps that follow the scroll or a click, and QR codes that open the demo on a real phone.

V4 also has a small staff side (`src/portal/staff/`), reached from **MBA staff** in the DEMO bar or in Demo tools:

- **Create QR**: an agent enters a CRM reference, checks the details the CRM returns, then creates and sends the QR.
- **Transactions**: every QR and payment, with its status.

The portal's own record holds payment facts only (`FIELDS` in `ledger.js`): no name, contact details or creditor. A test fails if a record carries anything else. Borrower details show on the staff screens as if read live from the CRM, and are dropped when the agent leaves the page.

**Live preview:** https://amplifimktgplus.github.io/mba-payment-portal-mockup/v4/

```bash
npm run build:v4   # writes dist/v4/index.html
npm run e2e:v4     # browser walkthroughs of it
```

## Design options (concepts)

`dist/options.html` is a separate page that compares today's design with two new directions: **A · Midnight**, which is dark and immersive, and **B · Daylight**, which is light and bold. Each direction shows live concept screens: the Borrower view on a phone and a desktop, and the MBA back office on a desktop and a phone. The screens use the demo's own figures. The demo itself doesn't change.

```bash
npm run build:options   # writes dist/options.html
npm run check:options   # renders every screen headless and checks it
```

## Checks

```bash
npm test           # unit tests
npm run e2e        # browser walkthroughs of dist/index.html (needs Google Chrome; set CHROME_PATH if it isn't in /Applications)
```

## Built with

Plain JavaScript modules bundled into one file by esbuild, qrcode-generator for the payment QR code, and puppeteer-core for the browser walkthroughs. The Montserrat font is included under the SIL Open Font License; see `src/assets/fonts/OFL.txt`. The payment-method logos are trademarks of their owners and appear only to show which methods are accepted. Their sources and licences are listed in `src/assets/pay/CREDITS.md`.
