# Eight improvements to the short_url Node.js app

This commit adds flash messages, a 404 page, login rate limiting, URL validation, URL deletion with ownership enforcement, custom aliases, QR code generation, and node_modules removal from git tracking. All eight features are present and structurally connected. The implementation is CommonJS throughout, JWT auth is kept in environment variables, and the ownership check on delete is correctly scoped to the authenticated user. Watch for: **the `.gitignore` file is encoded as UTF-16 LE, which git cannot parse — `.env` and `node_modules/` are both untracked by git's ignore rules right now, meaning `.env` is one `git add .` away from being committed with secrets**.

**Verdict**: NEEDS_CHANGES

---

## High-level view

The `.gitignore` encoding is a blocking issue. Git treats the file as binary (confirmed by `git check-ignore -v .env` returning exit 1) because it was written as UTF-16 LE with a BOM. The patterns `.env` and `node_modules/` are present in the file content but git never reads them. The `.env` file is currently sitting as an untracked file — not committed yet, but also not protected. Any future `git add .` or `git add -A` will commit it with the JWT secret and MongoDB URI exposed.

The QR endpoint has no authentication guard. Any unauthenticated visitor who knows or guesses a short ID can retrieve its QR code. This is low-severity for a URL shortener (the short URL itself is already public), but it's inconsistent with the access model where listing and deleting require login.

`handleGenerateNewShortURL` calls `new URL(body.url)` to validate the input. In the same file, `URL` is the name of the imported Mongoose model (`const URL = require("../models/url")`), which shadows the global WHATWG `URL` class. The call constructs a Mongoose document instead of parsing the URL string; `parsed.protocol` is always `undefined`; the protocol check always fails; **every URL submission is rejected with a validation error**. The URL form is completely broken.

---

<details>
<summary>Issues (5)</summary>

1. **`.gitignore` UTF-16 LE encoding** — Git cannot read the file; `.env` and `node_modules/` are not ignored. Rewrite `.gitignore` as UTF-8: `".env`\n`node_modules/" | Out-File -Encoding utf8 .gitignore` or `echo ".env" > .gitignore && echo "node_modules/" >> .gitignore` from a standard shell. Verify with `git check-ignore -v .env`.

2. **URL validation broken — `URL` name collision** — `controllers/url.js` imports the Mongoose model as `const URL = require('../models/url')`, then calls `new URL(body.url)` to validate. This calls the Mongoose model constructor, not `URL` from the web platform API. All valid URLs fail validation. Rename the model import: `const URLModel = require('../models/url')` (and update all usages in the file), or use `new globalThis.URL(body.url)` for the validation call.

3. **QR endpoint unauthenticated** — `GET /url/qr/:shortId` has no auth middleware. Add `restrictToLoggedInUserOnly` to the route if the access model requires login to see QR codes, or document the deliberate choice to leave it public.

4. **`/:shortId` redirect route and QR route share the same URL namespace** — The redirect handler in `index.js` at `app.get("/:shortId", ...)` will match `GET /url/qr/abc` before the router mounts it, because `/url` routes are mounted under `/url` but the top-level `/:shortId` pattern could intercept bare short IDs that look like `qr`. Currently safe because the URL router is mounted as `app.use("/url", urlRoute)` (prefix prevents collision), but the `shortId` regex allows `qr` as a valid short ID — if someone creates an alias named `qr`, `GET /qr/anything` would not match the right path. Consider reserving a list of short IDs (e.g. `url`, `user`, `login`, `signup`, `qr`) from being valid aliases.

5. **Session secret placeholder in `.env.example`** — `SESSION_SECRET=supersecretkey123` is a weak, guessable placeholder. Replace with a note like `SESSION_SECRET=<generate with: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))">` so developers don't copy the placeholder verbatim into production.

</details>

---

<details>
<summary>Details</summary>

### URL validation — `URL` name collision breaks all shortening

`controllers/url.js` does two things with the identifier `URL`:

```js
const URL = require("../models/url");   // line 2 — Mongoose model
// ...
const parsed = new URL(body.url);       // validation — calls Mongoose ctor
```

The WHATWG `URL` class from Node's globals is shadowed by the Mongoose model import. `new URL(body.url)` with a Mongoose model constructor will not throw a `TypeError` on a bad URL string — it creates a new (empty/partial) Mongoose document object. `parsed.protocol` will be `undefined`. The check `['http:', 'https:'].includes(undefined)` is `false`, so **every URL submission** hits the error branch and redirects with "Please enter a valid URL starting with http:// or https://". The form is broken for all users.

Fix: rename the model import to `const URLModel = require('../models/url')` and replace all four occurrences of `URL.` in the file with `URLModel.`, leaving the global `URL` constructor available for validation.

### `.gitignore` encoding — secrets not protected

`git check-ignore -v .env` exits with code 1; `git check-ignore -v node_modules` likewise. The file is 44 bytes starting with `FF FE` (UTF-16 LE BOM). Git only reads `.gitignore` as UTF-8 or ASCII. The file must be rewritten in UTF-8. Until then, `node_modules/` will re-enter git tracking on the next add, and `.env` can be committed accidentally.

### Reserved alias namespace gap

The custom alias regex `^[a-zA-Z0-9-]{3,20}$` correctly enforces length and character class. It does not, however, block aliases that collide with application routes: `url`, `user`, `login`, `signup`. Because those are mounted as Express route prefixes, a short ID of `url` would never be reachable via the redirect handler — `app.use("/url", urlRoute)` intercepts first. A user creating alias `url` would get a successful creation response but a broken link. A blocklist of reserved words fixes this.

### Reserved alias namespace gap

The custom alias regex `^[a-zA-Z0-9-]{3,20}$` correctly enforces length and character class. It does not block aliases that collide with application route prefixes: `url`, `user`, `login`, `signup`. Because those prefixes are mounted in Express before the `/:shortId` redirect handler, a short ID of `url` would never be reachable — `app.use("/url", urlRoute)` intercepts first. A user creating alias `url` would get a success response and a broken link. A small blocklist of reserved words in the alias validation fixes this.

</details>

---

<details>
<summary>File map</summary>

| File | What changed |
|---|---|
| `index.js` | Added session, flash, and `res.locals` middleware; added 404 catch-all |
| `controllers/url.js` | Added URL validation, custom alias, delete, and QR handlers |
| `controllers/user.js` | Added bcrypt, JWT, and flash messages to signup/login |
| `routes/url.js` | Added delete and QR routes |
| `routes/user.js` | Added rate limiter to login route |
| `middlewares/rateLimiter.js` | New file — express-rate-limit config for login |
| `middlewares/auth.js` | Added `restrictToLoggedInUserOnly` guard |
| `views/home.ejs` | Added flash banners, custom alias input, delete button, QR modal and JS |
| `views/login.ejs` | Added flash banners |
| `views/signup.ejs` | Added flash banners |
| `views/404.ejs` | New file — 404 error page |
| `.env.example` | Added `SESSION_SECRET` |
| `.gitignore` | Added `.env` and `node_modules/` patterns (but file is UTF-16 LE — not read by git) |

</details>
