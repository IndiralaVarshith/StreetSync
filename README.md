# 🌿 StreetSync

**Greener, safer streets, together.** A hyperlocal civic hub where neighbours report and track flooded roads, dark streets, power cuts, garbage and animals in trouble. Officials get alerted and get their own dashboard. Fixes are proven with before/after photos.

Free to run, no paid APIs and no API keys. Available in **English, हिन्दी, తెలుగు, தமிழ், ಕನ್ನಡ**.

## What it solves

| | Problem | What StreetSync does |
|---|---|---|
| 🌊 | Flooded roads & open manholes | Live map of hazards with photos, so people know which roads to avoid |
| 💡 | Dark, unsafe streets | **Night safety view** shows a red glow over reported dark spots |
| ⚡ | Power cuts | One tap on "My power is out" joins or starts an outage. Shows homes affected, a live timer, and "power is back" votes |
| ♻️ | Garbage & debris | A fix only counts with an **after-photo**, shown next to the before-photo |
| 🐕 | Injured or stray animals | Shows the nearest listed rescuers, vets and NGOs with call/WhatsApp links |
| 🧑‍🔧 | Finding trusted help | Maids, plumbers and electricians **recommended by neighbours**. No commission, and listing someone needs their consent |

## The experience
- **One live Earth, full screen:** the background planet *is* the map. It turns slowly behind the login screen and the home page, with the real night shadow from the sun's current position. When it's night where you are, the planet shows NASA Black Marble city lights over a moonlit satellite Earth, with stars behind it.
- **Scroll into it:** scroll down to zoom smoothly into the same planet, all the way to 3D streets (scroll up to go back out, drag to turn it). "Scroll to dive in" flies you straight to your city.
- **Clean zoom levels:** nothing clutters the planet. Small glowing dots appear at city level, and photo pins only at street level.
- **Hover cards:** hover over (or tap) a problem for a short card: photo, type, status, deadline or how overdue it is, who reported it, neighbour confirmations, and the responsible department's helpline.
- **Automatic day/night theme:** the whole app turns dark after local sunset and light after sunrise, calculated from the sun's position (not a fixed clock). The ☀️/🌙 button switches between Auto, Day and Night.
- **Globe-to-street map:** the live map starts as a globe with an atmosphere and the real night shadow, then glides down to street level in 3D. Switch between **Map** and **Satellite** (satellite photo with street names on top).
- **Precise pins:** each pin shows the report's real photo (or a clean icon), and its tip marks the exact spot. When zoomed out, pins merge into numbered groups. Clicking a pin opens a side panel with all photos, who uploaded each one, the responsible department and exact coordinates.
- **Photo wall** (`/photos`): every uploaded photo, tagged *Reported* / *Fixed* / *Update*, with the uploader's name, an ✔ Official badge for officials, and a full-screen viewer.

## Who uses it

- **Residents** use the home dashboard. It has a **Street Health** score (0–100, with a plain word: Healthy / Needs attention / Needs urgent care), big plain-language numbers, and a 3D map.
- **Officials** use the **Authority dashboard** (`/authority`). Every problem their department handles is ranked by urgency, with a **deadline for each issue type**: power 6 h, animals 12 h, flooding 24 h, garbage 48 h, streetlights 72 h. Overdue items are highlighted, and officials have one-click "Start work" / "Mark fixed" buttons. Their replies show an **✔ Official** badge to residents.
- **Admins** link each issue type to a department's official email (on `/authority`).

### How officials get notified
1. A resident reports a problem.
2. **Every department linked to that issue type with email alerts on gets an email.** It includes the details, a Google Maps link, the deadline, and a link to the report.
3. An official who signs up with that department email **and confirms it** (verification link) gets the Authority dashboard for those issue types.
4. Every report page shows the department's **official helpline** (tap to call) and complaint portal, plus a ready-written email when the department has an address. Automatic emails to the public helplines stay **off** until an admin turns them on for each department on `/authority`.

## Security

- **Login wall:** every page and API needs a valid session (`src/proxy.ts`). Typing `/admin`, `/authority` or `/moderation` without the right role returns "not found"; the role is checked again on the server for every request.
- **Sessions:** signed (HS256) httpOnly, SameSite=Lax cookies that expire after 7 days. `SESSION_SECRET` must be 32+ random characters in production, or the app refuses to start sessions.
- **Passwords:** bcrypt (cost 12), at least 8 characters with a letter and a number. Login is rate-limited per account and per network; wrong guesses lock the account for 15 minutes. Timing doesn't reveal which emails exist.
- **No impersonation:** official and admin powers need a **verified** email, so signing up as `someone@city.gov.in` gives no special access.
- **Injection:** every input is validated (zod), every database query is parameterised (Drizzle), React escapes all text, and map cards are built with `textContent`, never HTML strings. Names can't contain `<` or `>`.
- **Uploads:** photos are checked by their real file bytes (JPEG/PNG/WebP only, no SVG or HTML) and served with `nosniff` and a sandboxing CSP.
- **Headers:** Content-Security-Policy (only the map/imagery hosts are allowed), `X-Frame-Options: DENY`, HSTS, Referrer-Policy and Permissions-Policy. Cross-site POSTs are rejected (CSRF).
- **Request size limits** on every JSON endpoint. Rate limits on signup, reports, updates and uploads.

## Trust and safety
- **Duplicate check:** nearby reports of the same kind are shown while you report, so you can confirm one instead of posting a copy.
- **Neighbour checks:** "Still there" / "It's gone" buttons. Reports nobody confirms fade from the map.
- **Abuse control:** 3 "fake" flags hide a report until an admin reviews it. Posting is rate-limited.
- **Privacy:** helper phone numbers are visible only to signed-in users.

## Tech stack (all free)

| Layer | Choice |
|---|---|
| App | **Next.js 16** (React 19, TypeScript), Tailwind CSS v4 |
| Earth & map | **MapLibre GL** globe projection (one Earth from space to street) + **OpenFreeMap** vector tiles (3D buildings, no API key) + NASA Black Marble night lights (public domain, cached by `/api/earth`) |
| Satellite | **EOX Sentinel-2 cloudless 2024** (free, CC BY-NC-SA 4.0). Optional free key for street-level detail: `NEXT_PUBLIC_MAPTILER_KEY` or `NEXT_PUBLIC_ESRI_API_KEY` |
| Database | **SQLite** locally / **Turso** (free) in production, via Drizzle ORM |
| Photos | Compressed in the browser (~150 KB), stored in the database |
| Addresses | OpenStreetMap Nominatim (free) |
| Email | Any SMTP account via Nodemailer (e.g. a free Gmail App Password) |
| Languages | Built-in translation files: `src/lib/i18n/*.ts`. Add a language by copying `hi.ts` |

## Run it locally

Requires Node.js 20+.

```bash
npm install
```

```bash
npm run setup
```

```bash
npm run dev
```

Open http://localhost:3000. **Every page needs an account**, so you'll land on the login screen. Create an account, then give it admin rights from the terminal:

```bash
npm run user -- admin you@example.com
```

There is no demo data. Reports, photos and helpers come only from real people. The database starts with the **official Hyderabad helplines** (GHMC, HMWSSB, HYDRAA, TGSPDCL), each checked on the organisation's own website (`scripts/seed.ts` lists the source page for each one).

Wipe everything and start fresh:

```bash
npm run db:seed -- --reset
```

Copy `.env.example` to `.env` to set your city's map centre, admin emails and email alerts.

## Turn on email alerts (free)
1. Use a Gmail account with 2-step verification on, and create an **App Password** (Google Account → Security → App passwords).
2. Add `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=465`, `SMTP_USER`, `SMTP_PASS` and `MAIL_FROM` to `.env` (or to Vercel's environment variables).
3. On `/authority`, tick **Email alerts** for the departments that should be emailed, or add your ward office's official email.

## Deploy for free (Vercel + Turso)
1. Create a free database at [turso.tech](https://turso.tech) and copy its URL and token.
2. Create the tables and load the official contacts:
   ```bash
   DATABASE_URL=libsql://your-db.turso.io DATABASE_AUTH_TOKEN=your-token npm run setup
   ```
3. Import the repo at [vercel.com/new](https://vercel.com/new) and add these environment variables:
   - `DATABASE_URL`, `DATABASE_AUTH_TOKEN`
   - `SESSION_SECRET` (required, generate with `openssl rand -base64 32`)
   - `ADMIN_EMAILS`
   - optionally the SMTP variables and `APP_URL`
4. Deploy, sign up on the live site, then make yourself admin (with the same DATABASE_URL/TOKEN):
   ```bash
   npm run user -- admin you@example.com
   ```
5. On a phone, "Add to Home Screen" installs it like an app.

> Free-tier limits change, so check each provider's current pricing. OpenFreeMap and Nominatim ask for fair use. At city scale, use your own tile server or a paid provider.

## Ideas for later
- Ward boundary polygons, so reports go to the right ward office automatically
- A WhatsApp bot for reporting without the app
- Push notifications ("power cut reported on your street")
- A weekly PDF digest emailed to councillors
- AI photo check that suggests the category and blurs faces and number plates
