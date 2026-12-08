# Implementation Plan — short_url

## Current State (from file inspection)

| File | Current State |
|------|---------------|
| `package.json` | Only lists `ejs`, `express`, `mongoose`. Missing: `nanoid`, `bcrypt`, `jsonwebtoken`, `cookie-parser`. |
| `controllers/url.js` | `require('nanoid')` will crash (package absent). No `createdBy` on `URL.create`. No null-check in `handleGetAnalytics`. |
| `controllers/user.js` | Saves plaintext password. No `handleUserLogin`. Duplicate-email sends plain `res.send` string instead of redirect. |
| `models/url.js` | No `createdBy` field. |
| `models/user.js` | Correct; no changes needed. |
| `routes/url.js` | Only `POST /` and `GET /analytics/:shortId`. No auth guard. |
| `routes/user.js` | Only `POST /signup`. No login or logout routes. |
| `routes/staticRouter.js` | Fetches all URLs, passes no `user` to views. No `/login` route. |
| `index.js` | No `cookie-parser`. No auth middleware. No `GET /login` route. |
| `views/home.ejs` | No nav bar, no user-awareness. |
| `views/signup.ejs` | No error display for `?error` query param. |
| `views/login.ejs` | Does not exist. |
| `middlewares/auth.js` | Does not exist. |
| `url.js` (root) | Exact duplicate of `models/url.js`. Never imported. Dead code. |
| `views/script.js` | Dead code — never loaded by any view, references IDs that don't exist in `home.ejs`. |

---

## Implementation Plan

- [ ] 1. Install the four missing npm packages.
      Run `npm install nanoid@3 bcrypt jsonwebtoken cookie-parser` in the project root. `nanoid@3` is required because the project uses CommonJS (`require()`); nanoid v4+ is ESM-only. This command both installs the packages and adds them to `package.json` automatically.
      Files: `package.json` (updated by npm), `package-lock.json` (updated by npm)
      Verify: `node -e "require('nanoid'); require('bcrypt'); require('jsonwebtoken'); require('cookie-parser'); console.log('OK')"` — prints `OK` with no errors.

- [ ] 2. Add `createdBy` field to the URL model.
      Current state: `models/url.js` has only `shortId`, `redirectURL`, `visitHistory`, and timestamps. Add `createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'users' }` (no `required: true` so existing URLs without an owner remain valid).
      Files: `models/url.js`
      Verify: `node -e "const URL = require('./models/url'); console.log(Object.keys(URL.schema.paths))"` — output includes `createdBy`.

- [ ] 3. Fix `controllers/url.js`: correct nanoid import, add `createdBy`, add null-guard in analytics.
      Current state: import is `const { nanoid } = require("nanoid")` — this syntax is correct for nanoid@3 CommonJS. Confirm it stays as-is.
      Three changes:
      a) The import line stays `const { nanoid } = require("nanoid")` — no edit needed.
      b) In `handleGenerateNewShortURL`, add `createdBy: req.user?._id` to the `URL.create({...})` call so authenticated users own their links (uses optional chaining; falsy when unauthenticated, which is fine since the field is not required).
      c) In `handleGetAnalytics`, after `findOne`, add: `if (!result) return res.status(404).json({ error: "Short URL not found" });` before accessing `result.visitHistory`.
      Files: `controllers/url.js`
      Verify: `node -e "const c = require('./controllers/url'); console.log(typeof c.handleGenerateNewShortURL, typeof c.handleGetAnalytics)"` — prints `function function`.

- [ ] 4. Fix `controllers/user.js`: hash password, add `handleUserLogin`, fix duplicate-email response.
      Current state: `handleUserSignup` saves plaintext password and calls `res.send("User already exists...")` on duplicate. No login handler exists.
      Three changes:
      a) `require('bcrypt')` and `require('jsonwebtoken')` at top.
      b) In `handleUserSignup`: hash the password with `bcrypt.hash(password, 10)` before `User.create`. On duplicate email, redirect to `/signup?error=User+already+exists` instead of `res.send`.
      c) Add `async function handleUserLogin(req, res)`: find user by email, return redirect to `/login?error=Invalid+credentials` if not found; `bcrypt.compare` the password, redirect to `/login?error=Invalid+credentials` on mismatch; on success, sign a JWT `{ _id, name, email }` with secret `'secret@123'` and `expiresIn: '1d'`, set it as an httpOnly cookie named `'token'`, then redirect to `/`.
      d) Export `handleUserLogin` alongside `handleUserSignup`.
      Files: `controllers/user.js`
      Verify: `node -e "const c = require('./controllers/user'); console.log(typeof c.handleUserSignup, typeof c.handleUserLogin)"` — prints `function function`.

- [ ] 5. Create `middlewares/auth.js` (new file; `middlewares/` directory does not yet exist).
      Two exports:
      a) `checkForAuthenticationCookie(cookieName)` — factory that returns Express middleware. The middleware reads `req.cookies[cookieName]`, if present tries `jwt.verify(token, 'secret@123')` and assigns the decoded payload to `req.user`, swallows any error, then always calls `next()`.
      b) `restrictToLoggedInUserOnly` — middleware that calls `next()` if `req.user` is set, otherwise redirects to `'/login'`.
      Files: `middlewares/auth.js` (create new)
      Verify: `node -e "const a = require('./middlewares/auth'); console.log(typeof a.checkForAuthenticationCookie, typeof a.restrictToLoggedInUserOnly)"` — prints `function function`.

- [ ] 6. Update `index.js`: add `cookie-parser`, auth middleware, and `GET /login` route.
      Current state: no cookie-parser, no auth middleware, no `/login` route.
      Three changes:
      a) `require('cookie-parser')` and `require('./middlewares/auth')` at top (destructure `checkForAuthenticationCookie`).
      b) Add `app.use(cookieParser())` before the route registrations.
      c) Add `app.use(checkForAuthenticationCookie('token'))` immediately after `cookieParser` — must come before routes so `req.user` is populated for all handlers.
      d) Add `app.get('/login', (req, res) => res.render('login'))` before the existing route registrations.
      Files: `index.js`
      Verify: `node -e "const app = require('./index.js')" 2>&1 | head -5` — confirm no `Cannot find module` or syntax errors (the server will start and attempt MongoDB connection; that's fine, just check there's no crash on import).

- [ ] 7. Update `routes/user.js`: add `POST /user/login` and `GET /user/logout`.
      Current state: only `POST /signup`.
      Two changes:
      a) Import `handleUserLogin` from `../controllers/user`.
      b) Add `router.post('/login', handleUserLogin)`.
      c) Add `router.get('/logout', (req, res) => { res.clearCookie('token'); return res.redirect('/'); })`.
      Files: `routes/user.js`
      Verify: `node -e "const r = require('./routes/user'); console.log(r.stack.map(l => l.route?.path))"` — output includes `/signup`, `/login`, `/logout`.

- [ ] 8. Update `routes/url.js`: protect `POST /url` with `restrictToLoggedInUserOnly`.
      Current state: `POST /` has no auth guard.
      Changes: `require('../middlewares/auth')`, destructure `restrictToLoggedInUserOnly`, apply it as middleware to `router.post('/', restrictToLoggedInUserOnly, handleGenerateNewShortURL)`.
      Files: `routes/url.js`
      Verify: `node -e "const r = require('./routes/url'); const layer = r.stack.find(l => l.route?.path === '/'); console.log(layer.route.stack.length)"` — prints `2` (two handlers: the guard + the controller).

- [ ] 9. Update `routes/staticRouter.js`: pass `user: req.user` to all render calls; scope home-page URL query by user.
      Current state: home route fetches all URLs with `URL.find({})` and passes no `user`. Signup renders with no locals.
      Two changes:
      a) Home `GET /`: if `req.user` is set, query `URL.find({ createdBy: req.user._id })`; else `URL.find({})`. Pass `urls` and `user: req.user` (or `user: null`) to `res.render('home', {...})`.
      b) Signup `GET /signup`: pass `user: req.user` to `res.render('signup', { user: req.user })`.
      Files: `routes/staticRouter.js`
      Verify: `node -e "const r = require('./routes/staticRouter'); console.log(r.stack.length)"` — prints `2` (two routes still registered).

- [ ] 10. Create `views/login.ejs` (new file).
       A styled login page consistent with the existing `signup.ejs` aesthetic (centered card, same CSS variables and button style).
       Content:
       - `<title>Login</title>`
       - Heading "Login"
       - `<form action="/user/login" method="POST">` with `email` and `password` inputs.
       - Submit button "Login".
       - Error paragraph: `<% if (locals.error) { %><p style="color:red;"><%= error %></p><% } %>` — renders only when `?error` is present (note: staticRouter does not pass `error` explicitly; the EJS `locals.error` check handles the case where it is undefined; however the GET `/login` route in index.js should pass `error: req.query.error` — see note below).
       - Link to `/signup`.
       - Link to `/` (← Back to Home).

       **Note:** The `GET /login` route added in step 6 is `res.render('login')` with no locals. Update it to `res.render('login', { error: req.query.error || null })` so the template can display query-param errors.
       Files: `views/login.ejs`, `index.js` (small update to the GET /login render call added in step 6)
       Verify: `node -e "const ejs = require('ejs'); const fs = require('fs'); ejs.render(fs.readFileSync('./views/login.ejs','utf8'), { error: 'test' })"` — renders without error.

- [ ] 11. Update `views/signup.ejs`: display error from `?error` query param.
       Current state: no error display. The signup template receives no `error` local (staticRouter currently passes none). After step 9, `GET /signup` passes `user: req.user`. We also need it to pass `error: req.query.error || null`.
       Two changes:
       a) Update `GET /signup` in `routes/staticRouter.js` to also pass `error: req.query.error || null`.
       b) In `signup.ejs`, add inside `.container` above the form: `<% if (locals.error) { %><p style="color:red;text-align:center;margin-bottom:15px;"><%= error %></p><% } %>`.
       Files: `views/signup.ejs`, `routes/staticRouter.js`
       Verify: `node -e "const ejs = require('ejs'); const fs = require('fs'); ejs.render(fs.readFileSync('./views/signup.ejs','utf8'), { error: 'User already exists' })"` — renders without error.

- [ ] 12. Update `views/home.ejs`: add nav bar with user-aware login/logout links.
       Current state: plain `<h1>Short URL</h1>` with no authentication UI.
       Changes: immediately below `<div class="container">`, add a nav bar:
       - If `locals.user` is truthy: show "Hello, <%= user.name %>" and a `<a href="/user/logout">Logout</a>` link.
       - Else: show `<a href="/login">Login</a>` and `<a href="/signup">Sign Up</a>` links.
       Add minimal nav styling (flex, space-between, margin-bottom) in the existing `<style>` block.
       Files: `views/home.ejs`
       Verify: `node -e "const ejs = require('ejs'); const fs = require('fs'); ejs.render(fs.readFileSync('./views/home.ejs','utf8'), { urls: [], user: { name: 'Test' } })"` — renders without error.

- [ ] 13. Delete root-level `url.js` and `views/script.js` (dead code cleanup).
       Current state: `url.js` at the project root is an exact duplicate of `models/url.js` and is never imported anywhere. `views/script.js` is dead client-side JS that references element IDs that don't exist in any view and is never loaded by any `<script>` tag.
       Files: delete `url.js`, delete `views/script.js`
       Verify: `node index.js` starts the server without errors (ctrl+C to stop). Confirm neither deleted file is referenced in any remaining source file: `grep -r "require.*['\"]\.\/url['\"]" .` returns no results outside `node_modules`; `grep -r "script\.js" ./views` returns no results.

---

## Dependency Order Summary

Steps must be applied in the numbered order above because:

- Step 1 (install packages) must come first — steps 3, 4, 5 all require the installed modules to exist before their `require()` calls can be validated.
- Step 2 (model) must precede step 3 (controller) — the controller's `URL.create` call sets `createdBy`, which the model must already define.
- Steps 3 and 4 (controllers) must precede steps 7 and 8 (routes) — routes import from controllers.
- Step 5 (middleware) must precede steps 6, 7, 8 — all three reference `checkForAuthenticationCookie` or `restrictToLoggedInUserOnly`.
- Step 6 (index.js) can be done in parallel with steps 7–9 conceptually, but should follow step 5 since it imports the new middleware.
- Step 10 (login view) depends on step 6 (the GET /login route) existing.
- Step 11 adds `error` local to `GET /signup` — this is a small addition on top of the `user` local added in step 9, so step 11 should follow step 9.
- Step 13 (deletes) is last — safe to delete only once everything else is wired up and the app starts cleanly.
