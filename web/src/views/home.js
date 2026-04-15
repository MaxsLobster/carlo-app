// home view — linear-schwarz
// scaffold stub: briefing + input + 3 task placeholders.
// live data wiring lands in milestone 3.

export function renderHome(root) {
  root.innerHTML = `
    <header class="topbar">
      <span class="user" data-user-switch>max.</span>
      <span class="dot" aria-hidden="true"></span>
    </header>

    <p class="briefing">
      <span class="hello">Guten Morgen, Max.</span>
      Heute · <span data-briefing>lädt…</span>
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
      <div class="task"><span class="task-num">01</span><span class="task-title">Mit Valerie das Dachs-Buch lesen</span></div>
      <div class="task"><span class="task-num">02</span><span class="task-title">Mealprep-System einführen</span></div>
      <div class="task"><span class="task-num">03</span><span class="task-title">Anna-Onboarding für Carlo</span></div>
    </div>
  `;
}
