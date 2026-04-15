// Touch-based pull-to-refresh. Attached to a root element.
// Fires onRefresh() when the user pulls >TRIGGER_PX from scrollY=0.

const TRIGGER_PX = 72;
const MAX_DRAG_PX = 110;
const SPIN_MIN_MS = 400;

export function wirePullToRefresh(root, onRefresh) {
  let startY = null;
  let currentDy = 0;
  let armed = false;
  let spinner = null;

  const ensureSpinner = () => {
    if (spinner) return spinner;
    spinner = document.createElement('div');
    spinner.className = 'pull-indicator';
    spinner.innerHTML = '<span class="pull-dot"></span>';
    root.prepend(spinner);
    return spinner;
  };

  const clearSpinner = () => {
    if (!spinner) return;
    spinner.remove();
    spinner = null;
  };

  const onTouchStart = (e) => {
    if (window.scrollY > 0) return;
    startY = e.touches[0].clientY;
    currentDy = 0;
    armed = true;
  };

  const onTouchMove = (e) => {
    if (!armed || startY == null) return;
    const dy = e.touches[0].clientY - startY;
    if (dy <= 0) return;
    currentDy = Math.min(dy, MAX_DRAG_PX);
    const s = ensureSpinner();
    s.style.setProperty('--pull-progress', (currentDy / TRIGGER_PX).toFixed(2));
    s.style.transform = `translateY(${currentDy * 0.5}px)`;
  };

  const onTouchEnd = async () => {
    const wasArmed = armed;
    armed = false;
    startY = null;
    if (!wasArmed) return;

    if (currentDy < TRIGGER_PX) {
      clearSpinner();
      return;
    }

    const s = ensureSpinner();
    s.classList.add('spinning');
    s.style.transform = 'translateY(24px)';

    const started = Date.now();
    try { await onRefresh(); } catch {}
    const elapsed = Date.now() - started;
    if (elapsed < SPIN_MIN_MS) {
      await new Promise((r) => setTimeout(r, SPIN_MIN_MS - elapsed));
    }
    s.classList.remove('spinning');
    s.style.transform = 'translateY(0)';
    await new Promise((r) => setTimeout(r, 180));
    clearSpinner();
  };

  root.addEventListener('touchstart', onTouchStart, { passive: true });
  root.addEventListener('touchmove', onTouchMove, { passive: true });
  root.addEventListener('touchend', onTouchEnd, { passive: true });
  root.addEventListener('touchcancel', () => {
    armed = false;
    startY = null;
    clearSpinner();
  }, { passive: true });
}
