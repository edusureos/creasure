# Creasure Technologies

Creasure Technologies is the broader company identity; CreaSure is its existing education portal product. The public website follows the direction **Creating Ideas. Building the Future.**

> **Portal access:** The existing portal remains available at `/login.html`. Its current sign-in, role verification, student portal, and administrator portal are kept separate from the public website. Data availability depends on the existing backend and each institution's published information.

## Features

- Responsive company pages for Home, About, Services, Products, Projects, Team, Innovation Lab, Careers, News, Contact, and Idea Studio.
- Interactive Genesis, Universe, magnetic background, and a client-side project brief generator.
- Public navigation links to the existing portal login at `/login.html`.
- Existing student and institution portal features remain in the login application.
- The site avoids unprovided contact details, announcements, project outcomes, team biographies, and legal claims.
- Idea Studio briefs are generated locally and are not submitted or stored.
- Keyboard-accessible navigation, reduced-motion support, and responsive layouts.

## Technology

- React 19
- Vite 8
- Tailwind CSS 4
- Lucide React icons
- Oxlint

## Project structure

```text
frontend/
  public/                 # CreaSure logo, favicon, and static assets
  src/
    company/              # Public company website
    CreaSure/             # Existing login, portal, and reusable UI components
    App.jsx               # Existing login-to-portal application flow
    main.jsx              # Selects public website or existing portal
  login.html              # Existing portal entry
  index.html
  package.json
  vite.config.js

backend/                  # Existing backend; not changed for the public website
venv/                     # Optional Python environment for the service
```

## Run the CreaSure frontend

Requirements: Node.js and npm.

From the project root:

```powershell
cd frontend
npm install
npm run dev
```

Open the URL printed by Vite. The default development URL is:

```text
http://localhost:5173
```

The development server can also be started on a specific local interface and port:

```powershell
npm run dev -- --host 127.0.0.1 --port 5173
```

## Available frontend commands

Run these commands from `frontend/`:

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Vite development server |
| `npm run build` | Create a production build in `frontend/dist/` |
| `npm run preview` | Preview the production build locally |
| `npm run lint` | Run Oxlint |

## CreaSure data and authentication

The public website is informational and does not create accounts or replace portal authentication. The existing portal at `/login.html` continues to use its current sign-in and role-verification flow.

Some portal areas show explanatory empty states when an institution has not published or connected information. The public product preview is illustrative and does not display live student data.

## Existing backend in this repository

The existing backend is kept unchanged. During local development, Vite proxies `/api` and `/media` requests to `http://127.0.0.1:8000`; start the backend using the project's existing backend setup when testing portal API functionality.

See [frontend/README.md](frontend/README.md) for the current sitemap, design system, backend integration requirements, progress report, and validation status.
