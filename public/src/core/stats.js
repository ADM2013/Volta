// Estatísticas do histórico (sem metas, rankings ou sequências: só um retrato do que foi feito).

export function startOfWeek(date) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  const diff = (d.getDay() + 6) % 7; // semana começa na segunda
  d.setDate(d.getDate() - diff);
  return d;
}

export function dayKey(ts) {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Quantidade de treinos por semana nas últimas `weeks` semanas (mais antiga primeiro). */
export function weeklyCounts(history, now = Date.now(), weeks = 8) {
  const thisWeek = startOfWeek(now).getTime();
  const out = [];
  for (let w = weeks - 1; w >= 0; w -= 1) {
    const start = new Date(thisWeek);
    start.setDate(start.getDate() - w * 7);
    const end = new Date(start);
    end.setDate(end.getDate() + 7);
    const count = history.filter((h) => h.startedAt >= start.getTime() && h.startedAt < end.getTime()).length;
    out.push({ start: start.getTime(), count });
  }
  return out;
}

/** Grade de calendário de um mês: semanas começando na segunda, com treinos por dia. */
export function monthGrid(history, year, month) {
  const byDay = new Map();
  for (const h of history) {
    const k = dayKey(h.startedAt);
    byDay.set(k, (byDay.get(k) || 0) + 1);
  }
  const first = new Date(year, month, 1);
  const lead = (first.getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells = [];
  for (let i = 0; i < lead; i += 1) cells.push(null);
  for (let d = 1; d <= daysInMonth; d += 1) {
    const k = dayKey(new Date(year, month, d).getTime());
    cells.push({ day: d, key: k, count: byDay.get(k) || 0 });
  }
  while (cells.length % 7) cells.push(null);
  return cells;
}

export function totals(history, now = Date.now()) {
  const weekStart = startOfWeek(now).getTime();
  const activeMs = history.reduce((sum, h) => sum + (h.activeMs || 0), 0);
  return {
    count: history.length,
    completed: history.filter((h) => h.completedAll).length,
    thisWeek: history.filter((h) => h.startedAt >= weekStart).length,
    activeMs,
  };
}
