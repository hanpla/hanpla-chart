type AudioContextConstructor = new () => AudioContext;

type WindowWithWebkitAudio = typeof window & {
  webkitAudioContext?: AudioContextConstructor;
};

let sharedAudioContext: AudioContext | null = null;

const getAudioContextConstructor = (): AudioContextConstructor | null => {
  if (typeof window === "undefined") {
    return null;
  }

  if (typeof window.AudioContext === "function") {
    return window.AudioContext;
  }

  const webkitCandidate = (window as WindowWithWebkitAudio).webkitAudioContext;
  if (typeof webkitCandidate === "function") {
    return webkitCandidate;
  }

  return null;
};

const getOrCreateAudioContext = (): AudioContext | null => {
  if (sharedAudioContext && sharedAudioContext.state !== "closed") {
    return sharedAudioContext;
  }

  const AudioCtx = getAudioContextConstructor();
  if (!AudioCtx) {
    return null;
  }

  try {
    sharedAudioContext = new AudioCtx();
    return sharedAudioContext;
  } catch (error: unknown) {
    // Gracefully skip sound when audio hardware or browser policy blocks initialization.
    console.warn("[alert-sound] Failed to initialize AudioContext:", error);
    return null;
  }
};

const scheduleTone = (
  ctx: AudioContext,
  frequencyHz: number,
  startOffsetSec: number,
  durationSec: number,
  peakGain: number,
): void => {
  const startTime = ctx.currentTime + startOffsetSec;
  const endTime = startTime + durationSec;

  const oscillator = ctx.createOscillator();
  const gainNode = ctx.createGain();

  oscillator.type = "sine";
  oscillator.frequency.setValueAtTime(frequencyHz, startTime);

  gainNode.gain.setValueAtTime(0.0001, startTime);
  gainNode.gain.linearRampToValueAtTime(peakGain, startTime + 0.015);
  gainNode.gain.exponentialRampToValueAtTime(0.0001, endTime);

  oscillator.connect(gainNode);
  gainNode.connect(ctx.destination);

  oscillator.start(startTime);
  oscillator.stop(endTime + 0.01);
};

/**
 * Plays a subtle two-tone terminal chime (A5 → D6, ~280ms total).
 * Safely no-ops when Web Audio API is unavailable or blocked by autoplay policy.
 */
export const playAlertBeep = (): boolean => {
  const ctx = getOrCreateAudioContext();
  if (!ctx) {
    return false;
  }

  try {
    if (ctx.state === "suspended") {
      void ctx
        .resume()
        .then(() => {
          if (ctx.state === "running") {
            scheduleTone(ctx, 880, 0, 0.14, 0.08);
            scheduleTone(ctx, 1174.66, 0.1, 0.18, 0.08);
          }
        })
        .catch((error: unknown) => {
          // Autoplay restriction may keep AudioContext suspended until user gesture.
          console.warn("[alert-sound] Failed to resume AudioContext:", error);
        });
      return true;
    }

    scheduleTone(ctx, 880, 0, 0.14, 0.08);
    scheduleTone(ctx, 1174.66, 0.1, 0.18, 0.08);
    return true;
  } catch (error: unknown) {
    // Browser policy or audio device errors must never break alert notification flow.
    console.warn("[alert-sound] Failed to play alert chime:", error);
    return false;
  }
};
