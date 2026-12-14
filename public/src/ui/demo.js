// Desenha a demonstração animada de um exercício (SVG gerado no aparelho, sem arquivos externos).

import { frameAt, VIEW } from '../core/figure.js';

const NS = 'http://www.w3.org/2000/svg';

function el(name, attrs = {}, parent) {
  const node = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  if (parent) parent.appendChild(node);
  return node;
}

const pts = (list) => list.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');

function drawProps(g, props = [], anim, box) {
  if (anim.ground !== false) el('line', { class: 'fig-ground', x1: box.x + 4, x2: box.x + box.w - 4, y1: VIEW.floor + 3.5, y2: VIEW.floor + 3.5 }, g);
  for (const p of props) {
    if (p.type === 'circle') el('circle', { class: 'fig-path', cx: p.cx, cy: p.cy, r: p.r }, g);
    else if (p.type === 'ellipse') el('ellipse', { class: 'fig-path', cx: p.cx, cy: p.cy, rx: p.rx, ry: p.ry }, g);
    else if (p.type === 'hline') el('line', { class: 'fig-path', x1: p.x1, x2: p.x2, y1: p.y, y2: p.y }, g);
    else if (p.type === 'wall') el('line', { class: 'fig-prop', x1: p.x, x2: p.x, y1: box.y + 4, y2: VIEW.floor + 3.5 }, g);
    else if (p.type === 'bar') el('line', { class: 'fig-prop', x1: p.x1, x2: p.x2, y1: p.y, y2: p.y }, g);
    else if (p.type === 'bench') {
      el('line', { class: 'fig-prop', x1: p.x, x2: p.x + p.w, y1: p.y + 2, y2: p.y + 2 }, g);
      el('line', { class: 'fig-prop thin', x1: p.x + 5, x2: p.x + 5, y1: p.y + 4, y2: VIEW.floor + 3.5 }, g);
      el('line', { class: 'fig-prop thin', x1: p.x + p.w - 5, x2: p.x + p.w - 5, y1: p.y + 4, y2: VIEW.floor + 3.5 }, g);
    }
  }
}

/** Enquadramento: caixa que contém o movimento inteiro, com o chão sempre embaixo e a mesma proporção. */
export function fitBox(anim) {
  if (anim._box) return anim._box;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const grow = (p, r = 0) => {
    x0 = Math.min(x0, p[0] - r);
    x1 = Math.max(x1, p[0] + r);
    y0 = Math.min(y0, p[1] - r);
    y1 = Math.max(y1, p[1] + r);
  };
  for (let i = 0; i < 48; i++) {
    const f = frameAt(anim, i / 48);
    grow(f.head, f.headR + 2);
    for (const k of ['a1', 'a2', 'l1', 'l2']) f[k].forEach((p) => grow(p, 3));
    if (f.foot1) grow(f.foot1, 3), grow(f.foot2, 3);
    if (f.ring) grow(f.neck, f.ring);
  }
  for (const p of anim.props || []) {
    if (p.type === 'circle') grow([p.cx, p.cy], p.r + 2);
    else if (p.type === 'wall') grow([p.x - 3, 20]);
    else if (p.type === 'bench') grow([p.x, p.y]), grow([p.x + p.w, p.y]);
    else if (p.type === 'bar') grow([p.x1, p.y - 3]), grow([p.x2, p.y + 3]);
    else if (p.type === 'hline') grow([p.x1, p.y]), grow([p.x2, p.y]);
  }
  const ratio = VIEW.w / VIEW.h;
  const pad = 7;
  const bottom = anim.ground === false ? y1 + pad : Math.max(y1, VIEW.floor + 3.5) + 4;
  let h = Math.max(bottom - (y0 - pad), 62);
  let w = Math.max(x1 - x0 + pad * 2, h * ratio);
  h = w / ratio;
  const cx = (x0 + x1) / 2;
  anim._box = { x: cx - w / 2, y: bottom - h, w, h };
  return anim._box;
}

/**
 * Cria a demonstração. Retorna { svg, setPaused, destroy }.
 * mirror: espelha o desenho (segundo lado de exercícios unilaterais).
 */
export function createDemo(move, { mirror = false, label = move.name, reduced = false } = {}) {
  const anim = move.anim;
  const box = fitBox(anim);
  const svg = el('svg', { viewBox: `${box.x.toFixed(1)} ${box.y.toFixed(1)} ${box.w.toFixed(1)} ${box.h.toFixed(1)}`, class: 'fig', role: 'img', 'aria-label': `Demonstração do movimento: ${label}` });
  el('title', {}, svg).textContent = `Demonstração do movimento: ${label}`;
  const world = el('g', mirror ? { transform: `translate(${(2 * box.x + box.w).toFixed(1)} 0) scale(-1 1)` } : {}, svg);
  drawProps(world, anim.props, anim, box);
  const front = anim.view === 'front';
  const farCls = front ? 'fig-limb' : 'fig-limb fig-far';
  const ring = anim.keys.some((k) => k.ring) ? el('circle', { class: 'fig-ring' }, world) : null;
  const guide = anim.guide ? el('line', { class: 'fig-guide' }, world) : null;
  const parts = {
    l2: el('polyline', { class: farCls }, world),
    a2: el('polyline', { class: farCls }, world),
    torso: el('line', { class: 'fig-torso' }, world),
    head: el('circle', { class: 'fig-head' }, world),
    l1: el('polyline', { class: 'fig-limb' }, world),
    a1: el('polyline', { class: 'fig-limb' }, world),
  };
  const weights = anim.weights ? [el('circle', { class: 'fig-weight', r: 3.6 }, world), el('circle', { class: 'fig-weight', r: 3.6 }, world)] : null;
  const rope = anim.rope ? el('path', { class: 'fig-rope' }, world) : null;
  // Pés: desenhados como parte da perna.

  function draw(t) {
    const f = frameAt(anim, t);
    const leg = (n) => (anim.feet ? [...f[`l${n}`], f[`foot${n}`]] : f[`l${n}`]);
    parts.l1.setAttribute('points', pts(leg(1)));
    parts.l2.setAttribute('points', pts(leg(2)));
    parts.a1.setAttribute('points', pts(f.a1));
    parts.a2.setAttribute('points', pts(f.a2));
    parts.torso.setAttribute('x1', f.hip[0].toFixed(1));
    parts.torso.setAttribute('y1', f.hip[1].toFixed(1));
    parts.torso.setAttribute('x2', f.neck[0].toFixed(1));
    parts.torso.setAttribute('y2', f.neck[1].toFixed(1));
    parts.head.setAttribute('cx', f.head[0].toFixed(1));
    parts.head.setAttribute('cy', f.head[1].toFixed(1));
    parts.head.setAttribute('r', f.headR);
    if (ring) {
      const c = [f.neck[0] + (f.hip[0] - f.neck[0]) * 0.35, f.neck[1] + (f.hip[1] - f.neck[1]) * 0.35];
      ring.setAttribute('cx', c[0].toFixed(1));
      ring.setAttribute('cy', c[1].toFixed(1));
      ring.setAttribute('r', (f.ring || 0).toFixed(1));
    }
    if (guide) {
      const A = f[anim.guide.a];
      const B = f[anim.guide.b];
      const len = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1;
      const n = [(B[1] - A[1]) / len, -(B[0] - A[0]) / len];
      const o = anim.guide.off || 0;
      guide.setAttribute('x1', (A[0] + n[0] * o).toFixed(1));
      guide.setAttribute('y1', (A[1] + n[1] * o).toFixed(1));
      guide.setAttribute('x2', (B[0] + n[0] * o).toFixed(1));
      guide.setAttribute('y2', (B[1] + n[1] * o).toFixed(1));
    }
    if (weights) {
      weights[0].setAttribute('cx', f.hand1[0].toFixed(1));
      weights[0].setAttribute('cy', f.hand1[1].toFixed(1));
      weights[1].setAttribute('cx', f.hand2[0].toFixed(1));
      weights[1].setAttribute('cy', f.hand2[1].toFixed(1));
    }
    if (rope) {
      const [h1, h2] = [f.hand1, f.hand2];
      rope.setAttribute('d', `M${h2[0].toFixed(1)},${h2[1].toFixed(1)} Q${((h1[0] + h2[0]) / 2).toFixed(1)},${f.ropeY.toFixed(1)} ${h1[0].toFixed(1)},${h1[1].toFixed(1)}`);
    }
  }

  const dur = anim.dur || 2000;
  let phase = reduced ? anim.still ?? 0.5 : 0;
  let paused = reduced;
  let last = 0;
  let raf = 0;
  function loop(now) {
    raf = 0;
    if (paused) return;
    if (last) phase = (phase + Math.min(now - last, 100) / dur) % 1;
    last = now;
    draw(phase);
    raf = requestAnimationFrame(loop);
  }
  draw(phase);
  if (!paused) raf = requestAnimationFrame(loop);

  return {
    svg,
    get paused() {
      return paused;
    },
    setPaused(p) {
      if (p === paused) return;
      paused = p;
      last = 0;
      if (!paused && !raf) raf = requestAnimationFrame(loop);
    },
    start() {
      if (!paused && !raf) raf = requestAnimationFrame(loop);
    },
    /** Desenha uma fase específica (usado nos testes e no modo de movimento reduzido). */
    drawAt(t) {
      phase = t;
      draw(t);
    },
    destroy() {
      paused = true;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      svg.remove();
    },
  };
}
