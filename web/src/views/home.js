// home view — linear-schwarz, warm
// loads live data from /api/home

import { renderChat } from './chat.js';
import { renderToday } from './today.js';

const USER_KEY = 'carlo.user';

export async function renderHome(root) {
  const user = localStorage.getItem(USER_KEY) || 'max';

  // skeleton first — no layout shift later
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

  // wire user switch
  root.querySelector('[data-user-switch]').addEventListener('click', () => {
    const next = user === 'max' ? 'anna' : 'max';
    localStorage.setItem(USER_KEY, next);
    renderHome(root);
  });

  // wire today chip + swipedown
  root.querySelector('[data-open-today]').addEventListener('click', () => {
    renderToday(root);
  });
  wireSwipeDown(root, () => renderToday(root));

  // wire main input → opens chat with that prompt
  const form = root.querySelector('[data-chat-form]');
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = form.elements.namedItem('prompt').value.trim();
    if (!text) return;
    renderChat(root, { initialPrompt: text });
  });

  // mic on home: fills the input and submits. uses dynamic import to share wiring.
  const micBtn = form.querySelector('.mic');
  micBtn.addEventListener('click', async () => {
    const input = form.elements.namedItem('prompt');
    input.focus();
    // Simple: on home we just open the chat view and let its mic do the work.
    renderChat(root, { initialPrompt: '' });
  });

  // fetch data
  try {
    const res = await fetch(`/api/home?user=${encodeURIComponent(user)}`);
    if (!res.ok) throw new Error('home fetch failed');
    const data = await res.json();

    root.querySelector('[data-greeting]').textContent = data.greeting;
    root.querySelector('[data-briefing]').textContent = data.briefing.line;

    const tasksEl = root.querySelector('[data-tasks]');
    if (!data.tasks || data.tasks.length === 0) {
      tasksEl.innerHTML = `<p class="empty">Nichts Dringendes. Genieß den Tag.</p>`;
      return;
    }

    tasksEl.innerHTML = data.tasks.map((task, i) => `
      <div class="task" data-task-title="${escapeHtml(task.title)}">
        <span class="task-num">${String(i + 1).padStart(2, '0')}</span>
        <span class="task-title">${escapeHtml(task.title)}</span>
      </div>
    `).join('');

    // task click → open chat with pre-filled question
    tasksEl.querySelectorAll('.task').forEach((el) => {
      el.addEventListener('click', () => {
        const title = el.getAttribute('data-task-title');
        renderChat(root, { initialPrompt: `Erzähl mir mehr zu „${title}"` });
      });
    });
  } catch (err) {
    root.querySelector('[data-greeting]').textContent = 'Hallo.';
    root.querySelector('[data-briefing]').textContent = 'Carlo konnte die Daten nicht laden.';
  }
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

// Pull-down from top to reveal the Heute drawer.
// Fires when the user drags >80px downward while at the top of the page.
function wireSwipeDown(root, onTrigger) {
  let startY = null;
  let active = false;

  const onTouchStart = (e) => {
    if (window.scrollY > 0) return;
    startY = e.touches[0].clientY;
    active = true;
  };
  const onTouchMove = (e) => {
    if (!active || startY == null) return;
    const dy = e.touches[0].clientY - startY;
    if (dy > 80) {
      active = false;
      startY = null;
      onTrigger();
    }
  };
  const onTouchEnd = () => { active = false; startY = null; };

  root.addEventListener('touchstart', onTouchStart, { passive: true });
  root.addEventListener('touchmove', onTouchMove, { passive: true });
  root.addEventListener('touchend', onTouchEnd, { passive: true });
}
