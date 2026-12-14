/**
 * Hydro sound system — real synthesized audio for messages and calls.
 * WAVs live in /public/sounds (ring, ringback, msg, callend).
 * Players are module singletons so loops can be stopped from anywhere.
 */

let ringEl: HTMLAudioElement | null = null;
let ringbackEl: HTMLAudioElement | null = null;
let vibrateTimer: ReturnType<typeof setInterval> | null = null;

function make(src: string, loop: boolean, volume = 1): HTMLAudioElement {
  const a = new Audio(src);
  a.loop = loop;
  a.volume = volume;
  a.preload = 'auto';
  return a;
}

function safePlay(a: HTMLAudioElement) {
  try {
    a.currentTime = 0;
    const p = a.play();
    if (p && typeof p.catch === 'function') p.catch(() => { /* autoplay blocked until first gesture */ });
  } catch { /* audio optional */ }
}

/** Incoming call: looping ringtone + repeating vibration pattern. */
export function startRing(sound: boolean, vibrate: boolean) {
  stopRing();
  if (sound) {
    if (!ringEl) ringEl = make('/sounds/ring.wav', true);
    safePlay(ringEl);
  }
  if (vibrate && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    const buzz = () => { try { navigator.vibrate([450, 200, 450, 3100]); } catch { /* ignore */ } };
    buzz();
    if (vibrateTimer) clearInterval(vibrateTimer);
    vibrateTimer = setInterval(buzz, 4000);
  }
}

/** Stop ringtone + vibration (answer, decline, cancel, unmount). */
export function stopRing() {
  if (ringEl) { try { ringEl.pause(); ringEl.currentTime = 0; } catch { /* ignore */ } }
  if (vibrateTimer) { clearInterval(vibrateTimer); vibrateTimer = null; }
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try { navigator.vibrate(0); } catch { /* ignore */ }
  }
}

/** Outgoing call: network-style ringback tone until the callee answers. */
export function startRingback() {
  stopRingback();
  if (!ringbackEl) ringbackEl = make('/sounds/ringback.wav', true);
  safePlay(ringbackEl);
}

export function stopRingback() {
  if (ringbackEl) { try { ringbackEl.pause(); ringbackEl.currentTime = 0; } catch { /* ignore */ } }
}

/** Short chime for a new message arriving in another chat / background. */
export function playMsg() {
  safePlay(make('/sounds/msg.wav', false, 0.9));
}

/** Brief descending tone when a call ends. */
export function playEnd() {
  safePlay(make('/sounds/callend.wav', false, 0.9));
}

/**
 * Unlock HTMLAudio playback on the first user gesture of this page load.
 * Background tabs can only play sound if the document was unlocked by a
 * gesture — without this, the notification chime is silently blocked the
 * first time the app is backgrounded after a fresh load.
 */
let unlockArmed = false;
export function armAudioUnlock() {
  if (unlockArmed || typeof document === 'undefined') return;
  unlockArmed = true;
  const unlock = () => {
    try {
      const a = new Audio('/sounds/msg.wav');
      a.volume = 0.001;
      const p = a.play();
      if (p && typeof p.then === 'function') {
        p.then(() => { try { a.pause(); a.currentTime = 0; } catch { /* ignore */ } })
          .catch(() => { /* still locked — next gesture retries via re-arm */ });
      }
    } catch { /* audio optional */ }
    document.removeEventListener('pointerdown', unlock);
    document.removeEventListener('keydown', unlock);
  };
  document.addEventListener('pointerdown', unlock);
  document.addEventListener('keydown', unlock);
}
