import {
  Bell,
  BellOff,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  Timer as TimerIcon,
} from "lucide-react";
import { Link } from "@tanstack/react-router";

import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

import { fmt, PRESETS, useTimer, type Preset } from "./timer";
import { tr } from "@/lib/i18n";

/** Header indicator while a block is running or paused mid-way. */
export function TimerPill() {
  const { st, left, total, running } = useTimer();
  if (!running && left >= total) return null;
  return (
    <Button asChild variant="ghost" size="sm" className="tabular-nums">
      <Link to="/habits" hash="focus">
        <TimerIcon /> {st.phase === "focus" ? tr("Focus") : tr("Break")} {fmt(left)}
        {!running && ` ${tr("(paused)")}`}
      </Link>
    </Button>
  );
}

/** The same timer as a small side widget: ring, block length and controls. */
export function PomodoroWidget() {
  const { st, left, total, running, today, start, pause, reset, finish, choose, update } =
    useTimer();
  const focusToday = today.reduce((s, x) => s + x.minutes, 0);
  const R = 40;
  const C = 2 * Math.PI * R;
  const frac = Math.min(1, Math.max(0, 1 - left / total));
  const color = st.phase === "focus" ? "var(--series-violet)" : "var(--series-green)";

  return (
    <Card id="focus" className="scroll-mt-20 gap-4">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <TimerIcon className="size-4" /> {tr("Focus")}
        </CardTitle>
        <CardAction className="text-sm text-muted-foreground tabular-nums">
          {tr("{0} blocks · {1}h {2}m", today.length, Math.floor(focusToday / 60), focusToday % 60)}
        </CardAction>
      </CardHeader>
      <CardContent className="grid gap-3">
        <div className="flex items-center gap-4">
          <div className="relative size-24 shrink-0">
            <svg viewBox="0 0 100 100" className="size-full -rotate-90">
              <circle cx="50" cy="50" r={R} fill="none" stroke="var(--viz-empty)" strokeWidth="8" />
              <circle
                cx="50"
                cy="50"
                r={R}
                fill="none"
                stroke={color}
                strokeWidth="8"
                strokeLinecap="round"
                strokeDasharray={C}
                strokeDashoffset={C * (1 - frac)}
                className="transition-[stroke-dashoffset] duration-300"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-[10px] tracking-wide text-muted-foreground uppercase">
                {st.phase === "focus" ? tr("Focus") : tr("Break")}
              </span>
              <span className="text-lg font-semibold tabular-nums">{fmt(left)}</span>
            </div>
            {running && (
              <span
                aria-hidden
                className="absolute inset-0 animate-ping rounded-full opacity-10"
                style={{ background: color }}
              />
            )}
          </div>
          <div className="grid min-w-0 flex-1 gap-2">
            <ToggleGroup
              type="single"
              variant="outline"
              size="sm"
              value={String(st.preset)}
              onValueChange={(v) => v && choose(Number(v) as Preset)}
              aria-label={tr("Block length")}
            >
              {(Object.keys(PRESETS) as unknown as Preset[]).map((p) => (
                <ToggleGroupItem key={p} value={String(p)} className="px-1.5 text-xs">
                  {tr("{0}m", p)}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
            <div className="flex gap-1">
              {running ? (
                <Button size="sm" onClick={pause}>
                  <Pause /> {tr("Pause")}
                </Button>
              ) : (
                <Button size="sm" onClick={start}>
                  <Play /> {left < total ? tr("Resume") : tr("Start")}
                </Button>
              )}
              <Button
                size="icon"
                variant="outline"
                className="size-8"
                onClick={finish}
                aria-label={st.phase === "focus" ? tr("Finish block") : tr("Skip break")}
              >
                <SkipForward />
              </Button>
              <Button
                size="icon"
                variant="ghost"
                className="size-8"
                onClick={reset}
                aria-label={tr("Reset")}
              >
                <RotateCcw />
              </Button>
            </div>
          </div>
        </div>
        <Input
          aria-label={tr("Outcome of this block")}
          maxLength={120}
          placeholder={tr("Outcome of this block…")}
          value={st.label}
          onChange={(e) => update({ label: e.target.value })}
        />
        <div className="flex flex-wrap gap-4 text-sm">
          <label className="flex items-center gap-2">
            <Switch checked={st.autoBreak} onCheckedChange={(v) => update({ autoBreak: v })} />
            {tr("Auto breaks")}
          </label>
          <label className="flex items-center gap-2">
            <Switch checked={st.sound} onCheckedChange={(v) => update({ sound: v })} />
            {st.sound ? <Bell className="size-4" /> : <BellOff className="size-4" />} {tr("Sound")}
          </label>
        </div>
      </CardContent>
    </Card>
  );
}
