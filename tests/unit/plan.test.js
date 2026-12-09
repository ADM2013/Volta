import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { parseWorkout } from '../../public/src/core/parser.js';
import { buildPlan, quantityLabel, nextWorkStep } from '../../public/src/core/plan.js';
import { SAMPLE_WORKOUT } from '../../public/src/core/sample.js';

const sample = parseWorkout(SAMPLE_WORKOUT);
const works = (steps) => steps.filter((s) => s.type === 'work');

describe('plano de etapas', () => {
  test('múltiplas voltas expandem as etapas (normal usa o maior valor da faixa)', () => {
    const { steps } = buildPlan(sample, { intensity: 'normal' });
    const abs = works(steps).filter((s) => s.blockName === 'Abdômen');
    // 5 exercícios x 3 voltas, prancha lateral com dois lados
    assert.equal(abs.length, 3 * 6);
    const body = works(steps).filter((s) => s.blockName === 'Corpo inteiro');
    assert.equal(body.length, 3 * 5);
    assert.equal(body.at(-1).round, 3);
  });

  test('dia leve usa o menor valor das faixas', () => {
    const { steps } = buildPlan(sample, { intensity: 'light' });
    const body = works(steps).filter((s) => s.blockName === 'Corpo inteiro');
    assert.equal(body.length, 2 * 5);
    assert.equal(body.find((s) => s.name === 'Flexão de braço').reps, 8);
    const normal = buildPlan(sample, { intensity: 'normal' }).steps.find((s) => s.name === 'Flexão de braço');
    assert.equal(normal.reps, 10);
  });

  test('redução configurável no dia leve', () => {
    const { steps } = buildPlan(sample, { intensity: 'light', settings: { lightReduction: 50 } });
    assert.equal(steps.find((s) => s.name === 'Polichinelos').duration, 30);
    assert.equal(steps.find((s) => s.name === 'Agachamento').reps, 8);
  });

  test('descanso automático padrão: 30 s entre exercícios, 60 s entre voltas', () => {
    const { steps } = buildPlan(sample);
    const i = steps.findIndex((s) => s.name === 'Prancha');
    assert.equal(steps[i + 1].type, 'rest');
    assert.equal(steps[i + 1].duration, 30);
    const lastOfRound1 = steps.findIndex((s) => s.blockName === 'Abdômen' && s.name === 'Prancha lateral' && s.side === 'Segundo lado' && s.round === 1);
    assert.equal(steps[lastOfRound1 + 1].restKind, 'round');
    assert.equal(steps[lastOfRound1 + 1].duration, 60);
  });

  test('descansos configuráveis pelo usuário', () => {
    const { steps } = buildPlan(sample, { settings: { restExercise: 15, restRound: 90 } });
    const rests = steps.filter((s) => s.type === 'rest');
    assert.ok(rests.every((r) => [15, 90].includes(r.duration)));
  });

  test('descanso específico de um exercício e do bloco têm prioridade', () => {
    const w = parseWorkout('Prancha — 30 s\nAgachamento — 15\nFlexão — 10\nFaça 2 voltas.');
    w.blocks[0].exercises[0].restAfter = 10;
    w.blocks[0].restBetweenRounds = 45;
    const { steps } = buildPlan(w);
    assert.equal(steps[1].duration, 10);
    assert.equal(steps[3].duration, 30);
    assert.equal(steps[5].duration, 45);
    assert.equal(steps[5].restKind, 'round');
  });

  test('tempo por lado vira dois cronômetros com troca de lado', () => {
    const { steps } = buildPlan(sample);
    const i = steps.findIndex((s) => s.name === 'Prancha lateral');
    assert.equal(steps[i].side, 'Primeiro lado');
    assert.equal(steps[i].duration, 20);
    assert.equal(steps[i + 1].type, 'switch');
    assert.equal(steps[i + 2].side, 'Segundo lado');
    const noSwitch = buildPlan(sample, { settings: { sideSwitch: 0 } }).steps;
    const j = noSwitch.findIndex((s) => s.name === 'Prancha lateral');
    assert.equal(noSwitch[j + 1].side, 'Segundo lado');
  });

  test('repetições por lado ficam numa só etapa, sem duração', () => {
    const { steps } = buildPlan(sample);
    const d = steps.find((s) => s.name === 'Dead bug');
    assert.equal(d.mode, 'reps');
    assert.equal(d.duration, null);
    assert.equal(d.label, '6 por lado');
  });

  test('séries por exercício intercalam descanso entre séries', () => {
    const w = parseWorkout('Supino — 3x10, descanso 90 s\nRemada — 3x12');
    const { steps } = buildPlan(w);
    const names = steps.map((s) => (s.type === 'rest' ? `rest${s.duration}` : `${s.name}${s.set}`));
    assert.deepEqual(names, ['Supino1', 'rest90', 'Supino2', 'rest90', 'Supino3', 'rest90', 'Remada1', 'rest30', 'Remada2', 'rest30', 'Remada3']);
  });

  test('sem descanso depois da última etapa e nenhum valor negativo', () => {
    const { steps } = buildPlan(sample);
    assert.equal(steps.at(-1).type, 'work');
    assert.ok(steps.every((s) => s.duration == null || s.duration > 0));
  });

  test('resumo estima o tempo cronometrado e conta etapas por repetição', () => {
    const { summary } = buildPlan(parseWorkout('Prancha — 30 s\nAgachamento — 15'));
    assert.equal(summary.timedSeconds, 60);
    assert.equal(summary.repsSteps, 1);
  });

  test('rótulos', () => {
    const b = sample.blocks;
    assert.equal(quantityLabel(b[0].exercises[0]), '1 min');
    assert.equal(quantityLabel(b[1].exercises[3]), '6 por lado');
    assert.equal(quantityLabel(b[1].exercises[4]), '20 s por lado');
    assert.equal(quantityLabel(b[2].exercises[1]), '8–10 repetições');
    assert.equal(quantityLabel(b[2].exercises[1], 'normal'), '10 repetições');
  });

  test('próximo exercício', () => {
    const { steps } = buildPlan(sample);
    assert.equal(nextWorkStep(steps, 0).name, 'Corrida parada');
    assert.equal(nextWorkStep(steps, steps.length - 1), null);
  });
});
