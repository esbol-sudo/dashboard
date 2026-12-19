import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

import { todayISO } from "@/lib/dates";
import { currentSubscription } from "@/lib/push";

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
  type Phase,
  type Preset,
  type Session,
  type TimerState,
} from "./timer";
import { tr } from "@/lib/i18n";

/** Server-side alarm (Web Push) so the end of a block is announced even with the app closed.
 * Plain fetch: failures are silent, the in-page timer still works. */
function alarm(endsAt: number | null, phase: Phase, preset: Preset) {
  const init: RequestInit = { credentials: "include" };
  if (endsAt === null) {
    void fetch("/api/push/timer", { ...init, method: "DELETE" }).catch(() => undefined);
    return;
  }
  const body =
    phase === "focus"
      ? { title: tr("Focus block done"), body: tr("Take a {0}-minute break.", PRESETS[preset]) }
      : { title: tr("Break is over"), body: tr("Ready for the next focus block?") };
  void fetch("/api/push/timer", {
    ...init,
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ at: new Date(endsAt).toISOString(), ...body }),
  }).catch(() => undefined);
}

/** Runs the focus timer for the whole app, so it keeps going while you switch pages. */
export function TimerProvider({ children }: { children: ReactNode }) {
  const [st, setSt] = useState<TimerState>(() => read(KEY, INITIAL));
  const [log, setLog] = useState<Record<string, Session[]>>(() => read(LOG_KEY, {}));
  const [now, setNow] = useState(() => Date.now());
  const finishing = useRef(false);
  // when this device gets pushes, the push is the notification; the page only chimes
  const pushOn = useRef(false);
  useEffect(() => {
    void currentSubscription().then((sub) => (pushOn.current = !!sub));
  }, []);
  const say = (text: string) => !pushOn.current && notify(text);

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
      say(tr("Focus block done. Take a {0}-minute break.", brk));
      const endsAt = st.autoBreak ? Date.now() + mins(brk) : null;
      alarm(endsAt, "break", st.preset);
      update({ phase: "break", endsAt, remaining: mins(brk) });
    } else {
      if (st.sound) chime();
      say(tr("Break is over. Ready for the next block?"));
      alarm(null, "focus", st.preset);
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
    if (running)
      document.title = `${fmt(left)} · ${st.phase === "focus" ? tr("Focus") : tr("Break")}`;
    return () => {
      document.title = prev;
    };
  }, [running, left, st.phase]);

  const start = () => {
    if ("Notification" in window && Notification.permission === "default") {
      void Notification.requestPermission();
    }
    setNow(Date.now());
    const endsAt = Date.now() + st.remaining;
    alarm(endsAt, st.phase, st.preset);
    update({ endsAt });
  };
  const pause = () => {
    alarm(null, st.phase, st.preset);
    update({ endsAt: null, remaining: Math.max(0, left) });
  };
  const reset = () => {
    alarm(null, st.phase, st.preset);
    update({ phase: "focus", endsAt: null, remaining: mins(st.preset) });
  };
  const choose = (p: Preset) => {
    alarm(null, st.phase, st.preset);
    update({ preset: p, phase: "focus", endsAt: null, remaining: mins(p) });
  };

  const today = log[todayISO()] ?? [];

  return (
    <TimerContext.Provider
      value={{ st, left, total, running, today, update, start, pause, reset, finish, choose }}
    >
      {children}
    </TimerContext.Provider>
  );
}
