# Creasure Technologies frontend

The frontend contains the public Creasure Technologies website and the existing CreaSure student and institution portal.

## Run locally

From this directory:

```powershell
npm install
npm run dev
```

Open the Vite URL, normally `http://localhost:5173`.

## Sitemap

- `/` — Home, Genesis, Universe, current product, team preview, and updates
- `/about` — Purpose, values, undated evolution, and founder-message status
- `/services` — Software, web, EdTech, workflow automation, and exploratory AI areas
- `/products` — Existing CreaSure education portal
- `/projects` — Current portal project; no unverified case studies
- `/team` — Four supplied names and roles; portraits and biographies pending
- `/lab` — Innovation Lab status and public website concepts
- `/idea-studio` — Client-side project brief generator
- `/careers` — Career status and collaboration information
- `/news` — Official updates; currently an honest empty state
- `/contact` — Collaboration options and backend integration disclosure
- `/privacy`, `/terms` — Placeholders pending official legal copy
- `/login.html` — Existing portal sign-in and authentication flow
- `/admin-portal.html` — Existing administrator preview

Legacy `/solutions` and `/institutions` URLs resolve to the Services page.

## Commands

| Command | Description |
| --- | --- |
| `npm run dev` | Start the local Vite development server |
| `npm run build` | Create the production build in `dist/` |
| `npm run preview` | Preview the production build |
| `npm run lint` | Run Oxlint |

During local development, Vite proxies `/api` and `/media` requests to `http://127.0.0.1:8000`. The existing backend and portal authentication remain separate from the public website.

## Design and implementation

- **Positioning:** Creasure Technologies — “Creating Ideas. Building the Future.” CreaSure remains the existing education portal product.
- **Palette:** warm paper `#F4F0E5`, ink navy `#0A192F`, primary blue `#0284C7`, sky blue `#38BDF8`, and light blue `#E0F2FE`.
- **Typography:** Archivo Black for expressive display headings; DM Sans for interface and body text.
- **Public implementation:** `src/company/TechnologySite.jsx` contains reusable page elements and route-level content; `technology-site.css` contains the responsive design system.
- **Portal integration:** `src/main.jsx` selects the public site or existing portal. `src/CreaSure/ChristmasAtmosphere.jsx` supplies the magnetic field; the public site uses its light treatment and disables seasonal snowfall.
- **Visual direction:** warm editorial paper texture, bold display typography, navy outlines, offset shadows, an illustrated portal preview, and a ticker using actual portal modules.
- **Responsive breakpoints:** desktop navigation collapses at 1120px; tablet layout changes at 860px; compact mobile layout applies at 600px.
- **Interactions:** pointer-responsive magnetic field, selectable Genesis stages, Universe navigation cards, scroll reveals, responsive menu, and a local-only brief generator.
- **Accessibility:** semantic page landmarks, skip link, visible keyboard focus, labeled inputs, live status for generated briefs, and reduced-motion handling.

## Content and backend status

- The portal mockup is illustrative and contains no live student data.
- Idea Studio requires at least 20 characters to generate a structured brief. It remains in page state only; no server submission or persistence is implemented.
- No public contact email, social links, enquiry endpoint, career openings, product updates, additional case studies, verified outcome metrics, founder quote, team portraits/biographies, or approved legal copy were supplied.
- AI is described as exploratory; no shipped AI product is claimed.
- Backend source, APIs, authentication, and database were not changed for this website work. Before adding submission flows, coordinate with Radhika Singhal (Backend Head) to define endpoint contracts, validation, spam controls, data retention, privacy/consent copy, errors, and notification ownership.

## Progress and validation record

| Area | Status |
| --- | --- |
| Sitemap and responsive company foundation | Implemented |
| Genesis, Universe, and Idea Studio | Implemented as disclosed website experiences |
| Verified product and supplied team roster | Implemented |
| Projects, announcements, jobs, contact channels, legal copy | Honest empty/pending states; source material not supplied |
| Backend integration | Pending an approved contract; no backend changes made |
| `npm run build` | Pass |
| `npm run lint` | Pass with existing warnings in portal/admin files |
| Browser route smoke check | Public routes and legacy aliases loaded; no page errors |
| Mobile layout | Checked at 390px; no horizontal overflow |
| Portal preservation | `/login.html` loaded with existing fields and portal magnetic/seasonal layers |
| Core Web Vitals | Local production-preview smoke at 1350×900: LCP 1.47s, CLS 0.00, largest observed click event 96ms. This is not a full INP/RUM result; repeat on representative devices and networks before release. |
