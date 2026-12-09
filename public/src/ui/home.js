// Tela inicial: colar o treino, interpretar, treinos salvos e atividade recente.

import { html, icon, toast, confirmDialog } from './dom.js';
import { parseWorkout } from '../core/parser.js';
import { SAMPLE_WORKOUT } from '../core/sample.js';
import { currentStep } from '../core/engine.js';
import { uid, formatApprox, plural, WEEKDAYS_SHORT, MONTHS } from '../core/text.js';

export const nav = true;

let pasteError = '';

const PLACEHOLDER = `Cole aqui o treino, do jeito que recebeu.

Prancha — 30 segundos
Abdominal bicicleta — 15 repetições
Agachamento — 15 repetições
Faça 3 voltas.`;

export function render(app) {
  const s = app.hasActiveSession() ? app.session : null;
  const step = s ? currentStep(s) : null;
  const text = app.draftText ?? '';
  return html`
    <main class="screen home">
      <header class="home-head">
        <div>
          <h1 class="brand">Volta</h1>
          <p class="lede">Cole o treino que você recebeu. O Volta separa os exercícios, os descansos e as voltas, e conduz o cronômetro.</p>
        </div>
        <button class="btn btn-secondary btn-small" data-action="new">${icon('plus', 18)}<span>Novo treino</span></button>
      </header>

      ${s ? html`
        <section class="resume-card" aria-label="Treino em andamento">
          <div>
            <p class="resume-title">${s.status === 'paused' ? 'Treino pausado' : 'Treino em andamento'}</p>
            <p class="muted">${s.title}${step ? html`, ${step.type === 'work' ? step.name : step.type === 'rest' ? 'descanso' : 'troca de lado'}` : ''}</p>
          </div>
          <div class="resume-actions">
            <button class="btn btn-ghost btn-small" data-action="discard">Encerrar</button>
            <button class="btn btn-primary btn-small" data-action="resume-session">Continuar</button>
          </div>
        </section>` : ''}

      <form class="paste" data-submit="interpret" novalidate>
        <label for="workout-text" class="visually-hidden">Texto do treino</label>
        <textarea id="workout-text" name="text" data-input="text" spellcheck="false" autocomplete="off"
          placeholder="${PLACEHOLDER}" aria-describedby="paste-error">${text}</textarea>
        <p id="paste-error" class="field-error" role="alert" ${pasteError ? '' : 'hidden'}>${pasteError}</p>
        <button type="submit" class="btn btn-primary btn-block btn-large">Interpretar treino</button>
        <div class="paste-tools">
          <button type="button" class="btn btn-ghost" data-action="paste">${icon('paste', 18)}<span>Colar</span></button>
          <button type="button" class="btn btn-ghost" data-action="sample">Usar treino de exemplo</button>
        </div>
      </form>

      <section class="list-section" aria-labelledby="saved-h">
        <h2 id="saved-h" class="section-title">Seus treinos</h2>
        ${app.workouts.length ? html`
          <ul class="rows">
            ${app.workouts.map((w) => html`
              <li class="row">
                <button class="row-main" data-action="open" data-id="${w.id}">
                  <span class="row-title">${w.title}</span>
                  <span class="row-sub">${workoutMeta(w)}</span>
                </button>
                <button class="icon-btn" data-action="delete-workout" data-id="${w.id}" aria-label="Excluir ${w.title}">${icon('trash', 20)}</button>
              </li>`)}
          </ul>` : html`<p class="empty">Os treinos que você começar ou salvar aparecem aqui, prontos para repetir.</p>`}
      </section>

      <section class="list-section" aria-labelledby="recent-h">
        <div class="section-head">
          <h2 id="recent-h" class="section-title">Atividade recente</h2>
          ${app.history.length ? html`<a href="#/history" class="link">Ver histórico</a>` : ''}
        </div>
        ${app.history.length ? html`
          <ul class="rows">
            ${app.history.slice(0, 3).map((h) => html`
              <li class="row row-static">
                <span class="row-date">${shortDate(h.startedAt)}</span>
                <span class="row-main-static">
                  <span class="row-title">${h.title}</span>
                  <span class="row-sub">${formatApprox(h.activeMs / 1000)}${h.completedAll ? '' : ', encerrado antes do fim'}</span>
                </span>
              </li>`)}
          </ul>` : html`<p class="empty">Quando terminar um treino, ele fica registrado aqui.</p>`}
      </section>
    </main>`;
}

function workoutMeta(w) {
  const ex = w.blocks.reduce((n, b) => n + b.exercises.length, 0);
  return `${plural(w.blocks.length, 'bloco', 'blocos')}, ${plural(ex, 'exercício', 'exercícios')}`;
}

function shortDate(ts) {
  const d = new Date(ts);
  return `${WEEKDAYS_SHORT[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)}`;
}

function showError(msg) {
  pasteError = msg;
  const el = document.getElementById('paste-error');
  if (el) {
    el.textContent = msg;
    el.hidden = !msg;
  }
}

function interpretText(app, text) {
  const result = parseWorkout(text);
  if (result.error) {
    showError(result.error);
    document.getElementById('workout-text')?.focus();
    return;
  }
  showError('');
  const today = new Date().getDay();
  const todayEntry = result.schedule.find((s) => s.day === today);
  const workout = { ...result, id: uid(), sourceText: text, createdAt: Date.now() };
  delete workout.error;
  app.setDraft({
    workout,
    day: todayEntry ? today : null,
    intensity: todayEntry?.intensity === 'light' ? 'light' : 'normal',
    dismissedWarnings: false,
    savedAt: null,
  });
  app.go('review');
}

export const actions = {
  text(app, el) {
    app.draftText = el.value;
    if (pasteError) showError('');
  },
  interpret(app, form) {
    const text = form.querySelector('textarea').value;
    app.draftText = text;
    interpretText(app, text);
  },
  sample(app) {
    app.draftText = SAMPLE_WORKOUT;
    const ta = document.getElementById('workout-text');
    if (ta) ta.value = SAMPLE_WORKOUT;
    showError('');
    toast('Treino de exemplo colado. Toque em "Interpretar treino".');
    ta?.focus();
  },
  new(app) {
    app.draftText = '';
    const ta = document.getElementById('workout-text');
    if (ta) {
      ta.value = '';
      ta.focus();
    }
    showError('');
  },
  async paste(app) {
    try {
      const text = await navigator.clipboard.readText();
      if (!text.trim()) {
        toast('A área de transferência está vazia.');
        return;
      }
      app.draftText = text;
      document.getElementById('workout-text').value = text;
      showError('');
    } catch {
      toast('Não consegui ler a área de transferência. Toque e segure o campo e escolha "Colar".', { duration: 4200 });
      document.getElementById('workout-text')?.focus();
    }
  },
  open(app, el) {
    const w = app.workouts.find((x) => x.id === el.dataset.id);
    if (!w) return;
    const today = new Date().getDay();
    const entry = (w.schedule || []).find((s) => s.day === today);
    app.setDraft({
      workout: structuredClone(w),
      day: entry ? today : null,
      intensity: entry?.intensity === 'light' ? 'light' : 'normal',
      dismissedWarnings: true,
      savedAt: w.updatedAt || Date.now(),
    });
    app.go('review');
  },
  async 'delete-workout'(app, el) {
    const w = app.workouts.find((x) => x.id === el.dataset.id);
    if (!w) return;
    const ok = await confirmDialog({ title: `Excluir "${w.title}"?`, body: 'O histórico de treinos feitos continua guardado.', confirm: 'Excluir', danger: true });
    if (!ok) return;
    app.deleteWorkout(w.id);
    app.render();
    toast('Treino excluído.');
  },
  async discard(app) {
    const ok = await confirmDialog({ title: 'Encerrar o treino em andamento?', body: 'O que você já fez fica salvo no histórico.', confirm: 'Encerrar', danger: true });
    if (!ok) return;
    app.endEarly();
  },
};
