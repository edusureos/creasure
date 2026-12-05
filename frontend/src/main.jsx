import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

const root = createRoot(document.getElementById('root'));
const path = window.location.pathname.replace(/\/+$/, '') || '/';
const portalPaths = new Set(['/login', '/login.html', '/admin-portal']);

async function mountApplication() {
  if (portalPaths.has(path)) {
    document.body.classList.remove('company-site-page');
    await Promise.all([
      import('./index.css'),
      import('./visual-redesign.css'),
    ]);

    const [{ default: ChristmasAtmosphere }, { default: App }] = await Promise.all([
      import('./CreaSure/ChristmasAtmosphere.jsx'),
      import('./App.jsx'),
    ]);
    await import('./brand-palette.css');
    const apiOrigin = import.meta.env.PROD ? 'https://edusure-backend.onrender.com' : '';
    if (apiOrigin) {
      const originalFetch = window.fetch.bind(window);
      window.fetch = (input, init) => {
        if (typeof input === 'string' && input.startsWith('/api/')) {
          input = `${apiOrigin}${input}`;
        }
        return originalFetch(input, init);
      };
    }

    root.render(
      <StrictMode>
        <ChristmasAtmosphere seasonal={false}>
          <App />
        </ChristmasAtmosphere>
      </StrictMode>,
    );
    return;
  }

  document.body.classList.add('company-site-page');
  const [{ default: TechnologySite }, { default: ChristmasAtmosphere }] = await Promise.all([
    import('./company/TechnologySite.jsx'),
    import('./CreaSure/ChristmasAtmosphere.jsx'),
  ]);
  await import('./brand-palette.css');
  root.render(
    <StrictMode>
      <ChristmasAtmosphere seasonal={false}>
        <TechnologySite />
      </ChristmasAtmosphere>
    </StrictMode>,
  );
}

mountApplication();
