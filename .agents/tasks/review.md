# Auth, user scoping, and cleanup for short_url

This change retrofits authentication and user ownership into an existing Express/MongoDB URL shortener. It adds bcrypt-hashed signup, JWT-based login/logout, an auth middleware layer, and scopes the home-page URL list to the logged-in user. Dead files (`url.js` root duplicate, `views/script.js`) are removed. The approach is a standard cookie+JWT session using an httpOnly cookie named `token`, verified on every request by global middleware before routes run.

**Watch for:** The JWT secret `'secret@123'` is hardcoded in both the controller and the middleware — not blocking for a learning project but a credential-management gap. The `handleUserLogin` function is not wrapped in try/catch, so a database error on `User.findOne` will propagate as an unhandled rejection rather than returning a user-facing error.

**Verdict**: APPROVED

---

## High-level view

The auth middleware (`middlewares/auth.js`) is a factory that always calls `next()`, populating `req.user` only when a valid token is found. `restrictToLoggedInUserOnly` is a separate guard applied selectively to `POST /url`. The global middleware establishes identity; the route guard enforces access.

The user controller's login path lacks a try/catch around the database call. If MongoDB throws, the unhandled promise rejection propagates up. The signup handler has the same exposure for errors other than duplicate key (it re-throws them). Express 5 will convert these to 500 responses, but the user gets a raw stack trace instead of a redirect with a friendly message.

The JWT secret `'secret@123'` is copied verbatim into both `controllers/user.js` (signing) and `middlewares/auth.js` (verification). Rotating the secret requires editing two files with no compile-time guarantee they stay in sync.

The home route in `staticRouter.js` returns all URLs when no user is logged in. An unauthenticated visitor sees every URL in the database. If URLs are intended to be private, the fallback should be `[]`.

---

<details>
<summary>Issues (3)</summary>

1. **Hardcoded JWT secret in two places** — `'secret@123'` appears in both `controllers/user.js` and `middlewares/auth.js`. Move it to `process.env.JWT_SECRET` with a fallback, or define it once in a shared config file, so a secret rotation touches one place. *(confirmed)*

2. **Unhandled rejection in handleUserLogin** — `User.findOne` and `bcrypt.compare` are awaited without a try/catch. A database error produces an unhandled promise rejection; the user gets a 500 stack trace instead of a friendly redirect. Wrap the function body in try/catch and redirect to `/login?error=Something+went+wrong`. *(confirmed)*

3. **Unauthenticated users see all URLs** — `staticRouter.js` falls back to `URL.find({})` when `req.user` is absent. If only owners should see their own links, the fallback should return `[]` (or redirect to login). *(likely — depends on intended product behaviour; flag for deliberate decision)*

</details>

---

<details>
<summary>Details</summary>

## Login error handling gap

`handleUserLogin` awaits `User.findOne` and `bcrypt.compare` with no surrounding try/catch:

```js
async function handleUserLogin(req, res) {
    const { email, password } = req.body;
    const user = await User.findOne({ email });   // throws on DB error — no catch
    ...
    const isMatch = await bcrypt.compare(password, user.password);  // throws on bcrypt error — no catch
```

Express 5 (this project's version per `package.json`) converts unhandled rejections to 500 responses, so the client won't hang — but the response will be a raw stack trace rather than a redirect to `/login?error=...`. `handleUserSignup` has the same exposure for errors other than code 11000 (it re-throws them).

## Hardcoded JWT secret

The string `'secret@123'` appears on two lines: `jwt.sign(...)` in `controllers/user.js` and `jwt.verify(...)` in `middlewares/auth.js`. Any secret rotation requires editing both files, with risk of a mismatch that silently breaks authentication (new tokens signed with the new secret won't verify against the old one still in the other file).

## Unauthenticated URL list

```js
const allUrls = req.user
    ? await URL.find({ createdBy: req.user._id })
    : await URL.find({});
```

The else branch returns every URL in the database to unauthenticated visitors. If the intent is that links are private to their owners, the fallback should be `[]`.

</details>

---

<details>
<summary>File map</summary>

| File | What changed |
|------|-------------|
| `index.js` | Added cookie-parser, global auth middleware, GET /login route |
| `connect.js` | Unchanged |
| `controllers/url.js` | Fixed nanoid import, added createdBy to URL.create, added null-guard in analytics |
| `controllers/user.js` | Rewrote with bcrypt hashing, duplicate-key redirect, handleUserLogin with JWT |
| `middlewares/auth.js` | New file — checkForAuthenticationCookie factory and restrictToLoggedInUserOnly guard |
| `models/url.js` | Added optional createdBy ObjectId field |
| `routes/url.js` | Added restrictToLoggedInUserOnly guard to POST / |
| `routes/user.js` | Added POST /login and GET /logout |
| `routes/staticRouter.js` | User-scoped URL query, passes user and error to render |
| `views/home.ejs` | Added user-aware nav bar with login/logout links |
| `views/login.ejs` | New file — login form with error display |
| `views/signup.ejs` | Added error display block for ?error query param |
| `package.json` | Added bcrypt, cookie-parser, jsonwebtoken, nanoid@3 |
| `url.js` (root) | Deleted |
| `views/script.js` | Deleted |

</details>
