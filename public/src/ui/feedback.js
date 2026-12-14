// Sons discretos, vibração, notificações e tela ligada.
// Tudo respeita as permissões e limitações do navegador: nenhuma função lança erro se o recurso não existir.

let ctx = null;

/** Precisa ser chamado dentro de um gesto do usuário (toque) para o Android liberar o áudio. */
export function unlockAudio() {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!ctx) ctx = new AC();
    if (ctx.state === 'suspended') ctx.resume();
  } catch {
    ctx = null;
  }
}

function tone(freq, start, dur, volume = 0.16, type = 'sine') {
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  const t = ctx.currentTime + start;
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(volume, t + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

// Contagem dos 3 últimos segundos de um exercício: tom sobe a cada segundo (3, 2, 1) e o "1" é mais longo.
const COUNTDOWN = { 3: 740, 2: 880, 1: 1046 };

export const sounds = {
  /** bipe curto (troca de lado) */
  tick() {
    tone(660, 0, 0.09, 0.08);
  },
  /** contagem regressiva do exercício: n = 3, 2 ou 1 */
  countdown(n) {
    const f = COUNTDOWN[n];
    if (!f) return;
    tone(f, 0, n === 1 ? 0.2 : 0.12, 0.15, 'triangle');
    tone(f * 2, 0, 0.05, 0.05);
  },
  /** fim de exercício */
  done() {
    tone(784, 0, 0.14);
    tone(1046, 0.13, 0.22);
  },
  /** fim de descanso: hora de ir */
  go() {
    tone(880, 0, 0.12);
    tone(880, 0.16, 0.12);
    tone(1318, 0.32, 0.26);
  },
  finish() {
    tone(659, 0, 0.16);
    tone(784, 0.15, 0.16);
    tone(1046, 0.3, 0.36);
  },
};

export function vibrate(pattern) {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    /* sem suporte */
  }
}

// ---------------------------------------------------------------------------
// Notificações (opcionais). Só funcionam enquanto o navegador mantiver o app ativo.

export function notificationsSupported() {
  return 'Notification' in window && 'serviceWorker' in navigator;
}

export async function requestNotifications() {
  if (!notificationsSupported()) return 'unsupported';
  if (Notification.permission === 'granted') return 'granted';
  try {
    return await Notification.requestPermission();
  } catch {
    return 'denied';
  }
}

export async function notify(title, body) {
  if (!notificationsSupported() || Notification.permission !== 'granted') return;
  try {
    const reg = await navigator.serviceWorker.ready;
    await reg.showNotification(title, {
      body,
      tag: 'volta-step',
      renotify: true,
      icon: 'icons/icon-192.png',
      badge: 'icons/badge-96.png',
      vibrate: [180, 80, 180],
      silent: false,
    });
  } catch {
    /* ignora */
  }
}

export async function clearNotifications() {
  try {
    const reg = await navigator.serviceWorker?.ready;
    const list = (await reg?.getNotifications({ tag: 'volta-step' })) || [];
    list.forEach((n) => n.close());
  } catch {
    /* ignora */
  }
}

// ---------------------------------------------------------------------------
// Manter a tela ligada durante o treino

let wakeLock = null;
let wantWake = false;

export async function keepAwake(on) {
  wantWake = on;
  if (!('wakeLock' in navigator)) return false;
  try {
    if (on && !wakeLock && document.visibilityState === 'visible') {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => {
        wakeLock = null;
      });
    } else if (!on && wakeLock) {
      await wakeLock.release();
      wakeLock = null;
    }
    return true;
  } catch {
    wakeLock = null;
    return false;
  }
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && wantWake) keepAwake(true);
});
