import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { MOVES, findMove } from '../../public/src/core/moves.js';
import { frameAt, ik, VIEW } from '../../public/src/core/figure.js';
import { parseWorkout } from '../../public/src/core/parser.js';
import { SAMPLE_WORKOUT } from '../../public/src/core/sample.js';

const PHASES = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9];
const JOINTS = ['head', 'neck', 'hip', 'hand1', 'hand2', 'elbow1', 'elbow2', 'knee1', 'knee2', 'ankle1', 'ankle2'];

function signature(move) {
  return PHASES.flatMap((t) => {
    const f = frameAt(move.anim, t);
    return JOINTS.flatMap((j) => f[j]);
  });
}

describe('demonstrações dos exercícios', () => {
  test('cada exercício do treino de exemplo tem a sua própria animação', () => {
    const w = parseWorkout(SAMPLE_WORKOUT);
    const names = w.blocks.flatMap((b) => b.exercises.map((e) => e.name));
    assert.equal(names.length, 19);
    const ids = names.map((n) => findMove(n)?.id);
    assert.ok(ids.every(Boolean), `sem animação: ${names.filter((n, i) => !ids[i]).join(', ')}`);
    assert.equal(new Set(ids).size, 19, 'dois exercícios diferentes não podem dividir a mesma animação');
  });

  test('nenhuma animação da biblioteca repete outra', () => {
    const ids = MOVES.map((m) => m.id);
    assert.equal(new Set(ids).size, ids.length);
    const sigs = MOVES.map(signature);
    for (let i = 0; i < sigs.length; i++) {
      for (let j = i + 1; j < sigs.length; j++) {
        const diff = Math.max(...sigs[i].map((v, k) => Math.abs(v - sigs[j][k])));
        assert.ok(diff > 5, `${MOVES[i].id} e ${MOVES[j].id} são praticamente iguais`);
      }
    }
  });

  test('toda animação se mexe (ou respira) e tem dica de execução', () => {
    for (const m of MOVES) {
      const a = frameAt(m.anim, 0);
      const moved = PHASES.some((t) => {
        const b = frameAt(m.anim, t);
        return JOINTS.some((j) => Math.hypot(a[j][0] - b[j][0], a[j][1] - b[j][1]) > 0.4);
      });
      assert.ok(moved, `${m.id} está parada`);
      assert.ok(m.cue && m.cue.length > 20 && m.cue.length < 120, `${m.id}: dica`);
    }
  });

  test('o boneco fica dentro do quadro e não atravessa o chão', () => {
    for (const m of MOVES) {
      for (let i = 0; i < 40; i++) {
        const f = frameAt(m.anim, i / 40);
        for (const j of JOINTS) {
          const [x, y] = f[j];
          assert.ok(Number.isFinite(x) && Number.isFinite(y), `${m.id}: ${j} inválido`);
          if (m.anim.ground !== false) assert.ok(y <= VIEW.floor + 3, `${m.id}: ${j} abaixo do chão em t=${i / 40} (y=${y.toFixed(1)})`);
          assert.ok(x > -40 && x < 240 && y > -20, `${m.id}: ${j} fora do quadro`);
        }
      }
    }
  });

  test('o ciclo fecha sem salto entre o fim e o começo', () => {
    for (const m of MOVES) {
      const a = frameAt(m.anim, 0);
      const b = frameAt(m.anim, 0.9999);
      for (const j of JOINTS) assert.ok(Math.hypot(a[j][0] - b[j][0], a[j][1] - b[j][1]) < 1.5, `${m.id}: ${j} salta no fim do ciclo`);
    }
  });

  test('reconhece sinônimos e variações comuns do nome', () => {
    const cases = {
      'POLICHINELOS': 'polichinelo',
      'Jumping jacks': 'polichinelo',
      'Corrida estacionária': 'corrida-parada',
      'Skipping': 'elevacao-joelhos',
      'Prancha frontal': 'prancha',
      'Prancha lateral (cada lado)': 'prancha-lateral',
      'Escalador': 'escalador',
      'Agachamento livre': 'agachamento',
      'Agachamento com salto': 'agachamento-salto',
      'Agachamento sumô': 'agachamento-sumo',
      'Flexões': 'flexao',
      'Flexão com joelhos apoiados': 'flexao-joelhos',
      'Elevação pélvica': 'ponte',
      'Joelhos ao peito': 'elevacao-joelhos-deitado',
      'Burpees': 'burpee',
      'Afundo alternado': 'afundo',
      'Abdominal remador': 'abdominal-remador',
      'Abdominal': 'abdominal',
      'Pular corda': 'pular-corda',
      'Russian twist': 'rotacao-russa',
      'Alongamento de quadríceps': 'alongamento-quadriceps',
      'Postura da criança': 'alongamento-costas',
      'Cadeirinha': 'cadeirinha',
      'Tríceps no banco': 'triceps-banco',
      'Barra fixa': 'barra-fixa',
    };
    for (const [name, id] of Object.entries(cases)) assert.equal(findMove(name)?.id, id, name);
  });

  test('não mostra animação quando não reconhece o exercício com segurança', () => {
    for (const name of ['Supino reto', 'Leg press', 'Flexão diamante', 'Agachamento búlgaro', 'Flexão declinada', 'Rotação de ombros', 'Bicicleta ergométrica', 'Rosca martelo', 'Normal', '', '   ']) {
      assert.equal(findMove(name), null, name);
    }
  });

  test('cinemática: a articulação respeita os segmentos e o lado escolhido', () => {
    const [P, J, E] = ik([0, 0], [0, 20], 13, 13, 1);
    assert.ok(Math.abs(Math.hypot(J[0] - P[0], J[1] - P[1]) - 13) < 1e-6);
    assert.ok(Math.abs(Math.hypot(E[0] - J[0], E[1] - J[1]) - 13) < 1e-6);
    assert.ok(J[0] > 0, 'bend 1 dobra para a direita quando o membro aponta para baixo');
    assert.ok(ik([0, 0], [0, 20], 13, 13, -1)[1][0] < 0);
    // Alvo inalcançável: estica o membro na direção do alvo, sem quebrar
    const far = ik([0, 0], [0, 100], 13, 13);
    assert.ok(Math.abs(far[2][1] - 26) < 0.01);
  });
});
