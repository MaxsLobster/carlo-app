// today view — alle termine, fristen, aufgaben.
// Pull-to-refresh + check-off + undo toast.

import { queueComplete, cancelPending } from '../lib/taskComplete.js';
import { showUndoToast } from '../lib/toast.js';
import { wirePullToRefresh } from '../lib/pullToRefresh.js';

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

  wirePullToRefresh(root, () => loadAndRender(root, user));

  await loadAndRender(root, user);
}

async function loadAndRender(root, user) {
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

    // wire fristen taps → chat
    content.querySelectorAll('[data-prompt]').forEach((el) => {
      el.addEventListener('click', async () => {
        const prompt = el.getAttribute('data-prompt');
        const { renderChat } = await import('./chat.js');
        renderChat(root, { initialPrompt: prompt });
      });
    });

    // wire task-line checks + body taps
    content.querySelectorAll('[data-task-row]').forEach((row) => {
      const title = row.getAttribute('data-task-title');
      const check = row.querySelector('.check');
      const body = row.querySelector('[data-task-line-body]');
      const prompt = body.getAttribute('data-prompt');

      body.addEventListener('click', async () => {
        const { renderChat } = await import('./chat.js');
        renderChat(root, { initialPrompt: prompt });
      });

      check.addEventListener('click', (e) => {
        e.stopPropagation();
        handleTaskCheck(root, row, title, user);
      });
    });
  } catch (err) {
    root.querySelector('[data-content]').innerHTML =
      `<p class="empty">Carlo konnte die Daten nicht laden.</p>`;
  }
}

function handleTaskCheck(root, row, title, user) {
  const check = row.querySelector('.check');
  check.classList.add('checked');

  const rowHTML = row.outerHTML;
  const rowParent = row.parentElement;
  const rowNextSibling = row.nextSibling;

  requestAnimationFrame(() => row.classList.add('row-checking'));
  setTimeout(() => row.remove(), 420);

  queueComplete(title, {});

  showUndoToast(title, {
    onUndo: () => {
      cancelPending(title);
      const wrapper = document.createElement('div');
      wrapper.innerHTML = rowHTML;
      const restored = wrapper.firstElementChild;
      if (rowNextSibling && rowNextSibling.parentElement === rowParent) {
        rowParent.insertBefore(restored, rowNextSibling);
      } else {
        rowParent.appendChild(restored);
      }
      rewireTaskRow(root, restored, title, user);
    },
  });
}

function rewireTaskRow(root, row, title, user) {
  const check = row.querySelector('.check');
  const body = row.querySelector('[data-task-line-body]');
  const prompt = body.getAttribute('data-prompt');
  check.classList.remove('checked');
  body.addEventListener('click', async () => {
    const { renderChat } = await import('./chat.js');
    renderChat(root, { initialPrompt: prompt });
  });
  check.addEventListener('click', (e) => {
    e.stopPropagation();
    handleTaskCheck(root, row, title, user);
  });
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
  const title = escapeHtml(t.title);
  const prompt = `Erzähl mir mehr zu „${t.title}"`;
  const meta = [];
  if (t.zeitaufwand) meta.push(t.zeitaufwand);
  if (t.frist && t.frist !== '–') meta.push('Frist: ' + t.frist);
  const metaStr = meta.length ? `<span class="muted"> · ${escapeHtml(meta.join(' · '))}</span>` : '';

  return `
    <div class="task-line" data-task-row data-task-title="${escapeAttr(t.title)}">
      <button type="button" class="check ${prioClass(t.prioritaet)}" aria-label="erledigen"></button>
      <span class="task-line-body" data-task-line-body data-prompt="${escapeAttr(prompt)}">${title}${metaStr}</span>
    </div>
  `;
}

function prioClass(prio) {
  const head = (prio || '').slice(0, 2);
  if (head === '🔴') return 'prio-dringend';
  if (head === '🟡') return 'prio-wichtig';
  return 'prio-nice';
}

function escapeHtml(str) {
  return String(str ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}
function escapeAttr(str) {
  return escapeHtml(str);
}
