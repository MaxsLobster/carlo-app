// carlo — entry
import { renderHome } from './views/home.js';
import { renderOnboarding } from './views/onboarding.js';

const app = document.getElementById('app');

// register service worker in production — skip during vite dev so HMR stays clean
if ('serviceWorker' in navigator && !import.meta.env.DEV) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}

async function boot() {
  try {
    const res = await fetch('/api/setup/status');
    if (!res.ok) throw new Error('setup/status failed');
    const data = await res.json();
    if (data.configured) {
      renderHome(app);
    } else {
      renderOnboarding(app, { onDone: () => renderHome(app) });
    }
  } catch (err) {
    // Backend nicht erreichbar — zeige hint statt stummer weißer Seite
    app.innerHTML = `
      <div class="fatal">
        <p class="serif">Der Carlo-Server antwortet gerade nicht.</p>
        <p class="muted">Start ihn mit <code>npm run dev:server</code>.</p>
      </div>
    `;
  }
}

boot();
