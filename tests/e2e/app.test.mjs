// Testes de ponta a ponta no Chromium (Playwright).
// Rodam o app real servido localmente; o relógio é simulado com page.clock quando o teste mede tempo.
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startServer } from '../../scripts/serve.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const PORT = 5199;
const URL_ = `http://localhost:${PORT}/`;
let server;
let browser;

before(async () => {
  server = await startServer(PORT);
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

const SIMPLE = 'Prancha — 30 segundos\nAbdominal bicicleta — 15 repetições\nAgachamento — 15 repetições\nFaça 3 voltas.';

async function newPage({ clock = false, swBlock = true } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, serviceWorkers: swBlock ? 'block' : 'allow' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  if (clock) await page.clock.install({ time: new Date('2026-12-09T10:00:00') });
  page.errors = errors;
  return { ctx, page };
}

async function interpret(page, text) {
  await page.goto(URL_);
  await page.fill('#workout-text', text);
  await page.click('button[type="submit"]');
  await page.waitForSelector('.review');
}

const timeText = (page) => page.locator('#r-time').textContent();

/** Começa o treino. Por padrão pula a contagem inicial de 3 s (testada à parte). */
async function begin(page, { lead = false } = {}) {
  await page.click('[data-action="start"]');
  await page.waitForSelector('.run');
  if (!lead && (await page.locator('#run').getAttribute('data-phase')) === 'lead') await page.click('#r-skip');
}

describe('interpretação na interface', () => {
  test('treino de exemplo: tabelas Markdown, blocos, avisos e agenda', async () => {
    const { ctx, page } = await newPage();
    await page.goto(URL_);
    await page.click('[data-action="sample"]');
    await page.click('button[type="submit"]');
    await page.waitForSelector('.review');
    const blocks = await page.locator('.block-name').allTextContents();
    assert.deepEqual(blocks, ['Aquecimento', 'Abdômen', 'Corpo inteiro', 'Alongamento']);
    assert.equal(await page.locator('.exercise').count(), 19);
    assert.match(await page.locator('.notice').textContent(), /Corpo inteiro: 2 a 3 voltas/);
    assert.equal(await page.locator('.day').count(), 7);
    const qty = await page.locator('.exercise-qty').allTextContents();
    assert.ok(qty.includes('6 por lado'));
    assert.ok(qty.includes('20 s por lado'));
    // "normal" e "leve" não viraram exercícios
    const names = (await page.locator('.exercise-name').allTextContents()).join('|').toLowerCase();
    assert.doesNotMatch(names, /normal|leve|segunda/);
    assert.deepEqual(page.errors, []);
    await ctx.close();
  });

  test('dia de descanso não gera etapas e bloqueia o início', async () => {
    const { ctx, page } = await newPage();
    await page.goto(URL_);
    await page.click('[data-action="sample"]');
    await page.click('button[type="submit"]');
    await page.click('.day[data-day="6"]');
    await page.waitForSelector('.rest-day');
    assert.equal(await page.locator('[data-action="start"]').isDisabled(), true);
    await page.click('.day[data-day="2"]'); // terça: leve
    assert.equal(await page.locator('[data-action="start"]').isDisabled(), false);
    assert.equal(await page.locator('.segmented [data-value="light"]').getAttribute('aria-checked'), 'true');
    assert.match(await page.locator('.block-meta').nth(2).textContent(), /hoje 2/);
    await ctx.close();
  });

  test('texto vazio mostra erro claro', async () => {
    const { ctx, page } = await newPage();
    await page.goto(URL_);
    await page.click('button[type="submit"]');
    assert.match(await page.locator('#paste-error').textContent(), /Cole um treino/);
    await ctx.close();
  });

  test('edição manual: alterar, adicionar, reordenar e excluir', async () => {
    const { ctx, page } = await newPage();
    await interpret(page, SIMPLE);
    // alterar Prancha para 45 s
    await page.click('.exercise-main >> nth=0');
    await page.fill('dialog input[name="dsec"]', '45');
    await page.click('dialog button[type="submit"]');
    await page.waitForSelector('dialog', { state: 'detached' });
    assert.equal(await page.locator('.exercise-qty').first().textContent(), '45 s');
    // adicionar exercício por repetição
    await page.click('[data-action="add-exercise"]');
    await page.fill('dialog input[name="name"]', 'Flexão');
    await page.fill('dialog input[name="reps"]', '10');
    await page.click('dialog button[type="submit"]');
    await page.waitForSelector('dialog', { state: 'detached' });
    assert.equal(await page.locator('.exercise').count(), 4);
    // mover Flexão para cima
    await page.click('[data-action="move-ex"][data-dir="-1"] >> nth=3');
    const names = await page.locator('.exercise-name').allTextContents();
    assert.deepEqual(names, ['Prancha', 'Abdominal bicicleta', 'Flexão', 'Agachamento']);
    // validação: tempo zero não é aceito
    await page.click('.exercise-main >> nth=0');
    await page.fill('dialog input[name="dmin"]', '0');
    await page.fill('dialog input[name="dsec"]', '0');
    await page.click('dialog button[type="submit"]');
    assert.match(await page.locator('dialog .field-error').textContent(), /duração/);
    await page.click('dialog [data-action="close-sheet"]');
    // excluir Agachamento
    await page.click('.exercise-main >> nth=3');
    await page.click('dialog [data-action="delete-exercise"]');
    await page.click('dialog.confirm button[value="ok"]');
    await page.waitForFunction(() => document.querySelectorAll('.exercise').length === 3);
    // voltas do bloco
    await page.click('[data-action="edit-block"]');
    await page.fill('dialog input[name="rounds"]', '2');
    await page.click('dialog button[type="submit"]');
    assert.match(await page.locator('.block-meta').textContent(), /2 voltas/);
    await ctx.close();
  });
});

describe('execução do treino', () => {
  test('contagem regressiva, conclusão, descanso automático e avanço', async () => {
    const { ctx, page } = await newPage({ clock: true });
    await interpret(page, SIMPLE);
    await begin(page);
    assert.equal(await page.locator('#r-name').textContent(), 'Prancha');
    assert.equal(await timeText(page), '00:30');
    await page.clock.runFor(10_300);
    assert.equal(await timeText(page), '00:20');
    await page.clock.runFor(20_300);
    assert.equal(await page.locator('#r-name').textContent(), 'Hora de descansar');
    assert.equal(await page.locator('#run').getAttribute('data-phase'), 'rest');
    assert.match(await page.locator('#flash').textContent(), /Exercício concluído/);
    assert.equal(await page.locator('#r-next').textContent(), 'Abdominal bicicleta');
    assert.equal(await timeText(page), '00:30');
    await page.clock.runFor(30_500);
    assert.equal(await page.locator('#r-name').textContent(), 'Abdominal bicicleta');
    assert.equal(await page.locator('#run').getAttribute('data-mode'), 'reps');
    assert.equal(await timeText(page), '15');
    assert.equal(await page.locator('#r-round').textContent(), 'Volta 1 de 3');
    assert.deepEqual(page.errors, []);
    await ctx.close();
  });

  test('repetições não têm duração inventada: espera o toque em "Concluir exercício"', async () => {
    const { ctx, page } = await newPage({ clock: true });
    await interpret(page, 'Agachamento — 15\nPrancha — 20 s');
    await begin(page);
    await page.clock.runFor(10 * 60_000);
    assert.equal(await page.locator('#r-name').textContent(), 'Agachamento');
    assert.equal(await page.locator('#r-done').isVisible(), true);
    await page.click('#r-done');
    assert.equal(await page.locator('#r-name').textContent(), 'Hora de descansar');
    assert.equal(await timeText(page), '00:30');
    await ctx.close();
  });

  test('pausa e retomada', async () => {
    const { ctx, page } = await newPage({ clock: true });
    await interpret(page, SIMPLE);
    await begin(page);
    await page.clock.runFor(5_000);
    await page.click('#r-toggle');
    assert.equal(await page.locator('#run').getAttribute('data-status'), 'paused');
    assert.equal(await page.locator('#r-toggle').getAttribute('aria-label'), 'Continuar');
    await page.clock.runFor(60_000);
    assert.equal(await timeText(page), '00:25');
    await page.click('#r-toggle');
    await page.clock.runFor(5_000);
    assert.equal(await timeText(page), '00:20');
    await ctx.close();
  });

  test('pular, pular descanso, voltar e +15 s', async () => {
    const { ctx, page } = await newPage({ clock: true });
    await interpret(page, SIMPLE);
    await begin(page);
    await page.click('#r-skip');
    assert.equal(await page.locator('#r-skip-label').textContent(), 'Pular descanso');
    await page.click('#r-add');
    assert.equal(await timeText(page), '00:45');
    await page.click('#r-skip');
    assert.equal(await page.locator('#r-name').textContent(), 'Abdominal bicicleta');
    await page.click('#r-back');
    assert.equal(await page.locator('#r-name').textContent(), 'Prancha');
    assert.equal(await timeText(page), '00:30');
    await ctx.close();
  });

  test('um único temporizador, mesmo com muitos toques seguidos', async () => {
    const { ctx, page } = await newPage({ clock: true });
    await page.addInitScript(() => {
      const active = new Set();
      const si = window.setInterval;
      const ci = window.clearInterval;
      window.setInterval = (fn, ms, ...a) => { const id = si(fn, ms, ...a); active.add(id); return id; };
      window.clearInterval = (id) => { active.delete(id); return ci(id); };
      window.__activeIntervals = () => active.size;
    });
    await interpret(page, SIMPLE);
    await begin(page);
    for (let i = 0; i < 21; i += 1) await page.click('#r-toggle'); // termina pausado
    await page.click('#r-toggle'); // retoma
    assert.equal(await page.evaluate(() => window.__activeIntervals()), 1);
    await page.clock.runFor(10_000);
    assert.equal(await timeText(page), '00:20');
    await ctx.close();
  });

  test('encerrar grava no histórico, e o histórico mostra calendário e frequência', async () => {
    const { ctx, page } = await newPage({ clock: true });
    await interpret(page, SIMPLE);
    await begin(page);
    await page.clock.runFor(31_000);
    await page.click('[data-action="end"]');
    await page.click('dialog.confirm button[value="ok"]');
    await page.waitForSelector('.done');
    assert.equal(await page.locator('.done-title').textContent(), 'Treino encerrado');
    await page.click('a[href="#/history"]');
    await page.waitForSelector('.history');
    assert.equal(await page.locator('.stats dd').first().textContent(), '1');
    assert.equal(await page.locator('.cal-day.has').count(), 1);
    assert.equal(await page.locator('.week.current .week-count').textContent(), '1');
    await ctx.close();
  });

  test('treino completo até o fim', async () => {
    const { ctx, page } = await newPage({ clock: true });
    await interpret(page, 'Prancha — 10 s\nAgachamento — 5');
    await begin(page);
    await page.clock.runFor(10_500 + 30_500);
    await page.click('#r-done');
    await page.waitForSelector('.done');
    assert.equal(await page.locator('.done-title').textContent(), 'Treino concluído');
    await ctx.close();
  });
});

describe('sons e demonstrações', () => {
  test('contagem sonora só nos 3 últimos segundos dos exercícios (descanso fica em silêncio)', async () => {
    const { ctx, page } = await newPage({ clock: true });
    await page.addInitScript(() => {
      window.__tones = [];
      const start = OscillatorNode.prototype.start;
      OscillatorNode.prototype.start = function (...args) {
        window.__tones.push({ f: Math.round(this.frequency.value), type: this.type, at: Date.now() });
        return start.apply(this, args);
      };
    });
    await interpret(page, 'Prancha — 10 segundos\nAgachamento — 10 segundos');
    await begin(page);
    await page.evaluate(() => (window.__tones.length = 0)); // ignora o "3" da contagem inicial, já pulada
    const countdown = () => page.evaluate(() => window.__tones.filter((t) => t.type === 'triangle').map((t) => t.f));
    await page.clock.runFor(6_000);
    assert.deepEqual(await countdown(), []);
    await page.clock.runFor(2_600);
    assert.equal(await page.locator('#run').getAttribute('data-final'), '2');
    await page.clock.runFor(2_000);
    assert.deepEqual(await countdown(), [740, 880, 1046]);
    assert.equal(await page.locator('#run').getAttribute('data-phase'), 'rest');
    assert.equal(await page.locator('#run').getAttribute('data-final'), null);
    await page.clock.runFor(30_500); // descanso inteiro, incluindo os 3 últimos segundos
    assert.equal(await page.locator('#r-name').textContent(), 'Agachamento');
    assert.deepEqual(await countdown(), [740, 880, 1046], 'o descanso não toca a contagem');
    await page.clock.runFor(10_500);
    assert.deepEqual(await countdown(), [740, 880, 1046, 740, 880, 1046]);
    assert.deepEqual(page.errors, []);
    await ctx.close();
  });

  test('contagem de 3 segundos antes do primeiro exercício', async () => {
    const { ctx, page } = await newPage({ clock: true });
    await page.addInitScript(() => {
      window.__tones = [];
      const start = OscillatorNode.prototype.start;
      OscillatorNode.prototype.start = function (...args) {
        window.__tones.push({ f: Math.round(this.frequency.value), type: this.type });
        return start.apply(this, args);
      };
    });
    await interpret(page, 'Agachamento — 30 segundos\nFlexão — 10');
    await begin(page, { lead: true });
    assert.equal(await page.locator('#run').getAttribute('data-phase'), 'lead');
    assert.equal(await page.locator('#r-name').textContent(), 'Prepare-se');
    assert.equal(await page.locator('#r-unit').textContent(), 'para começar');
    assert.equal(await timeText(page), '3');
    assert.equal(await page.locator('#r-next').textContent(), 'Agachamento');
    assert.equal(await page.locator('#r-skip-label').textContent(), 'Começar já');
    assert.equal(await page.locator('#r-back').isDisabled(), true);
    // já mostra o primeiro exercício se mexendo
    assert.equal(await page.locator('#r-demo').getAttribute('data-move'), 'agachamento');
    await page.clock.runFor(1_100);
    assert.equal(await timeText(page), '2');
    await page.clock.runFor(1_000);
    assert.equal(await timeText(page), '1');
    await page.clock.runFor(1_000);
    assert.equal(await page.locator('#r-name').textContent(), 'Agachamento');
    assert.equal(await timeText(page), '00:30');
    const tones = await page.evaluate(() => window.__tones.filter((t) => t.type === 'triangle').map((t) => t.f));
    assert.deepEqual(tones, [740, 880, 1046]);
    // "voltar" no primeiro exercício não retorna à contagem
    assert.equal(await page.locator('#r-back').isDisabled(), true);
    // a contagem não entra no histórico como exercício
    await page.click('[data-action="end"]');
    await page.click('dialog.confirm button[value="ok"]');
    await page.waitForSelector('.done');
    assert.deepEqual(page.errors, []);
    await ctx.close();
  });

  test('cada exercício reconhecido mostra a sua animação; desconhecido não mostra nada', async () => {
    const { ctx, page } = await newPage();
    await interpret(page, 'Prancha lateral — 20 segundos por lado\nSupino reto — 12 repetições');
    await begin(page);
    const demo = page.locator('#r-demo');
    assert.equal(await demo.isVisible(), true);
    assert.equal(await demo.getAttribute('data-move'), 'prancha-lateral');
    assert.match(await page.locator('#r-demo-cue').textContent(), /quadril alto/i);
    assert.match(await page.locator('#r-demo svg.fig').getAttribute('aria-label'), /Prancha lateral/);
    assert.equal(await page.locator('#r-demo svg.fig > g').first().getAttribute('transform'), null);
    // a animação está rodando
    const limb = page.locator('#r-demo polyline').last();
    const p1 = await limb.getAttribute('points');
    await page.waitForTimeout(400);
    assert.notEqual(await limb.getAttribute('points'), p1);
    // roda sozinha, sem botão para tocar; só para quando o treino é pausado
    assert.equal(await page.locator('#r-demo button').count(), 0);
    await page.click('#r-toggle');
    const p2 = await limb.getAttribute('points');
    await page.waitForTimeout(300);
    assert.equal(await limb.getAttribute('points'), p2);
    await page.click('#r-toggle');
    const p3 = await limb.getAttribute('points');
    await page.waitForTimeout(300);
    assert.notEqual(await limb.getAttribute('points'), p3);
    // troca de lado: sem animação; segundo lado: espelhada
    await page.click('#r-skip');
    assert.equal(await page.locator('#r-name').textContent(), 'Troque de lado');
    assert.equal(await demo.isHidden(), true);
    await page.click('#r-skip');
    assert.equal(await page.locator('#r-side').textContent(), 'Segundo lado');
    assert.match(await page.locator('#r-demo svg.fig > g').first().getAttribute('transform'), /scale\(-1 1\)/);
    // exercício sem animação confiável
    for (let i = 0; i < 3 && (await page.locator('#r-name').textContent()) !== 'Supino reto'; i++) await page.click('#r-skip');
    assert.equal(await page.locator('#r-name').textContent(), 'Supino reto');
    assert.equal(await demo.isHidden(), true);
    assert.equal(await page.locator('#run').getAttribute('data-demo'), null);
    assert.deepEqual(page.errors, []);
    await ctx.close();
  });

  test('demonstrações podem ser desligadas nos ajustes', async () => {
    const { ctx, page } = await newPage();
    await page.goto(URL_ + '#/settings');
    await page.click('input[name="demos"]');
    await interpret(page, 'Agachamento — 30 segundos');
    await begin(page);
    assert.equal(await page.locator('#r-demo').isHidden(), true);
    await ctx.close();
  });
});

describe('confiabilidade', () => {
  test('recupera o cronômetro depois de fechar o app', async () => {
    const { ctx, page } = await newPage();
    await interpret(page, SIMPLE);
    await begin(page);
    await page.waitForTimeout(2200);
    await page.close();
    await new Promise((r) => setTimeout(r, 1500));
    const page2 = await ctx.newPage();
    await page2.goto(URL_);
    await page2.waitForSelector('.run');
    const t = await page2.locator('#r-time').textContent();
    const secs = Number(t.split(':')[1]);
    assert.ok(secs <= 27 && secs >= 24, `esperava ~26 s restantes, veio ${t}`);
    await ctx.close();
  });

  test('ausência longa volta pausada no ponto em que parou', async () => {
    const { ctx, page } = await newPage();
    await interpret(page, SIMPLE);
    await begin(page);
    await page.evaluate(() => {
      const key = 'volta:v1:session';
      const s = JSON.parse(localStorage.getItem(key));
      const shift = 40 * 60 * 1000;
      s.startedAt -= shift;
      s.runningSince -= shift;
      s.lastSeenAt -= shift;
      localStorage.setItem(key, JSON.stringify(s));
    });
    // simula o app sendo morto: a nova aba começa com o estado salvo 40 minutos atrás
    const snapshot = await page.evaluate(() => localStorage.getItem('volta:v1:session'));
    const page2 = await ctx.newPage();
    await page.close();
    await page2.addInitScript((snap) => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('volta:v1:session', snap); sessionStorage.setItem('seeded', '1'); } }, snapshot);
    await page2.goto(URL_);
    await page2.waitForSelector('.run');
    assert.equal(await page2.locator('#run').getAttribute('data-status'), 'paused');
    assert.equal(await page2.locator('#r-name').textContent(), 'Prancha');
    await page2.waitForFunction(() => /pausado/.test(document.getElementById('toast').textContent));
    await ctx.close();
  });

  test('outra aba assume o treino e esta para de contar', async () => {
    const { ctx, page } = await newPage();
    await interpret(page, SIMPLE);
    await begin(page);
    const page2 = await ctx.newPage();
    await page2.goto(URL_);
    await page2.waitForSelector('.run');
    await page.waitForSelector('.home');
    await ctx.close();
  });
});

describe('PWA', () => {
  test('funciona offline depois da primeira visita', async () => {
    const { ctx, page } = await newPage({ swBlock: false });
    await page.goto(URL_);
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
      if (!navigator.serviceWorker.controller) await new Promise((r) => navigator.serviceWorker.addEventListener('controllerchange', r, { once: true }));
    });
    await ctx.setOffline(true);
    await page.reload();
    await page.waitForSelector('.home');
    await page.fill('#workout-text', SIMPLE);
    await page.click('button[type="submit"]');
    await page.waitForSelector('.review');
    await begin(page);
    const fontOk = await page.evaluate(async () => { await document.fonts.ready; return document.fonts.check('16px Archivo'); });
    assert.equal(fontOk, true);
    assert.deepEqual(page.errors, []);
    await ctx.close();
  });

  test('manifesto e critérios de instalação no Android (Chrome)', async () => {
    const { ctx, page } = await newPage({ swBlock: false });
    await page.goto(URL_);
    await page.evaluate(() => navigator.serviceWorker.ready);
    const manifest = await (await page.request.get(URL_ + 'manifest.webmanifest')).json();
    assert.equal(manifest.display, 'standalone');
    assert.ok(manifest.name && manifest.short_name && manifest.start_url);
    const sizes = manifest.icons.map((i) => `${i.sizes}:${i.purpose}`);
    for (const s of ['192x192:any', '512x512:any', '512x512:maskable']) assert.ok(sizes.includes(s), s);
    for (const icon of manifest.icons) {
      const res = await page.request.get(URL_ + icon.src);
      assert.equal(res.status(), 200, icon.src);
    }
    const cdp = await ctx.newCDPSession(page);
    const { installabilityErrors } = await cdp.send('Page.getInstallabilityErrors');
    assert.deepEqual(installabilityErrors, []);
    await ctx.close();
  });
});
