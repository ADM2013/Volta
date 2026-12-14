// Ponto de entrada: estado global, roteamento, temporizador único e persistência da sessão.

import { createStorage } from './core/storage.js';
import { createSession, withLead, tick, restore, historyEntry, currentStep, remainingMs, finish as finishSession } from './core/engine.js';
import { toast, hideToast, html } from './ui/dom.js';
import { sounds, vibrate, notify, unlockAudio, keepAwake, clearNotifications } from './ui/feedback.js';
import * as home from './ui/home.js';
import * as review from './ui/review.js';
import * as run from './ui/run.js';
import * as done from './ui/done.js';
import * as history from './ui/history.js';
import * as settings from './ui/settings.js';

const screens = { home, review, run, done, history, settings };
const TAB_ID = Math.random().toString(36).slice(2);
const HEARTBEAT_MS = 5000;

const storage = createStorage();

export const app = {
  storage,
  settings: storage.getSettings(),
  draft: storage.getDraft(),
  session: null,
  lastResult: null,
  route: 'home',
  workouts: storage.getWorkouts(),
  history: storage.getHistory(),

  go(route) {
    const target = `#/${route === 'home' ? '' : route}`;
    if (location.hash === target || (route === 'home' && (location.hash === '' || location.hash === '#/'))) render();
    else location.hash = target;
  },
  render: () => render(),

  setDraft(draft) {
    app.draft = draft;
    if (!storage.saveDraft(draft)) warnStorage();
  },
  saveSettings(patch) {
    app.settings = { ...app.settings, ...patch };
    storage.saveSettings(app.settings);
    applyTheme();
  },
  saveWorkout(workout) {
    const ok = storage.saveWorkout(workout);
    if (!ok) warnStorage();
    app.workouts = storage.getWorkouts();
    return ok;
  },
  deleteWorkout(id) {
    storage.deleteWorkout(id);
    app.workouts = storage.getWorkouts();
  },
  refreshHistory() {
    app.history = storage.getHistory();
  },

  hasActiveSession() {
    return Boolean(app.session && app.session.status !== 'finished');
  },

  /** Inicia um treino. Garante que só existe uma sessão (e um temporizador) por vez. */
  startSession(steps, { workoutId, title, meta }) {
    unlockAudio();
    stopTicker();
    app.session = createSession({ steps: withLead(steps), workoutId, title, meta }, Date.now());
    persistSession(true);
    claimOwnership();
    startTicker();
    app.go('run');
  },

  /** Aplica uma ação do motor (pausar, pular...) usando o relógio real. */
  act(fn, ...args) {
    if (!app.session) return;
    unlockAudio();
    const before = app.session;
    const now = Date.now();
    const { session, events } = tick(before, now);
    app.session = fn(session, ...args, now);
    lastBeepKey = null;
    persistSession(true);
    handleEvents(events, now);
    if (app.session.status === 'finished') return onFinished();
    claimOwnership();
    startTicker();
    run.update?.(app, now, true);
  },

  /** Encerra antes do fim e grava o que foi feito. */
  endEarly() {
    if (!app.session) return;
    app.session = finishSession(app.session, Date.now());
    onFinished();
  },

  discardSession() {
    stopTicker();
    app.session = null;
    storage.clearSession();
    keepAwake(false);
  },
};

function warnStorage() {
  toast('Não foi possível salvar no aparelho. O armazenamento pode estar cheio.', { tone: 'error', duration: 5000 });
}

// ---------------------------------------------------------------------------
// Temporizador único

let tickerId = null;
let lastPersist = 0;
let lastBeepKey = null;

function startTicker() {
  if (tickerId != null) return; // nunca dois temporizadores ao mesmo tempo
  tickerId = setInterval(loop, 200);
  loop();
}

function stopTicker() {
  if (tickerId != null) clearInterval(tickerId);
  tickerId = null;
}

function loop() {
  if (!app.session || app.session.status === 'finished') {
    stopTicker();
    return;
  }
  const now = Date.now();
  const { session, events } = tick(app.session, now);
  app.session = session;
  if (events.length) {
    lastBeepKey = null;
    persistSession(true);
    handleEvents(events, now);
    if (session.status === 'finished') {
      onFinished();
      return;
    }
  } else if (now - lastPersist > HEARTBEAT_MS) {
    persistSession(true);
  }
  countdownBeep(now);
  if (app.route === 'run') run.update(app, now, events.length > 0);
  if (session.status !== 'running') stopTicker();
}

function countdownBeep(now) {
  const s = app.session;
  if (!s || s.status !== 'running' || !app.settings.sound || !app.settings.countdownBeeps) return;
  const step = currentStep(s);
  // Contagem inicial e exercícios cronometrados; descansos e trocas de lado ficam em silêncio.
  if (!step || !(step.type === 'lead' || (step.type === 'work' && step.mode === 'time' && step.duration >= 5))) return;
  const rem = remainingMs(s, now);
  if (rem == null || rem <= 0 || rem > 3000) return;
  const n = Math.ceil(rem / 1000);
  const key = `${s.index}:${n}`;
  if (key !== lastBeepKey) {
    lastBeepKey = key;
    sounds.countdown(n);
    if (app.settings.vibration) vibrate(25);
  }
}

function handleEvents(events, now) {
  // Depois de muito tempo em segundo plano, não toca uma rajada de sons atrasados.
  const fresh = events.filter((e) => now - e.at < 2500);
  const last = fresh.at(-1);
  if (!last) return;
  if (last.type === 'finished') return;
  const step = last.step;
  const next = currentStep(app.session);
  if (app.settings.sound) {
    if (step.type === 'work') sounds.done();
    else if (step.type === 'rest' || step.type === 'lead') sounds.go();
    else sounds.tick();
  }
  if (app.settings.vibration) vibrate(step.type === 'rest' ? [120, 80, 120, 80, 240] : [220]);
  if (step.type === 'work' && app.route === 'run') run.flash('Exercício concluído');
  if (document.visibilityState === 'hidden' && app.settings.notifications && next) {
    const title = next.type === 'rest' ? 'Hora de descansar' : next.type === 'switch' ? 'Troque de lado' : next.name;
    const body = next.type === 'work' ? next.label : `${Math.round(next.duration)} s`;
    notify(title, body);
  }
}

function onFinished() {
  stopTicker();
  const s = app.session;
  const entry = historyEntry(s, Date.now());
  if (entry.workDone > 0 || s.completedAll) {
    if (!storage.addHistory(entry)) warnStorage();
  }
  app.refreshHistory();
  app.lastResult = { ...entry, saved: entry.workDone > 0 || s.completedAll };
  if (app.settings.sound && s.completedAll) sounds.finish();
  if (app.settings.vibration && s.completedAll) vibrate([200, 100, 200, 100, 400]);
  app.session = null;
  storage.clearSession();
  keepAwake(false);
  clearNotifications();
  app.go('done');
}

function persistSession(force) {
  if (!app.session) return;
  if (!force && Date.now() - lastPersist < HEARTBEAT_MS) return;
  lastPersist = Date.now();
  storage.saveSession({ ...app.session, lastSeenAt: Date.now() });
}

// ---------------------------------------------------------------------------
// Várias abas: só uma conduz o cronômetro

const channel = 'BroadcastChannel' in window ? new BroadcastChannel('volta') : null;

function claimOwnership() {
  channel?.postMessage({ type: 'owner', tab: TAB_ID });
}

channel?.addEventListener('message', (e) => {
  if (e.data?.type === 'owner' && e.data.tab !== TAB_ID && app.session) {
    stopTicker();
    app.session = storage.getSession();
    if (app.route === 'run') {
      toast('O treino continuou em outra aba ou janela.', { duration: 4000 });
      app.go('home');
    }
  }
});

window.addEventListener('storage', (e) => {
  if (!e.key || !e.key.startsWith('volta:v1:')) return;
  if (e.key.endsWith('session') && tickerId == null) app.session = storage.getSession();
  if (e.key.endsWith('workouts')) app.workouts = storage.getWorkouts();
  if (e.key.endsWith('history')) app.history = storage.getHistory();
  if (app.route === 'home' || app.route === 'history') render();
});

// ---------------------------------------------------------------------------
// Ciclo de vida: minimizar, voltar, fechar

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') {
    persistSession(true);
  } else if (app.session) {
    clearNotifications();
    loop(); // recalcula imediatamente a partir dos timestamps
    if (app.session?.status === 'running') startTicker();
  }
});
window.addEventListener('pagehide', () => persistSession(true));

// ---------------------------------------------------------------------------
// Roteamento e renderização

const root = () => document.getElementById('app');

function parseRoute() {
  const r = location.hash.replace(/^#\/?/, '').split('?')[0];
  return screens[r] ? r : 'home';
}

function render() {
  let route = parseRoute();
  if (route === 'run' && !app.hasActiveSession()) route = 'home';
  if (route === 'review' && !app.draft) route = 'home';
  if (route === 'done' && !app.lastResult) route = 'home';
  const prev = app.route;
  if (prev !== route) screens[prev]?.unmount?.(app);
  app.route = route;
  const screen = screens[route];
  document.body.dataset.screen = route;
  root().innerHTML = screen.render(app).__html;
  renderNav(screen.nav);
  screen.mount?.(root(), app);
  if (prev !== route) {
    hideToast();
    window.scrollTo(0, 0);
    const h = root().querySelector('h1, [data-autofocus]');
    if (h && route !== 'run') {
      h.setAttribute('tabindex', '-1');
      h.focus({ preventScroll: true });
    }
  }
}

function renderNav(show) {
  const nav = document.getElementById('tabbar');
  nav.hidden = !show;
  nav.querySelectorAll('a').forEach((a) => {
    const active = a.dataset.route === app.route;
    a.classList.toggle('active', active);
    if (active) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
}

window.addEventListener('hashchange', render);

// Delegação de eventos: data-action (clique), data-change, data-input, data-submit
function dispatch(kind, e) {
  const el = e.target.closest(`[data-${kind}]`);
  if (!el || !root().contains(el) && !el.closest('dialog')) return;
  const name = el.dataset[kind];
  const screen = screens[app.route];
  const handler = screen.actions?.[name] || globalActions[name];
  if (!handler) return;
  if (kind === 'submit' || el.tagName === 'A') e.preventDefault();
  handler(app, el, e);
}
document.addEventListener('click', (e) => dispatch('action', e));
document.addEventListener('change', (e) => dispatch('change', e));
document.addEventListener('input', (e) => dispatch('input', e));
document.addEventListener('submit', (e) => dispatch('submit', e));

const globalActions = {
  'resume-session'(a) {
    a.go('run');
  },
};

// ---------------------------------------------------------------------------
// Tema

const media = window.matchMedia('(prefers-color-scheme: light)');
function applyTheme() {
  const t = app.settings.theme === 'system' ? (media.matches ? 'light' : 'dark') : app.settings.theme;
  document.documentElement.dataset.theme = t;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t === 'light' ? '#F2F6F3' : '#0D1714');
}
media.addEventListener?.('change', applyTheme);

// ---------------------------------------------------------------------------
// Service worker e atualização

let updateRequested = false;
let reloading = false;

function registerSW() {
  if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
  navigator.serviceWorker.register('./sw.js').then((reg) => {
    const offerUpdate = (worker) => {
      const banner = document.getElementById('update');
      banner.hidden = false;
      banner.querySelector('button').onclick = () => {
        if (app.hasActiveSession()) persistSession(true);
        updateRequested = true;
        worker.postMessage({ type: 'SKIP_WAITING' });
      };
    };
    if (reg.waiting && navigator.serviceWorker.controller) offerUpdate(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      w?.addEventListener('statechange', () => {
        if (w.state === 'installed' && navigator.serviceWorker.controller) offerUpdate(w);
      });
    });
  }).catch(() => {});
  // Recarrega só quando a pessoa pediu a atualização. Na primeira visita o service worker
  // assume a página (clients.claim) e isso não deve recarregar nada.
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!updateRequested || reloading) return;
    reloading = true;
    location.reload();
  });
}

// ---------------------------------------------------------------------------
// Inicialização

function boot() {
  applyTheme();
  const saved = storage.getSession();
  if (saved) {
    const { session, events, autoPaused } = restore(saved, Date.now());
    if (session && session.status === 'finished') {
      app.session = session;
      onFinished();
    } else if (session) {
      app.session = session;
      persistSession(true);
      if (autoPaused) setTimeout(() => toast('Seu treino ficou pausado enquanto o app estava fechado.', { duration: 4500 }), 300);
      else if (events.length) setTimeout(() => toast('Cronômetro atualizado com o tempo que passou fora do app.', { duration: 3500 }), 300);
      if (session.status === 'running') {
        claimOwnership();
        startTicker();
      }
      if (parseRoute() !== 'run') location.replace('#/run');
    }
  }
  render();
  registerSW();
  document.documentElement.classList.add('ready');
}

boot();

// Exposto para depuração e testes automatizados.
window.__volta = { app, html };
