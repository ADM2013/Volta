// Transforma o treino estruturado numa sequência linear de etapas (exercício, descanso, troca de lado).

import { formatDuration } from './text.js';

export const DEFAULT_SETTINGS = {
  restExercise: 30, // s entre exercícios, quando o texto não diz
  restRound: 60, // s entre voltas e entre blocos, quando o texto não diz
  sideSwitch: 5, // s para trocar de lado em exercícios por tempo "por lado" (0 desliga)
  lightReduction: 0, // % de redução de tempos e repetições no dia leve
};

/** Valor efetivo de uma faixa (8–10) conforme a intensidade. */
function pick(min, max, intensity) {
  if (min == null) return max ?? null;
  if (max == null) return min;
  return intensity === 'light' ? min : max;
}

function reduce(value, intensity, pct) {
  if (value == null || intensity !== 'light' || !pct) return value;
  return Math.max(1, Math.round(value * (1 - pct / 100)));
}

export function resolveRounds(block, intensity) {
  return Math.max(1, pick(block.rounds, block.roundsMax, intensity) || 1);
}

export function resolveExercise(ex, intensity, settings = DEFAULT_SETTINGS) {
  const pct = settings.lightReduction || 0;
  if (ex.mode === 'time') {
    return { duration: reduce(pick(ex.duration, ex.durationMax, intensity), intensity, pct), reps: null };
  }
  return { duration: null, reps: reduce(pick(ex.reps, ex.repsMax, intensity), intensity, pct) };
}

/** Rótulo de quantidade para listas: "30 s", "15 repetições", "6 por lado", "3 × 12". */
export function quantityLabel(ex, intensity = null, settings = DEFAULT_SETTINGS) {
  const r = intensity ? resolveExercise(ex, intensity, settings) : null;
  let core;
  if (ex.mode === 'time') {
    if (!r && ex.durationMax) core = `${formatDuration(ex.duration)} a ${formatDuration(ex.durationMax)}`;
    else core = (r?.duration ?? ex.duration) ? formatDuration(r?.duration ?? ex.duration) : 'tempo livre';
    if (ex.perSide) core += ' por lado';
  } else {
    const reps = r ? r.reps : ex.reps;
    if (reps == null) core = 'sem quantidade';
    else if (!r && ex.repsMax) core = `${ex.reps}–${ex.repsMax}${ex.perSide ? ' por lado' : ' repetições'}`;
    else if (ex.perSide) core = `${reps} por lado`;
    else core = `${reps} ${reps === 1 ? 'repetição' : 'repetições'}`;
  }
  if (ex.sets > 1) core = `${ex.sets} × ${core}`;
  return core;
}

/**
 * Gera as etapas do treino.
 * @param {object} workout  { blocks, restBetweenBlocks?, defaultRestExercise?, defaultRestRound? }
 * @param {{ intensity?: 'normal'|'light', settings?: object }} options
 */
export function buildPlan(workout, { intensity = 'normal', settings = {} } = {}) {
  const cfg = { ...DEFAULT_SETTINGS, ...settings };
  const steps = [];
  const blocks = (workout?.blocks || []).filter((b) => b.exercises?.length);

  const push = (step) => steps.push({ ...step, i: steps.length });

  blocks.forEach((block, bi) => {
    const rounds = resolveRounds(block, intensity);
    const isLastBlock = bi === blocks.length - 1;
    for (let round = 1; round <= rounds; round += 1) {
      const isLastRound = round === rounds;
      block.exercises.forEach((ex, xi) => {
        const isLastExercise = xi === block.exercises.length - 1;
        const { duration, reps } = resolveExercise(ex, intensity, cfg);
        const sets = ex.sets > 1 ? ex.sets : 1;
        for (let set = 1; set <= sets; set += 1) {
          const base = {
            type: 'work',
            mode: ex.mode === 'time' && duration ? 'time' : 'reps',
            name: ex.name || 'Exercício',
            exerciseId: ex.id,
            blockId: block.id,
            blockName: block.name,
            blockKind: block.kind,
            round,
            rounds,
            exIndex: xi + 1,
            exCount: block.exercises.length,
            set,
            sets,
            perSide: Boolean(ex.perSide),
            notes: ex.notes || '',
            reps: ex.mode === 'time' ? null : reps,
            repsTotal: ex.repsTotal ?? null,
            duration: ex.mode === 'time' ? duration : null,
          };
          base.label = stepLabel(base);
          if (base.mode === 'time' && ex.perSide) {
            push({ ...base, side: 'Primeiro lado' });
            if (cfg.sideSwitch > 0) {
              push({ type: 'switch', mode: 'time', name: 'Troque de lado', duration: cfg.sideSwitch, blockId: block.id, blockName: block.name, round, rounds, exIndex: xi + 1, exCount: block.exercises.length });
            }
            push({ ...base, side: 'Segundo lado' });
          } else {
            push({ ...base, side: null });
          }

          // descanso depois desta série
          const isVeryLast = isLastBlock && isLastRound && isLastExercise && set === sets;
          if (isVeryLast) continue;
          let rest;
          let restKind;
          if (set < sets) {
            rest = ex.restBetweenSets ?? block.restBetweenSets ?? ex.restAfter ?? block.restBetweenExercises ?? workout.defaultRestExercise ?? cfg.restExercise;
            restKind = 'set';
          } else if (!isLastExercise) {
            rest = ex.restAfter ?? block.restBetweenExercises ?? workout.defaultRestExercise ?? cfg.restExercise;
            restKind = ex.restAfter != null ? 'custom' : 'exercise';
          } else if (!isLastRound) {
            rest = block.restBetweenRounds ?? workout.defaultRestRound ?? cfg.restRound;
            restKind = 'round';
          } else {
            rest = workout.restBetweenBlocks ?? workout.defaultRestRound ?? cfg.restRound;
            restKind = 'block';
          }
          rest = Math.max(0, Math.round(Number(rest) || 0));
          if (rest > 0) {
            push({ type: 'rest', mode: 'time', name: 'Descanso', duration: rest, restKind, blockId: block.id, blockName: block.name, round, rounds, exIndex: xi + 1, exCount: block.exercises.length });
          }
        }
      });
    }
  });

  return { steps, summary: summarize(steps) };
}

function stepLabel(s) {
  if (s.mode === 'time') return `${formatDuration(s.duration)}${s.perSide ? ' por lado' : ''}`;
  if (s.reps == null) return 'Faça no seu ritmo';
  if (s.perSide) return `${s.reps} por lado`;
  return `${s.reps} ${s.reps === 1 ? 'repetição' : 'repetições'}`;
}

export function summarize(steps) {
  let timedSeconds = 0;
  let repsSteps = 0;
  let workSteps = 0;
  for (const s of steps) {
    if (s.type === 'work') workSteps += 1;
    if (s.type === 'work' && s.mode === 'reps') repsSteps += 1;
    else if (s.duration) timedSeconds += s.duration;
  }
  return { totalSteps: steps.length, workSteps, repsSteps, timedSeconds };
}

/** Próxima etapa de exercício a partir de um índice (para "A seguir"). */
export function nextWorkStep(steps, fromIndex) {
  for (let i = fromIndex + 1; i < steps.length; i += 1) if (steps[i].type === 'work') return steps[i];
  return null;
}
