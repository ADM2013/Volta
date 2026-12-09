// Helpers de texto e formatação compartilhados pelo parser, pelo plano e pela interface.

/** Minúsculas e sem acentos, preservando o comprimento (para casar índices com o texto original). */
export function fold(s) {
  return String(s ?? '')
    .normalize('NFC')
    .split('')
    .map((c) => c.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().charAt(0) || c)
    .join('');
}

export function uid() {
  return Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
}

export function clampInt(value, min, max) {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return null;
  return Math.min(max, Math.max(min, n));
}

/** "30 s", "1 min", "1 min 30 s". */
export function formatDuration(seconds) {
  const s = Math.max(0, Math.round(seconds || 0));
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60);
  const r = s % 60;
  if (m >= 60) {
    const h = Math.floor(m / 60);
    const mm = m % 60;
    return mm ? `${h} h ${mm} min` : `${h} h`;
  }
  return r ? `${m} min ${r} s` : `${m} min`;
}

/** "00:30", "12:05", "1:02:03". Nunca negativo. */
export function formatClock(ms) {
  const total = Math.max(0, Math.ceil((ms || 0) / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

/** Duração aproximada para resumos: "≈ 24 min". */
export function formatApprox(seconds) {
  const m = Math.round((seconds || 0) / 60);
  if (m < 1) return `${Math.round(seconds || 0)} s`;
  if (m >= 60) return `${Math.floor(m / 60)} h ${m % 60 ? `${m % 60} min` : ''}`.trim();
  return `${m} min`;
}

export function plural(n, one, many) {
  return `${n} ${n === 1 ? one : many}`;
}

export const WEEKDAYS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
export const WEEKDAYS_SHORT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
export const MONTHS = [
  'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
  'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro',
];
