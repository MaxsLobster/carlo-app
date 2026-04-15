// chat view — linear, keine bubbles.
// Max' Zeilen: rechts-bündig, kräftiger ink.
// Carlos Zeilen: links-bündig, Serif, Token-für-Token fade-in.

const USER_KEY = 'carlo.user';

export function renderChat(root, { initialPrompt = '' } = {}) {
  const user = localStorage.getItem(USER_KEY) || 'max';

  root.innerHTML = `
    <header class="topbar">
      <span class="user" data-back>← ${user}.</span>
      <span class="dot" aria-hidden="true"></span>
    </header>

    <div class="chat-stream" data-stream></div>

    <form class="input-wrap chat-input" data-chat-form>
      <input
        type="text"
        name="prompt"
        placeholder="weiter schreiben…"
        autocomplete="off"
        autocapitalize="off"
        spellcheck="false"
      />
      <button type="button" class="mic" aria-label="sprechen" data-mic>◉</button>
    </form>
  `;

  const streamEl = root.querySelector('[data-stream]');
  const form = root.querySelector('[data-chat-form]');
  const input = form.querySelector('input');
  const micBtn = root.querySelector('[data-mic]');
  const backBtn = root.querySelector('[data-back]');

  const history = [];

  backBtn.addEventListener('click', async () => {
    const { renderHome } = await import('./home.js');
    renderHome(root);
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text) return;
    input.value = '';
    await sendMessage(text);
  });

  wireMic(micBtn, input, () => form.requestSubmit());

  // auto-send if the home view pre-filled a prompt
  if (initialPrompt) {
    input.value = '';
    sendMessage(initialPrompt);
  } else {
    input.focus();
  }

  async function sendMessage(text) {
    appendUserLine(streamEl, text);
    history.push({ role: 'user', content: text });

    const carloLine = appendCarloLine(streamEl);
    const cursor = carloLine.querySelector('.cursor');

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user, messages: history }),
      });
      if (!res.ok || !res.body) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'chat failed');
      }

      let full = '';
      await readSSE(res.body, (event, data) => {
        if (event === 'token') {
          full += data.text;
          const textEl = carloLine.querySelector('.text');
          textEl.textContent = full;
          scrollToBottom(streamEl);
        } else if (event === 'error') {
          full = `(Fehler: ${data.error})`;
          carloLine.querySelector('.text').textContent = full;
        }
      });

      cursor.remove();
      history.push({ role: 'assistant', content: full });
      scrollToBottom(streamEl);
    } catch (err) {
      cursor.remove();
      carloLine.querySelector('.text').textContent = `(Fehler: ${err.message})`;
    }
  }
}

function appendUserLine(parent, text) {
  const el = document.createElement('div');
  el.className = 'msg msg-user';
  el.textContent = text;
  parent.appendChild(el);
  scrollToBottom(parent);
}

function appendCarloLine(parent) {
  const el = document.createElement('div');
  el.className = 'msg msg-carlo';
  el.innerHTML = `<span class="text"></span><span class="cursor"></span>`;
  parent.appendChild(el);
  scrollToBottom(parent);
  return el;
}

function scrollToBottom(el) {
  // scroll the page, not the inner div
  requestAnimationFrame(() => {
    window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
  });
}

// ── SSE reader ────────────────────────────────────────────────────────

async function readSSE(body, onEvent) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    let idx;
    while ((idx = buffer.indexOf('\n\n')) >= 0) {
      const chunk = buffer.slice(0, idx);
      buffer = buffer.slice(idx + 2);
      const lines = chunk.split('\n');
      let event = 'message';
      let data = '';
      for (const line of lines) {
        if (line.startsWith('event: ')) event = line.slice(7).trim();
        else if (line.startsWith('data: ')) data += line.slice(6);
      }
      if (data) {
        try { onEvent(event, JSON.parse(data)); }
        catch { onEvent(event, { raw: data }); }
      } else {
        onEvent(event, {});
      }
      if (event === 'done') return;
    }
  }
}

// ── voice: web speech api ─────────────────────────────────────────────

function wireMic(btn, input, onAutoSend) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) {
    btn.style.opacity = '0.3';
    btn.title = 'Spracheingabe nicht verfügbar';
    btn.addEventListener('click', () => {
      input.focus();
    });
    return;
  }

  const rec = new SR();
  rec.lang = 'de-DE';
  rec.interimResults = true;
  rec.continuous = false;

  let active = false;
  let finalText = '';

  rec.addEventListener('result', (e) => {
    let interim = '';
    finalText = '';
    for (let i = 0; i < e.results.length; i++) {
      const r = e.results[i];
      if (r.isFinal) finalText += r[0].transcript;
      else interim += r[0].transcript;
    }
    input.value = (finalText + interim).trim();
  });

  rec.addEventListener('end', () => {
    active = false;
    btn.classList.remove('active');
    if (input.value.trim()) {
      onAutoSend?.();
    }
  });

  rec.addEventListener('error', () => {
    active = false;
    btn.classList.remove('active');
  });

  btn.addEventListener('click', () => {
    if (active) {
      rec.stop();
    } else {
      finalText = '';
      input.value = '';
      try {
        rec.start();
        active = true;
        btn.classList.add('active');
      } catch {
        // already running
      }
    }
  });
}
