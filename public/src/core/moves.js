// Biblioteca de demonstrações: cada exercício reconhecido tem a sua própria animação (nenhuma é reaproveitada
// para outro exercício) e uma dica curta de execução. Nomes que não estão aqui não ganham animação:
// melhor não mostrar nada do que mostrar um movimento errado.

import { fold } from './text.js';

const F = 101; // chão
const STAND = { hip: [100, 62], torso: 180 };

// Prancha alta (base de flexão, escalador e toque no ombro)
const HIGH = { hip: [111.4, 84.1], torso: 107.7, f1: 20, f2: 20 };
const HANDS = { a1: { to: [140, F], bend: -1 }, a2: { to: [137, F], bend: -1 } };
const TOES = { l1: { to: [74.3, 96] }, l2: { to: [71.5, 96] } };

// Quatro apoios (perdigueiro, coice, postura da criança)
const QUAD = { hip: [96, 81], torso: 101.5, a1: [0, 0], a2: [0, 0], l1: [0, -90], l2: [0, -90] };

function hipCircle(n = 8) {
  const keys = [];
  for (let i = 0; i < n; i++) {
    const th = (i / n) * 2 * Math.PI;
    keys.push({ t: i / n, hip: [100 - 6 * Math.cos(th), 62.2 + 0.8 * Math.sin(th)], torso: 180 - 6 * Math.cos(th) });
  }
  return keys;
}

/** id, nome, padrões (texto sem acento e minúsculo), exclusões, dica e animação. */
export const MOVES = [
  {
    id: 'polichinelo',
    name: 'Polichinelo',
    match: /polichinel|jumping jack/,
    not: /prancha|agachamento|cruzad|sem salto/,
    cue: 'Abra braços e pernas ao mesmo tempo e aterrisse com os joelhos macios.',
    anim: {
      view: 'front', plant: true, dur: 1100, hop: [5, 2, 0],
      keys: [
        { t: 0, ...STAND, a1: [14, 6], a2: [-14, -6], l1: [3, 0], l2: [-3, 0] },
        { t: 0.5, a1: [150, 172], a2: [-150, -172], l1: [19, 16], l2: [-19, -16] },
      ],
    },
  },
  {
    id: 'corrida-parada',
    name: 'Corrida parada',
    match: /corrida (parada|estacionaria|no lugar|sem sair do lugar)|trote (parado|no lugar)|correr (parado|no lugar)/,
    cue: 'Passadas curtas no lugar, calcanhares em direção ao glúteo e braços no ritmo.',
    anim: {
      plant: true, feet: true, depth: true, dur: 760, hop: [2.5, 2, 0],
      keys: [
        { t: 0, ...STAND, torso: 172, head: 176, a1: [-35, 55], a2: [35, 125], l1: [8, -105], l2: [2, 0], f1: -5, f2: 90 },
        { t: 0.5, a1: [35, 125], a2: [-35, 55], l1: [2, 0], l2: [8, -105], f1: 90, f2: -5 },
      ],
    },
  },
  {
    id: 'elevacao-joelhos',
    name: 'Elevação de joelhos',
    match: /(elevac\w+|subida|levantar?) (alternad\w+ )?(dos |de |do )?joelhos?|skipping|joelho alto|high knees?/,
    not: /deitad|solo|chao|ao peito|barra|paralela|suspens|sentad|banco|abdominal|prancha/,
    cue: 'Joelhos na altura do quadril, tronco ereto e pisada leve na ponta dos pés.',
    anim: {
      plant: true, feet: true, depth: true, dur: 640, hop: [2, 2, 0],
      keys: [
        { t: 0, ...STAND, torso: 179, a1: [-45, 40], a2: [50, 150], l1: [95, 5], l2: [0, 0], f1: 60, f2: 80 },
        { t: 0.5, a1: [50, 150], a2: [-45, 40], l1: [0, 0], l2: [95, 5], f1: 80, f2: 60 },
      ],
    },
  },
  {
    id: 'rotacao-bracos',
    name: 'Rotação dos braços',
    match: /(rotac\w+|circulos?|giros?|circundu\w+) (dos |de |com os |com |do )?bracos?/,
    cue: 'Braços estendidos, círculos amplos e controlados, sem arquear a lombar.',
    anim: {
      plant: true, feet: true, depth: true, dur: 2400, ease: 'linear',
      props: [{ type: 'circle', cx: 100, cy: 32, r: 26 }],
      keys: [
        { t: 0, ...STAND, a1: [0, 0], a2: [0, 0], l1: [0, 0], l2: [0, 0] },
        { t: 0.25, a1: [90, 90], a2: [90, 90] },
        { t: 0.5, a1: [180, 180], a2: [180, 180] },
        { t: 0.75, a1: [270, 270], a2: [270, 270] },
        { t: 1, a1: [360, 360], a2: [360, 360] },
      ],
    },
  },
  {
    id: 'mobilidade-quadril',
    name: 'Mobilidade de quadril e tronco',
    match: /mobilidade (de |do |da )?(quadril|tronco|cintura)|(rotac\w+|circulos?|giros?) (de |do |com o )?quadril/,
    cue: 'Mãos na cintura e círculos lentos com o quadril, mantendo os pés firmes.',
    anim: {
      view: 'front', dur: 2600, ease: 'linear',
      keys: hipCircle().map((k, i) =>
        i === 0
          ? { ...k, head: 180, a1: { rel: 'hip', to: [12, -1], bend: 1 }, a2: { rel: 'hip', to: [-12, -1], bend: -1 }, l1: { to: [108, F], bend: 1 }, l2: { to: [92, F], bend: -1 } }
          : k,
      ),
    },
  },
  {
    id: 'prancha',
    name: 'Prancha',
    match: /^prancha( (frontal|abdominal|isometrica|ventral|tradicional|com (os )?antebracos?|no antebraco|nos cotovelos))?$|^plank$/,
    cue: 'Cotovelos abaixo dos ombros e corpo em linha reta, com abdômen e glúteos firmes.',
    anim: {
      feet: true, depth: true, dur: 3200,
      guide: { a: 'head', b: 'ankle1', off: -9 },
      keys: [
        { t: 0, hip: [110.2, 91.5], torso: 96.7, a1: [0, 90], a2: [0, 90], l1: [-83.3, -83.3], l2: [-83.3, -83.3], f1: 20, f2: 20 },
        { t: 0.5, hip: [110.2, 92.1], torso: 97.2 },
      ],
    },
  },
  {
    id: 'prancha-lateral',
    name: 'Prancha lateral',
    match: /prancha lateral|side plank/,
    not: /rotac|toque|elevac|abduc|dinamic|joelho/,
    cue: 'Mão abaixo do ombro, quadril alto e corpo em linha reta da cabeça aos pés.',
    anim: {
      view: 'front', dur: 3200, body: { hipW: 2 },
      guide: { a: 'head', b: 'ankle1', off: -9 },
      keys: [
        { t: 0, hip: [109.4, 80.6], torso: 115.2, a1: [0, 0], a2: [180, 180], l1: [-64.8, -64.8], l2: [-64.8, -64.8] },
        { t: 0.5, hip: [109.4, 80.0], a2: [184, 184] },
      ],
    },
  },
  {
    id: 'abdominal-bicicleta',
    name: 'Abdominal bicicleta',
    match: /bicicleta|bicycle crunch/,
    not: /ergometric|spinning|pedal/,
    cue: 'Leve o cotovelo em direção ao joelho oposto, com a lombar apoiada no chão.',
    anim: {
      depth: true, dur: 1600,
      keys: [
        { t: 0, hip: [110, 99], torso: -114, head: -120, a1: { rel: 'head', to: [-2, 3], bend: -1 }, a2: { rel: 'head', to: [-3, 4], bend: -1 }, l1: [-165, 95], l2: [-245, 112] },
        { t: 0.5, torso: -110, head: -116, l1: [-245, 112], l2: [-165, 95] },
      ],
    },
  },
  {
    id: 'elevacao-joelhos-deitado',
    name: 'Elevação de joelhos deitado',
    match: /(elevac\w+|subida|recolhimento) (dos |de )?joelhos? (deitad|no solo|no chao|ao peito)|joelhos? ao peito|abdominal infra com joelhos/,
    not: /barra|paralela|suspens/,
    cue: 'Lombar colada no chão: traga os joelhos ao peito devagar, sem impulso.',
    anim: {
      depth: true, dur: 1900,
      keys: [
        { t: 0, hip: [110, 100], torso: -90, a1: [90, 90], a2: [90, 90], l1: [100, 96], l2: [100, 96] },
        { t: 0.5, l1: [200, 100], l2: [200, 100] },
      ],
    },
  },
  {
    id: 'dead-bug',
    name: 'Dead bug',
    match: /dead ?bug|inseto morto/,
    cue: 'Lombar no chão: estenda braço e perna opostos devagar e volte ao centro.',
    anim: {
      depth: true, dur: 3400,
      keys: [
        { t: 0, hip: [110, 100], torso: -90, a1: [180, 180], a2: [180, 180], l1: [180, 90], l2: [180, 90] },
        { t: 0.22, a1: [260, 260], l2: [100, 100] },
        { t: 0.28, a1: [260, 260], l2: [100, 100] },
        { t: 0.5, a1: [180, 180], l2: [180, 90] },
        { t: 0.72, a2: [260, 260], l1: [100, 100] },
        { t: 0.78, a2: [260, 260], l1: [100, 100] },
      ],
    },
  },
  {
    id: 'agachamento',
    name: 'Agachamento',
    match: /^agachamentos?( (livre|tradicional|simples|com (o )?peso do corpo|com halteres?|com kettlebell|goblet|com barra))?$|^squats?$/,
    cue: 'Quadril para trás, joelhos na direção dos pés e peito aberto.',
    anim: {
      feet: true, depth: true, dur: 2600,
      keys: [
        { t: 0, hip: [97, 62], torso: 178, a1: [18, 18], a2: [18, 18], l1: { to: [100, F] }, l2: { to: [97, F] } },
        { t: 0.45, hip: [80, 80], torso: 140, a1: [95, 95], a2: [95, 95] },
        { t: 0.55, hip: [80, 80], torso: 140 },
      ],
    },
  },
  {
    id: 'flexao',
    name: 'Flexão de braço',
    match: /^flex(ao|oes)( (de|dos) bracos?)?( (tradicional|completa|no (chao|solo)))?$|^push ?ups?$/,
    cue: 'Corpo alinhado da cabeça aos pés: desça o peito perto do chão e empurre.',
    anim: {
      feet: true, depth: true, dur: 2200,
      keys: [
        { t: 0, ...HIGH, ...HANDS, ...TOES },
        { t: 0.45, hip: [113.3, 94.3], torso: 92.5 },
        { t: 0.55, hip: [113.3, 94.3], torso: 92.5 },
      ],
    },
  },
  {
    id: 'ponte',
    name: 'Ponte de glúteos',
    match: /ponte|elevac\w+ (pelvica|de quadril|do quadril)|glute bridge/,
    not: /unilateral|uma perna|uma so perna|marcha|lateral/,
    cue: 'Empurre o chão com os calcanhares e contraia os glúteos no alto.',
    anim: {
      feet: true, depth: true, dur: 2600,
      keys: [
        { t: 0, hip: [104, 100], torso: -90, head: -90, a1: [90, 90], a2: [90, 90], l1: { to: [128, F] }, l2: { to: [125, F] } },
        { t: 0.45, hip: [104, 80], torso: -48.2, a1: [95, 90], a2: [95, 90] },
        { t: 0.6, hip: [104, 80], torso: -48.2 },
      ],
    },
  },
  {
    id: 'escalador',
    name: 'Mountain climbers',
    match: /mountain ?climbers?|escalador|alpinista/,
    not: /cruzad|lateral/,
    cue: 'Ombros sobre as mãos e quadril baixo: alterne os joelhos em direção ao peito.',
    anim: {
      feet: true, depth: true, dur: 820,
      keys: [
        { t: 0, ...HIGH, hip: [111.4, 82.4], torso: 106.5, ...HANDS, l1: { to: [110, 99] }, l2: { to: [71.5, 96] }, f1: 30, f2: 20 },
        { t: 0.32, l1: { to: [110, 99] }, l2: { to: [71.5, 96] } },
        { t: 0.41, l1: { to: [86, 86] }, l2: { to: [83, 86] }, f1: 25, f2: 25 },
        { t: 0.5, l1: { to: [74.3, 96] }, l2: { to: [107, 99] }, f1: 20, f2: 30 },
        { t: 0.82, l1: { to: [74.3, 96] }, l2: { to: [107, 99] } },
        { t: 0.91, l1: { to: [86, 86] }, l2: { to: [83, 86] }, f1: 25, f2: 25 },
      ],
    },
  },
  {
    id: 'perdigueiro',
    name: 'Bird dog',
    match: /bird ?dog|perdigueiro|quatro apoios.*opost/,
    cue: 'Costas neutras: estenda braço e perna opostos sem girar o quadril.',
    anim: {
      depth: true, dur: 3800,
      keys: [
        { t: 0, ...QUAD },
        { t: 0.22, a1: [97, 97], l2: [-87, -87] },
        { t: 0.36, a1: [97, 97], l2: [-87, -87] },
        { t: 0.5, a1: [0, 0], l2: [0, -90] },
        { t: 0.72, a2: [97, 97], l1: [-87, -87] },
        { t: 0.86, a2: [97, 97], l1: [-87, -87] },
      ],
    },
  },
  {
    id: 'alongamento-abdomen',
    name: 'Alongamento de abdômen',
    match: /alongamento (de |do |da )?(abdomen|abdominal|barriga)|cobra|esfinge/,
    cue: 'Quadril no chão: empurre o chão e abra o peito sem forçar a lombar.',
    anim: {
      feet: true, depth: true, dur: 4200,
      keys: [
        { t: 0, hip: [92, 100], torso: 90, head: 95, a1: { to: [114, F], bend: -1 }, a2: { to: [111, F], bend: -1 }, l1: [-90, -90], l2: [-90, -90], f1: -90, f2: -90 },
        { t: 0.4, torso: 125, head: 145 },
        { t: 0.75, torso: 125, head: 145 },
      ],
    },
  },
  {
    id: 'alongamento-posterior',
    name: 'Alongamento de pernas',
    match: /alongamento (de |das |do |da |para )?(pernas?|posteriore?s?|isquiotibiais|posterior de coxa)/,
    cue: 'Pernas estendidas e coluna longa: incline o tronco a partir do quadril, sem dor.',
    anim: {
      feet: true, depth: true, dur: 5200,
      keys: [
        { t: 0, hip: [78, 98], torso: 178, a1: [172, 176], a2: [172, 176], l1: [90, 90], l2: [90, 90], f1: 180, f2: 180 },
        { t: 0.42, torso: 120, a1: { to: [118, 92] }, a2: { to: [115, 92] } },
        { t: 0.82, torso: 120, a1: { to: [118, 92] }, a2: { to: [115, 92] } },
      ],
    },
  },
  {
    id: 'alongamento-costas',
    name: 'Alongamento de costas',
    match: /alongamento (de |das |do |da |para )?(costas|lombar|coluna)|postura da crianca|child'?s pose/,
    cue: 'Leve o quadril aos calcanhares com os braços longos à frente e respire.',
    anim: {
      depth: true, dur: 5200,
      keys: [
        { t: 0, ...QUAD, a1: { to: [131, F], bend: -1 }, a2: { to: [128, F], bend: -1 }, l1: { to: [77, F] }, l2: { to: [74, F] } },
        { t: 0.42, hip: [80, 89], torso: 100, head: 122 },
        { t: 0.85, hip: [80, 89], torso: 100, head: 122 },
      ],
    },
  },
  {
    id: 'respiracao',
    name: 'Respiração e relaxamento',
    match: /respirac|relaxamento|respirar/,
    cue: 'Inspire pelo nariz enquanto sobe os braços e solte o ar devagar ao descer.',
    anim: {
      view: 'front', dur: 8000, still: 0,
      keys: [
        { t: 0, hip: [100, 91], torso: 180, a1: { rel: 'knee1', to: [-2, -3], bend: 1 }, a2: { rel: 'knee2', to: [2, -3], bend: -1 }, l1: [72, -78], l2: [-72, 78], ring: 12 },
        { t: 0.45, a1: [165, 176], a2: [-165, -176], ring: 22 },
        { t: 0.55, a1: [165, 176], a2: [-165, -176], ring: 22 },
      ],
    },
  },

  // ----- Outros exercícios comuns -----
  {
    id: 'burpee',
    name: 'Burpee',
    match: /burpees?/,
    not: /sem salto|sem flex|com flex/,
    cue: 'Mãos no chão, pés para trás em prancha, volte e salte com os braços para cima.',
    anim: {
      feet: true, depth: true, dur: 3400,
      keys: [
        { t: 0, hip: [97, 62], torso: 178, a1: [4, 4], a2: [4, 4], l1: { to: [100, F] }, l2: { to: [97, F] }, f1: 90, f2: 90 },
        { t: 0.16, hip: [84, 80], torso: 120, a1: { to: [122, F], bend: -1 }, a2: { to: [119, F], bend: -1 } },
        { t: 0.32, hip: [93.4, 84.1], torso: 107.7, l1: { to: [56.3, 96] }, l2: { to: [53.5, 96] }, f1: 20, f2: 20 },
        { t: 0.46, hip: [93.4, 84.1], torso: 107.7 },
        { t: 0.62, hip: [84, 80], torso: 120, l1: { to: [100, F] }, l2: { to: [97, F] }, f1: 90, f2: 90 },
        { t: 0.8, hip: [98, 50], torso: 180, a1: [170, 175], a2: [170, 175], l1: [0, 4], l2: [2, 6], f1: 40, f2: 40 },
        { t: 0.92, hip: [97, 62], torso: 178, a1: [4, 4], a2: [4, 4], l1: { to: [100, F] }, l2: { to: [97, F] }, f1: 90, f2: 90 },
      ],
    },
  },
  {
    id: 'afundo',
    name: 'Afundo',
    match: /^(afundos?|avanco|passada|lunges?)( (alternad[oa]s?|com halteres?|estatico|parado|no lugar|para frente))?$/,
    cue: 'Tronco ereto: o joelho da frente fica sobre o tornozelo e o de trás desce perto do chão.',
    anim: {
      feet: true, dur: 2600,
      keys: [
        { t: 0, hip: [98, 68], torso: 180, a1: { rel: 'hip', to: [2, -2], bend: -1 }, a2: { rel: 'hip', to: [-1, -2], bend: -1 }, l1: { to: [118, F] }, l2: { to: [76, 97] }, f1: 90, f2: 25 },
        { t: 0.45, hip: [97, 84] },
        { t: 0.55, hip: [97, 84] },
      ],
    },
  },
  {
    id: 'agachamento-salto',
    name: 'Agachamento com salto',
    match: /agachamentos? (com )?(salto|pulo)|jump squats?|squat jumps?/,
    cue: 'Desça com o quadril para trás, salte usando os braços e aterrisse suave já agachando.',
    anim: {
      feet: true, depth: true, dur: 1900,
      keys: [
        { t: 0, hip: [80, 80], torso: 140, a1: [-40, -30], a2: [-40, -30], l1: { to: [100, F] }, l2: { to: [97, F] }, f1: 90, f2: 90 },
        { t: 0.32, hip: [97, 62], torso: 178, a1: [150, 160], a2: [150, 160] },
        { t: 0.5, hip: [99, 48], torso: 180, a1: [170, 176], a2: [170, 176], l1: [2, 4], l2: [4, 6], f1: 40, f2: 40 },
        { t: 0.68, hip: [97, 62], torso: 176, a1: [60, 60], a2: [60, 60], l1: { to: [100, F] }, l2: { to: [97, F] }, f1: 90, f2: 90 },
      ],
    },
  },
  {
    id: 'agachamento-sumo',
    name: 'Agachamento sumô',
    match: /agachamentos? sumo|sumo squats?/,
    cue: 'Pés afastados e apontados para fora: joelhos seguem a direção dos pés.',
    anim: {
      view: 'front', feet: true, dur: 2600,
      keys: [
        { t: 0, hip: [100, 63], torso: 180, a1: { rel: 'neck', to: [2, 12], bend: 1 }, a2: { rel: 'neck', to: [-2, 12], bend: -1 }, l1: { to: [120, F], bend: 1 }, l2: { to: [80, F], bend: -1 }, f1: 55, f2: -55 },
        { t: 0.45, hip: [100, 82] },
        { t: 0.55, hip: [100, 82] },
      ],
    },
  },
  {
    id: 'abdominal',
    name: 'Abdominal',
    match: /^abdominal( (reto|supra|tradicional|curto|crunch))?$|^crunch(es)?$/,
    cue: 'Pés no chão: suba só até tirar as escápulas do solo, sem puxar o pescoço.',
    anim: {
      feet: true, depth: true, dur: 2000,
      keys: [
        { t: 0, hip: [108, 100], torso: -90, a1: { r: [-150, 160] }, a2: { r: [-155, 160] }, l1: { to: [132, F] }, l2: { to: [129, F] }, f1: 90, f2: 90 },
        { t: 0.45, torso: -120 },
        { t: 0.55, torso: -120 },
      ],
    },
  },
  {
    id: 'abdominal-remador',
    name: 'Abdominal remador',
    match: /abdominal remador|remador abdominal|sit ?ups?|abdominal completo/,
    cue: 'Suba o tronco e traga os joelhos juntos, com os braços passando ao lado das pernas.',
    anim: {
      depth: true, dur: 2300,
      keys: [
        { t: 0, hip: [100, 100], torso: 265, a1: [268, 268], a2: [268, 268], l1: [91, 91], l2: [91, 91] },
        { t: 0.5, torso: 162, a1: [100, 100], a2: [100, 100], l1: [140, 20], l2: [140, 20] },
      ],
    },
  },
  {
    id: 'canivete',
    name: 'Abdominal canivete',
    match: /canivete|v[ -]?ups?|abdominal em v/,
    cue: 'Braços e pernas estendidos sobem juntos até as mãos encontrarem os pés.',
    anim: {
      depth: true, dur: 2300,
      keys: [
        { t: 0, hip: [100, 100], torso: 268, a1: [268, 268], a2: [268, 268], l1: [91, 91], l2: [91, 91] },
        { t: 0.45, torso: 215, a1: [140, 140], a2: [140, 140], l1: [138, 138], l2: [138, 138] },
        { t: 0.55, torso: 215, a1: [140, 140], a2: [140, 140], l1: [138, 138], l2: [138, 138] },
      ],
    },
  },
  {
    id: 'prancha-ombro',
    name: 'Prancha com toque no ombro',
    match: /prancha.*(toque|ombro)|(toque|toques) (no|nos) ombros?|shoulder taps?/,
    cue: 'Pés afastados e quadril parado: toque o ombro oposto sem balançar o corpo.',
    anim: {
      feet: true, depth: true, dur: 2400,
      guide: { a: 'head', b: 'ankle1', off: -9 },
      keys: [
        { t: 0, ...HIGH, ...HANDS, ...TOES },
        { t: 0.25, a1: [20, -130] },
        { t: 0.5, a1: { to: [140, F], bend: -1 } },
        { t: 0.75, a2: [20, -130] },
      ],
    },
  },
  {
    id: 'prancha-alta',
    name: 'Prancha alta',
    match: /prancha (alta|com bracos? estendidos?|de maos)|high plank/,
    cue: 'Mãos abaixo dos ombros, braços estendidos e corpo em linha reta.',
    anim: {
      feet: true, depth: true, dur: 3200,
      guide: { a: 'head', b: 'ankle1', off: -9 },
      keys: [
        { t: 0, ...HIGH, ...HANDS, ...TOES },
        { t: 0.5, hip: [111.4, 84.7], torso: 108.2 },
      ],
    },
  },
  {
    id: 'super-homem',
    name: 'Super-homem',
    match: /super ?(homem|man)|superman/,
    cue: 'Deitado de bruços, eleve braços, peito e pernas juntos e segure um instante.',
    anim: {
      feet: true, depth: true, dur: 3000,
      keys: [
        { t: 0, hip: [96, 100], torso: 90, head: 92, a1: [90, 90], a2: [90, 90], l1: [-90, -90], l2: [-90, -90], f1: -90, f2: -90 },
        { t: 0.42, torso: 98, head: 102, a1: [101, 101], a2: [101, 101], l1: [-99, -99], l2: [-99, -99], f1: -99, f2: -99 },
        { t: 0.66, torso: 98, head: 102, a1: [101, 101], a2: [101, 101], l1: [-99, -99], l2: [-99, -99], f1: -99, f2: -99 },
      ],
    },
  },
  {
    id: 'pular-corda',
    name: 'Pular corda',
    match: /pul(ar|o) (de |a )?corda|jump ?rope|corda de pular/,
    not: /naval/,
    cue: 'Saltos baixos na ponta dos pés, girando a corda com os punhos.',
    anim: {
      view: 'front', plant: true, dur: 720, ease: 'linear', hop: [4, 1, 0], rope: true,
      keys: [{ t: 0, ...STAND, a1: [12, 60], a2: [-12, -60], l1: [2, 0], l2: [-2, 0] }],
    },
  },
  {
    id: 'panturrilha',
    name: 'Elevação de panturrilha',
    match: /panturrilha|calf raises?|gemeos/,
    not: /alongamento/,
    cue: 'Suba na ponta dos pés devagar, segure um instante no alto e desça com controle.',
    anim: {
      plant: true, feet: true, depth: true, dur: 2000, body: { foot: 8 },
      props: [{ type: 'hline', x1: 88, x2: 112, y: 13.5 }],
      keys: [
        { t: 0, ...STAND, a1: { rel: 'hip', to: [2, -2], bend: -1 }, a2: { rel: 'hip', to: [-1, -2], bend: -1 }, l1: [0, 0], l2: [0, 0], f1: 90, f2: 90 },
        { t: 0.42, f1: 18, f2: 18 },
        { t: 0.6, f1: 18, f2: 18 },
      ],
    },
  },
  {
    id: 'stiff',
    name: 'Stiff',
    match: /^stiff|terra romeno|levantamento terra romeno|romanian deadlift|rdl/,
    cue: 'Joelhos levemente flexionados: leve o quadril para trás com as costas retas.',
    anim: {
      feet: true, depth: true, dur: 2800, weights: true,
      keys: [
        { t: 0, hip: [97, 62], torso: 178, a1: [0, 0], a2: [0, 0], l1: { to: [100, F] }, l2: { to: [97, F] } },
        { t: 0.45, hip: [84, 67], torso: 100 },
        { t: 0.55, hip: [84, 67], torso: 100 },
      ],
    },
  },
  {
    id: 'cadeirinha',
    name: 'Agachamento na parede',
    match: /cadeirinha|agachamento (isometrico )?(na|contra a) parede|wall sit|cadeira (na parede|isometrica)/,
    cue: 'Costas apoiadas na parede, coxas paralelas ao chão e joelhos sobre os tornozelos.',
    anim: {
      depth: true, feet: true, dur: 3400,
      props: [{ type: 'wall', x: 66 }],
      keys: [
        { t: 0, hip: [73, 82], torso: 180, a1: [12, 88], a2: [12, 88], l1: [90, 0], l2: [90, 0] },
        { t: 0.5, hip: [73, 82.6], a1: [14, 88], a2: [14, 88] },
      ],
    },
  },
  {
    id: 'patinador',
    name: 'Patinador',
    match: /patinador|skaters?|salto lateral alternado/,
    cue: 'Salte de lado, aterrisse em uma perna com o joelho flexionado e cruze a outra atrás.',
    anim: {
      view: 'front', dur: 1700,
      keys: [
        { t: 0, hip: [86, 70], torso: 186, a1: [-40, -55], a2: [-55, -30], l1: [-15, -65], l2: { to: [84, F], bend: -1 } },
        { t: 0.25, hip: [100, 60], torso: 180, a1: [25, 15], a2: [-25, -15], l1: [10, 4], l2: [-10, -4] },
        { t: 0.5, hip: [114, 70], torso: 174, a1: [55, 30], a2: [40, 55], l1: { to: [116, F], bend: 1 }, l2: [15, 65] },
        { t: 0.75, hip: [100, 60], torso: 180, a1: [25, 15], a2: [-25, -15], l1: [10, 4], l2: [-10, -4] },
      ],
    },
  },
  {
    id: 'rosca',
    name: 'Rosca bíceps',
    match: /rosca|biceps|curl/,
    not: /punho|inversa|martelo|scott|concentrada|femural|femoral|leg|perna|nordic/,
    cue: 'Cotovelos colados ao corpo: suba o peso sem balançar o tronco.',
    anim: {
      plant: true, feet: true, depth: true, dur: 2300, weights: true,
      keys: [
        { t: 0, ...STAND, a1: [6, 8], a2: [6, 8], l1: [0, 0], l2: [1, 1] },
        { t: 0.45, a1: [6, 165], a2: [6, 165] },
        { t: 0.55, a1: [6, 165], a2: [6, 165] },
      ],
    },
  },
  {
    id: 'desenvolvimento',
    name: 'Desenvolvimento de ombros',
    match: /desenvolvimento|shoulder press|military press|press militar/,
    cue: 'Abdômen firme: empurre os pesos para cima sem arquear a lombar.',
    anim: {
      view: 'front', plant: true, dur: 2300, weights: true,
      keys: [
        { t: 0, ...STAND, a1: [90, 180], a2: [-90, -180], l1: [4, 2], l2: [-4, -2] },
        { t: 0.45, a1: [166, 175], a2: [-166, -175] },
        { t: 0.55, a1: [166, 175], a2: [-166, -175] },
      ],
    },
  },
  {
    id: 'elevacao-lateral',
    name: 'Elevação lateral',
    match: /elevac\w+ lateral|lateral raises?/,
    not: /perna|deitad|quadril/,
    cue: 'Cotovelos levemente flexionados: suba os braços até a altura dos ombros.',
    anim: {
      view: 'front', plant: true, dur: 2400, weights: true,
      keys: [
        { t: 0, ...STAND, a1: [10, 8], a2: [-10, -8], l1: [4, 2], l2: [-4, -2] },
        { t: 0.45, a1: [86, 92], a2: [-86, -92] },
        { t: 0.55, a1: [86, 92], a2: [-86, -92] },
      ],
    },
  },
  {
    id: 'remada',
    name: 'Remada curvada',
    match: /^remada( (curvada|com halteres?|unilateral|serrote|baixa com elastico))?$|bent[ -]over rows?/,
    cue: 'Tronco inclinado e costas retas: puxe os cotovelos para trás, rente ao corpo.',
    anim: {
      feet: true, depth: true, dur: 2300, weights: true,
      keys: [
        { t: 0, hip: [86, 66], torso: 115, a1: [0, 0], a2: [0, 0], l1: { to: [100, F] }, l2: { to: [97, F] } },
        { t: 0.45, a1: [-75, 5], a2: [-75, 5] },
        { t: 0.55, a1: [-75, 5], a2: [-75, 5] },
      ],
    },
  },
  {
    id: 'triceps-banco',
    name: 'Tríceps no banco',
    match: /triceps (no |em )?(banco|cadeira|chao)|mergulho (no |em )?(banco|cadeira)|bench dips?/,
    cue: 'Mãos na borda do banco e quadril perto dele: dobre os cotovelos para trás.',
    anim: {
      feet: true, depth: true, dur: 2300,
      props: [{ type: 'bench', x: 40, y: 76, w: 46 }],
      keys: [
        { t: 0, hip: [89, 81], torso: 180, a1: { to: [84, 76], bend: -1 }, a2: { to: [81, 76], bend: -1 }, l1: { to: [120, F] }, l2: { to: [117, F] } },
        { t: 0.45, hip: [89, 95] },
        { t: 0.55, hip: [89, 95] },
      ],
    },
  },
  {
    id: 'barra-fixa',
    name: 'Barra fixa',
    match: /barra fixa|pull ?ups?|chin ?ups?|^barra$/,
    cue: 'Comece com os braços estendidos e suba até o queixo passar da barra.',
    anim: {
      view: 'front', ground: false, dur: 2600,
      props: [{ type: 'bar', x1: 62, x2: 138, y: 14 }],
      keys: [
        { t: 0, hip: [100, 69.3], torso: 180, a1: { to: [114, 14], bend: -1 }, a2: { to: [86, 14], bend: 1 }, l1: [2, -4], l2: [-2, 4] },
        { t: 0.45, hip: [100, 50] },
        { t: 0.55, hip: [100, 50] },
      ],
    },
  },
  {
    id: 'elevacao-pernas',
    name: 'Elevação de pernas',
    match: /elevac\w+ (das |de )?pernas?( (deitad\w+|estendidas?|no (chao|solo)))?$|leg raises?/,
    not: /lateral|barra|suspens|paralela/,
    cue: 'Lombar colada no chão: suba as pernas estendidas e desça devagar.',
    anim: {
      depth: true, dur: 2600,
      keys: [
        { t: 0, hip: [110, 100], torso: -90, a1: [90, 90], a2: [90, 90], l1: [95, 95], l2: [95, 95] },
        { t: 0.45, l1: [178, 178], l2: [178, 178] },
        { t: 0.55, l1: [178, 178], l2: [178, 178] },
      ],
    },
  },
  {
    id: 'rotacao-russa',
    name: 'Rotação russa',
    match: /russian twists?|(rotac\w+|torc\w+|giro) russ[ao]|twist russo/,
    cue: 'Tronco inclinado para trás e coluna longa: gire levando as mãos de um lado ao outro.',
    anim: {
      view: 'front', dur: 2200, body: { torso: 24, thigh: 11, shin: 12 },
      keys: [
        { t: 0, hip: [100, 96], torso: 192, a1: { rel: 'hip', to: [-22, -4], bend: -1 }, a2: { rel: 'hip', to: [-22, -4], bend: 1 }, l1: [150, -20], l2: [-150, 20] },
        { t: 0.5, torso: 168, a1: { rel: 'hip', to: [22, -4], bend: -1 }, a2: { rel: 'hip', to: [22, -4], bend: 1 } },
      ],
    },
  },
  {
    id: 'abducao-deitado',
    name: 'Abdução de quadril deitado',
    match: /abduc\w+ (de quadril |de perna |da perna )?(deitad|lateral|no solo)|elevac\w+ lateral (de|da) perna|side lying leg raises?/,
    cue: 'Deitado de lado, corpo alinhado: suba a perna de cima sem girar o quadril.',
    anim: {
      view: 'front', dur: 2400, body: { shoulder: 3, hipW: 2 },
      keys: [
        { t: 0, hip: [110, 99], torso: -90, head: -90, a1: [100, 70], a2: [-90, -90], l1: [90, 90], l2: [90, 90] },
        { t: 0.45, l1: [120, 120] },
        { t: 0.55, l1: [120, 120] },
      ],
    },
  },
  {
    id: 'coice',
    name: 'Coice de glúteo',
    match: /coice|donkey kicks?|glute kickbacks?|extensao de quadril (em|no) quatro apoios/,
    cue: 'Em quatro apoios, joelho dobrado: empurre o pé em direção ao teto sem arquear a lombar.',
    anim: {
      depth: true, dur: 2000,
      keys: [
        { t: 0, ...QUAD },
        { t: 0.45, l1: [-95, -185] },
        { t: 0.55, l1: [-95, -185] },
      ],
    },
  },
  {
    id: 'flexao-joelhos',
    name: 'Flexão com joelhos apoiados',
    match: /flex(ao|oes).*joelhos?|flex(ao|oes) (feminina|ajoelhad\w+)|knee push ?ups?/,
    cue: 'Joelhos no chão e corpo reto dos joelhos à cabeça: desça o peito com controle.',
    anim: {
      depth: true, dur: 2200,
      keys: [
        { t: 0, hip: [112.4, 90.6], torso: 121.3, a1: { to: [138, F], bend: -1 }, a2: { to: [135, F], bend: -1 }, l1: [-58.7, -120], l2: [-58.7, -120] },
        { t: 0.45, hip: [115, 97.8], torso: 99.2, l1: [-80.8, -120], l2: [-80.8, -120] },
        { t: 0.55, hip: [115, 97.8], torso: 99.2, l1: [-80.8, -120], l2: [-80.8, -120] },
      ],
    },
  },
  {
    id: 'alongamento-quadriceps',
    name: 'Alongamento de quadríceps',
    match: /alongamento (de |do |da |para )?(quadriceps|coxas?( anterior)?|frente da coxa)/,
    cue: 'Em pé, segure o tornozelo e aproxime o calcanhar do glúteo, joelhos alinhados.',
    anim: {
      plant: true, feet: true, depth: true, dur: 3400, body: { upperArm: 15, foreArm: 15 },
      keys: [
        { t: 0, ...STAND, a1: { rel: 'ankle1', to: [0, 0], bend: -1 }, a2: [95, 95], l1: [-6, -160], l2: [0, 0], f1: -115, f2: 90 },
        { t: 0.5, torso: 178, a2: [100, 100] },
      ],
    },
  },
  {
    id: 'alongamento-ombro',
    name: 'Alongamento de ombros',
    match: /alongamento (de |dos |do |das |para )?(ombros?|bracos?|deltoides?)/,
    cue: 'Cruze o braço estendido na frente do peito e puxe de leve pelo cotovelo.',
    anim: {
      view: 'front', plant: true, dur: 3400,
      keys: [
        { t: 0, ...STAND, a1: [-80, -92], a2: { rel: 'elbow1', to: [1, 3], bend: -1 }, l1: [3, 1], l2: [-3, -1] },
        { t: 0.5, a1: [-86, -96] },
      ],
    },
  },
  {
    id: 'afundo-lateral',
    name: 'Afundo lateral',
    match: /afundo lateral|agachamento lateral|passada lateral|side lunges?|lateral lunges?/,
    cue: 'Dê um passo largo para o lado e sente o quadril sobre a perna que dobra; a outra fica estendida.',
    anim: {
      view: 'front', feet: true, dur: 3600,
      keys: [
        { t: 0, hip: [100, 68], torso: 180, a1: { rel: 'neck', to: [2, 12], bend: 1 }, a2: { rel: 'neck', to: [-2, 12], bend: -1 }, l1: { to: [124, F], bend: 1 }, l2: { to: [76, F], bend: -1 }, f1: 70, f2: -70 },
        { t: 0.25, hip: [113, 83] },
        { t: 0.5, hip: [100, 68] },
        { t: 0.75, hip: [87, 83] },
      ],
    },
  },
];

const BY_ID = new Map(MOVES.map((m) => [m.id, m]));

export function normalizeName(name) {
  return fold(name)
    .replace(/[^a-z0-9' -]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Demonstração para o nome do exercício, ou null se o exercício não for reconhecido com segurança. */
export function findMove(name) {
  const n = normalizeName(name);
  if (!n) return null;
  for (const m of MOVES) {
    if (m.match.test(n) && !(m.not && m.not.test(n))) return m;
  }
  return null;
}

export function moveById(id) {
  return BY_ID.get(id) || null;
}
