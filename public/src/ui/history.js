// Histórico: treinos feitos, frequência semanal e calendário. Sem metas nem sequências.

import { html, icon, confirmDialog, toast } from './dom.js';
import { weeklyCounts, monthGrid, totals, dayKey } from '../core/stats.js';
import { formatApprox, plural, MONTHS, WEEKDAYS } from '../core/text.js';

export const nav = true;

let view = null; // { year, month }
let selectedDay = null;

export function render(app) {
  const now = new Date();
  if (!view) view = { year: now.getFullYear(), month: now.getMonth() };
  const h = app.history;
  const t = totals(h, Date.now());
  const weeks = weeklyCounts(h, Date.now(), 8);
  const maxWeek = Math.max(1, ...weeks.map((w) => w.count));
  const cells = monthGrid(h, view.year, view.month);
  const todayKey = dayKey(Date.now());
  const list = selectedDay ? h.filter((x) => dayKey(x.startedAt) === selectedDay) : h;

  return html`
    <main class="screen history">
      <h1 class="page-title">Histórico</h1>
      ${!h.length ? html`
        <p class="empty big">Nada por aqui ainda. Os treinos que você terminar ou encerrar aparecem neste espaço, com data, duração e exercícios.</p>
        <a class="btn btn-primary" href="#/">Começar um treino</a>
      ` : html`
        <dl class="stats">
          <div><dt>Treinos registrados</dt><dd>${t.count}</dd></div>
          <div><dt>Nesta semana</dt><dd>${t.thisWeek}</dd></div>
          <div><dt>Tempo ativo total</dt><dd>${formatApprox(t.activeMs / 1000)}</dd></div>
        </dl>

        <section class="panel" aria-labelledby="freq-h">
          <h2 id="freq-h" class="panel-title">Frequência semanal</h2>
          <p class="hint">Treinos por semana nas últimas 8 semanas.</p>
          <ol class="weeks" aria-label="Treinos por semana">
            ${weeks.map((w, i) => html`
              <li class="week ${i === weeks.length - 1 ? 'current' : ''} ${w.count ? '' : 'zero'}" aria-label="Semana de ${shortDay(w.start)}: ${plural(w.count, 'treino', 'treinos')}">
                <span class="week-count" aria-hidden="true">${w.count || ''}</span>
                <span class="week-bar" style="--h:${(w.count / maxWeek).toFixed(3)}" aria-hidden="true"></span>
                <span class="week-label" aria-hidden="true">${i === weeks.length - 1 ? 'Esta' : shortDay(w.start)}</span>
              </li>`)}
          </ol>
        </section>

        <section class="panel" aria-labelledby="cal-h">
          <div class="cal-head">
            <button class="icon-btn" data-action="month" data-dir="-1" aria-label="Mês anterior">${icon('back', 20)}</button>
            <h2 id="cal-h" class="panel-title">${MONTHS[view.month]} de ${view.year}</h2>
            <button class="icon-btn flip" data-action="month" data-dir="1" aria-label="Próximo mês">${icon('back', 20)}</button>
          </div>
          <div class="calendar" role="grid" aria-labelledby="cal-h">
            <div class="cal-row cal-weekdays" role="row">${['S', 'T', 'Q', 'Q', 'S', 'S', 'D'].map((d, i) => html`<span role="columnheader" aria-label="${WEEKDAYS[(i + 1) % 7]}">${d}</span>`)}</div>
            ${chunk(cells, 7).map((row) => html`
              <div class="cal-row" role="row">
                ${row.map((c) => c ? html`
                  <button role="gridcell" class="cal-day ${c.count ? 'has' : ''} ${c.key === todayKey ? 'today' : ''} ${c.key === selectedDay ? 'sel' : ''}"
                    data-action="pick-day" data-key="${c.key}" ${c.count ? '' : 'tabindex="-1"'}
                    aria-label="${c.day} de ${MONTHS[view.month]}${c.count ? `, ${plural(c.count, 'treino', 'treinos')}` : ''}">${c.day}</button>`
                  : html`<span class="cal-day blank" role="gridcell"></span>`)}
              </div>`)}
          </div>
        </section>

        <section aria-labelledby="list-h">
          <div class="section-head">
            <h2 id="list-h" class="section-title">${selectedDay ? `Treinos em ${formatKey(selectedDay)}` : 'Todos os treinos'}</h2>
            ${selectedDay ? html`<button class="link" data-action="clear-day">Mostrar todos</button>` : ''}
          </div>
          <ul class="sessions">
            ${list.map((x) => html`
              <li class="session">
                <details>
                  <summary>
                    <span class="session-title">${x.title}</span>
                    <span class="session-sub">${longDate(x.startedAt)}, ${formatApprox(x.activeMs / 1000)}${x.intensity === 'light' ? ', leve' : ''}${x.completedAll ? '' : ', encerrado antes do fim'}</span>
                  </summary>
                  <div class="session-body">
                    <p class="muted">${x.workDone} de ${x.workSteps} etapas de exercício feitas.</p>
                    ${x.exercises?.length ? html`<ul>${x.exercises.map((e) => html`<li><span>${e.name}</span><span class="muted">${e.times > 1 ? `${e.times}×` : ''}</span></li>`)}</ul>` : ''}
                    <button class="btn btn-danger-ghost btn-small" data-action="delete-entry" data-id="${x.id}">${icon('trash', 16)}<span>Apagar registro</span></button>
                  </div>
                </details>
              </li>`)}
          </ul>
        </section>
      `}
    </main>`;
}

function chunk(arr, n) {
  const out = [];
  for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n));
  return out;
}

function shortDay(ts) {
  const d = new Date(ts);
  return `${d.getDate()}/${d.getMonth() + 1}`;
}

function longDate(ts) {
  const d = new Date(ts);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${WEEKDAYS[d.getDay()]}, ${d.getDate()} de ${MONTHS[d.getMonth()]}, ${hh}:${mm}`;
}

function formatKey(key) {
  const [y, m, d] = key.split('-').map(Number);
  return `${d} de ${MONTHS[m - 1]}${y !== new Date().getFullYear() ? ` de ${y}` : ''}`;
}

export const actions = {
  month(app, el) {
    const dir = Number(el.dataset.dir);
    const d = new Date(view.year, view.month + dir, 1);
    view = { year: d.getFullYear(), month: d.getMonth() };
    app.render();
  },
  'pick-day'(app, el) {
    if (!el.classList.contains('has')) return;
    selectedDay = selectedDay === el.dataset.key ? null : el.dataset.key;
    app.render();
  },
  'clear-day'(app) {
    selectedDay = null;
    app.render();
  },
  async 'delete-entry'(app, el) {
    const ok = await confirmDialog({ title: 'Apagar este registro?', confirm: 'Apagar', danger: true });
    if (!ok) return;
    app.storage.deleteHistory(el.dataset.id);
    app.refreshHistory();
    app.render();
    toast('Registro apagado.');
  },
};
