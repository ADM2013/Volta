// Tela de execução: cronômetro grande, anel de progresso, descanso e controles.

import { html, icon, confirmDialog } from './dom.js';
import { currentStep, remainingMs, stepProgress, togglePause, skip, back, completeReps, addTime } from '../core/engine.js';
import { nextWorkStep } from '../core/plan.js';
import { formatClock, formatDuration } from '../core/text.js';
import { keepAwake, unlockAudio } from './feedback.js';
import { findMove } from '../core/moves.js';
import { createDemo } from './demo.js';

export const nav = false;

const R = 148;
const C = 2 * Math.PI * R;

let lastKey = '';
let lastTime = '';
let keyHandler = null;
let flashTimer = null;
let demo = null;
let demoKey = '';
let demoUserPaused = false;

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export function render(app) {
  lastKey = '';
  lastTime = '';
  clearDemo();
  return html`
    <main class="screen run" id="run" data-phase="work" data-mode="time" data-status="running">
      <header class="run-top">
        <button class="ctrl-text" data-action="end" aria-label="Encerrar treino">${icon('close', 22)}<span>Encerrar</span></button>
        <div class="run-context">
          <span id="r-block" class="run-block"></span>
          <span id="r-round" class="run-round"></span>
        </div>
        <span id="r-count" class="run-count" aria-hidden="true"></span>
      </header>
      <div class="progress" id="r-progress" role="progressbar" aria-label="Progresso do treino" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><span></span></div>

      <section class="stage">
        <p id="r-kicker" class="kicker"></p>
        <h1 id="r-name" class="run-name"></h1>
        <p id="r-side" class="run-side"></p>
        <figure id="r-demo" class="demo" hidden>
          <div class="demo-art" id="r-demo-art"></div>
          <button class="demo-toggle" id="r-demo-toggle" data-action="demoToggle" aria-label="Pausar demonstração">${icon('pause', 18)}</button>
          <figcaption id="r-demo-cue" class="demo-cue"></figcaption>
        </figure>
        <div class="dial">
          <svg viewBox="0 0 320 320" aria-hidden="true" focusable="false">
            <circle class="track" cx="160" cy="160" r="${R}"/>
            <circle id="r-arc" class="arc" cx="160" cy="160" r="${R}" stroke-dasharray="${C.toFixed(2)}" stroke-dashoffset="0" transform="rotate(-90 160 160)"/>
          </svg>
          <div class="dial-center">
            <span id="r-time" class="time"></span>
            <span id="r-unit" class="unit"></span>
          </div>
        </div>
        <p id="r-notes" class="run-notes"></p>
      </section>

      <section class="run-next" id="r-next-wrap">
        <span class="next-label">A seguir</span>
        <span id="r-next" class="next-name"></span>
        <span id="r-next-sub" class="next-sub"></span>
      </section>

      <div class="run-primary">
        <button id="r-done" class="btn btn-primary btn-xl btn-block" data-action="complete">${icon('check', 26)}<span>Concluir exercício</span></button>
        <button id="r-add" class="btn btn-secondary btn-block" data-action="add15">+15 s de descanso</button>
      </div>

      <nav class="controls" aria-label="Controles do treino">
        <button class="ctrl" data-action="back" id="r-back">${icon('prev', 26)}<span>Voltar</span></button>
        <button class="ctrl ctrl-main" data-action="toggle" id="r-toggle" aria-label="Pausar">${icon('pause', 34)}</button>
        <button class="ctrl" data-action="skip" id="r-skip">${icon('next', 26)}<span id="r-skip-label">Pular</span></button>
      </nav>

      <p id="r-sr" class="visually-hidden" aria-live="polite"></p>
      <div id="flash" class="flash" aria-hidden="true">${icon('check', 28)}<span></span></div>
    </main>`;
}

export function mount(root, app) {
  update(app, Date.now(), true);
  if (app.settings.keepAwake) keepAwake(true);
  keyHandler = (e) => {
    if (e.target.closest('input, textarea, select, dialog')) return;
    if (e.key === ' ' || e.key === 'k') {
      e.preventDefault();
      actions.toggle(app);
    } else if (e.key === 'ArrowRight') actions.skip(app);
    else if (e.key === 'ArrowLeft') actions.back(app);
    else if (e.key === 'Enter' && !e.target.closest('button')) actions.complete(app);
  };
  document.addEventListener('keydown', keyHandler);
}

export function unmount() {
  keepAwake(false);
  clearDemo();
  if (keyHandler) document.removeEventListener('keydown', keyHandler);
  keyHandler = null;
}

function set(id, text) {
  const el = document.getElementById(id);
  if (el && el.textContent !== text) el.textContent = text;
  return el;
}

function workLine(step) {
  if (!step) return '';
  if (step.type === 'rest') return `Descanso de ${formatDuration(step.duration)}`;
  if (step.type === 'switch') return 'Troque de lado';
  return step.label;
}

export function update(app, now, force = false) {
  const s = app.session;
  const el = document.getElementById('run');
  if (!s || !el) return;
  const step = currentStep(s);
  if (!step) return;

  const key = `${s.index}|${s.status}|${step.duration}`;
  if (force || key !== lastKey) {
    lastKey = key;
    const phase = step.type === 'work' ? 'work' : step.type;
    el.dataset.phase = phase;
    el.dataset.mode = step.mode;
    el.dataset.status = s.status;

    set('r-block', step.blockName || '');
    set('r-round', step.rounds ? `Volta ${step.round} de ${step.rounds}` : '');
    const workTotal = s.steps.filter((x) => x.type === 'work').length;
    const workDone = s.steps.slice(0, s.index).filter((x) => x.type === 'work').length;
    set('r-count', `${Math.min(workDone + (step.type === 'work' ? 1 : 0), workTotal)}/${workTotal}`);
    const pct = Math.round((s.index / s.steps.length) * 100);
    const bar = document.getElementById('r-progress');
    bar.setAttribute('aria-valuenow', String(pct));
    bar.firstElementChild.style.transform = `scaleX(${s.index / s.steps.length})`;

    if (step.type === 'work') {
      set('r-kicker', `Exercício ${step.exIndex} de ${step.exCount}${step.sets > 1 ? `, série ${step.set} de ${step.sets}` : ''}`);
      set('r-name', step.name);
      set('r-side', step.side || (step.perSide && step.mode === 'reps' ? 'Cada lado' : ''));
      set('r-notes', step.notes || '');
    } else if (step.type === 'rest') {
      const kick = step.restKind === 'round' ? `Volta ${step.round} de ${step.rounds} concluída` : step.restKind === 'block' ? `${step.blockName} concluído` : step.restKind === 'set' ? 'Série concluída' : '';
      set('r-kicker', kick);
      set('r-name', 'Hora de descansar');
      set('r-side', '');
      set('r-notes', '');
    } else {
      set('r-kicker', '');
      set('r-name', 'Troque de lado');
      set('r-side', '');
      set('r-notes', '');
    }

    // Próximo
    const nextWork = nextWorkStep(s.steps, s.index);
    const after = s.steps[s.index + 1];
    const wrap = document.getElementById('r-next-wrap');
    wrap.hidden = !nextWork && step.type === 'work';
    if (nextWork) {
      set('r-next', `${nextWork.name}${nextWork.side ? `, ${nextWork.side.toLowerCase()}` : ''}`);
      set('r-next-sub', `${workLine(nextWork)}${step.type === 'work' && after?.type === 'rest' ? `, depois de ${formatDuration(after.duration)} de descanso` : ''}`);
    } else {
      set('r-next', step.type === 'work' ? '' : 'Fim do treino');
      set('r-next-sub', '');
    }

    // Controles
    const paused = s.status === 'paused';
    const toggle = document.getElementById('r-toggle');
    toggle.innerHTML = icon(paused ? 'play' : 'pause', 34).__html;
    toggle.setAttribute('aria-label', paused ? 'Continuar' : 'Pausar');
    toggle.title = paused ? 'Continuar' : 'Pausar';
    set('r-skip-label', step.type === 'rest' ? 'Pular descanso' : 'Pular');
    document.getElementById('r-skip').setAttribute('aria-label', step.type === 'rest' ? 'Pular descanso' : 'Pular etapa');
    document.getElementById('r-back').disabled = s.index === 0;
    const repsWork = step.type === 'work' && step.mode === 'reps';
    document.getElementById('r-done').hidden = !repsWork;
    document.getElementById('r-add').hidden = step.type !== 'rest';

    syncDemo(app, step, el);

    // Anúncio para leitores de tela
    const sr = step.type === 'work' ? `${step.name}. ${step.label}${step.side ? `. ${step.side}` : ''}` : step.type === 'rest' ? `Hora de descansar. ${formatDuration(step.duration)}. A seguir: ${nextWork?.name || 'fim do treino'}` : 'Troque de lado';
    set('r-sr', paused ? `Pausado. ${sr}` : sr);
  }

  // Relógio e anel (a cada quadro)
  const arc = document.getElementById('r-arc');
  if (step.mode === 'time' && step.duration) {
    const rem = remainingMs(s, now);
    const t = formatClock(rem);
    if (t !== lastTime) {
      lastTime = t;
      set('r-time', t);
      set('r-unit', s.status === 'paused' ? 'Pausado' : step.type === 'rest' ? 'para voltar' : 'restantes');
    }
    arc.style.strokeDashoffset = String((C * stepProgress(s, now)).toFixed(2));
    const final = step.type === 'work' && s.status === 'running' && rem > 0 && rem <= 3000 ? String(Math.ceil(rem / 1000)) : '';
    if ((el.dataset.final || '') !== final) {
      if (final) el.dataset.final = final;
      else delete el.dataset.final;
    }
  } else {
    if (el.dataset.final) delete el.dataset.final;
    const label = step.reps == null ? 'Livre' : String(step.reps);
    if (label !== lastTime || force) {
      lastTime = label;
      set('r-time', label);
      set('r-unit', s.status === 'paused' ? 'Pausado' : step.reps == null ? 'no seu ritmo' : step.perSide ? 'por lado' : step.reps === 1 ? 'repetição' : 'repetições');
    }
    arc.style.strokeDashoffset = '0';
  }
  if (s.status === 'paused') set('r-unit', 'Pausado');
}

function clearDemo() {
  delete document.getElementById('r-demo')?.dataset.move;
  demo?.destroy();
  demo = null;
  demoKey = '';
}

function setDemoToggle(paused) {
  const btn = document.getElementById('r-demo-toggle');
  if (!btn) return;
  btn.innerHTML = icon(paused ? 'play' : 'pause', 18).__html;
  btn.setAttribute('aria-label', paused ? 'Ver o movimento' : 'Pausar demonstração');
  btn.title = btn.getAttribute('aria-label');
}

/** Mostra (ou esconde) a animação da execução correta do exercício atual. */
function syncDemo(app, step, runEl) {
  const wrap = document.getElementById('r-demo');
  if (!wrap) return;
  const move = step.type === 'work' && app.settings.demos !== false ? findMove(step.name) : null;
  const mirror = !!move && step.side === 'Segundo lado';
  const key = move ? `${move.id}${mirror ? ':m' : ''}` : '';
  if (key !== demoKey) {
    clearDemo();
    demoKey = key;
    if (move) {
      demoUserPaused = reducedMotion();
      demo = createDemo(move, { mirror, label: step.name, reduced: demoUserPaused });
      document.getElementById('r-demo-art').replaceChildren(demo.svg);
      document.getElementById('r-demo-cue').textContent = move.cue;
      wrap.dataset.move = move.id;
    }
  }
  wrap.hidden = !demo;
  if (demo) runEl.dataset.demo = '';
  else delete runEl.dataset.demo;
  if (demo) {
    const paused = demoUserPaused || app.session?.status === 'paused';
    demo.setPaused(paused);
    setDemoToggle(demoUserPaused);
  }
}

/** Mensagem curta de conclusão ("Exercício concluído"). */
export function flash(message) {
  const el = document.getElementById('flash');
  if (!el) return;
  el.querySelector('span').textContent = message;
  el.classList.remove('show');
  void el.offsetWidth;
  el.classList.add('show');
  clearTimeout(flashTimer);
  flashTimer = setTimeout(() => el.classList.remove('show'), 1600);
}

export const actions = {
  demoToggle(app) {
    if (!demo) return;
    demoUserPaused = !demoUserPaused;
    demo.setPaused(demoUserPaused || app.session?.status === 'paused');
    setDemoToggle(demoUserPaused);
  },
  toggle(app) {
    unlockAudio();
    app.act(togglePause);
  },
  skip(app) {
    app.act(skip);
  },
  back(app) {
    app.act(back);
  },
  complete(app) {
    const step = currentStep(app.session);
    if (!step || step.type !== 'work' || step.mode !== 'reps') return;
    app.act(completeReps);
    if (app.session) flash('Exercício concluído');
  },
  add15(app) {
    app.act(addTime, 15);
  },
  async end(app) {
    const ok = await confirmDialog({ title: 'Encerrar treino?', body: 'O que você fez até aqui fica salvo no histórico.', confirm: 'Encerrar', cancel: 'Continuar treinando', danger: true });
    if (ok) app.endEarly();
  },
};
