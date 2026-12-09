// Revisão e edição do treino interpretado, antes de começar.

import { html, icon, toast, confirmDialog, openSheet } from './dom.js';
import { buildPlan, quantityLabel, resolveRounds } from '../core/plan.js';
import { newExercise, LIMITS } from '../core/parser.js';
import { historyEntry } from '../core/engine.js';
import { unlockAudio } from './feedback.js';
import { uid, formatDuration, formatApprox, plural, WEEKDAYS_SHORT, WEEKDAYS } from '../core/text.js';

export const nav = false;

const INTENSITY_LABEL = { normal: 'Normal', light: 'Leve', rest: 'Descanso' };

function dayEntry(draft) {
  return draft.day == null ? null : (draft.workout.schedule || []).find((s) => s.day === draft.day) || null;
}

function isRestDay(draft) {
  return dayEntry(draft)?.intensity === 'rest';
}

function hasRanges(w) {
  return w.blocks.some((b) => b.roundsMax || b.exercises.some((e) => e.repsMax || e.durationMax));
}

export function render(app) {
  const d = app.draft;
  const w = d.workout;
  const intensity = d.intensity || 'normal';
  const plan = buildPlan(w, { intensity, settings: app.settings });
  const restDay = isRestDay(d);
  const warnings = (w.warnings || []).filter(Boolean);
  const showIntensity = (w.schedule || []).length || hasRanges(w) || app.settings.lightReduction > 0;
  const exCount = w.blocks.reduce((n, b) => n + b.exercises.length, 0);

  return html`
    <main class="screen review">
      <header class="topbar">
        <button class="btn btn-ghost btn-small" data-action="home">${icon('back', 20)}<span>Início</span></button>
        <button class="btn btn-ghost btn-small" data-action="save">${d.savedAt ? 'Salvo' : 'Salvar treino'}</button>
      </header>

      <h1 class="visually-hidden">Revisar treino</h1>
      <label class="visually-hidden" for="title">Nome do treino</label>
      <textarea id="title" class="title-input" rows="1" data-change="title" data-input="title-grow" maxlength="80" autocomplete="off" spellcheck="false" data-autofocus>${w.title}</textarea>

      ${warnings.length && !d.dismissedWarnings ? html`
        <section class="notice" aria-labelledby="warn-h">
          <h2 id="warn-h" class="notice-title">${icon('warn', 20)}<span>Confira ${warnings.length === 1 ? 'um ponto' : `${warnings.length} pontos`} antes de começar</span></h2>
          <ul>
            ${warnings.map((x) => html`<li>${x.message}${x.exerciseId ? html` <button class="link" data-action="edit-exercise" data-ex="${x.exerciseId}">Editar</button>` : x.blockId ? html` <button class="link" data-action="edit-block" data-block="${x.blockId}">Editar</button>` : ''}</li>`)}
          </ul>
          <button class="btn btn-secondary btn-small" data-action="dismiss-warnings">Entendi</button>
        </section>` : ''}

      ${(w.schedule || []).length ? html`
        <section class="panel" aria-labelledby="day-h">
          <h2 id="day-h" class="panel-title">Qual dia você está fazendo?</h2>
          <div class="days" role="radiogroup" aria-labelledby="day-h">
            ${orderedSchedule(w.schedule).map((s) => html`
              <button role="radio" aria-checked="${String(d.day === s.day)}" class="day ${d.day === s.day ? 'on' : ''} ${s.intensity === 'rest' ? 'is-rest' : ''}"
                data-action="day" data-day="${s.day}" aria-label="${WEEKDAYS[s.day]}: ${s.text || INTENSITY_LABEL[s.intensity] || ''}">
                <span class="day-name">${WEEKDAYS_SHORT[s.day]}</span>
                <span class="day-int">${INTENSITY_LABEL[s.intensity] || '—'}</span>
              </button>`)}
          </div>
          ${restDay ? html`<p class="rest-day">${WEEKDAYS[d.day]} é dia de descanso no seu plano${dayEntry(d).text && dayEntry(d).text.toLowerCase() !== 'descanso' ? html` (${dayEntry(d).text})` : ''}. Escolha outro dia se quiser treinar.</p>` : ''}
        </section>` : ''}

      ${showIntensity && !restDay ? html`
        <section class="panel" aria-labelledby="int-h">
          <h2 id="int-h" class="panel-title">Intensidade</h2>
          <div class="segmented" role="radiogroup" aria-labelledby="int-h">
            ${['normal', 'light'].map((k) => html`<button role="radio" aria-checked="${String(intensity === k)}" class="${intensity === k ? 'on' : ''}" data-action="intensity" data-value="${k}">${INTENSITY_LABEL[k]}</button>`)}
          </div>
          <p class="hint">${intensity === 'light'
            ? html`Leve usa o menor valor de cada faixa${app.settings.lightReduction ? ` e reduz tempos e repetições em ${app.settings.lightReduction}%` : ''}.`
            : 'Normal usa o maior valor de cada faixa, como "2 a 3 voltas".'}</p>
          ${intensity === 'light' ? html`
            <label class="inline-field">
              <span>Reduzir tempos e repetições</span>
              <select data-change="reduction">
                ${[0, 10, 20, 30, 40, 50].map((p) => html`<option value="${p}" ${app.settings.lightReduction === p ? 'selected' : ''}>${p ? `${p}%` : 'Não reduzir'}</option>`)}
              </select>
            </label>` : ''}
        </section>` : ''}

      ${restDay ? '' : html`
        <p class="summary">
          ${plural(exCount, 'exercício', 'exercícios')} em ${plural(w.blocks.length, 'bloco', 'blocos')}.
          ${plan.summary.timedSeconds ? html`Cerca de ${formatApprox(plan.summary.timedSeconds)} de cronômetro, contando descansos` : ''}${plan.summary.repsSteps ? html`${plan.summary.timedSeconds ? ', mais' : ''} ${plural(plan.summary.repsSteps, 'série', 'séries')} por repetição no seu ritmo` : ''}.
        </p>
        <p class="defaults">
          Descanso padrão: ${formatDuration(app.settings.restExercise)} entre exercícios e ${formatDuration(app.settings.restRound)} entre voltas.
          <button class="link" data-action="edit-defaults">Alterar</button>
        </p>

        ${w.blocks.map((b, bi) => renderBlock(app, b, bi, intensity))}

        <button class="btn btn-ghost btn-block add-block" data-action="add-block">${icon('plus', 20)}<span>Adicionar bloco</span></button>
      `}

      ${(w.notes || []).length ? html`
        <section class="notes" aria-labelledby="notes-h">
          <h2 id="notes-h" class="section-title">Observações do treino</h2>
          <ul>${w.notes.map((n) => html`<li>${n}</li>`)}</ul>
        </section>` : ''}

      <div class="start-bar">
        <button class="btn btn-primary btn-block btn-xl" data-action="start" ${restDay || !plan.steps.length ? 'disabled' : ''}>COMEÇAR TREINO</button>
      </div>
    </main>`;
}

function growTitle(el) {
  if (CSS.supports?.('field-sizing', 'content')) return;
  el.style.height = 'auto';
  el.style.height = `${el.scrollHeight}px`;
}

export function mount(root) {
  const t = root.querySelector('#title');
  if (!t) return;
  growTitle(t);
  t.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      t.blur();
    }
  });
}

function orderedSchedule(schedule) {
  return [...schedule].sort((a, b) => ((a.day + 6) % 7) - ((b.day + 6) % 7));
}

function restText(app, w, b) {
  const ex = b.restBetweenExercises ?? w.defaultRestExercise ?? null;
  const rd = b.restBetweenRounds ?? w.defaultRestRound ?? null;
  const parts = [`${formatDuration(ex ?? app.settings.restExercise)} entre exercícios${ex == null ? ' (padrão)' : ''}`];
  if (resolveRounds(b, 'normal') > 1) parts.push(`${formatDuration(rd ?? app.settings.restRound)} entre voltas${rd == null ? ' (padrão)' : ''}`);
  return `Descanso: ${parts.join(', ')}`;
}

function renderBlock(app, b, bi, intensity) {
  const w = app.draft.workout;
  const rounds = resolveRounds(b, intensity);
  const warnIds = new Set((w.warnings || []).map((x) => x.exerciseId).filter(Boolean));
  return html`
    <section class="block" aria-labelledby="b-${b.id}">
      <header class="block-head">
        <div>
          <h2 id="b-${b.id}" class="block-name">${b.name}</h2>
          <p class="block-meta">
            ${b.roundsMax ? `${b.rounds} a ${b.roundsMax} voltas, hoje ${rounds}` : plural(b.rounds, 'volta', 'voltas')}
          </p>
        </div>
        <button class="btn btn-ghost btn-small" data-action="edit-block" data-block="${b.id}" aria-label="Editar bloco ${b.name}">${icon('edit', 18)}<span>Bloco</span></button>
      </header>
      <p class="block-rest">${restText(app, w, b)}</p>
      ${b.exercises.length ? html`
        <ol class="exercises">
          ${b.exercises.map((e, i) => html`
            <li class="exercise ${warnIds.has(e.id) ? 'has-warn' : ''}">
              <button class="exercise-main" data-action="edit-exercise" data-ex="${e.id}" aria-label="Editar ${e.name}, ${quantityLabel(e, intensity, app.settings)}">
                <span class="exercise-name">${e.name}</span>
                <span class="exercise-qty">${quantityLabel(e, intensity, app.settings)}</span>
                ${e.restAfter != null ? html`<span class="exercise-extra">Descanso depois: ${formatDuration(e.restAfter)}</span>` : ''}
                ${e.notes ? html`<span class="exercise-extra">${e.notes}</span>` : ''}
              </button>
              <span class="reorder">
                <button class="icon-btn" data-action="move-ex" data-ex="${e.id}" data-dir="-1" aria-label="Mover ${e.name} para cima" ${i === 0 ? 'disabled' : ''}>${icon('up', 20)}</button>
                <button class="icon-btn" data-action="move-ex" data-ex="${e.id}" data-dir="1" aria-label="Mover ${e.name} para baixo" ${i === b.exercises.length - 1 ? 'disabled' : ''}>${icon('down', 20)}</button>
              </span>
            </li>`)}
        </ol>` : html`<p class="empty">Nenhum exercício neste bloco ainda.</p>`}
      ${b.notes.length ? html`<ul class="block-notes">${b.notes.map((n) => html`<li>${n}</li>`)}</ul>` : ''}
      <button class="btn btn-ghost btn-small add-ex" data-action="add-exercise" data-block="${b.id}">${icon('plus', 18)}<span>Adicionar exercício</span></button>
    </section>`;
}

// ---------------------------------------------------------------------------
// Mutações

function mutate(app, fn) {
  const draft = structuredClone(app.draft);
  fn(draft.workout, draft);
  draft.savedAt = null;
  app.setDraft(draft);
  app.render();
}

function findExercise(w, id) {
  for (const b of w.blocks) {
    const i = b.exercises.findIndex((e) => e.id === id);
    if (i >= 0) return { block: b, index: i, exercise: b.exercises[i] };
  }
  return null;
}

const num = (v) => {
  if (v === '' || v == null) return null;
  const n = Number(String(v).replace(',', '.'));
  return Number.isFinite(n) ? n : NaN;
};

function exerciseSheet(app, ex, blockId, isNew) {
  const isTime = ex.mode === 'time';
  const dur = ex.duration || 0;
  return html`
    <form class="sheet-body" data-submit="save-exercise" data-ex="${ex.id}" data-block="${blockId}" data-new="${isNew ? '1' : ''}" novalidate>
      <h2 class="sheet-title">${isNew ? 'Novo exercício' : 'Editar exercício'}</h2>
      <label class="field"><span>Nome</span>
        <input name="name" value="${ex.name}" required maxlength="80" autocomplete="off" ${isNew ? 'autofocus' : ''}>
      </label>
      <fieldset class="field">
        <legend>Como medir</legend>
        <div class="segmented">
          <label class="${isTime ? 'on' : ''}"><input type="radio" name="mode" value="time" ${isTime ? 'checked' : ''} data-change="mode-toggle"> Tempo</label>
          <label class="${!isTime ? 'on' : ''}"><input type="radio" name="mode" value="reps" ${!isTime ? 'checked' : ''} data-change="mode-toggle"> Repetições</label>
        </div>
      </fieldset>
      <div class="mode-time" ${isTime ? '' : 'hidden'}>
        <div class="field-row">
          <label class="field"><span>Minutos</span><input name="dmin" type="number" inputmode="numeric" min="0" max="180" value="${dur ? Math.floor(dur / 60) : ''}"></label>
          <label class="field"><span>Segundos</span><input name="dsec" type="number" inputmode="numeric" min="0" max="59" value="${dur ? dur % 60 : ''}"></label>
        </div>
        ${ex.durationMax ? html`<p class="hint">O texto dizia de ${formatDuration(ex.duration)} a ${formatDuration(ex.durationMax)}. Se mudar a duração, a faixa é substituída.</p>` : ''}
      </div>
      <div class="mode-reps" ${isTime ? 'hidden' : ''}>
        <div class="field-row">
          <label class="field"><span>Repetições</span><input name="reps" type="number" inputmode="numeric" min="1" max="${LIMITS.repsMax}" value="${ex.reps ?? ''}" placeholder="Livre"></label>
          <label class="field"><span>Até (opcional)</span><input name="repsMax" type="number" inputmode="numeric" min="1" max="${LIMITS.repsMax}" value="${ex.repsMax ?? ''}"></label>
        </div>
        <p class="hint">Exercícios por repetição não têm cronômetro: você toca em "Concluir exercício" ao terminar.</p>
      </div>
      <label class="check"><input type="checkbox" name="perSide" ${ex.perSide ? 'checked' : ''}> <span>Por lado (cada lado faz a quantidade)</span></label>
      <div class="field-row">
        <label class="field"><span>Séries</span><input name="sets" type="number" inputmode="numeric" min="1" max="${LIMITS.setsMax}" value="${ex.sets ?? 1}"></label>
        <label class="field"><span>Descanso depois (s)</span><input name="restAfter" type="number" inputmode="numeric" min="0" max="${LIMITS.restMax}" value="${ex.restAfter ?? ''}" placeholder="Padrão"></label>
      </div>
      <label class="field"><span>Observações</span><textarea name="notes" rows="2" maxlength="300">${ex.notes || ''}</textarea></label>
      <p class="field-error" role="alert" hidden></p>
      <div class="sheet-actions">
        ${isNew ? '' : html`<button type="button" class="btn btn-danger-ghost" data-action="delete-exercise" data-ex="${ex.id}">${icon('trash', 18)}<span>Excluir</span></button>`}
        <span class="spacer"></span>
        <button type="button" class="btn btn-secondary" data-action="close-sheet">Cancelar</button>
        <button type="submit" class="btn btn-primary">Salvar</button>
      </div>
    </form>`;
}

function blockSheet(app, b, index, count) {
  return html`
    <form class="sheet-body" data-submit="save-block" data-block="${b.id}" novalidate>
      <h2 class="sheet-title">Editar bloco</h2>
      <label class="field"><span>Nome</span><input name="name" value="${b.name}" maxlength="60" autocomplete="off"></label>
      <div class="field-row">
        <label class="field"><span>Voltas</span><input name="rounds" type="number" inputmode="numeric" min="1" max="${LIMITS.roundsMax}" value="${b.rounds}"></label>
        <label class="field"><span>Até (opcional)</span><input name="roundsMax" type="number" inputmode="numeric" min="1" max="${LIMITS.roundsMax}" value="${b.roundsMax ?? ''}"></label>
      </div>
      <div class="field-row">
        <label class="field"><span>Descanso entre exercícios (s)</span><input name="restEx" type="number" inputmode="numeric" min="0" max="${LIMITS.restMax}" value="${b.restBetweenExercises ?? ''}" placeholder="Padrão: ${app.settings.restExercise}"></label>
        <label class="field"><span>Descanso entre voltas (s)</span><input name="restRound" type="number" inputmode="numeric" min="0" max="${LIMITS.restMax}" value="${b.restBetweenRounds ?? ''}" placeholder="Padrão: ${app.settings.restRound}"></label>
      </div>
      <p class="hint">Deixe em branco para usar o padrão. Use 0 para não descansar.</p>
      <div class="field-row">
        <button type="button" class="btn btn-secondary" data-action="move-block" data-block="${b.id}" data-dir="-1" ${index === 0 ? 'disabled' : ''}>${icon('up', 18)}<span>Subir</span></button>
        <button type="button" class="btn btn-secondary" data-action="move-block" data-block="${b.id}" data-dir="1" ${index === count - 1 ? 'disabled' : ''}>${icon('down', 18)}<span>Descer</span></button>
      </div>
      <p class="field-error" role="alert" hidden></p>
      <div class="sheet-actions">
        <button type="button" class="btn btn-danger-ghost" data-action="delete-block" data-block="${b.id}">${icon('trash', 18)}<span>Excluir bloco</span></button>
        <span class="spacer"></span>
        <button type="button" class="btn btn-secondary" data-action="close-sheet">Cancelar</button>
        <button type="submit" class="btn btn-primary">Salvar</button>
      </div>
    </form>`;
}

function defaultsSheet(app) {
  const s = app.settings;
  return html`
    <form class="sheet-body" data-submit="save-defaults" novalidate>
      <h2 class="sheet-title">Descanso padrão</h2>
      <p class="muted">Usado sempre que o treino não diz quanto descansar.</p>
      <div class="field-row">
        <label class="field"><span>Entre exercícios (s)</span><input name="restExercise" type="number" inputmode="numeric" min="0" max="${LIMITS.restMax}" value="${s.restExercise}" autofocus></label>
        <label class="field"><span>Entre voltas (s)</span><input name="restRound" type="number" inputmode="numeric" min="0" max="${LIMITS.restMax}" value="${s.restRound}"></label>
      </div>
      <label class="field"><span>Pausa para trocar de lado (s)</span><input name="sideSwitch" type="number" inputmode="numeric" min="0" max="60" value="${s.sideSwitch}"></label>
      <p class="field-error" role="alert" hidden></p>
      <div class="sheet-actions">
        <span class="spacer"></span>
        <button type="button" class="btn btn-secondary" data-action="close-sheet">Cancelar</button>
        <button type="submit" class="btn btn-primary">Salvar</button>
      </div>
    </form>`;
}

function formError(form, msg) {
  const el = form.querySelector('.field-error');
  el.textContent = msg;
  el.hidden = !msg;
  if (msg) el.scrollIntoView({ block: 'nearest' });
}

function intIn(value, min, max) {
  return Number.isInteger(value) && value >= min && value <= max;
}

export const actions = {
  home(app) {
    app.go('home');
  },
  'title-grow'(app, el) {
    growTitle(el);
  },
  title(app, el) {
    const t = el.value.replace(/\s+/g, ' ').trim();
    if (!t) {
      el.value = app.draft.workout.title;
      return;
    }
    const draft = structuredClone(app.draft);
    draft.workout.title = t.slice(0, 80);
    draft.savedAt = null;
    app.setDraft(draft);
  },
  save(app) {
    const draft = structuredClone(app.draft);
    if (app.saveWorkout(draft.workout)) {
      draft.savedAt = Date.now();
      app.setDraft(draft);
      app.render();
      toast('Treino salvo.');
    }
  },
  'dismiss-warnings'(app) {
    mutate(app, (w, d) => {
      d.dismissedWarnings = true;
    });
  },
  day(app, el) {
    const day = Number(el.dataset.day);
    mutate(app, (w, d) => {
      d.day = d.day === day ? null : day;
      const e = (w.schedule || []).find((s) => s.day === d.day);
      if (e && e.intensity !== 'rest') d.intensity = e.intensity === 'light' ? 'light' : 'normal';
    });
  },
  intensity(app, el) {
    mutate(app, (w, d) => {
      d.intensity = el.dataset.value === 'light' ? 'light' : 'normal';
    });
  },
  reduction(app, el) {
    app.saveSettings({ lightReduction: Math.min(90, Math.max(0, Number(el.value) || 0)) });
    app.render();
  },
  'edit-defaults'(app) {
    openSheet(defaultsSheet(app));
  },
  'save-defaults'(app, form) {
    const f = new FormData(form);
    const re = num(f.get('restExercise'));
    const rr = num(f.get('restRound'));
    const sw = num(f.get('sideSwitch'));
    if (!intIn(re, 0, LIMITS.restMax) || !intIn(rr, 0, LIMITS.restMax)) return formError(form, `Use segundos inteiros entre 0 e ${LIMITS.restMax}.`);
    if (!intIn(sw, 0, 60)) return formError(form, 'A pausa para trocar de lado vai de 0 a 60 segundos.');
    app.saveSettings({ restExercise: re, restRound: rr, sideSwitch: sw });
    form.closest('dialog').close('ok');
    app.render();
  },
  'close-sheet'(app, el) {
    el.closest('dialog')?.close('cancel');
  },
  'mode-toggle'(app, el) {
    const form = el.closest('form');
    const isTime = el.value === 'time';
    form.querySelector('.mode-time').hidden = !isTime;
    form.querySelector('.mode-reps').hidden = isTime;
    form.querySelectorAll('.segmented label').forEach((l) => l.classList.toggle('on', l.querySelector('input').checked));
  },
  'edit-exercise'(app, el) {
    const found = findExercise(app.draft.workout, el.dataset.ex);
    if (!found) return;
    openSheet(exerciseSheet(app, found.exercise, found.block.id, false));
  },
  'add-exercise'(app, el) {
    const ex = newExercise({ name: '', mode: 'reps' });
    openSheet(exerciseSheet(app, ex, el.dataset.block, true));
  },
  'save-exercise'(app, form) {
    const f = new FormData(form);
    const name = String(f.get('name') || '').trim();
    if (!name) return formError(form, 'Dê um nome ao exercício.');
    const mode = f.get('mode') === 'time' ? 'time' : 'reps';
    const sets = num(f.get('sets')) ?? 1;
    const restAfter = num(f.get('restAfter'));
    if (!intIn(sets, 1, LIMITS.setsMax)) return formError(form, `Séries vai de 1 a ${LIMITS.setsMax}.`);
    if (restAfter !== null && !intIn(restAfter, 0, LIMITS.restMax)) return formError(form, `Descanso em segundos, de 0 a ${LIMITS.restMax}.`);
    const patch = { name: name.slice(0, 80), mode, perSide: f.get('perSide') === 'on', sets: sets > 1 ? sets : null, restAfter, restBetweenSets: restAfter, notes: String(f.get('notes') || '').trim().slice(0, 300) };
    if (mode === 'time') {
      const m = num(f.get('dmin')) ?? 0;
      const s = num(f.get('dsec')) ?? 0;
      if (!intIn(m, 0, 180) || !intIn(s, 0, 59)) return formError(form, 'Use minutos de 0 a 180 e segundos de 0 a 59.');
      const total = m * 60 + s;
      if (total < 1) return formError(form, 'Informe a duração do exercício.');
      patch.duration = total;
      patch.reps = null;
      patch.repsMax = null;
    } else {
      const reps = num(f.get('reps'));
      const repsMax = num(f.get('repsMax'));
      if (reps !== null && !intIn(reps, 1, LIMITS.repsMax)) return formError(form, `Repetições de 1 a ${LIMITS.repsMax}, ou deixe em branco.`);
      if (repsMax !== null && (!intIn(repsMax, 1, LIMITS.repsMax) || reps === null || repsMax < reps)) return formError(form, 'O "até" precisa ser maior que as repetições.');
      patch.reps = reps;
      patch.repsMax = repsMax !== null && repsMax > reps ? repsMax : null;
      patch.duration = null;
      patch.durationMax = null;
    }
    const exId = form.dataset.ex;
    const blockId = form.dataset.block;
    const isNew = form.dataset.new === '1';
    form.closest('dialog').close('ok');
    mutate(app, (w) => {
      if (isNew) {
        const b = w.blocks.find((x) => x.id === blockId);
        b?.exercises.push(newExercise({ ...patch, id: exId }));
        return;
      }
      const found = findExercise(w, exId);
      if (!found) return;
      const prev = found.exercise;
      if (mode === 'time' && prev.mode === 'time' && prev.duration === patch.duration) patch.durationMax = prev.durationMax;
      else if (mode === 'time') patch.durationMax = null;
      found.block.exercises[found.index] = { ...prev, ...patch };
      w.warnings = (w.warnings || []).filter((x) => x.exerciseId !== exId);
    });
    toast(isNew ? 'Exercício adicionado.' : 'Exercício atualizado.');
  },
  async 'delete-exercise'(app, el) {
    const id = el.dataset.ex;
    const found = findExercise(app.draft.workout, id);
    if (!found) return;
    el.closest('dialog')?.close('cancel');
    const ok = await confirmDialog({ title: `Excluir "${found.exercise.name}"?`, confirm: 'Excluir', danger: true });
    if (!ok) return;
    mutate(app, (w) => {
      const f = findExercise(w, id);
      f.block.exercises.splice(f.index, 1);
      w.warnings = (w.warnings || []).filter((x) => x.exerciseId !== id);
    });
  },
  'move-ex'(app, el) {
    const id = el.dataset.ex;
    const dir = Number(el.dataset.dir);
    mutate(app, (w) => {
      const f = findExercise(w, id);
      const j = f.index + dir;
      if (j < 0 || j >= f.block.exercises.length) return;
      const list = f.block.exercises;
      [list[f.index], list[j]] = [list[j], list[f.index]];
    });
    requestAnimationFrame(() => document.querySelector(`[data-action="move-ex"][data-ex="${id}"][data-dir="${dir}"]:not([disabled])`)?.focus());
  },
  'edit-block'(app, el) {
    const w = app.draft.workout;
    const i = w.blocks.findIndex((b) => b.id === el.dataset.block);
    if (i < 0) return;
    openSheet(blockSheet(app, w.blocks[i], i, w.blocks.length));
  },
  'add-block'(app) {
    const id = uid();
    mutate(app, (w) => {
      w.blocks.push({ id, name: 'Novo bloco', kind: 'main', rounds: 1, roundsMax: null, restBetweenExercises: null, restBetweenRounds: null, restBetweenSets: null, notes: [], exercises: [] });
    });
    const w = app.draft.workout;
    openSheet(blockSheet(app, w.blocks.at(-1), w.blocks.length - 1, w.blocks.length));
  },
  'save-block'(app, form) {
    const f = new FormData(form);
    const rounds = num(f.get('rounds'));
    const roundsMax = num(f.get('roundsMax'));
    const restEx = num(f.get('restEx'));
    const restRound = num(f.get('restRound'));
    if (!intIn(rounds, 1, LIMITS.roundsMax)) return formError(form, `Voltas de 1 a ${LIMITS.roundsMax}.`);
    if (roundsMax !== null && (!intIn(roundsMax, 1, LIMITS.roundsMax) || roundsMax < rounds)) return formError(form, 'O "até" precisa ser maior ou igual às voltas.');
    for (const r of [restEx, restRound]) if (r !== null && !intIn(r, 0, LIMITS.restMax)) return formError(form, `Descanso em segundos, de 0 a ${LIMITS.restMax}.`);
    const id = form.dataset.block;
    form.closest('dialog').close('ok');
    mutate(app, (w) => {
      const b = w.blocks.find((x) => x.id === id);
      if (!b) return;
      b.name = String(f.get('name') || '').trim().slice(0, 60) || b.name;
      b.rounds = rounds;
      b.roundsMax = roundsMax !== null && roundsMax > rounds ? roundsMax : null;
      b.restBetweenExercises = restEx;
      b.restBetweenRounds = restRound;
      w.warnings = (w.warnings || []).filter((x) => !(x.blockId === id && !x.exerciseId));
    });
  },
  'move-block'(app, el) {
    const id = el.dataset.block;
    const dir = Number(el.dataset.dir);
    el.closest('dialog')?.close('cancel');
    mutate(app, (w) => {
      const i = w.blocks.findIndex((b) => b.id === id);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= w.blocks.length) return;
      [w.blocks[i], w.blocks[j]] = [w.blocks[j], w.blocks[i]];
    });
    document.getElementById(`b-${id}`)?.scrollIntoView({ block: 'center' });
  },
  async 'delete-block'(app, el) {
    const id = el.dataset.block;
    const b = app.draft.workout.blocks.find((x) => x.id === id);
    el.closest('dialog')?.close('cancel');
    if (!b) return;
    const ok = await confirmDialog({ title: `Excluir o bloco "${b.name}"?`, body: plural(b.exercises.length, 'exercício será removido.', 'exercícios serão removidos.'), confirm: 'Excluir', danger: true });
    if (!ok) return;
    mutate(app, (w) => {
      w.blocks = w.blocks.filter((x) => x.id !== id);
      w.warnings = (w.warnings || []).filter((x) => x.blockId !== id);
    });
  },
  async start(app) {
    unlockAudio(); // ainda dentro do toque: libera o som no Android
    const d = app.draft;
    if (isRestDay(d)) return;
    const intensity = d.intensity || 'normal';
    const { steps } = buildPlan(d.workout, { intensity, settings: app.settings });
    if (!steps.length) {
      toast('Adicione pelo menos um exercício para começar.', { tone: 'error' });
      return;
    }
    if (app.hasActiveSession()) {
      const ok = await confirmDialog({ title: 'Você tem um treino em andamento', body: 'Encerrar aquele treino e começar este? O que já foi feito fica no histórico.', confirm: 'Começar este', danger: true });
      if (!ok) return;
      const entry = historyEntry(app.session, Date.now());
      if (entry.workDone > 0) app.storage.addHistory({ ...entry, completedAll: false });
      app.refreshHistory();
      app.discardSession();
    }
    const draft = structuredClone(d);
    app.saveWorkout(draft.workout);
    draft.savedAt = Date.now();
    app.setDraft(draft);
    app.startSession(steps, { workoutId: draft.workout.id, title: draft.workout.title, meta: { intensity, day: draft.day } });
  },
};
