---
name: run-app
description: Start this app locally with its demo backend and look at it in a browser - web, mobile layout, offline mode or production build. Use when asked to run, start, open, try or screenshot the app, or to see a change working.
---

# Run the app

Start both as background tasks from the folder that contains `package.json`:

```sh
npm run mock-api     # demo API on http://localhost:8090
npm run start:demo   # web app on http://localhost:4201, reloads on change
```

Sign in with `admin`, `manager` or `cashier`, password `demo-password`. Managers cannot open users or settings;
cashiers only sell and view products and stock. Reloading a page asks for the password again: this is expected (see
`docs/api-contract.md`). The demo data is in memory, and restarting the API resets it.

Keep the demo on 4201 and the real API on 4200. Browsers keep one local database per address, so on a shared port demo
sales waiting to be sent could reach the real shop.

| To see                     | Do                                                                                                                                            |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Mobile layout              | `npm run start:mobile -- --proxy-config apps/web/proxy.demo.conf.json`, port 4300. It is the Ionic layout in a browser, not a device test.    |
| Offline mode, installation | The service worker needs a production build: `npm run build:web`, then `node tools/mock-api/server.mjs --port 4401 --static dist/web/browser` |
| French or English          | It follows the browser: use `locale: 'fr-FR'` or `'en-US'` in a Playwright context, or the language buttons on the sign-in page.              |
| The real backend           | `npm start` uses Spring Boot on port 9090 (`apps/web/proxy.conf.json`), app on port 4200. Do not test writes on it.                           |

If port 8090 or 4201 is already in use, find out what is using it before doing anything. It may be the user's backend.

## Drive it from a script

Playwright is installed and uses Edge. `e2e/support.ts` has the helpers `openAs`, `sell` and `choose`. For a
screenshot, write a temporary script outside the repository's tracked files and use
`chromium.launch({ channel: 'msedge' })`. Look at both a desktop and a phone size (for example 412 × 900): tables become
cards and the menu changes.

## Stop it

Stop only what you started. On Windows, ending `npm` or `npx` can leave the `node` process running: check that the port
is free, and confirm from its command line that a remaining process is this project's `ng serve` before ending it.
