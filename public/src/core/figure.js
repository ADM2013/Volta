// Boneco articulado usado nas demonstrações dos exercícios.
// Cada pose define a posição do quadril, o ângulo do tronco e de cada membro (ou um ponto que a mão/o pé
// precisa alcançar). As poses-chave são interpoladas e resolvidas a cada quadro, sem depender do DOM.
//
// Ângulos em graus, no sistema do SVG (y para baixo): 0 aponta para baixo, 90 para a direita,
// 180 para cima e -90 (ou 270) para a esquerda. Os valores são interpolados de forma linear, sem "dar a volta":
// quem escreve as poses escolhe o caminho (ex.: de 265 para 160 passa por cima).

export const BODY = { torso: 30, neck: 4, head: 6.5, upperArm: 13, foreArm: 13, thigh: 20, shin: 19, foot: 6, shoulder: 8, hipW: 5.5 };
export const VIEW = { w: 200, h: 112, floor: 101 };

const RAD = Math.PI / 180;
export const dir = (a) => [Math.sin(a * RAD), Math.cos(a * RAD)];
const angleOf = (v) => Math.atan2(v[0], v[1]) / RAD;
const add = (p, v, k = 1) => [p[0] + v[0] * k, p[1] + v[1] * k];
const lerp = (a, b, u) => a + (b - a) * u;
const lerp2 = (a, b, u) => [lerp(a[0], b[0], u), lerp(a[1], b[1], u)];
const unwrapNear = (a, ref) => a + 360 * Math.round((ref - a) / 360);

const LIMBS = ['a1', 'a2', 'l1', 'l2'];
const SCALARS = ['torso', 'lift', 'ring', 'f1', 'f2'];

/** Resolve uma cadeia de dois segmentos que precisa alcançar o ponto T (bend escolhe o lado da articulação). */
export function ik(P, T, L1, L2, bend = 1) {
  const v = [T[0] - P[0], T[1] - P[1]];
  const d = Math.hypot(v[0], v[1]) || 1e-6;
  const u = [v[0] / d, v[1] / d];
  const dc = Math.min(Math.max(d, Math.abs(L1 - L2) + 0.01), L1 + L2 - 0.001);
  const cosA = (L1 * L1 + dc * dc - L2 * L2) / (2 * L1 * dc);
  const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA)) * (bend < 0 ? -1 : 1);
  const n = [u[1], -u[0]];
  const joint = [P[0] + L1 * (u[0] * cosA + n[0] * sinA), P[1] + L1 * (u[1] * cosA + n[1] * sinA)];
  return [P, joint, add(P, u, dc)];
}

function body(anim) {
  return { ...BODY, ...(anim.body || {}) };
}

function trunk(p, anim, B) {
  const hip = p.hip;
  const neck = add(hip, dir(p.torso), B.torso);
  const head = add(neck, dir(p.head ?? p.torso), B.neck + B.head);
  let sh1 = neck, sh2 = neck, hp1 = hip, hp2 = hip;
  if (anim.view === 'front') {
    const n = dir(p.torso - 90);
    sh1 = add(neck, n, B.shoulder);
    sh2 = add(neck, n, -B.shoulder);
    hp1 = add(hip, n, B.hipW);
    hp2 = add(hip, n, -B.hipW);
  } else if (anim.depth) {
    // Membros do lado de lá ligeiramente deslocados, para os dois aparecerem.
    sh2 = add(neck, [-2, -1]);
    hp2 = add(hip, [-2, -1]);
  }
  return { hip, neck, head, sh1, sh2, hp1, hp2 };
}

function limb(root, spec, L1, L2, torso, joints) {
  if (Array.isArray(spec)) {
    const j = add(root, dir(spec[0]), L1);
    return [root, j, add(j, dir(spec[1]), L2)];
  }
  if (spec.r) {
    const up = torso + spec.r[0];
    const j = add(root, dir(up), L1);
    return [root, j, add(j, dir(up + spec.r[1]), L2)];
  }
  const T = spec.rel ? add(joints[spec.rel], spec.to) : spec.to;
  return ik(root, T, L1, L2, spec.bend ?? 1);
}

const ROOT = { a1: 'sh1', a2: 'sh2', l1: 'hp1', l2: 'hp2' };
const lens = (name, B) => (name[0] === 'a' ? [B.upperArm, B.foreArm] : [B.thigh, B.shin]);

/** Resolve uma pose completa em pontos (sem apoio no chão nem salto). */
function solve(p, anim, B) {
  const j = trunk(p, anim, B);
  const out = { ...j };
  // Pernas antes dos braços: assim uma mão pode alcançar o tornozelo.
  for (const name of ['l1', 'l2', 'a1', 'a2']) {
    const [L1, L2] = lens(name, B);
    const pts = limb(j[ROOT[name]], p[name], L1, L2, p.torso, out);
    out[name] = pts;
    const tag = name[1];
    if (name[0] === 'l') {
      out[`knee${tag}`] = pts[1];
      out[`ankle${tag}`] = pts[2];
    } else {
      out[`elbow${tag}`] = pts[1];
      out[`hand${tag}`] = pts[2];
    }
  }
  if (anim.feet) {
    out.foot1 = add(out.ankle1, dir(p.f1 ?? 90), B.foot);
    out.foot2 = add(out.ankle2, dir(p.f2 ?? 90), B.foot);
  }
  return out;
}

function limbAngles(pts) {
  return [angleOf([pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]]), angleOf([pts[2][0] - pts[1][0], pts[2][1] - pts[1][1]])];
}

/** Completa as poses-chave (cada uma herda o que não mudou da anterior) e guarda os ângulos resolvidos. */
export function prepare(anim) {
  if (anim._keys) return anim;
  const B = body(anim);
  const keys = [];
  let prev = null;
  for (const k of anim.keys) {
    const full = { ...(prev || {}), ...k };
    keys.push(full);
    prev = full;
  }
  for (const k of keys) {
    const pts = solve(k, anim, B);
    k._abs = {};
    for (const name of LIMBS) k._abs[name] = limbAngles(pts[name]);
  }
  const last = keys[keys.length - 1];
  if (last.t < 1) keys.push({ ...keys[0], t: 1 });
  anim._keys = keys;
  anim._body = B;
  return anim;
}

const ease = (u) => 0.5 - 0.5 * Math.cos(Math.PI * u);

function blendLimb(k0, k1, name, u) {
  const a = k0[name];
  const b = k1[name];
  if (Array.isArray(a) && Array.isArray(b)) return [lerp(a[0], b[0], u), lerp(a[1], b[1], u)];
  if (a.r && b.r) return { r: [lerp(a.r[0], b.r[0], u), lerp(a.r[1], b.r[1], u)] };
  if (a.to && b.to && a.rel === b.rel && (a.bend ?? 1) === (b.bend ?? 1)) return { rel: a.rel, to: lerp2(a.to, b.to, u), bend: a.bend };
  const x = k0._abs[name];
  const y = k1._abs[name];
  const y0 = unwrapNear(y[0], x[0]);
  const y1 = unwrapNear(y[1], x[1]);
  return [lerp(x[0], y0, u), lerp(x[1], y1, u)];
}

/** Pose interpolada na fase t (0 a 1) do ciclo. */
export function poseAt(anim, t) {
  const keys = prepare(anim)._keys;
  const ph = ((t % 1) + 1) % 1;
  let i = 0;
  while (i < keys.length - 2 && ph >= keys[i + 1].t) i++;
  const k0 = keys[i];
  const k1 = keys[i + 1];
  const span = k1.t - k0.t || 1;
  const raw = Math.min(1, Math.max(0, (ph - k0.t) / span));
  const u = anim.ease === 'linear' ? raw : ease(raw);
  const p = { hip: lerp2(k0.hip, k1.hip, u) };
  for (const s of SCALARS) {
    const a = k0[s];
    const b = k1[s];
    if (a == null && b == null) continue;
    p[s] = lerp(a ?? b, b ?? a, u);
  }
  if (k0.head != null || k1.head != null) p.head = lerp(k0.head ?? k0.torso, k1.head ?? k1.torso, u);
  for (const name of LIMBS) p[name] = blendLimb(k0, k1, name, u);
  return p;
}

/** Quadro pronto para desenhar: pontos de cada articulação já apoiados no chão. */
export function frameAt(anim, t) {
  prepare(anim);
  const B = anim._body;
  const p = poseAt(anim, t);
  const f = solve(p, anim, B);
  let lift = p.lift || 0;
  if (anim.hop) {
    const [amp, freq = 1, phase = 0] = anim.hop;
    const x = (((freq * t + phase) % 1) + 1) % 1;
    lift += amp * Math.sin(Math.PI * x);
  }
  let dy = -lift;
  if (anim.plant) {
    const low = Math.max(f.ankle1[1], f.ankle2[1], ...(anim.feet ? [f.foot1[1], f.foot2[1]] : []));
    dy += VIEW.floor - low;
  }
  if (dy) {
    for (const key of Object.keys(f)) {
      const v = f[key];
      if (Array.isArray(v[0])) f[key] = v.map((q) => [q[0], q[1] + dy]);
      else if (Array.isArray(v)) f[key] = [v[0], v[1] + dy];
    }
  }
  if (p.ring) f.ring = p.ring;
  if (anim.rope) f.ropeY = 48 - 95 * Math.cos(2 * Math.PI * t);
  f.headR = B.head;
  return f;
}
