import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

import { todayISO } from "@/lib/dates";

import {
  chime,
  fmt,
  INITIAL,
  KEY,
  LOG_KEY,
  mins,
  notify,
  PRESETS,
  read,
  TimerContext,
  write,
  type Preset,
  type Session,
  type TimerState,
} from "./timer";

/** Runs the focus timer for the whole app, so it keeps going while you switch pages. */
export function TimerProvider({ children }: { children: ReactNode }) {
  const [st, setSt] = useState<TimerState>(() => read(KEY, INITIAL));
  const [log, setLog] = useState<Record<string, Session[]>>(() => read(LOG_KEY, {}));
  const [now, setNow] = useState(() => Date.now());
  const finishing = useRef(false);

  const update = useCallback((patch: Partial<TimerState>) => {
    setSt((prev) => {
      const next = { ...prev, ...patch };
      write(KEY, next);
      return next;
    });
  }, []);

  const total = mins(st.phase === "focus" ? st.preset : PRESETS[st.preset]);
  const left = st.endsAt ? st.endsAt - now : st.remaining;
  const running = st.endsAt !== null;

  const finish = useCallback(() => {
    if (st.phase === "focus") {
      const day = todayISO();
      const entry = { at: new Date().toISOString(), minutes: st.preset, label: st.label };
      setLog((prev) => {
        const next = { [day]: [...(prev[day] ?? []), entry] };
        write(LOG_KEY, next); // keep only today
        return next;
      });
      const brk = PRESETS[st.preset];
      if (st.sound) chime();
      notify(`Focus block done. Take a ${brk}-minute break.`);
      update({
        phase: "break",
        endsAt: st.autoBreak ? Date.now() + mins(brk) : null,
        remaining: mins(brk),
      });
    } else {
      if (st.sound) chime();
      notify("Break is over. Ready for the next block?");
      update({ phase: "focus", endsAt: null, remaining: mins(st.preset) });
    }
  }, [st, update]);

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [running]);

  useEffect(() => {
    if (running && left <= 0 && !finishing.current) {
      finishing.current = true;
      finish();
    } else if (left > 0) {
      finishing.current = false;
    }
  }, [running, left, finish]);

  useEffect(() => {
    const prev = document.title;
    if (running) document.title = `${fmt(left)} · ${st.phase === "focus" ? "Focus" : "Break"}`;
    return () => {
      document.title = prev;
    };
  }, [running, left, st.phase]);

  const start = () => {
    if ("Notification" in window && Notification.permission === "default") {
      void Notification.requestPermission();
    }
    setNow(Date.now());
    update({ endsAt: Date.now() + st.remaining });
  };
  const pause = () => update({ endsAt: null, remaining: Math.max(0, left) });
  const reset = () => update({ phase: "focus", endsAt: null, remaining: mins(st.preset) });
  const choose = (p: Preset) =>
    update({ preset: p, phase: "focus", endsAt: null, remaining: mins(p) });

  const today = log[todayISO()] ?? [];

  return (
    <TimerContext.Provider
      value={{ st, left, total, running, today, update, start, pause, reset, finish, choose }}
    >
      {children}
    </TimerContext.Provider>
  );
}
