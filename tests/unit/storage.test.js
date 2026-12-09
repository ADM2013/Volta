import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { createStorage, APP_DEFAULTS } from '../../public/src/core/storage.js';
import { createSession } from '../../public/src/core/engine.js';
import { weeklyCounts, monthGrid, totals } from '../../public/src/core/stats.js';

function fakeBackend() {
  const m = new Map();
  return {
    m,
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
  };
}

describe('armazenamento local', () => {
  test('configurações com padrões e validação', () => {
    const b = fakeBackend();
    const st = createStorage(b);
    assert.equal(st.getSettings().restExercise, 30);
    assert.equal(st.getSettings().restRound, 60);
    st.saveSettings({ ...APP_DEFAULTS, restExercise: -4, restRound: 'abc', lightReduction: 500 });
    const s = st.getSettings();
    assert.equal(s.restExercise, 30);
    assert.equal(s.restRound, 60);
    assert.equal(s.lightReduction, 90);
  });

  test('treinos salvos: inclui, atualiza e exclui', () => {
    const st = createStorage(fakeBackend());
    st.saveWorkout({ id: 'a', title: 'A', blocks: [] });
    st.saveWorkout({ id: 'b', title: 'B', blocks: [] });
    st.saveWorkout({ id: 'a', title: 'A2', blocks: [] });
    assert.deepEqual(st.getWorkouts().map((w) => w.title), ['A2', 'B']);
    st.deleteWorkout('a');
    assert.deepEqual(st.getWorkouts().map((w) => w.id), ['b']);
  });

  test('JSON corrompido não quebra a leitura', () => {
    const b = fakeBackend();
    b.setItem('volta:v1:workouts', '{oops');
    b.setItem('volta:v1:session', '{"v":1}');
    const st = createStorage(b);
    assert.deepEqual(st.getWorkouts(), []);
    assert.equal(st.getSession(), null);
  });

  test('sessão em andamento persiste', () => {
    const st = createStorage(fakeBackend());
    const s = createSession({ steps: [{ type: 'work', mode: 'time', duration: 10, name: 'x' }] }, 1000);
    st.saveSession(s);
    assert.equal(st.getSession().id, s.id);
    st.clearSession();
    assert.equal(st.getSession(), null);
  });

  test('falha de cota é informada sem lançar exceção', () => {
    const st = createStorage({ getItem: () => null, setItem: () => { throw new Error('QuotaExceededError'); }, removeItem: () => {} });
    assert.equal(st.saveWorkout({ id: 'a', blocks: [] }), false);
    assert.ok(st.lastError);
  });

  test('exportar e importar backup sem duplicar', () => {
    const a = createStorage(fakeBackend());
    a.saveWorkout({ id: 'w', title: 'W', blocks: [] });
    a.addHistory({ id: 'h', startedAt: 5 });
    const b = createStorage(fakeBackend());
    b.importAll(a.exportAll());
    b.importAll(a.exportAll());
    assert.equal(b.getWorkouts().length, 1);
    assert.equal(b.getHistory().length, 1);
    assert.throws(() => b.importAll({ foo: 1 }));
  });
});

describe('estatísticas', () => {
  const now = new Date(2026, 11, 9, 12).getTime(); // quarta-feira
  const day = (d, h = 8) => new Date(2026, 11, d, h).getTime();
  const history = [
    { id: '1', startedAt: day(7), activeMs: 1000, completedAll: true },
    { id: '2', startedAt: day(8), activeMs: 2000, completedAll: false },
    { id: '3', startedAt: day(1), activeMs: 3000, completedAll: true },
  ];

  test('frequência semanal', () => {
    const w = weeklyCounts(history, now, 3);
    assert.deepEqual(w.map((x) => x.count), [0, 1, 2]);
  });

  test('calendário do mês', () => {
    const cells = monthGrid(history, 2026, 11);
    assert.equal(cells.length % 7, 0);
    assert.equal(cells.filter(Boolean).length, 31);
    assert.equal(cells.find((c) => c && c.day === 7).count, 1);
  });

  test('totais', () => {
    assert.deepEqual(totals(history, now), { count: 3, completed: 2, thisWeek: 2, activeMs: 6000 });
  });
});
