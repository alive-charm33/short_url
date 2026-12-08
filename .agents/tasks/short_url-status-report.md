# Short URL Project — Status Report

## Summary

The core URL-shortening functionality (shorten → redirect → track clicks) is implemented and structurally sound. User signup exists but is incomplete: passwords are stored in plaintext, there is no login route or session/JWT mechanism, no route protection, and the `nanoid` package used by the URL controller is not listed in `package.json` (though it may be an unlisted transitive install). The `views/script.js` file is dead code — it is never loaded by any view.

---

## 1. What Is Done and Working

### Database connection — `connect.js`
Thin wrapper around `mongoose.connect`. Called in `index.js` with `mongodb://localhost:27017/short_url`. Works correctly.

### URL model — `models/url.js`
Defines `shortId` (unique string), `redirectURL` (string), `visitHistory` (array of `{timestamp: Number}`), and Mongoose timestamps. Clean and correct.

**Note:** `url.js` exists at the project root as well. It is an exact duplicate of `models/url.js`. It appears to be a leftover from an earlier iteration and is never imported anywhere — it is dead code.

### URL controller — `controllers/url.js`
- `handleGenerateNewShortURL`: reads `req.body.url`, calls `nanoid(8)` for a short ID, inserts a URL document, then redirects to `/`. Functionally correct if `nanoid` is available.
- `handleGetAnalytics`: looks up a URL by `shortId` and returns JSON with `totalClicks` and `analytics`. Works but has no null-check — if `shortId` is not found, `result` will be `null` and `result.visitHistory.length` will throw a 500.

### URL routes — `routes/url.js`
- `POST /url` → `handleGenerateNewShortURL`
- `GET /url/analytics/:shortId` → `handleGetAnalytics`

Both are wired correctly.

### Redirect route — `index.js` (lines 32–51)
`GET /:shortId` does a `findOneAndUpdate` to append a visit timestamp and then redirects to the original URL. Handles missing short IDs with a 404. This is correct and functional.

### Static routes — `routes/staticRouter.js`
- `GET /` renders `home.ejs` with all stored URLs.
- `GET /signup` renders `signup.ejs`.

### Views
- `home.ejs`: full HTML page with a URL-submission form (`POST /url`) and a table listing all shortened URLs with click counts. Well-structured.
- `signup.ejs`: styled signup form posting to `POST /user/signup`. Includes a "Login" link pointing to `/login`, which does not exist yet.

### User model — `models/user.js`
Defines `name`, `email` (unique), `password`, with timestamps. Correct schema.

### User signup — `controllers/user.js` + `routes/user.js`
- `POST /user/signup` checks for a duplicate email, then creates the user, then redirects to `/`.
- Route is wired at `app.use("/user", userRoute)`.
- Duplicate-email check works, redirect after creation works.

---

## 2. Partially Implemented / Has Gaps or Bugs

### Password stored in plaintext — `controllers/user.js`
`User.create({ name, email, password })` saves the raw password string. `bcrypt` is not installed and not used anywhere. This is a security gap.

### `nanoid` missing from `package.json`
`controllers/url.js` imports `nanoid` but `package.json` lists only `ejs`, `express`, and `mongoose`. `nanoid` is not in `node_modules` either (confirmed by directory scan). The app will crash with `Cannot find module 'nanoid'` as soon as anyone tries to shorten a URL.

### `handleGetAnalytics` — no null guard
```js
const result = await URL.findOne({ shortId });
return res.json({ totalClicks: result.visitHistory.length, ... });
```
If `shortId` does not exist, `result` is `null` and the next line throws. Should return a 404 when `result` is falsy.

### `views/script.js` — dead code
This file contains a `fetch`-based JS client for the URL form. It references `#urlForm` and `#urlInput` element IDs that do not exist in `home.ejs` (the form there has no `id`). The file is also never served or loaded by any `<script>` tag in any view. It has no effect on the running app.

### `url.js` at project root — duplicate dead code
Exact copy of `models/url.js`. Never imported. Should be deleted to avoid confusion.

---

## 3. What Is Missing Entirely

### Login
- No `POST /user/login` route or controller.
- `signup.ejs` links to `/login`, which returns a 404.
- No login view exists.

### Session or JWT authentication
- Neither `express-session`, `cookie-parser`, nor `jsonwebtoken` is installed.
- There is no session middleware in `index.js`.
- No concept of "current user" anywhere in the app.

### Route protection / middleware
- Any visitor can shorten URLs without being logged in.
- No `checkAuth` or similar middleware guards any route.
- URLs in the database are not associated with any user (no `createdBy` field on the URL model).

### Login / logout views
- No `views/login.ejs`.
- No logout route.

### Error handling in views
- No flash messages or error display for failed signup (duplicate email currently returns a plain `res.send` string instead of re-rendering the form with an error).

---

## 4. Conclusions and Recommended Fixes (Priority Order)

| Priority | What | Where |
|----------|------|-------|
| **Critical** | Install `nanoid` and add it to `package.json` | `npm install nanoid` |
| **Critical** | Hash passwords with bcrypt before saving | `controllers/user.js`, add `npm install bcrypt` |
| **High** | Add `POST /user/login` controller, route, and `views/login.ejs` | new files + `routes/user.js` |
| **High** | Add session or JWT middleware; protect the `POST /url` route | `index.js`, new middleware file |
| **High** | Add `createdBy` field to URL model so users own their links | `models/url.js` |
| **Medium** | Add null-check in `handleGetAnalytics` | `controllers/url.js` |
| **Medium** | Replace `res.send("User already exists")` with a proper redirect/flash | `controllers/user.js` |
| **Low** | Delete root-level `url.js` duplicate | `url.js` |
| **Low** | Remove or wire up `views/script.js` (or delete it if the form-based approach is kept) | `views/script.js` |
| **Low** | Add `GET /user/logout` route | `routes/user.js` |
