// first-run onboarding: ask for the Claude API key and send it to
// the backend, which stores it in macOS Keychain.

export function renderOnboarding(root, { onDone }) {
  root.innerHTML = `
    <div class="onboarding">
      <div class="onboarding-card">
        <h1 class="serif">Hallo.</h1>
        <p class="lead">
          Einmalig brauche ich deinen Claude-API-Key. Ich speichere ihn direkt im
          <strong>macOS Keychain</strong> — nicht in einer Config-Datei, nicht im Browser.
        </p>

        <form data-setup-form>
          <input
            type="password"
            name="key"
            placeholder="sk-ant-…"
            autocomplete="off"
            spellcheck="false"
            required
          />
          <button type="submit">Speichern</button>
        </form>

        <p class="hint" data-hint></p>

        <p class="fineprint">
          Der Key liegt danach unter <code>Schlüsselbund → carlo-app</code>.
          Du kannst ihn dort jederzeit löschen.
        </p>
      </div>
    </div>
  `;

  const form = root.querySelector('[data-setup-form]');
  const hint = root.querySelector('[data-hint]');

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const key = form.elements.namedItem('key').value.trim();
    if (!key.startsWith('sk-')) {
      hint.textContent = 'Der Key muss mit "sk-" beginnen.';
      hint.classList.add('error');
      return;
    }

    hint.textContent = 'Speichere im Keychain…';
    hint.classList.remove('error');

    try {
      const res = await fetch('/api/setup/key', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error ?? 'Fehler beim Speichern.');
      }
      hint.textContent = 'Gespeichert. Carlo ist bereit.';
      setTimeout(() => onDone(), 500);
    } catch (err) {
      hint.textContent = err.message ?? 'Unbekannter Fehler.';
      hint.classList.add('error');
    }
  });
}
