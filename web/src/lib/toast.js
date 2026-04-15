// Minimal toast: "Erledigt. Rückgängig" — auto-dismiss after N ms.
//
//   showUndoToast("Mit Valerie ...", {
//     onUndo: () => { ...restore task... },
//     duration: 5000,
//   });

const CONTAINER_ID = 'carlo-toasts';

function ensureContainer() {
  let el = document.getElementById(CONTAINER_ID);
  if (!el) {
    el = document.createElement('div');
    el.id = CONTAINER_ID;
    document.body.appendChild(el);
  }
  return el;
}

export function showUndoToast(taskTitle, { onUndo, duration = 5000 } = {}) {
  const container = ensureContainer();

  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.innerHTML = `
    <span class="toast-label">Erledigt.</span>
    <button type="button" class="toast-undo">Rückgängig</button>
  `;
  container.appendChild(toast);

  // kick off CSS enter animation next frame
  requestAnimationFrame(() => toast.classList.add('toast-in'));

  let dismissed = false;
  const dismiss = () => {
    if (dismissed) return;
    dismissed = true;
    toast.classList.remove('toast-in');
    toast.classList.add('toast-out');
    setTimeout(() => toast.remove(), 220);
  };

  const timer = setTimeout(dismiss, duration);

  toast.querySelector('.toast-undo').addEventListener('click', () => {
    clearTimeout(timer);
    dismiss();
    onUndo?.(taskTitle);
  });
}
