// Interpretador de treinos escritos em linguagem natural (português, com suporte básico a inglês).
// Tudo roda localmente. O parser nunca inventa valores: o que não está no texto fica vazio
// e vira um aviso para o usuário revisar.

import { fold, uid } from './text.js';

export const LIMITS = {
  durationMax: 3 * 3600, // segundos
  repsMax: 1000,
  roundsMax: 50,
  setsMax: 50,
  restMax: 30 * 60,
};

// ---------------------------------------------------------------------------
// Vocabulário (sempre comparado em texto "dobrado": minúsculo e sem acentos)

const NUM = String.raw`(\d+(?:[.,]\d+)?)`;
const MIN_U = String.raw`(?:minutos?|minutes?|mins?|min)(?![a-z])|'`;
const SEC_U = String.raw`(?:segundos?|seconds?|segs?|secs?|s)(?![a-z])|"`;
const ROUND_WORDS = String.raw`(?:voltas?|rodadas?|rounds?|circuitos?|ciclos?|vezes|series)(?![a-z])`;

const NUMBER_WORDS = {
  um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5,
  seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, doze: 12, quinze: 15, vinte: 20, trinta: 30,
};
const NUMBER_WORD_RE = new RegExp(
  String.raw`\b(${Object.keys(NUMBER_WORDS).join('|')})\b(?=\s+(?:voltas?|vezes|series|rounds?|rodadas?|circuitos?|minutos?|segundos?|repeticoes))`,
  'g',
);

const DAYS = [
  { re: /^(domingo|dom|sunday|sun)\b/, day: 0 },
  { re: /^(segunda(?:-feira)?|seg|monday|mon)\b/, day: 1 },
  { re: /^(terca(?:-feira)?|ter|tuesday|tue)\b/, day: 2 },
  { re: /^(quarta(?:-feira)?|qua|wednesday|wed)\b/, day: 3 },
  { re: /^(quinta(?:-feira)?|qui|thursday|thu)\b/, day: 4 },
  { re: /^(sexta(?:-feira)?|sex|friday|fri)\b/, day: 5 },
  { re: /^(sabado|sab|saturday|sat)\b/, day: 6 },
];
const DAY_ANYWHERE = /\b(domingo|segunda|terca|quarta|quinta|sexta|sabado)(?:-feira)?\b/g;
const DAY_INDEX = { domingo: 0, segunda: 1, terca: 2, quarta: 3, quinta: 4, sexta: 5, sabado: 6 };

const SCHEDULE_HEADING = /\b(frequencia|semana|semanal|cronograma|agenda|calendario|rotina|planejamento|divisao|dias de treino|schedule|weekly)\b/;
const NOTES_HEADING = /\b(dicas?|observac|obs\b|importante|notas?|orientac|recomendac|lembre|cuidados?|alimentac|hidratac|progressao|objetivos?|avisos?|seguranca|tips?|notes?|como fazer|instruc)/;
const WARMUP_RE = /\b(aquecimento|aquecer|warm[- ]?up|mobilidade inicial)\b/;
const COOLDOWN_RE = /\b(alongamento|alongar|desaquecimento|volta a calma|relaxamento|cool[- ]?down|stretch)/;
const REST_START = /^(descanso|descansos|descansar|descanse|intervalo|intervalos|pausa|pausas|repouso|recuperacao|rest)\b/;
const REST_INLINE = /(descanso|descansar|descanse|intervalo|pausa|repouso|rest)\b/;
const FILLER_START = /^(faca|fazer|faz|repita|repetir|realize|realizar|complete|completar|execute|executar|total|sao|serao|serao|do|perform|repeat|tudo|todo)\b/;
const INSTRUCTION_START = /^(mantenha|manter|evite|evitar|respire|beba|lembre|lembrar|procure|tente|foque|focar|use|usar|nao|se |caso|aqueca|controle|contraia|desca|suba|sempre|priorize|prefira|ajuste|aumente|diminua|reduza|pare|ouca|observe|cuide|importante|dica|obs|atencao|keep|avoid|breathe)/;
const FORMAT_START = /^(formato|estrutura|esquema|protocolo|metodo|modo de execucao|como executar|tabata|emom|amrap)\b/;
const LIST_MARKER = /^\s*(?:[-*•·+▪►]|\d{1,2}[.)]|[a-z][.)])\s+/i;
const CHECKBOX = /^\[[ xX]\]\s*/;

// ---------------------------------------------------------------------------
// Limpeza de linha

function stripEmoji(s) {
  return s.replace(/\p{Extended_Pictographic}/gu, '').replace(/[\u{FE0F}\u{200D}\u{1F3FB}-\u{1F3FF}]/gu, '');
}

function stripMarkdown(s) {
  return s
    .replace(/\*\*|__/g, '')
    .replace(/(^|\s)[*_](\S[^*_]*\S|\S)[*_](?=\s|$|[.,:;!?])/g, '$1$2')
    .replace(/`/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanName(s) {
  let out = stripMarkdown(s)
    .replace(/^[\s\-–—:|,.;()]+/, '')
    .replace(/[\s\-–—:|,;(]+$/, '')
    .replace(/\(\s*\)/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  // conectivos soltos nas pontas ("30 s de prancha", "agachamento com")
  out = out.replace(/^(de|com|por|em|the|of|x)\s+/i, '').replace(/\s+(de|com|por|em|x|e)$/i, '');
  out = out.replace(/[.]+$/, '').trim();
  if (!/\p{L}/u.test(out)) return '';
  return out.charAt(0).toUpperCase() + out.slice(1);
}

function toNumber(str) {
  return Number(String(str).replace(',', '.'));
}

function prepareFolded(s) {
  return fold(s)
    .replace(/[–—−]/g, '-')
    .replace(/×/g, 'x')
    .replace(NUMBER_WORD_RE, (m) => String(NUMBER_WORDS[m]))
    .replace(/\bmeio minuto\b/g, '30 segundos')
    .replace(/\bmeia hora\b/g, '30 minutos');
}

// ---------------------------------------------------------------------------
// Durações, repetições, séries

const RE_CLOCK = /(?<![\d:])(\d{1,2}):([0-5]\d)(?![\d:])/;
const RE_MIN_SEC = new RegExp(String.raw`(\d+)\s*(?:minutos?|mins?|min|m)\s*(?:e\s*)?(\d{1,2})\s*(?:${SEC_U})`);
const RE_RANGE_TIME = new RegExp(String.raw`${NUM}\s*(?:(?:${MIN_U})|(?:${SEC_U}))?\s*(?:-|a|ate|to|ou)\s*${NUM}\s*(${MIN_U}|${SEC_U})`);
const RE_TIME = new RegExp(String.raw`${NUM}\s*(${MIN_U}|${SEC_U})`);

function unitToSeconds(value, unit) {
  const u = unit.trim();
  return /^(min|'|m)/.test(u) ? value * 60 : value;
}

/** Procura uma duração no texto já dobrado. Devolve { seconds, secondsMax, index, length } ou null. */
export function parseDuration(f) {
  let m = RE_CLOCK.exec(f);
  if (m) return { seconds: Number(m[1]) * 60 + Number(m[2]), index: m.index, length: m[0].length };
  m = RE_MIN_SEC.exec(f);
  if (m) return { seconds: Number(m[1]) * 60 + Number(m[2]), index: m.index, length: m[0].length };
  m = RE_RANGE_TIME.exec(f);
  if (m) {
    const a = unitToSeconds(toNumber(m[1]), m[3]);
    const b = unitToSeconds(toNumber(m[2]), m[3]);
    if (a > 0 && b > 0) {
      return { seconds: Math.round(Math.min(a, b)), secondsMax: Math.round(Math.max(a, b)), index: m.index, length: m[0].length };
    }
  }
  m = RE_TIME.exec(f);
  if (m) {
    const v = unitToSeconds(toNumber(m[1]), m[2]);
    if (v > 0) return { seconds: Math.round(v), index: m.index, length: m[0].length };
  }
  return null;
}

const RE_SIDE_PHRASE = /(?:por|cada|p\/|\/|de cada|em cada|each|per)\s*(?:lado|perna|braco|side|leg|arm)s?\b/;
const RE_SIDE_NUMBER = /(\d+)\s*(?:reps?|repeticoes|repeticao|x|segundos?|s)?\s*(?:por|cada|p\/|\/|de cada|em cada|each|per)\s*(?:lado|perna|braco|side|leg|arm)s?\b/;
const RE_SETS_X = /(?<![\d.,])(\d{1,2})\s*x\s*(?=\d)/;
const RE_SETS_WORD = /(?<![\d.,])(\d{1,2})\s*(?:series|serie|sets?|vezes|rodadas|rounds?)\s*(?:de|of|x|com|:)?\s*/;
const RE_REPS_RANGE = /(?<![\d.,])(\d+)\s*(?:-|a|ate|ou|to|\/)\s*(\d+)(?![\d.,]|\s*(?:min|seg|s\b))/;
const RE_REPS = /(?<![\d.,:])(\d+)(?![\d.,:])/;

/**
 * Interpreta um trecho de quantidade ("30 segundos", "3x12", "12 (6 por lado)", "8–10").
 * Devolve null quando não há número algum.
 */
export function parseQuantity(text) {
  let f = prepareFolded(text);
  if (!/\d/.test(f)) return null;
  const q = { mode: null, duration: null, durationMax: null, reps: null, repsMax: null, repsTotal: null, perSide: false, sets: null };

  q.perSide = RE_SIDE_PHRASE.test(f);
  const sideNum = q.perSide ? RE_SIDE_NUMBER.exec(f) : null;

  // séries: "3x12", "3 x 30 s", "3 séries de 12"
  let m = RE_SETS_X.exec(f);
  if (m) {
    q.sets = Number(m[1]);
    f = f.slice(0, m.index) + ' '.repeat(m[0].length) + f.slice(m.index + m[0].length);
  } else {
    m = RE_SETS_WORD.exec(f);
    if (m) {
      q.sets = Number(m[1]);
      f = f.slice(0, m.index) + ' '.repeat(m[0].length) + f.slice(m.index + m[0].length);
    }
  }

  const d = parseDuration(f);
  const hasRepWord = /\b(reps?|repeticoes|repeticao|vezes)\b/.test(f);
  if (d && !(hasRepWord && !/(min|seg|segundo)/.test(f.slice(d.index, d.index + d.length + 1)))) {
    q.mode = 'time';
    q.duration = d.seconds;
    q.durationMax = d.secondsMax ?? null;
    if (sideNum && q.perSide) {
      const n = Number(sideNum[1]);
      const unitIsMin = /min/.test(f.slice(d.index, d.index + d.length));
      const perSideSec = unitIsMin ? n * 60 : n;
      // "40 segundos (20 por lado)": o número junto de "por lado" é o tempo de cada lado
      if (perSideSec > 0 && perSideSec !== q.duration && perSideSec < q.duration) {
        q.duration = perSideSec;
        q.durationMax = null;
      }
    }
    return finalize(q);
  }

  // repetições
  if (sideNum) {
    q.mode = 'reps';
    q.reps = Number(sideNum[1]);
    const before = f.slice(0, sideNum.index);
    const total = RE_REPS.exec(before);
    if (total && Number(total[1]) !== q.reps) q.repsTotal = Number(total[1]);
    return finalize(q);
  }
  m = RE_REPS_RANGE.exec(f);
  if (m) {
    const a = Number(m[1]);
    const b = Number(m[2]);
    q.mode = 'reps';
    q.reps = Math.min(a, b);
    q.repsMax = a === b ? null : Math.max(a, b);
    return finalize(q);
  }
  m = RE_REPS.exec(f);
  if (m) {
    q.mode = 'reps';
    q.reps = Number(m[1]);
    return finalize(q);
  }
  if (q.sets) {
    // "3 séries" sem repetições: quantidade por série fica em aberto
    q.mode = 'reps';
    return finalize(q);
  }
  return null;
}

function finalize(q) {
  if (q.sets != null && q.sets <= 1) q.sets = null;
  return q;
}

function hasExerciseQuantity(f) {
  return Boolean(parseDuration(f)) || /\b(reps?|repeticoes|repeticao)\b/.test(f) || /\d\s*x\s*\d/.test(f);
}

/** Voltas num cabeçalho ou instrução: "3 voltas", "2 a 3 voltas", "(3x)". */
export function parseRounds(text) {
  const f = prepareFolded(text);
  const re = new RegExp(String.raw`(\d+)\s*(?:(?:-|a|ou|to)\s*(\d+)\s*)?${ROUND_WORDS}`);
  let m = re.exec(f);
  if (m) {
    const a = Number(m[1]);
    const b = m[2] ? Number(m[2]) : null;
    return { rounds: b ? Math.min(a, b) : a, roundsMax: b && b !== a ? Math.max(a, b) : null, index: m.index, length: m[0].length };
  }
  m = /(?:^|[\s(])(\d+)\s*x(?![a-z0-9])|(?:^|[\s(])x\s*(\d+)(?![\d])/.exec(f);
  if (m) {
    const n = Number(m[1] || m[2]);
    return { rounds: n, roundsMax: null, index: m.index, length: m[0].length };
  }
  return null;
}

// ---------------------------------------------------------------------------
// Modelo

function newBlock(name, kind) {
  return {
    id: uid(),
    name: name || 'Treino',
    kind: kind || 'main',
    rounds: 1,
    roundsMax: null,
    restBetweenExercises: null,
    restBetweenRounds: null,
    restBetweenSets: null,
    notes: [],
    exercises: [],
  };
}

export function newExercise(partial = {}) {
  return {
    id: uid(),
    name: '',
    mode: 'reps',
    duration: null,
    durationMax: null,
    reps: null,
    repsMax: null,
    repsTotal: null,
    perSide: false,
    sets: null,
    restAfter: null,
    restBetweenSets: null,
    notes: '',
    ...partial,
  };
}

function kindFor(name) {
  const f = fold(name);
  if (WARMUP_RE.test(f)) return 'warmup';
  if (COOLDOWN_RE.test(f)) return 'cooldown';
  return 'main';
}

function splitHeading(text) {
  // "1. Aquecimento — 1 volta" -> nome "Aquecimento", resto "1 volta"
  const t = text.replace(/^\s*(?:\d{1,2}|[ivx]{1,4})\s*[.)\-–—:]\s+/i, '').trim();
  const sep = /\s+[—–-]\s+|\s*[—–]\s*|:\s*|\s*\|\s*/.exec(t);
  if (sep) return { name: t.slice(0, sep.index).trim(), rest: t.slice(sep.index + sep[0].length).trim(), full: t };
  const paren = /\(([^)]*)\)\s*$/.exec(t);
  if (paren) return { name: t.slice(0, paren.index).trim(), rest: paren[1], full: t };
  return { name: t, rest: '', full: t };
}

/** Remove do texto original os trechos de quantidade, devolvendo um nome limpo. */
function nameWithoutQuantity(original) {
  const f = prepareFolded(original);
  const chars = original.split('');
  const patterns = [
    /\([^)]*\d[^)]*\)/g,
    RE_CLOCK, RE_MIN_SEC, RE_RANGE_TIME, RE_TIME,
    /(\d+)\s*(?:reps?|repeticoes|repeticao|x)?\s*(?:por|cada|p\/|\/|de cada|em cada)\s*(?:lado|perna|braco)s?/g,
    /(?:por|cada|de cada|em cada)\s*(?:lado|perna|braco)s?/g,
    /\d{1,2}\s*x\s*\d+(?:\s*(?:-|a)\s*\d+)?/g,
    /\d{1,2}\s*(?:series|serie|sets?|vezes|rodadas)\s*(?:de|x|com)?/g,
    /\d+\s*(?:-|a|ate|ou)\s*\d+/g,
    /\d+\s*x(?![a-z])/g,
    /\b(reps?|repeticoes|repeticao)\b/g,
    /\d+/g,
  ];
  let work = f.length === chars.length ? f : null;
  if (!work) return cleanName(original.replace(/\d+/g, ''));
  for (const p of patterns) {
    const re = new RegExp(p.source, 'g');
    let m;
    while ((m = re.exec(work))) {
      for (let i = m.index; i < m.index + m[0].length; i += 1) chars[i] = ' ';
      work = work.slice(0, m.index) + ' '.repeat(m[0].length) + work.slice(m.index + m[0].length);
      if (m[0].length === 0) re.lastIndex += 1;
    }
  }
  return cleanName(chars.join(''));
}

/** Tenta ler uma linha como exercício. Devolve { name, quantity, rest } ou null. */
export function parseExerciseLine(text) {
  let body = stripMarkdown(text);
  let rest = null;
  // descanso dentro da linha: "Remada 3x12, descanso 60 s"
  const fBody = prepareFolded(body);
  const ri = REST_INLINE.exec(fBody);
  if (ri && ri.index > 0 && /\p{L}/u.test(body.slice(0, ri.index))) {
    const d = parseDuration(fBody.slice(ri.index));
    if (d) {
      rest = d.seconds;
      let cut = body.slice(0, ri.index).replace(/[\s,;(\-–—]+$/, '');
      const opened = (cut.match(/\(/g) || []).length > (cut.match(/\)/g) || []).length;
      if (opened) cut = cut.replace(/\([^)]*$/, '').trim();
      body = cut;
    }
  }

  // separadores explícitos
  const seps = [/\s+[—–]\s+/, /\s+-\s+/, /:\s+/, /\s*\|\s*/, /\s*[—–]\s*/, /:(?=\s*\d)/];
  for (const sep of seps) {
    const m = sep.exec(body);
    if (!m) continue;
    const left = body.slice(0, m.index);
    const right = body.slice(m.index + m[0].length);
    const q = parseQuantity(right);
    const name = cleanName(left);
    if (q && name && /\p{L}/u.test(left) && !/\d/.test(prepareFolded(left).replace(/\(.*\)/, ''))) {
      return { name, quantity: q, rest, note: extraNote(right) };
    }
    // quantidade antes do nome: "3x12 — Agachamento"
    const qLeft = parseQuantity(left);
    const nameRight = cleanName(right);
    if (qLeft && nameRight && !/\d/.test(right)) return { name: nameRight, quantity: qLeft, rest, note: '' };
  }

  // "Prancha (30 s)" ou quantidade solta na linha
  const q = parseQuantity(body);
  if (!q) return null;
  const name = nameWithoutQuantity(body);
  if (!name) return null;
  return { name, quantity: q, rest, note: '' };
}

/** Texto entre parênteses que não é quantidade vira observação ("(ritmo leve)"). */
function extraNote(right) {
  const notes = [];
  const re = /\(([^)]*)\)/g;
  let m;
  while ((m = re.exec(right))) {
    if (!/\d/.test(m[1])) notes.push(m[1].trim());
  }
  return notes.join('; ');
}

function exerciseFromQuantity(name, q) {
  const ex = newExercise({ name });
  if (!q) return ex;
  ex.mode = q.mode === 'time' ? 'time' : 'reps';
  ex.duration = q.duration;
  ex.durationMax = q.durationMax;
  ex.reps = q.reps;
  ex.repsMax = q.repsMax;
  ex.repsTotal = q.repsTotal;
  ex.perSide = q.perSide;
  ex.sets = q.sets;
  return ex;
}

// ---------------------------------------------------------------------------
// Descanso

function parseRestDirective(text) {
  const f = prepareFolded(text);
  const clauses = f.split(/[;,]|\s+e\s+(?=\d|descans|interval|pausa|entre)/);
  const out = [];
  let lastScope = null;
  for (const clause of clauses) {
    const d = parseDuration(clause);
    let scope = null;
    if (/entre\s+(?:as\s+|os\s+|cada\s+)?(voltas?|rodadas?|rounds?|circuitos?|ciclos?)|(?:apos|depois de|ao final de|no fim de|final de)\s+(?:cada\s+)?(volta|rodada|round|circuito)/.test(clause)) scope = 'round';
    else if (/entre\s+(?:as\s+|os\s+|cada\s+)?(series|sets?)|(?:apos|depois de)\s+(?:cada\s+)?serie/.test(clause)) scope = 'set';
    else if (/entre\s+(?:os\s+|cada\s+)?(blocos?|partes?|etapas?|secoes)/.test(clause)) scope = 'block';
    else if (/entre\s+(?:os\s+|cada\s+)?(exercicios?|movimentos?)|(?:apos|depois de)\s+(?:cada\s+)?exercicio/.test(clause)) scope = 'exercise';
    if (!d) {
      if (scope) lastScope = scope;
      continue;
    }
    out.push({ seconds: d.seconds, secondsMax: d.secondsMax ?? null, scope: scope || lastScope });
    lastScope = null;
  }
  // "Descanse 1 min entre as voltas" com a duração antes do escopo, já tratado acima.
  return out;
}

// ---------------------------------------------------------------------------
// Agenda semanal

function parseScheduleLine(text) {
  const t = stripMarkdown(text);
  const f = prepareFolded(t);
  const colon = f.search(/[:\-–—]\s/);
  const head = colon >= 0 ? f.slice(0, colon) : f.split(/\s+/).slice(0, 4).join(' ');
  const days = new Set();
  let m;
  DAY_ANYWHERE.lastIndex = 0;
  while ((m = DAY_ANYWHERE.exec(head))) days.add(DAY_INDEX[m[1]]);
  if (!days.size) {
    for (const d of DAYS) if (d.re.test(f)) days.add(d.day);
  }
  // "Segunda a sexta"
  const range = /(segunda|terca|quarta|quinta|sexta|sabado|domingo)(?:-feira)?\s+(?:a|ate)\s+(segunda|terca|quarta|quinta|sexta|sabado|domingo)/.exec(head);
  if (range) {
    let a = DAY_INDEX[range[1]];
    const b = DAY_INDEX[range[2]];
    for (let i = 0; i < 7; i += 1) {
      days.add(a);
      if (a === b) break;
      a = (a + 1) % 7;
    }
  }
  if (!days.size) return null;
  const detailOriginal = colon >= 0 ? t.slice(colon + 1).replace(/^[\s\-–—:]+/, '').trim() : t;
  const detail = fold(detailOriginal);
  let intensity = null;
  if (/\b(descanso|descansar|folga|off|livre|repouso|rest)\b/.test(detail)) intensity = 'rest';
  else if (/\b(leve|light|suave|leves|regenerativ|facil)\b/.test(detail)) intensity = 'light';
  else if (/\b(normal|moderad|intens|forte|completo|pesado|full)\b/.test(detail)) intensity = 'normal';
  return [...days].sort().map((day) => ({ day, intensity, text: detailOriginal.replace(/[.]+$/, '') }));
}

// ---------------------------------------------------------------------------
// Parser principal

/**
 * Converte texto livre em um treino estruturado.
 * @returns {{ title: string, blocks: object[], schedule: object[], notes: string[], warnings: object[], error: string|null }}
 */
export function parseWorkout(input) {
  const result = { title: '', blocks: [], schedule: [], notes: [], warnings: [], error: null, restBetweenBlocks: null };
  const text = String(input ?? '').replace(/\r\n?/g, '\n').normalize('NFC');
  if (!text.trim()) {
    result.error = 'Cole um treino no campo de texto para começar.';
    return result;
  }
  if (text.length > 60000) {
    result.error = 'O texto é grande demais para um treino. Cole só a parte com os exercícios.';
    return result;
  }

  const lines = text.split('\n').map((l) => stripEmoji(l).replace(/\t/g, '    '));
  let block = null;
  let mode = 'block'; // block | schedule | notes
  let notesHeading = '';
  let pendingRounds = null;
  let table = null; // { cols }
  let lastExercise = null;

  const warn = (message, ref = {}) => result.warnings.push({ id: uid(), message, ...ref });

  const ensureBlock = () => {
    if (!block || mode !== 'block') {
      block = newBlock('Treino', 'main');
      if (pendingRounds) {
        block.rounds = pendingRounds.rounds;
        block.roundsMax = pendingRounds.roundsMax;
        pendingRounds = null;
      }
      result.blocks.push(block);
      mode = 'block';
    }
    return block;
  };

  const addNote = (note) => {
    const n = stripMarkdown(note).replace(/^[-*•]\s*/, '');
    if (!n) return;
    if (mode === 'notes') result.notes.push(notesHeading ? `${notesHeading}: ${n}` : n);
    else if (mode === 'block' && block) block.notes.push(n);
    else result.notes.push(n);
  };

  const applyRest = (items, target) => {
    for (const r of items) {
      const sec = Math.min(LIMITS.restMax, Math.max(0, r.seconds));
      if (r.secondsMax) warn(`Descanso de ${r.seconds} a ${r.secondsMax} s: usando ${r.seconds} s. Você pode ajustar.`, { blockId: target?.id });
      if (!target) {
        if (r.scope === 'block') result.restBetweenBlocks = sec;
        else if (r.scope === 'round') result.defaultRestRound = sec;
        else result.defaultRestExercise = sec;
        continue;
      }
      if (r.scope === 'round') target.restBetweenRounds = sec;
      else if (r.scope === 'set') target.restBetweenSets = sec;
      else if (r.scope === 'block') result.restBetweenBlocks = sec;
      else if (r.scope === 'exercise') target.restBetweenExercises = sec;
      else if (lastExercise && target.exercises.includes(lastExercise) && target.exercises.length) {
        // "Descanso 30 s" logo após um exercício: descanso depois dele
        lastExercise.restAfter = sec;
      } else {
        target.restBetweenExercises = sec;
      }
    }
  };

  const startBlockFromHeading = (headingText) => {
    const parts = splitHeading(headingText);
    const r = parseRounds(parts.rest) || parseRounds(parts.name);
    let name = parts.name;
    if (r && !parts.rest) name = cleanName(nameWithoutQuantity(parts.name)) || parts.name;
    // "Treino A – Superiores": o separador não trazia voltas nem descanso, então faz parte do nome
    if (parts.rest && !r && !/\d/.test(parts.rest) && !REST_INLINE.test(prepareFolded(parts.rest))) name = parts.full;
    name = cleanName(name) || 'Treino';
    block = newBlock(name, kindFor(name));
    if (r) {
      block.rounds = r.rounds;
      block.roundsMax = r.roundsMax;
    } else if (pendingRounds) {
      block.rounds = pendingRounds.rounds;
      block.roundsMax = pendingRounds.roundsMax;
      pendingRounds = null;
    }
    if (!r && parts.rest && parseDuration(prepareFolded(parts.rest)) && !REST_INLINE.test(prepareFolded(parts.rest))) {
      block.notes.push(`Duração indicada no texto: ${stripMarkdown(parts.rest)}`);
    }
    const restItems = REST_INLINE.test(prepareFolded(parts.rest)) ? parseRestDirective(parts.rest) : [];
    applyRest(restItems.map((x) => ({ ...x, scope: x.scope || 'exercise' })), block);
    result.blocks.push(block);
    mode = 'block';
    lastExercise = null;
  };

  const handleHeading = (raw, level) => {
    const t = stripMarkdown(raw).replace(/[:]+$/, '').trim();
    if (!t) return;
    const f = prepareFolded(t);
    table = null;
    if (level === 1 && !result.title && !result.blocks.some((b) => b.exercises.length)) {
      result.title = cleanName(t) || t;
      return;
    }
    if (SCHEDULE_HEADING.test(f) && !parseRounds(f)) {
      mode = 'schedule';
      block = null;
      return;
    }
    if (NOTES_HEADING.test(f) && !parseRounds(f) && !WARMUP_RE.test(f) && !COOLDOWN_RE.test(f)) {
      mode = 'notes';
      notesHeading = cleanName(t);
      block = null;
      return;
    }
    startBlockFromHeading(t);
  };

  const isTableRow = (l) => /^\s*\|.*\|\s*$/.test(l) || (l.split('|').length >= 3 && !/^\s*[-*]/.test(l));
  const splitRow = (l) => l.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
  const isSeparatorRow = (cells) => cells.length > 0 && cells.every((c) => /^:?-{2,}:?$/.test(c.replace(/\s/g, '')));

  const nextNonEmpty = (i) => {
    for (let j = i + 1; j < lines.length; j += 1) if (lines[j].trim()) return lines[j];
    return '';
  };

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const trimmed = line.trim();
    if (!trimmed) {
      table = null;
      continue;
    }
    if (/^([-*_=]\s*){3,}$/.test(trimmed)) continue;
    if (/^```/.test(trimmed)) continue;

    // Cabeçalhos markdown
    const h = /^(#{1,6})\s+(.*)$/.exec(trimmed);
    if (h) {
      handleHeading(h[2], h[1].length);
      continue;
    }
    // Sublinhado estilo setext ("Título\n=====")
    if (/^(=+|-+)$/.test(nextNonEmpty(i).trim()) && lines[i + 1] && /^(=+|-+)\s*$/.test(lines[i + 1].trim())) {
      handleHeading(trimmed, lines[i + 1].trim().startsWith('=') ? 1 : 2);
      i += 1;
      continue;
    }

    // Tabelas
    if (isTableRow(trimmed)) {
      const cells = splitRow(trimmed);
      if (isSeparatorRow(cells)) continue;
      const next = nextNonEmpty(i);
      const nextIsSep = isTableRow(next.trim()) && isSeparatorRow(splitRow(next));
      if (!table || nextIsSep) {
        if (nextIsSep) {
          table = { cols: mapColumns(cells) };
          continue;
        }
        table = { cols: mapColumns(null, cells.length) };
      }
      handleTableRow(cells, table.cols);
      continue;
    }
    table = null;

    const indent = /^\s*/.exec(line)[0].length;
    const isList = LIST_MARKER.test(line);
    let body = trimmed.replace(/^>\s*/, '').replace(LIST_MARKER, '').replace(CHECKBOX, '').trim();
    const boldOnly = /^\*\*[^*]+\*\*:?$/.test(body) || /^__[^_]+__:?$/.test(body);
    body = stripMarkdown(body);
    if (!body) continue;
    const f = prepareFolded(body);

    // Dias da semana
    const startsWithDay = DAYS.some((d) => d.re.test(f));
    if (startsWithDay && (mode === 'schedule' || /[:\-–—]/.test(f) || /\b(normal|leve|descanso|folga|treino)\b/.test(f))) {
      const entries = parseScheduleLine(body);
      if (entries) {
        for (const e of entries) {
          const prev = result.schedule.findIndex((s) => s.day === e.day);
          if (prev >= 0) result.schedule[prev] = e;
          else result.schedule.push(e);
        }
        continue;
      }
    }
    if (mode === 'schedule') {
      // Fora de um dia da semana, a seção de frequência só traz observações.
      result.notes.push(body);
      continue;
    }

    // Linha em negrito isolada, ou linha curta terminando em ":" = título de bloco
    const endsWithColon = /:\s*$/.test(body);
    const quantityHere = hasExerciseQuantity(f);
    const nextLine = nextNonEmpty(i);
    const listFollows = LIST_MARKER.test(nextLine) || isTableRow(nextLine.trim());
    if (!isList && (boldOnly || (endsWithColon && body.split(/\s+/).length <= 8 && (!quantityHere || listFollows)))) {
      handleHeading(body, 3);
      continue;
    }

    // Instruções de descanso
    if (REST_START.test(f) || /^entre\s+(?:os\s+|as\s+)?(exercicios|voltas|series|blocos)/.test(f)) {
      const items = parseRestDirective(body);
      if (items.length) {
        applyRest(items, mode === 'block' ? block : null);
        continue;
      }
    }

    // Linha de formato: "40 s de exercício / 20 s de descanso. Repita o circuito 4 vezes."
    if (FORMAT_START.test(f) || (REST_INLINE.test(f) && parseRounds(f) && !isList)) {
      const handled = applyFormatLine(body, f);
      if (handled) continue;
    }

    // Instruções de voltas ("Faça 3 voltas.") ou título de bloco com voltas ("Circuito — 3 voltas")
    const rounds = parseRounds(f);
    if (rounds && !parseDuration(f) && !/\b(reps?|repeticoes)\b/.test(f)) {
      const leftover = fold(nameWithoutQuantity(body)).replace(/\b(voltas?|rodadas?|rounds?|circuitos?|ciclos?|vezes|series|o|a|os|as|do|da|de|no|na|em|isso|tudo|todo|total|completo|completas?|seguidas?|sequencia)\b/g, '').replace(FILLER_START, '').replace(/[^a-z]/g, '');
      const fillerOnly = FILLER_START.test(f) || !leftover;
      if (fillerOnly) {
        if (block && mode === 'block') {
          block.rounds = rounds.rounds;
          block.roundsMax = rounds.roundsMax;
        } else if (result.blocks.length === 1) {
          result.blocks[0].rounds = rounds.rounds;
          result.blocks[0].roundsMax = rounds.roundsMax;
        } else {
          pendingRounds = rounds;
        }
        continue;
      }
      if (!isList || indent === 0) {
        handleHeading(body, 3);
        continue;
      }
    }

    // Exercício
    const parsed = parseExerciseLine(body);
    const looksLikeInstruction = INSTRUCTION_START.test(f);
    if (parsed && !(looksLikeInstruction && !isList)) {
      if (isList && indent >= 2 && lastExercise && looksLikeInstruction) {
        lastExercise.notes = [lastExercise.notes, body].filter(Boolean).join(' ');
        continue;
      }
      if (mode === 'notes') {
        addNote(body);
        continue;
      }
      const k = kindFor(parsed.name);
      if (!isList && indent === 0 && k !== 'main' && block && block.kind !== k && block.exercises.length) {
        // "Alongamento final: 5 minutos" depois do circuito vira um bloco próprio
        block = newBlock(parsed.name, k);
        result.blocks.push(block);
        lastExercise = null;
      }
      addExercise(parsed.name, parsed.quantity, parsed.rest, parsed.note);
      continue;
    }

    // Sub-item de um exercício ("- Mantenha o core firme")
    if (isList && indent >= 2 && lastExercise) {
      lastExercise.notes = [lastExercise.notes, body].filter(Boolean).join(' ');
      continue;
    }

    // Item de lista curto sem quantidade: provavelmente um exercício sem quantidade definida
    const words = body.split(/\s+/).length;
    if (isList && mode === 'block' && block && !looksLikeInstruction && words <= 6 && !/[.!?]$/.test(body)) {
      addExercise(cleanName(body), null, null, '');
      continue;
    }

    // Primeira linha curta, sem números: título do treino
    const firstLine = !lines.slice(0, i).some((l) => l.trim());
    if (firstLine && !result.title && !isList && words <= 8 && !/\d/.test(f) && !looksLikeInstruction && !/[.!?]$/.test(body)) {
      result.title = cleanName(body) || body;
      continue;
    }

    // Linha curta sem número seguida de lista/tabela: título de bloco
    const nxt = nextNonEmpty(i);
    if (!isList && words <= 5 && !/\d/.test(f) && !/[.!?]$/.test(body) && (LIST_MARKER.test(nxt) || isTableRow(nxt.trim()))) {
      handleHeading(body, 3);
      continue;
    }

    addNote(body);
  }

  function applyFormatLine(body, f) {
    let did = false;
    const dur = String.raw`(\d+(?:[.,]\d+)?\s*(?:minutos?|min|segundos?|seg|s)(?![a-z]))`;
    const before = new RegExp(String.raw`${dur}\s*(?:de\s+)?(?:descanso|pausa|intervalo|recuperacao)`).exec(f);
    const after = new RegExp(String.raw`(?:descanso|descanse|pausa|intervalo|recuperacao)\s*(?:de|:)?\s*${dur}`).exec(f);
    const m = before || after;
    if (m) {
      const d = parseDuration(m[1]);
      const tail = f.slice(m.index, m.index + m[0].length + 40);
      const scope = /entre\s+(?:as\s+)?(voltas|rodadas|rounds|circuitos)/.test(tail) ? 'round' : 'exercise';
      if (d) {
        applyRest([{ seconds: d.seconds, scope }], mode === 'block' ? block : null);
        did = true;
      }
    }
    const r = parseRounds(f.replace(/\d+(?:[.,]\d+)?\s*(?:minutos?|min|segundos?|seg|s)(?![a-z])/g, ' '));
    if (r) {
      if (block && mode === 'block') {
        block.rounds = r.rounds;
        block.roundsMax = r.roundsMax;
      } else pendingRounds = r;
      did = true;
    }
    if (did) addNote(body);
    return did;
  }

  function mapColumns(header, count) {
    const cols = { name: 0, qty: [], sets: null, rest: null, notes: null, reps: null, time: null };
    if (!header) {
      for (let c = 1; c < count; c += 1) cols.qty.push(c);
      return cols;
    }
    let nameFound = false;
    header.forEach((cell, idx) => {
      const f = fold(stripMarkdown(cell));
      if (!nameFound && /(exerc|nome|movimento|atividade|exercise|name)/.test(f)) {
        cols.name = idx;
        nameFound = true;
      } else if (/(descanso|intervalo|pausa|rest)/.test(f)) cols.rest = idx;
      else if (/(obs|dica|nota|instru|execu|como|detalh|tips?|notes?)/.test(f)) cols.notes = idx;
      else if (/^(series|sets?|serie)$/.test(f.trim())) cols.sets = idx;
      else if (/(volta|rodada|round)/.test(f)) cols.sets = idx;
      else if (idx !== cols.name) cols.qty.push(idx);
      if (/(rep)/.test(f)) cols.reps = idx;
      if (/(tempo|dura|time)/.test(f)) cols.time = idx;
    });
    if (!nameFound) cols.qty = cols.qty.filter((c) => c !== 0);
    return cols;
  }

  function handleTableRow(cells, cols) {
    const name = cleanName(cells[cols.name] || '');
    if (!name) return;
    const f = fold(name);
    const qtyText = cols.qty.map((c) => cells[c] || '').filter(Boolean).join(' ');
    // linha "Descanso | 1 min"
    if (REST_START.test(f)) {
      const d = parseDuration(prepareFolded(qtyText));
      if (d) {
        if (lastExercise && block && block.exercises.includes(lastExercise)) lastExercise.restAfter = d.seconds;
        else if (block) block.restBetweenExercises = d.seconds;
        return;
      }
    }
    if (mode === 'schedule') {
      const entries = parseScheduleLine(`${cells[cols.name]}: ${qtyText}`);
      if (entries) for (const e of entries) result.schedule.push(e);
      return;
    }
    if (mode === 'notes') {
      addNote(cells.filter(Boolean).join(' — '));
      return;
    }
    let q = qtyText ? parseQuantity(qtyText) : null;
    if (cols.time != null && cols.time !== cols.reps && cells[cols.time]) {
      const tq = parseQuantity(cells[cols.time]);
      const d = parseDuration(prepareFolded(cells[cols.time]));
      if (d && tq) q = { ...tq, mode: 'time', duration: d.seconds, durationMax: d.secondsMax ?? null };
      else if (/^\d+$/.test(cells[cols.time].trim())) q = { ...(q || {}), mode: 'time', duration: Number(cells[cols.time]), reps: null, repsMax: null };
    }
    if (cols.sets != null && cells[cols.sets]) {
      const sm = /(\d+)/.exec(cells[cols.sets]);
      if (sm) {
        q = q || { mode: 'reps', duration: null, reps: null, perSide: false, sets: null };
        q.sets = Number(sm[1]) > 1 ? Number(sm[1]) : null;
      }
    }
    let rest = null;
    if (cols.rest != null && cells[cols.rest]) {
      const d = parseDuration(prepareFolded(cells[cols.rest]));
      if (d) rest = d.seconds;
      else if (/^\d+$/.test(cells[cols.rest].trim())) rest = Number(cells[cols.rest]);
    }
    const note = cols.notes != null ? stripMarkdown(cells[cols.notes] || '') : extraNote(qtyText);
    addExercise(name, q, rest, note);
  }

  function addExercise(name, q, rest, note) {
    const b = ensureBlock();
    const ex = exerciseFromQuantity(name, q);
    if (rest != null) {
      ex.restAfter = rest;
      if (ex.sets) ex.restBetweenSets = rest;
    }
    if (note) ex.notes = note;
    b.exercises.push(ex);
    lastExercise = ex;
    return ex;
  }

  // -------------------------------------------------------------------------
  // Pós-processamento: limpeza, validação e avisos

  const empty = result.blocks.filter((b) => !b.exercises.length);
  for (const b of empty) {
    if (b.notes.length) result.notes.push(...b.notes.map((n) => (b.name && b.name !== 'Treino' ? `${b.name}: ${n}` : n)));
  }
  result.blocks = result.blocks.filter((b) => b.exercises.length);

  for (const b of result.blocks) {
    // "descanso entre séries" num circuito sem séries por exercício significa entre voltas
    if (b.restBetweenSets != null && !b.exercises.some((e) => e.sets) && b.restBetweenRounds == null) {
      b.restBetweenRounds = b.restBetweenSets;
      b.restBetweenSets = null;
    }
    validateBlock(b, warn);
  }

  if (!result.title) result.title = defaultTitle(result.blocks);

  if (!result.blocks.length) {
    result.error = 'Não encontrei exercícios nesse texto. Escreva um exercício por linha com tempo ou repetições, por exemplo "Prancha — 30 segundos" ou "Agachamento — 15".';
  }
  result.schedule.sort((a, b) => ((a.day + 6) % 7) - ((b.day + 6) % 7));
  return result;
}

function validateBlock(b, warn) {
  const r = clampRounds(b.rounds);
  if (r !== b.rounds) warn(`${b.name}: número de voltas ajustado para ${r}.`, { blockId: b.id });
  b.rounds = r;
  if (b.roundsMax != null) {
    b.roundsMax = clampRounds(b.roundsMax);
    if (b.roundsMax <= b.rounds) b.roundsMax = null;
    else warn(`${b.name}: ${b.rounds} a ${b.roundsMax} voltas. No dia normal o app usa ${b.roundsMax}, no dia leve usa ${b.rounds}. Você pode alterar.`, { blockId: b.id, kind: 'range' });
  }
  for (const ex of b.exercises) {
    if (ex.mode === 'time') {
      if (!(ex.duration > 0) || ex.duration > LIMITS.durationMax) {
        warn(`${ex.name}: o tempo "${ex.duration}" não parece válido. Confira a duração.`, { blockId: b.id, exerciseId: ex.id });
        ex.duration = ex.duration > 0 ? LIMITS.durationMax : null;
      }
      if (ex.durationMax != null && ex.durationMax > ex.duration) {
        warn(`${ex.name}: de ${ex.duration} a ${ex.durationMax} s. No dia normal o app usa o maior valor, no leve o menor.`, { blockId: b.id, exerciseId: ex.id, kind: 'range' });
      } else ex.durationMax = null;
    } else {
      if (ex.reps != null && (ex.reps < 1 || ex.reps > LIMITS.repsMax)) {
        warn(`${ex.name}: ${ex.reps} repetições não parece válido. Confira a quantidade.`, { blockId: b.id, exerciseId: ex.id });
        ex.reps = ex.reps < 1 ? null : LIMITS.repsMax;
      }
      if (ex.reps == null) {
        warn(`${ex.name}: sem tempo nem repetições no texto. Você marca quando terminar, ou pode definir um valor.`, { blockId: b.id, exerciseId: ex.id, kind: 'missing' });
      }
      if (ex.repsMax != null && ex.repsMax > (ex.reps ?? 0)) {
        warn(`${ex.name}: de ${ex.reps} a ${ex.repsMax} repetições. No dia normal o app mostra ${ex.repsMax}, no leve ${ex.reps}.`, { blockId: b.id, exerciseId: ex.id, kind: 'range' });
      } else ex.repsMax = null;
    }
    if (ex.sets != null) ex.sets = Math.min(LIMITS.setsMax, Math.max(1, ex.sets));
    if (ex.sets === 1) ex.sets = null;
    if (ex.sets && b.rounds > 1) {
      warn(`${ex.name}: ${ex.sets} séries dentro de um bloco com ${b.rounds} voltas. Confira se é isso mesmo.`, { blockId: b.id, exerciseId: ex.id });
    }
  }
}

function clampRounds(n) {
  const v = Math.round(Number(n));
  if (!Number.isFinite(v) || v < 1) return 1;
  return Math.min(LIMITS.roundsMax, v);
}

function defaultTitle(blocks) {
  const names = blocks.map((b) => b.name).filter((n) => n && n !== 'Treino');
  if (names.length) return names.slice(0, 3).join(', ');
  const d = new Date();
  return `Treino de ${d.getDate()}/${d.getMonth() + 1}`;
}
