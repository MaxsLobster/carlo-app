// today view — alle termine, fristen, aufgaben auf einen blick.
// jede zeile tapbar → öffnet chat mit vorformulierter frage.

const USER_KEY = 'carlo.user';

export async function renderToday(root) {
  const user = localStorage.getItem(USER_KEY) || 'max';

  root.innerHTML = `
    <header class="topbar">
      <span class="user" data-back>← ${user}.</span>
      <span class="dot" aria-hidden="true"></span>
    </header>

    <h1 class="today-headline">Heute</h1>

    <div data-content>
      <p class="empty">lädt…</p>
    </div>
  `;

  root.querySelector('[data-back]').addEventListener('click', async () => {
    const { renderHome } = await import('./home.js');
    renderHome(root);
  });

  try {
    const res = await fetch(`/api/today?user=${encodeURIComponent(user)}`);
    if (!res.ok) throw new Error('today fetch failed');
    const data = await res.json();

    const content = root.querySelector('[data-content]');
    content.innerHTML = [
      renderSection('termine heute', data.termineHeute, renderFristLine),
      renderSection('fristen diese woche', data.fristenWoche, renderFristLine),
      renderSection('offene aufgaben', data.aufgaben, renderTaskLine),
    ].join('');

    // wire taps → open chat with a preformulated question
    content.querySelectorAll('[data-prompt]').forEach((el) => {
      el.addEventListener('click', async () => {
        const prompt = el.getAttribute('data-prompt');
        const { renderChat } = await import('./chat.js');
        renderChat(root, { initialPrompt: prompt });
      });
    });
  } catch (err) {
    root.querySelector('[data-content]').innerHTML =
      `<p class="empty">Carlo konnte die Daten nicht laden.</p>`;
  }
}

function renderSection(label, items, lineFn) {
  if (!items || items.length === 0) {
    return `
      <section class="today-section">
        <p class="today-label">${label}</p>
        <p class="empty">Nichts.</p>
      </section>
    `;
  }
  return `
    <section class="today-section">
      <p class="today-label">${label}</p>
      ${items.map(lineFn).join('')}
    </section>
  `;
}

function renderFristLine(f) {
  const start = new Date(f.dateStart);
  const end = new Date(f.dateEnd);
  const sameDay = start.toDateString() === end.toDateString();
  const fmt = (d) => d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' });
  const dateStr = sameDay ? fmt(start) : `${fmt(start)}–${fmt(end)}`;
  const what = escapeHtml(f.what);
  const who = f.wer && f.wer !== '–' ? ` · ${escapeHtml(f.wer)}` : '';
  const prompt = `Details zur Frist „${f.what}" (${dateStr})`;

  return `
    <div class="frist-line" data-prompt="${escapeAttr(prompt)}">
      <span class="frist-date">${dateStr}</span>
      <span class="frist-what">${what}<span class="muted">${who}</span></span>
    </div>
  `;
}

function renderTaskLine(t) {
  const prio = (t.prioritaet || '').slice(0, 2);
  const prioClass = prio === '🔴' ? 'prio-dringend' : prio === '🟡' ? 'prio-wichtig' : 'prio-nice';
  const title = escapeHtml(t.title);
  const prompt = `Erzähl mir mehr zu „${t.title}"`;
  const meta = [];
  if (t.zeitaufwand) meta.push(t.zeitaufwand);
  if (t.frist && t.frist !== '–') meta.push('Frist: ' + t.frist);
  const metaStr = meta.length ? `<span class="muted"> · ${escapeHtml(meta.join(' · '))}</span>` : '';

  return `
    <div class="task-line" data-prompt="${escapeAttr(prompt)}">
      <span class="task-dot ${prioClass}"></span>
      <span class="task-body">${title}${metaStr}</span>
    </div>
  `;
}

function escapeHtml(str) {
  return String(str ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}
function escapeAttr(str) {
  return escapeHtml(str);
}
