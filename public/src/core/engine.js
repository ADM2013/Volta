// Motor do treino: uma máquina de estados pura, guiada por timestamps reais.
// Não depende de setInterval: o tempo restante é sempre recalculado a partir de Date.now(),
// então minimizar o app, bloquear a tela ou fechar e reabrir não desalinha o cronômetro.
// Todas as funções recebem `now` (ms) e devolvem uma NOVA sessão, sem mutar a anterior.

export const SESSION_VERSION = 1;
/** Se o app ficou fechado por mais tempo que isso, a sessão volta pausada no ponto em que parou. */
export const MAX_AWAY_MS = 15 * 60 * 1000;

/** Contagem antes do primeiro exercício. */
export const LEAD_SECONDS = 3;

/** Acrescenta a etapa de preparação ("O treino começa em 3, 2, 1") antes da primeira etapa. */
export function withLead(steps, seconds = LEAD_SECONDS) {
  if (!Array.isArray(steps) || !steps.length || steps[0]?.type === 'lead' || !(seconds > 0)) return steps;
  const first = steps.find((st) => st.type === 'work');
  return [{ type: 'lead', mode: 'time', name: 'Prepare-se', duration: seconds, blockName: first?.blockName || '', label: '' }, ...steps];
}

export function createSession({ steps, workoutId = null, title = '', meta = {} }, now) {
  if (!Array.isArray(steps) || !steps.length) throw new Error('Treino sem etapas');
  return {
    v: SESSION_VERSION,
    id: `s${now.toString(36)}`,
    workoutId,
    title,
    meta,
    steps,
    index: 0,
    status: 'running', // running | paused | finished
    startedAt: now,
    finishedAt: null,
    completedAll: false,
    stepElapsedBefore: 0, // ms já decorridos na etapa atual antes do último "continuar"
    runningSince: now, // timestamp em que a etapa voltou a correr (null se pausada)
    pausedAt: null,
    pausedTotal: 0,
    lastSeenAt: now,
    log: [], // { i, at, skipped }
  };
}

export function currentStep(s) {
  return s && s.index < s.steps.length ? s.steps[s.index] : null;
}

export function stepElapsedMs(s, now) {
  if (!s) return 0;
  const running = s.status === 'running' && s.runningSince != null ? Math.max(0, now - s.runningSince) : 0;
  return Math.max(0, s.stepElapsedBefore + running);
}

/** Tempo restante da etapa em ms (nunca negativo). null para etapas por repetição. */
export function remainingMs(s, now) {
  const step = currentStep(s);
  if (!step || step.mode !== 'time' || !step.duration) return null;
  return Math.max(0, step.duration * 1000 - stepElapsedMs(s, now));
}

export function stepProgress(s, now) {
  const step = currentStep(s);
  if (!step || step.mode !== 'time' || !step.duration) return 0;
  return Math.min(1, stepElapsedMs(s, now) / (step.duration * 1000));
}

function goTo(s, index, at, runningAt = at) {
  const next = { ...s, index, stepElapsedBefore: 0 };
  if (index >= s.steps.length) {
    next.index = s.steps.length;
    next.status = 'finished';
    next.finishedAt = at;
    next.completedAll = true;
    next.runningSince = null;
    return next;
  }
  next.runningSince = s.status === 'running' ? runningAt : null;
  return next;
}

/**
 * Avança o relógio até `now`: conclui etapas por tempo que já terminaram,
 * inclusive várias em sequência (ex.: o app ficou em segundo plano durante um descanso).
 * Etapas por repetição nunca se concluem sozinhas.
 */
export function tick(s, now) {
  let session = s;
  const events = [];
  let guard = 0;
  while (session.status === 'running' && guard < 10000) {
    guard += 1;
    const step = currentStep(session);
    if (!step || step.mode !== 'time' || !step.duration) break;
    const endsAt = session.runningSince + (step.duration * 1000 - session.stepElapsedBefore);
    if (now < endsAt) break;
    events.push({ type: 'complete', step, index: session.index, at: endsAt });
    session = { ...session, log: [...session.log, { i: session.index, at: endsAt, skipped: false }] };
    session = goTo(session, session.index + 1, endsAt, endsAt);
    if (session.status === 'finished') events.push({ type: 'finished', at: endsAt });
  }
  if (session !== s || s.lastSeenAt !== now) session = { ...session, lastSeenAt: now };
  return { session, events };
}

export function pause(s, now) {
  if (s.status !== 'running') return s;
  const { session } = tick(s, now);
  if (session.status !== 'running') return session;
  return {
    ...session,
    status: 'paused',
    stepElapsedBefore: stepElapsedMs(session, now),
    runningSince: null,
    pausedAt: now,
  };
}

export function resume(s, now) {
  if (s.status !== 'paused') return s;
  return {
    ...s,
    status: 'running',
    runningSince: now,
    pausedTotal: s.pausedTotal + Math.max(0, now - (s.pausedAt ?? now)),
    pausedAt: null,
    lastSeenAt: now,
  };
}

export function togglePause(s, now) {
  return s.status === 'running' ? pause(s, now) : resume(s, now);
}

/** Pula a etapa atual (exercício ou descanso). */
export function skip(s, now) {
  if (s.status === 'finished') return s;
  const { session } = tick(s, now);
  if (session.status === 'finished') return session;
  const withLog = { ...session, log: [...session.log, { i: session.index, at: now, skipped: true }] };
  return goTo(withLog, session.index + 1, now);
}

/** Conclui a etapa por repetição atual (botão "Concluir exercício"). */
export function completeReps(s, now) {
  const step = currentStep(s);
  if (!step || s.status === 'finished') return s;
  if (step.mode === 'time' && step.type === 'work') return s;
  const withLog = { ...s, log: [...s.log, { i: s.index, at: now, skipped: false }] };
  return goTo(withLog, s.index + 1, now);
}

/** Volta para o exercício anterior (pula descansos e trocas de lado para trás). */
export function back(s, now) {
  if (s.status === 'finished') return s;
  const { session } = tick(s, now);
  if (session.status === 'finished') return session;
  let i = session.index - 1;
  while (i > 0 && session.steps[i].type !== 'work') i -= 1;
  if (i < 0) i = 0;
  // Nunca volta para a contagem inicial: no primeiro exercício, "voltar" recomeça o próprio exercício.
  if (session.steps[i].type !== 'work' && session.steps[session.index]?.type === 'work') i = session.index;
  return goTo(session, i, now);
}

/** Acrescenta segundos à etapa atual (ex.: "+15 s" no descanso). */
export function addTime(s, seconds, now) {
  const step = currentStep(s);
  if (!step || step.mode !== 'time') return s;
  const steps = s.steps.slice();
  steps[s.index] = { ...step, duration: Math.min(3 * 3600, step.duration + seconds) };
  return { ...s, steps, lastSeenAt: now };
}

/** Encerra o treino antes do fim. */
export function finish(s, now) {
  if (s.status === 'finished') return s;
  const paused = s.status === 'paused' ? Math.max(0, now - (s.pausedAt ?? now)) : 0;
  return { ...s, status: 'finished', finishedAt: now, completedAll: false, runningSince: null, pausedTotal: s.pausedTotal + paused, pausedAt: null };
}

/** Tempo ativo do treino (sem pausas). */
export function activeMs(s, now) {
  const end = s.finishedAt ?? now;
  const pausedNow = s.status === 'paused' && s.pausedAt != null ? Math.max(0, end - s.pausedAt) : 0;
  return Math.max(0, end - s.startedAt - s.pausedTotal - pausedNow);
}

/**
 * Restaura uma sessão salva (abertura a frio do app).
 * Se ficou fora por pouco tempo, o relógio segue de onde os timestamps dizem.
 * Se ficou fora por muito tempo (app fechado), a sessão volta pausada no ponto da última vez em que foi vista,
 * para não "pular" exercícios que a pessoa não fez.
 */
export function restore(saved, now, maxAwayMs = MAX_AWAY_MS) {
  if (!isValidSession(saved)) return { session: null, events: [], autoPaused: false };
  if (saved.status !== 'running') return { session: saved, events: [], autoPaused: false };
  const away = now - (saved.lastSeenAt ?? now);
  if (away > maxAwayMs) {
    const at = saved.lastSeenAt;
    const { session, events } = tick(saved, at);
    if (session.status !== 'running') return { session, events, autoPaused: false };
    return { session: { ...pause(session, at), lastSeenAt: now }, events, autoPaused: true };
  }
  const { session, events } = tick(saved, now);
  return { session, events, autoPaused: false };
}

export function isValidSession(s) {
  return Boolean(
    s && typeof s === 'object' && s.v === SESSION_VERSION && Array.isArray(s.steps) && s.steps.length &&
    Number.isInteger(s.index) && s.index >= 0 && s.index <= s.steps.length &&
    ['running', 'paused', 'finished'].includes(s.status) && Number.isFinite(s.startedAt) &&
    Number.isFinite(s.stepElapsedBefore) && s.stepElapsedBefore >= 0 &&
    (s.status !== 'running' || Number.isFinite(s.runningSince)),
  );
}

/** Resumo para o histórico. */
export function historyEntry(s, now) {
  const done = s.log.filter((l) => !l.skipped).map((l) => s.steps[l.i]).filter((st) => st && st.type === 'work');
  const counts = new Map();
  for (const st of done) {
    const key = `${st.blockName}::${st.name}`;
    const c = counts.get(key) || { name: st.name, block: st.blockName, times: 0 };
    c.times += st.side === 'Segundo lado' ? 0 : 1;
    counts.set(key, c);
  }
  return {
    id: s.id,
    workoutId: s.workoutId,
    title: s.title,
    startedAt: s.startedAt,
    finishedAt: s.finishedAt ?? now,
    activeMs: activeMs(s, now),
    completedAll: s.completedAll,
    intensity: s.meta?.intensity || 'normal',
    day: s.meta?.day ?? null,
    workSteps: s.steps.filter((st) => st.type === 'work').length,
    workDone: done.length,
    exercises: [...counts.values()].filter((c) => c.times > 0),
  };
}
