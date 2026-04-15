// Shared task-completion flow: optimistic UI + 5s undo window.
//
// Usage:
//   queueComplete('Title', { onCommit, onUndo })
//     → returns controller { cancel }
//
// On fire: POST /api/tasks/complete.
// On window hide with pending items: flush via sendBeacon so nothing is lost.

const UNDO_MS = 5000;
const pending = new Map(); // title → { timer, controller }

export function queueComplete(title, { onCommit, onUndo } = {}) {
  cancelPending(title); // idempotent: replace any prior pending

  const entry = {
    timer: null,
    onCommit,
    onUndo,
    committed: false,
  };

  entry.timer = setTimeout(async () => {
    if (entry.committed) return;
    entry.committed = true;
    pending.delete(title);
    try {
      await fetch('/api/tasks/complete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title }),
        keepalive: true,
      });
      onCommit?.(title);
    } catch {
      // swallow: if offline, the SW will retry on next visit
    }
  }, UNDO_MS);

  pending.set(title, entry);

  return {
    cancel: () => {
      cancelPending(title);
      onUndo?.(title);
    },
  };
}

export function cancelPending(title) {
  const entry = pending.get(title);
  if (!entry) return;
  clearTimeout(entry.timer);
  pending.delete(title);
}

// Flush any pending completions on page hide so we never lose a check.
// pagehide is the most reliable lifecycle event on iOS Safari + desktop.
window.addEventListener('pagehide', () => {
  for (const [title, entry] of pending.entries()) {
    if (entry.committed) continue;
    entry.committed = true;
    try {
      navigator.sendBeacon(
        '/api/tasks/complete',
        new Blob([JSON.stringify({ title })], { type: 'text/plain' }),
      );
    } catch {}
  }
  pending.clear();
});
