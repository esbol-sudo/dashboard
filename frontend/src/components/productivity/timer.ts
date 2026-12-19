import { createContext, useContext } from "react";
import { tr } from "@/lib/i18n";

/** Focus length → paired break length, in minutes. */
export const PRESETS = { 30: 5, 60: 10, 90: 20 } as const;
export type Preset = keyof typeof PRESETS;
export type Phase = "focus" | "break";

export type TimerState = {
  preset: Preset;
  phase: Phase;
  endsAt: number | null; // running: wall-clock end, survives reloads and background tabs
  remaining: number; // paused: ms left
  label: string;
  autoBreak: boolean;
  sound: boolean;
};

export type Session = { at: string; minutes: number; label: string };

export const KEY = "lifeos.pomodoro";
export const LOG_KEY = "lifeos.pomodoro.log";
export const mins = (m: number) => m * 60_000;

export const read = <T>(key: string, fallback: T): T => {
  try {
    const v = localStorage.getItem(key);
    return v ? { ...fallback, ...JSON.parse(v) } : fallback;
  } catch {
    return fallback;
  }
};
export const write = (key: string, v: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(v));
  } catch {
    /* storage unavailable: state lives in memory */
  }
};

export const INITIAL: TimerState = {
  preset: 30,
  phase: "focus",
  endsAt: null,
  remaining: mins(30),
  label: "",
  autoBreak: true,
  sound: true,
};

export function chime() {
  try {
    const ctx = new AudioContext();
    [0, 0.25, 0.5].forEach((t, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = [660, 880, 990][i];
      g.gain.setValueAtTime(0.0001, ctx.currentTime + t);
      g.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + t + 0.4);
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + t);
      o.stop(ctx.currentTime + t + 0.45);
    });
  } catch {
    /* no audio */
  }
}

export function notify(text: string) {
  if ("Notification" in window && Notification.permission === "granted") {
    new Notification(tr("LifeOS focus timer"), { body: text });
  }
}

export const fmt = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
};

export type Timer = {
  st: TimerState;
  left: number;
  total: number;
  running: boolean;
  today: Session[];
  update: (patch: Partial<TimerState>) => void;
  start: () => void;
  pause: () => void;
  reset: () => void;
  finish: () => void;
  choose: (p: Preset) => void;
};

export const TimerContext = createContext<Timer | null>(null);

export function useTimer(): Timer {
  const t = useContext(TimerContext);
  if (!t) throw new Error("useTimer outside TimerProvider");
  return t;
}
