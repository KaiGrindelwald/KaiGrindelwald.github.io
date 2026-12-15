// Accessible modal used by both views: focus trap-lite, Esc / B / backdrop to close.

let open: HTMLElement | null = null;
let lastFocus: HTMLElement | null = null;
let onCloseCb: (() => void) | null = null;

export function showModal(html: string, opts: { skin?: 'game' | 'plain'; label?: string; onClose?: () => void } = {}) {
  closeModal();
  lastFocus = document.activeElement as HTMLElement;
  const wrap = document.createElement('div');
  const light = (opts.skin || 'plain') === 'plain' && localStorage.getItem('kb_theme') === 'light';
  wrap.className = `modal ${opts.skin || 'plain'}${light ? ' light' : ''}`;
  wrap.setAttribute('role', 'dialog');
  wrap.setAttribute('aria-modal', 'true');
  wrap.setAttribute('aria-label', opts.label || 'Details');
  wrap.innerHTML = `<div class="sheet" tabindex="-1">${html}<button class="close" type="button" aria-label="Close">✕</button></div>`;
  wrap.addEventListener('click', (e) => {
    if (e.target === wrap || (e.target as HTMLElement).closest('.close')) closeModal();
  });
  document.body.appendChild(wrap);
  open = wrap;
  onCloseCb = opts.onClose || null;
  (wrap.querySelector('.sheet') as HTMLElement).focus();
}

export function closeModal() {
  if (!open) return false;
  open.remove();
  open = null;
  lastFocus?.focus?.();
  const cb = onCloseCb;
  onCloseCb = null;
  cb?.();
  return true;
}

export const modalOpen = () => !!open;

window.addEventListener('keydown', (e) => {
  if (open && (e.key === 'Escape' || e.code === 'KeyX' || e.code === 'Backspace')) {
    e.preventDefault();
    e.stopImmediatePropagation();
    closeModal();
  }
}, true);
