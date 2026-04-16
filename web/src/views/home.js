// home view — linear-schwarz, warm
// loads live data from /api/home + pull-to-refresh + check-off

import { renderChat } from './chat.js';
import { renderToday } from './today.js';
import { queueComplete } from '../lib/taskComplete.js';
import { showUndoToast } from '../lib/toast.js';
import { wirePullToRefresh } from '../lib/pullToRefresh.js';

const USER_KEY = 'carlo.user';

export async function renderHome(root) {
  // ?u=anna sets + persists the user on first open
  const params = new URLSearchParams(window.location.search);
  const urlUser = params.get('u');
  if (urlUser && ['max', 'anna'].includes(urlUser.toLowerCase())) {
    localStorage.setItem(USER_KEY, urlUser.toLowerCase());
    history.replaceState(null, '', '/'); // clean URL after persisting
  }
  const user = localStorage.getItem(USER_KEY) || 'max';

  root.innerHTML = `
    <header class="topbar">
      <span class="user" data-user-switch>${user}.</span>
      <span class="today-chip" data-open-today>heute ↓</span>
    </header>

    <p class="briefing">
      <span class="hello" data-greeting>Einen Moment…</span>
      <span data-briefing class="briefing-line"></span>
    </p>

    <form class="input-wrap" data-chat-form>
      <input
        type="text"
        name="prompt"
        placeholder="was geht, carlo?"
        autocomplete="off"
        autocapitalize="off"
        spellcheck="false"
      />
      <button type="button" class="mic" aria-label="sprechen">◉</button>
    </form>

    <p class="today-label">für heute</p>
    <div data-tasks>
      <p class="empty">lädt…</p>
    </div>
  `;

  const form = root.querySelector('[data-chat-form]');

  root.querySelector('[data-user-switch]').addEventListener('click', () => {
    const next = user === 'max' ? 'anna' : 'max';
    localStorage.setItem(USER_KEY, next);
    renderHome(root);
  });

  root.querySelector('[data-open-today]').addEventListener('click', () => {
    renderToday(root);
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = form.elements.namedItem('prompt').value.trim();
    if (!text) return;
    renderChat(root, { initialPrompt: text });
  });

  form.querySelector('.mic').addEventListener('click', () => {
    renderChat(root, { initialPrompt: '' });
  });

  // pull-to-refresh replaces the old swipedown-opens-today gesture.
  // Today is now reachable only via the chip.
  wirePullToRefresh(root, () => loadAndRender(root, user));

  await loadAndRender(root, user);
}

async function loadAndRender(root, user) {
  try {
    const res = await fetch(`/api/home?user=${encodeURIComponent(user)}`);
    if (!res.ok) throw new Error('home fetch failed');
    const data = await res.json();

    root.querySelector('[data-greeting]').textContent = data.greeting;
    root.querySelector('[data-briefing]').textContent = data.briefing.line;

    renderTaskList(root, data.tasks, user);
  } catch (err) {
    root.querySelector('[data-greeting]').textContent = 'Hallo.';
    root.querySelector('[data-briefing]').textContent = 'Carlo konnte die Daten nicht laden.';
  }
}

function renderTaskList(root, tasks, user) {
  const tasksEl = root.querySelector('[data-tasks]');

  if (!tasks || tasks.length === 0) {
    tasksEl.innerHTML = `<p class="empty">Nichts Dringendes. Genieß den Tag.</p>`;
    return;
  }

  tasksEl.innerHTML = tasks.map((task, i) => `
    <div class="task" data-task-row data-task-title="${escapeHtml(task.title)}">
      <button type="button" class="check ${prioClass(task.prioritaet)}" aria-label="erledigen"></button>
      <span class="task-num">${String(i + 1).padStart(2, '0')}</span>
      <span class="task-body" data-task-body><span class="task-title">${escapeHtml(task.title)}</span></span>
    </div>
  `).join('');

  tasksEl.querySelectorAll('[data-task-row]').forEach((row) => {
    const title = row.getAttribute('data-task-title');
    const check = row.querySelector('.check');
    const body = row.querySelector('[data-task-body]');

    body.addEventListener('click', () => {
      renderChat(root, { initialPrompt: `Erzähl mir mehr zu „${title}"` });
    });

    check.addEventListener('click', (e) => {
      e.stopPropagation();
      handleCheck(root, row, title, tasks, user);
    });
  });
}

function handleCheck(root, row, title, tasks, user) {
  const check = row.querySelector('.check');
  check.classList.add('checked');

  // snapshot for undo
  const rowHTML = row.outerHTML;
  const rowParent = row.parentElement;
  const rowNextSibling = row.nextSibling;

  // animate out
  requestAnimationFrame(() => row.classList.add('row-checking'));
  setTimeout(() => row.remove(), 420);

  queueComplete(title, {
    onCommit: () => {
      // silently succeeded — nothing to do, row already gone
    },
  });

  showUndoToast(title, {
    onUndo: () => {
      // restore the row at its original position
      // Re-render the whole list from current state is simpler & more correct:
      // we cancel the pending commit and re-fetch.
      import('../lib/taskComplete.js').then(({ cancelPending }) => {
        cancelPending(title);
      });
      // Easiest undo: restore the DOM row exactly as it was
      const wrapper = document.createElement('div');
      wrapper.innerHTML = rowHTML;
      const restored = wrapper.firstElementChild;
      if (rowNextSibling && rowNextSibling.parentElement === rowParent) {
        rowParent.insertBefore(restored, rowNextSibling);
      } else {
        rowParent.appendChild(restored);
      }
      // rewire
      wireRowEvents(root, restored, title, tasks, user);
    },
  });
}

function wireRowEvents(root, row, title, tasks, user) {
  const check = row.querySelector('.check');
  const body = row.querySelector('[data-task-body]');
  check.classList.remove('checked');
  body.addEventListener('click', () => {
    renderChat(root, { initialPrompt: `Erzähl mir mehr zu „${title}"` });
  });
  check.addEventListener('click', (e) => {
    e.stopPropagation();
    handleCheck(root, row, title, tasks, user);
  });
}

function prioClass(prio) {
  const head = (prio || '').slice(0, 2);
  if (head === '🔴') return 'prio-dringend';
  if (head === '🟡') return 'prio-wichtig';
  return 'prio-nice';
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}
