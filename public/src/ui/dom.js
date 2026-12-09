// Utilitários mínimos de renderização: template com escape automático, toasts e diálogos.

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, (c) => ESC[c]);
}

export function raw(str) {
  return { __html: String(str) };
}

function fmt(v) {
  if (v == null || v === false) return '';
  if (Array.isArray(v)) return v.map(fmt).join('');
  if (typeof v === 'object' && '__html' in v) return v.__html;
  return esc(v);
}

/** Template literal com escape: html`<p>${texto}</p>`. Devolve um objeto "raw" encadeável. */
export function html(strings, ...values) {
  let out = '';
  strings.forEach((s, i) => {
    out += s;
    if (i < values.length) out += fmt(values[i]);
  });
  return raw(out);
}

export function $(sel, root = document) {
  return root.querySelector(sel);
}

let toastTimer = null;
export function hideToast() {
  document.getElementById('toast')?.classList.remove('show');
}
export function toast(message, { tone = 'info', duration = 2600 } = {}) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = message;
  el.dataset.tone = tone;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), duration);
}

/** Confirmação acessível usando <dialog>. Resolve true/false. */
export function confirmDialog({ title, body = '', confirm = 'Confirmar', cancel = 'Cancelar', danger = false }) {
  return new Promise((resolve) => {
    const dlg = document.createElement('dialog');
    dlg.className = 'sheet confirm';
    dlg.innerHTML = html`
      <form method="dialog" class="sheet-body">
        <h2 class="sheet-title">${title}</h2>
        ${body ? html`<p class="muted">${body}</p>` : ''}
        <div class="sheet-actions">
          <button value="cancel" class="btn btn-secondary">${cancel}</button>
          <button value="ok" class="btn ${danger ? 'btn-danger' : 'btn-primary'}">${confirm}</button>
        </div>
      </form>`.__html;
    document.body.appendChild(dlg);
    dlg.addEventListener('close', () => {
      resolve(dlg.returnValue === 'ok');
      dlg.remove();
    });
    dlg.addEventListener('click', (e) => {
      if (e.target === dlg) dlg.close('cancel');
    });
    dlg.showModal();
    dlg.querySelector('button[value="ok"]').focus();
  });
}

/** Abre um <dialog> com conteúdo dado e devolve o elemento (fecha ao clicar fora). */
export function openSheet(content, { onClose, className = '' } = {}) {
  const dlg = document.createElement('dialog');
  dlg.className = `sheet ${className}`;
  dlg.innerHTML = content.__html ?? content;
  document.body.appendChild(dlg);
  dlg.addEventListener('close', () => {
    onClose?.(dlg.returnValue);
    dlg.remove();
  });
  dlg.addEventListener('click', (e) => {
    if (e.target === dlg) dlg.close('cancel');
  });
  dlg.showModal();
  const first = dlg.querySelector('[autofocus]') || dlg.querySelector('input, select, textarea, button');
  first?.focus();
  return dlg;
}

// Ícones (traço único, 24px)
const P = {
  play: '<path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.4-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5Z" fill="currentColor" stroke="none"/>',
  pause: '<rect x="6.5" y="5" width="3.6" height="14" rx="1.2" fill="currentColor" stroke="none"/><rect x="13.9" y="5" width="3.6" height="14" rx="1.2" fill="currentColor" stroke="none"/>',
  next: '<path d="M5 6l8 6-8 6V6Z" fill="currentColor" stroke="none"/><path d="M17 6v12"/>',
  prev: '<path d="M19 6l-8 6 8 6V6Z" fill="currentColor" stroke="none"/><path d="M7 6v12"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  up: '<path d="M6 15l6-6 6 6"/>',
  down: '<path d="M6 9l6 6 6-6"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16v4Z"/><path d="M13.5 6.5l4 4"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  home: '<path d="M4 11l8-6.5 8 6.5"/><path d="M6 10v9h12v-9"/>',
  chart: '<path d="M5 19V11M12 19V5M19 19v-6"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8"/>',
  trash: '<path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12"/>',
  paste: '<rect x="6" y="5" width="12" height="15" rx="2"/><path d="M9 5V4h6v1"/>',
  warn: '<path d="M12 4l9 16H3L12 4Z"/><path d="M12 10v4M12 17v.5"/>',
};

export function icon(name, size = 24) {
  return raw(`<svg class="icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${P[name] || ''}</svg>`);
}
