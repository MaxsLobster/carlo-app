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

    <div class="briefing-full" data-briefing>
      <p class="hello">Einen Moment…</p>
    </div>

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

    renderBriefing(root, data.briefingFull);
    renderTaskList(root, data.tasks, user);
  } catch (err) {
    const el = root.querySelector('[data-briefing]');
    el.innerHTML = `<p class="hello">Hallo.</p><p class="briefing-line">Carlo konnte die Daten nicht laden.</p>`;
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

const BRIEFING_DISMISSED_KEY = 'carlo.briefing.dismissed';

function isBriefingDismissedToday() {
  const val = localStorage.getItem(BRIEFING_DISMISSED_KEY);
  if (!val) return false;
  const today = new Date().toDateString();
  return val === today;
}

function dismissBriefing() {
  localStorage.setItem(BRIEFING_DISMISSED_KEY, new Date().toDateString());
}

function renderBriefing(root, text) {
  const el = root.querySelector('[data-briefing]');
  if (!text) {
    el.innerHTML = `<p class="hello">Hallo.</p>`;
    return;
  }

  const lines = text.split('\n');
  const greetLine = lines[0] || 'Hallo.';
  const bodyLines = lines.slice(1).filter((_, i) => !(i === 0 && lines[1] === ''));

  // Already dismissed today → show only the greeting
  if (isBriefingDismissedToday()) {
    el.innerHTML = `<p class="hello">${escapeHtml(greetLine)}</p>
      <button class="briefing-reopen" data-reopen>Briefing nochmal zeigen</button>`;
    el.querySelector('[data-reopen]').addEventListener('click', () => {
      localStorage.removeItem(BRIEFING_DISMISSED_KEY);
      renderBriefing(root, text);
    });
    return;
  }

  let html = `<p class="hello">${escapeHtml(greetLine)}</p>`;
  if (bodyLines.length > 0) {
    html += `<div class="briefing-body">${bodyLines.map((l) => {
      if (l.trim() === '') return '<div class="briefing-gap"></div>';
      return `<p class="briefing-line">${escapeHtml(l)}</p>`;
    }).join('')}</div>`;
    html += `<button class="briefing-dismiss" data-dismiss>OK</button>`;
  }
  el.innerHTML = html;

  const btn = el.querySelector('[data-dismiss]');
  if (btn) {
    btn.addEventListener('click', () => {
      dismissBriefing();
      // Collapse briefing to just the greeting
      const body = el.querySelector('.briefing-body');
      if (body) body.classList.add('briefing-collapsing');
      btn.remove();
      setTimeout(() => {
        renderBriefing(root, text);
      }, 300);
    });
  }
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
