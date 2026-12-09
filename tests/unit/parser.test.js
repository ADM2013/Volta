import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { parseWorkout, parseQuantity, parseDuration, parseRounds, parseExerciseLine } from '../../public/src/core/parser.js';
import { SAMPLE_WORKOUT } from '../../public/src/core/sample.js';

const ex = (r, block, name) => r.blocks[block].exercises.find((e) => e.name === name);

describe('treino de teste (tabelas Markdown)', () => {
  const r = parseWorkout(SAMPLE_WORKOUT);

  test('lê título e quatro blocos na ordem', () => {
    assert.equal(r.error, null);
    assert.equal(r.title, 'Seu treino até fevereiro');
    assert.deepEqual(r.blocks.map((b) => b.name), ['Aquecimento', 'Abdômen', 'Corpo inteiro', 'Alongamento']);
    assert.deepEqual(r.blocks.map((b) => b.exercises.length), [5, 5, 5, 4]);
  });

  test('identifica aquecimento e alongamento', () => {
    assert.equal(r.blocks[0].kind, 'warmup');
    assert.equal(r.blocks[3].kind, 'cooldown');
    assert.equal(r.blocks[1].kind, 'main');
  });

  test('voltas, incluindo faixa "2 a 3"', () => {
    assert.equal(r.blocks[0].rounds, 1);
    assert.equal(r.blocks[1].rounds, 3);
    assert.equal(r.blocks[2].rounds, 2);
    assert.equal(r.blocks[2].roundsMax, 3);
    assert.equal(r.blocks[3].rounds, 1);
  });

  test('exercícios por tempo', () => {
    const p = ex(r, 0, 'Polichinelos');
    assert.equal(p.mode, 'time');
    assert.equal(p.duration, 60);
    assert.equal(ex(r, 1, 'Prancha').duration, 30);
    assert.equal(ex(r, 3, 'Respiração e relaxamento').duration, 60);
  });

  test('exercícios por repetição sem duração inventada', () => {
    const a = ex(r, 1, 'Abdominal bicicleta');
    assert.equal(a.mode, 'reps');
    assert.equal(a.reps, 15);
    assert.equal(a.duration, null);
    assert.equal(ex(r, 2, 'Mountain climbers').reps, 20);
  });

  test('repetições por lado: "12 (6 por lado)"', () => {
    const d = ex(r, 1, 'Dead bug');
    assert.equal(d.mode, 'reps');
    assert.equal(d.perSide, true);
    assert.equal(d.reps, 6);
    assert.equal(d.repsTotal, 12);
    assert.equal(ex(r, 2, 'Bird dog').reps, 6);
  });

  test('tempo por lado: "20 segundos por lado"', () => {
    const p = ex(r, 1, 'Prancha lateral');
    assert.equal(p.mode, 'time');
    assert.equal(p.perSide, true);
    assert.equal(p.duration, 20);
  });

  test('faixa de repetições "8–10"', () => {
    const f = ex(r, 2, 'Flexão de braço');
    assert.equal(f.reps, 8);
    assert.equal(f.repsMax, 10);
  });

  test('não inventa descanso: campos ficam vazios para usar o padrão', () => {
    for (const b of r.blocks) {
      assert.equal(b.restBetweenExercises, null);
      assert.equal(b.restBetweenRounds, null);
      for (const e of b.exercises) assert.equal(e.restAfter, null);
    }
  });

  test('frequência semanal: intensidades não viram exercícios', () => {
    const names = r.blocks.flatMap((b) => b.exercises.map((e) => e.name.toLowerCase()));
    assert.ok(!names.some((n) => /normal|leve|segunda|descanso/.test(n)));
    assert.equal(r.schedule.length, 7);
    const byDay = Object.fromEntries(r.schedule.map((s) => [s.day, s.intensity]));
    assert.deepEqual(byDay, { 1: 'normal', 2: 'light', 3: 'normal', 4: 'light', 5: 'normal', 6: 'rest', 0: 'rest' });
    assert.equal(r.schedule.find((s) => s.day === 6).text, 'descanso ou atividade divertida');
  });

  test('ambiguidades geram avisos para revisão', () => {
    assert.ok(r.warnings.some((w) => /Corpo inteiro/.test(w.message) && w.kind === 'range'));
    assert.ok(r.warnings.some((w) => /Flexão/.test(w.message)));
  });
});

describe('texto simples', () => {
  test('lista com "Faça 3 voltas."', () => {
    const r = parseWorkout('Prancha — 30 segundos\nAbdominal bicicleta — 15 repetições\nAgachamento — 15 repetições\nFaça 3 voltas.');
    assert.equal(r.blocks.length, 1);
    assert.equal(r.blocks[0].rounds, 3);
    assert.deepEqual(r.blocks[0].exercises.map((e) => [e.name, e.mode, e.duration ?? e.reps]), [
      ['Prancha', 'time', 30],
      ['Abdominal bicicleta', 'reps', 15],
      ['Agachamento', 'reps', 15],
    ]);
  });

  test('formato típico de chat com negrito, séries, sub-itens e descanso', () => {
    const r = parseWorkout(`**Treino A – Superiores**
1. **Flexão de braço** – 3x12
   - Mantenha o core firme
2. **Remada curvada** – 3 séries de 10 a 12 repetições (descanso 60s)
3. Prancha: 3 x 45s
4. Afundo 10 por perna
Descanse 1 min entre exercícios e 2 min entre as voltas.`);
    const b = r.blocks[0];
    assert.equal(b.name, 'Treino A – Superiores');
    assert.equal(b.restBetweenExercises, 60);
    assert.equal(b.restBetweenRounds, 120);
    const [flex, remada, prancha, afundo] = b.exercises;
    assert.deepEqual([flex.sets, flex.reps, flex.notes], [3, 12, 'Mantenha o core firme']);
    assert.deepEqual([remada.sets, remada.reps, remada.repsMax, remada.restBetweenSets], [3, 10, 12, 60]);
    assert.deepEqual([prancha.mode, prancha.sets, prancha.duration], ['time', 3, 45]);
    assert.deepEqual([afundo.perSide, afundo.reps], [true, 10]);
  });

  test('voltas por extenso e descanso geral', () => {
    const r = parseWorkout(`Circuito (três voltas)
- Burpee: 10
- Polichinelo: 45 seg
- Descanso: 20 s
- Abdominal: 20
Intervalo de 90 segundos entre as voltas`);
    const b = r.blocks[0];
    assert.equal(b.name, 'Circuito');
    assert.equal(b.rounds, 3);
    assert.equal(b.restBetweenRounds, 90);
    assert.equal(b.exercises.length, 3);
    assert.equal(b.exercises[1].restAfter, 20);
  });

  test('instruções viram observações, não exercícios', () => {
    const r = parseWorkout(`Agachamento 15
Flexão 10
Mantenha a coluna neutra durante todo o treino.
Beba água entre as séries.`);
    assert.equal(r.blocks[0].exercises.length, 2);
    assert.equal(r.blocks[0].notes.length, 2);
  });

  test('seção de dicas vai para as notas do treino', () => {
    const r = parseWorkout(`## Treino
- Agachamento: 12
## Dicas
- Respire fundo
- Durma bem`);
    assert.equal(r.blocks.length, 1);
    assert.equal(r.notes.length, 2);
  });

  test('tabela com colunas de séries, repetições e descanso', () => {
    const r = parseWorkout(`| Exercício | Séries | Repetições | Descanso |
|---|---|---|---|
| Supino | 4 | 10 | 90 s |
| Prancha | 3 | 40 segundos | 30 s |`);
    const [supino, prancha] = r.blocks[0].exercises;
    assert.deepEqual([supino.sets, supino.reps, supino.restBetweenSets], [4, 10, 90]);
    assert.deepEqual([prancha.mode, prancha.sets, prancha.duration], ['time', 3, 40]);
  });

  test('exercício sem quantidade gera aviso e não recebe valor inventado', () => {
    const r = parseWorkout(`Aquecimento:
- Mobilidade de ombros
- Polichinelo 1 min`);
    const m = r.blocks[0].exercises[0];
    assert.equal(m.name, 'Mobilidade de ombros');
    assert.equal(m.reps, null);
    assert.equal(m.duration, null);
    assert.ok(r.warnings.some((w) => w.exerciseId === m.id && w.kind === 'missing'));
  });

  test('texto vazio ou sem exercícios devolve erro amigável', () => {
    assert.ok(parseWorkout('').error);
    assert.ok(parseWorkout('Bom dia! Hoje é dia de descansar.').error);
  });

  test('valores absurdos são limitados e avisados', () => {
    const r = parseWorkout('Prancha — 99999 minutos\nAgachamento — 5000');
    const [p, a] = r.blocks[0].exercises;
    assert.ok(p.duration <= 3 * 3600);
    assert.ok(a.reps <= 1000);
    assert.ok(r.warnings.length >= 2);
  });

  test('emojis e marcadores de lista não atrapalham', () => {
    const r = parseWorkout('🔥 Treino rápido\n• 💪 Flexão — 12\n• ⏱️ Prancha — 1:30');
    const [f, p] = r.blocks[0].exercises;
    assert.equal(f.name, 'Flexão');
    assert.equal(p.duration, 90);
  });
});

describe('formatos comuns de assistentes de IA', () => {
  test('aquecimento com duração no título, "repetir 3x" e alongamento final em bloco próprio', () => {
    const r = parseWorkout(`Aquecimento (5 minutos):
- 1 minuto de polichinelos
- 30 segundos de agachamento livre

Circuito principal – repetir 3x
1. Agachamento: 3 séries de 15 repetições
2. Prancha: 45 segundos
3. Burpees: 10 repetições

Descanso de 1 minuto entre as séries.

Alongamento final: 5 minutos`);
    assert.deepEqual(r.blocks.map((b) => [b.name, b.kind, b.rounds]), [
      ['Aquecimento', 'warmup', 1], ['Circuito principal', 'main', 3], ['Alongamento final', 'cooldown', 1],
    ]);
    assert.deepEqual(r.blocks[0].exercises.map((e) => [e.name, e.duration]), [['Polichinelos', 60], ['Agachamento livre', 30]]);
    assert.equal(r.blocks[2].exercises[0].duration, 300);
    assert.ok(r.warnings.some((w) => /3 séries dentro de um bloco com 3 voltas/.test(w.message)));
  });

  test('HIIT com linha de formato (trabalho/descanso e voltas)', () => {
    const r = parseWorkout(`## 🔥 Treino HIIT (20 min)

**Formato:** 40 segundos de exercício / 20 segundos de descanso. Repita o circuito 4 vezes.

1. **Jumping jacks** – 40s
2. **Agachamento com salto** – 40s
3. **Mountain climber** – 40s
4. **Burpee** – 40s

Descanse 1 minuto entre as rodadas.

> Dica: mantenha o ritmo constante.`);
    const b = r.blocks[0];
    assert.equal(r.blocks.length, 1);
    assert.equal(b.exercises.length, 4);
    assert.ok(!b.exercises.some((e) => /formato/i.test(e.name)));
    assert.deepEqual([b.rounds, b.restBetweenExercises, b.restBetweenRounds], [4, 20, 60]);
  });

  test('lista de academia com título solto e séries x repetições', () => {
    const r = parseWorkout('Treino de pernas\nAgachamento 4x12\nLeg press 4x10-12\nCadeira extensora 3x15\nIntervalo de 60s entre séries');
    assert.equal(r.title, 'Treino de pernas');
    const [ag, lp] = r.blocks[0].exercises;
    assert.deepEqual([ag.sets, ag.reps], [4, 12]);
    assert.deepEqual([lp.sets, lp.reps, lp.repsMax], [4, 10, 12]);
    assert.equal(r.blocks[0].restBetweenSets, 60);
  });
});

describe('unidades', () => {
  test('durações', () => {
    const cases = [
      ['30 segundos', 30], ['30s', 30], ['30 seg', 30], ['45"', 45], ['1 min', 60], ['2 minutos', 120],
      ['1:30', 90], ['1 min 30 s', 90], ['1min30s', 90], ['1,5 min', 90], ["2'", 120],
    ];
    for (const [t, sec] of cases) assert.equal(parseDuration(t.toLowerCase()).seconds, sec, t);
  });

  test('quantidades', () => {
    assert.deepEqual(pickQ(parseQuantity('15')), { mode: 'reps', reps: 15 });
    assert.deepEqual(pickQ(parseQuantity('15 repetições')), { mode: 'reps', reps: 15 });
    assert.deepEqual(pickQ(parseQuantity('3x12')), { mode: 'reps', reps: 12, sets: 3 });
    assert.deepEqual(pickQ(parseQuantity('3 séries de 12')), { mode: 'reps', reps: 12, sets: 3 });
    assert.deepEqual(pickQ(parseQuantity('3 x 30s')), { mode: 'time', duration: 30, sets: 3 });
    assert.deepEqual(pickQ(parseQuantity('8 a 10')), { mode: 'reps', reps: 8, repsMax: 10 });
    assert.deepEqual(pickQ(parseQuantity('30-45 segundos')), { mode: 'time', duration: 30, durationMax: 45 });
    assert.deepEqual(pickQ(parseQuantity('10 por perna')), { mode: 'reps', reps: 10, perSide: true });
    assert.deepEqual(pickQ(parseQuantity('40 segundos (20 por lado)')), { mode: 'time', duration: 20, perSide: true });
    assert.equal(parseQuantity('sem número'), null);
  });

  test('voltas', () => {
    assert.deepEqual(pick(parseRounds('3 voltas'), ['rounds', 'roundsMax']), { rounds: 3, roundsMax: null });
    assert.deepEqual(pick(parseRounds('2 a 3 voltas'), ['rounds', 'roundsMax']), { rounds: 2, roundsMax: 3 });
    assert.deepEqual(pick(parseRounds('repita 4 vezes'), ['rounds', 'roundsMax']), { rounds: 4, roundsMax: null });
    assert.equal(parseRounds('Circuito (3x)').rounds, 3);
  });

  test('linha com quantidade antes do nome', () => {
    const r = parseExerciseLine('30 s de prancha');
    assert.equal(r.name, 'Prancha');
    assert.equal(r.quantity.duration, 30);
  });
});

function pick(o, keys) {
  return Object.fromEntries(keys.map((k) => [k, o[k]]));
}
function pickQ(q) {
  const out = { mode: q.mode };
  for (const k of ['duration', 'durationMax', 'reps', 'repsMax', 'sets']) if (q[k] != null) out[k] = q[k];
  if (q.perSide) out.perSide = true;
  return out;
}
