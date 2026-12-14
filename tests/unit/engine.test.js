import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  createSession, tick, pause, resume, skip, back, completeReps, finish, addTime,
  remainingMs, currentStep, activeMs, restore, isValidSession, historyEntry, MAX_AWAY_MS, withLead, LEAD_SECONDS,
} from '../../public/src/core/engine.js';

const T0 = 1_700_000_000_000;
const S = (n) => n * 1000;
const steps = [
  { type: 'work', mode: 'time', name: 'Prancha', duration: 30, blockName: 'A' },
  { type: 'rest', mode: 'time', name: 'Descanso', duration: 30 },
  { type: 'work', mode: 'reps', name: 'Agachamento', reps: 15, duration: null, blockName: 'A' },
  { type: 'rest', mode: 'time', name: 'Descanso', duration: 60 },
  { type: 'work', mode: 'time', name: 'Polichinelo', duration: 20, blockName: 'A' },
];
const start = () => createSession({ steps, title: 'Teste' }, T0);

describe('cronômetro por timestamps', () => {
  test('contagem regressiva a partir do tempo real', () => {
    const s = start();
    assert.equal(remainingMs(s, T0), S(30));
    assert.equal(remainingMs(s, T0 + S(12)), S(18));
  });

  test('nunca fica negativo', () => {
    const s = start();
    assert.equal(remainingMs(s, T0 + S(500)), 0);
  });

  test('ao terminar, inicia o descanso automaticamente e depois espera na etapa por repetição', () => {
    let { session, events } = tick(start(), T0 + S(30));
    assert.equal(currentStep(session).name, 'Descanso');
    assert.equal(events[0].type, 'complete');
    ({ session, events } = tick(session, T0 + S(61)));
    assert.equal(currentStep(session).name, 'Agachamento');
    // repetições não terminam sozinhas, nem uma hora depois
    ({ session } = tick(session, T0 + S(3600)));
    assert.equal(currentStep(session).name, 'Agachamento');
  });

  test('recupera várias etapas que terminaram em segundo plano, sem perder o excedente', () => {
    const { session, events } = tick(start(), T0 + S(45));
    assert.equal(events.length, 1);
    assert.equal(currentStep(session).name, 'Descanso');
    assert.equal(remainingMs(session, T0 + S(45)), S(15));
  });

  test('pausar congela o tempo e continuar retoma de onde parou', () => {
    let s = pause(start(), T0 + S(10));
    assert.equal(s.status, 'paused');
    assert.equal(remainingMs(s, T0 + S(100)), S(20));
    s = resume(s, T0 + S(100));
    assert.equal(remainingMs(s, T0 + S(105)), S(15));
    assert.equal(activeMs(s, T0 + S(105)), S(15));
  });

  test('pausar e continuar repetidas vezes não acumula erro', () => {
    let s = start();
    let now = T0;
    for (let k = 0; k < 10; k += 1) {
      now += S(1);
      s = pause(s, now);
      now += S(7);
      s = resume(s, now);
    }
    assert.equal(remainingMs(s, now), S(20));
  });

  test('chamadas duplicadas de tick não aceleram o relógio', () => {
    let s = start();
    for (let k = 0; k < 50; k += 1) s = tick(s, T0 + S(10)).session;
    assert.equal(remainingMs(s, T0 + S(10)), S(20));
    assert.equal(s.index, 0);
  });

  test('pause e resume são idempotentes', () => {
    const p = pause(pause(start(), T0 + S(5)), T0 + S(9));
    assert.equal(remainingMs(p, T0 + S(9)), S(25));
    const r = resume(resume(p, T0 + S(20)), T0 + S(25));
    assert.equal(remainingMs(r, T0 + S(25)), S(20));
  });

  test('pular etapa e pular descanso', () => {
    let s = skip(start(), T0 + S(3));
    assert.equal(currentStep(s).name, 'Descanso');
    assert.equal(remainingMs(s, T0 + S(3)), S(30));
    s = skip(s, T0 + S(4));
    assert.equal(currentStep(s).name, 'Agachamento');
    assert.ok(s.log.every((l) => l.skipped));
  });

  test('concluir exercício por repetição inicia o descanso', () => {
    let s = skip(skip(start(), T0), T0);
    s = completeReps(s, T0 + S(40));
    assert.equal(currentStep(s).name, 'Descanso');
    assert.equal(remainingMs(s, T0 + S(40)), S(60));
  });

  test('voltar vai ao exercício anterior, pulando descansos', () => {
    let s = skip(skip(start(), T0), T0); // Agachamento
    s = back(s, T0 + S(1));
    assert.equal(currentStep(s).name, 'Prancha');
    assert.equal(remainingMs(s, T0 + S(1)), S(30));
    s = back(s, T0 + S(2));
    assert.equal(s.index, 0);
  });

  test('pular durante a pausa mantém pausado', () => {
    let s = pause(start(), T0 + S(5));
    s = skip(s, T0 + S(6));
    assert.equal(s.status, 'paused');
    assert.equal(remainingMs(s, T0 + S(60)), S(30));
  });

  test('+15 s no descanso', () => {
    let s = skip(start(), T0);
    s = addTime(s, 15, T0);
    assert.equal(remainingMs(s, T0), S(45));
    assert.equal(steps[1].duration, 30, 'não altera o plano original');
  });

  test('termina ao fim da última etapa e registra conclusão', () => {
    let s = start();
    s = tick(s, T0 + S(60)).session; // prancha + descanso
    s = completeReps(s, T0 + S(100));
    const { session, events } = tick(s, T0 + S(100 + 60 + 20));
    assert.equal(session.status, 'finished');
    assert.equal(session.completedAll, true);
    assert.ok(events.some((e) => e.type === 'finished'));
    const h = historyEntry(session, T0 + S(200));
    assert.equal(h.workDone, 3);
    assert.deepEqual(h.exercises.map((e) => e.name), ['Prancha', 'Agachamento', 'Polichinelo']);
  });

  test('encerrar antes do fim', () => {
    const s = finish(start(), T0 + S(10));
    assert.equal(s.status, 'finished');
    assert.equal(s.completedAll, false);
    assert.equal(activeMs(s, T0 + S(99)), S(10));
  });
});

describe('recuperação após fechar o app', () => {
  test('sessão salva em JSON é restaurada e recalculada', () => {
    const saved = JSON.parse(JSON.stringify(tick(start(), T0 + S(5)).session));
    const { session } = restore(saved, T0 + S(40));
    assert.equal(currentStep(session).name, 'Descanso');
    assert.equal(remainingMs(session, T0 + S(40)), S(20));
  });

  test('ausência longa volta pausada no ponto da última atividade', () => {
    const saved = tick(start(), T0 + S(10)).session; // lastSeenAt = T0+10s
    const { session, autoPaused } = restore(saved, T0 + MAX_AWAY_MS + S(60));
    assert.equal(autoPaused, true);
    assert.equal(session.status, 'paused');
    assert.equal(currentStep(session).name, 'Prancha');
    assert.equal(remainingMs(session, Date.now()), S(20));
  });

  test('sessão pausada continua pausada', () => {
    const saved = pause(start(), T0 + S(3));
    const { session } = restore(saved, T0 + S(9999));
    assert.equal(remainingMs(session, T0 + S(9999)), S(27));
  });

  test('dados corrompidos são descartados', () => {
    assert.equal(restore({ v: 1, steps: [] }, T0).session, null);
    assert.equal(restore(null, T0).session, null);
    assert.equal(isValidSession({ ...start(), index: 99 }), false);
    assert.equal(isValidSession({ ...start(), stepElapsedBefore: -5 }), false);
  });

  test('não cria sessão sem etapas', () => {
    assert.throws(() => createSession({ steps: [] }, T0));
  });
});

describe('contagem inicial', () => {
  test('3 segundos antes do primeiro exercício e depois segue sozinho', () => {
    const led = withLead(steps);
    assert.equal(LEAD_SECONDS, 3);
    assert.equal(led.length, steps.length + 1);
    assert.equal(led[0].type, 'lead');
    assert.equal(withLead(led), led, 'não duplica a contagem');
    let s = createSession({ steps: led }, T0);
    assert.equal(remainingMs(s, T0), 3000);
    const r = tick(s, T0 + S(3));
    assert.equal(currentStep(r.session).name, 'Prancha');
    assert.equal(r.events[0].step.type, 'lead');
    assert.equal(remainingMs(r.session, T0 + S(3)), 30_000, 'o exercício começa inteiro depois da contagem');
  });

  test('"voltar" no primeiro exercício recomeça o exercício, sem voltar à contagem', () => {
    let s = createSession({ steps: withLead(steps) }, T0);
    s = tick(s, T0 + S(3)).session;
    s = back(s, T0 + S(10));
    assert.equal(currentStep(s).name, 'Prancha');
    assert.equal(remainingMs(s, T0 + S(10)), 30_000);
  });

  test('a contagem não conta como exercício no histórico', () => {
    let s = createSession({ steps: withLead(steps) }, T0);
    s = tick(s, T0 + S(3 + 30)).session;
    const h = historyEntry(finish(s, T0 + S(40)), T0 + S(40));
    assert.equal(h.workDone, 1);
    assert.equal(h.workSteps, steps.filter((x) => x.type === 'work').length);
  });
});
