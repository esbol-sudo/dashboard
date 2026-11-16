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
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

import { fmt, PRESETS, useTimer, type Preset } from "./timer";

/** Header indicator while a block is running or paused mid-way. */
export function TimerPill() {
  const { st, left, total, running } = useTimer();
  if (!running && left >= total) return null;
  return (
    <Button asChild variant="ghost" size="sm" className="tabular-nums">
      <Link to="/productivity">
        <TimerIcon /> {st.phase === "focus" ? "Focus" : "Break"} {fmt(left)}
        {!running && " (paused)"}
      </Link>
    </Button>
  );
}

export function Pomodoro() {
  const { st, left, total, running, today, update, start, pause, reset, finish, choose } =
    useTimer();
  const focusToday = today.reduce((s, x) => s + x.minutes, 0);

  // progress ring
  const R = 88;
  const C = 2 * Math.PI * R;
  const frac = Math.min(1, Math.max(0, 1 - left / total));

  return (
    <Card>
      <CardContent className="grid gap-6 md:grid-cols-[auto_1fr] md:items-center">
        <div className="relative mx-auto size-52">
          <svg viewBox="0 0 200 200" className="size-full -rotate-90">
            <circle
              cx="100"
              cy="100"
              r={R}
              fill="none"
              stroke="var(--viz-empty)"
              strokeWidth="10"
            />
            <circle
              cx="100"
              cy="100"
              r={R}
              fill="none"
              stroke={st.phase === "focus" ? "var(--series-violet)" : "var(--series-green)"}
              strokeWidth="10"
              strokeLinecap="round"
              strokeDasharray={C}
              strokeDashoffset={C * (1 - frac)}
              className="transition-[stroke-dashoffset] duration-300"
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-xs tracking-wide text-muted-foreground uppercase">
              {st.phase === "focus" ? "Focus" : "Break"}
            </span>
            <span className="text-4xl font-semibold tabular-nums" aria-live="off">
              {fmt(left)}
            </span>
          </div>
        </div>

        <div className="grid gap-4">
          <div className="grid gap-2">
            <Label>Block length</Label>
            <ToggleGroup
              type="single"
              variant="outline"
              value={String(st.preset)}
              onValueChange={(v) => v && choose(Number(v) as Preset)}
              className="justify-start"
            >
              {(Object.keys(PRESETS) as unknown as Preset[]).map((p) => (
                <ToggleGroupItem key={p} value={String(p)} className="px-4">
                  {p} min
                  <span className="text-xs text-muted-foreground">/ {PRESETS[p]}</span>
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>

          <div className="grid gap-2">
            <Label htmlFor="pomo-label">What's the outcome of this block?</Label>
            <Input
              id="pomo-label"
              maxLength={120}
              placeholder="e.g. apply to 3 jobs, finish the Kubernetes prep section"
              value={st.label}
              onChange={(e) => update({ label: e.target.value })}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {running ? (
              <Button onClick={pause}>
                <Pause /> Pause
              </Button>
            ) : (
              <Button onClick={start}>
                <Play />{" "}
                {left < total ? "Resume" : st.phase === "focus" ? "Start focus" : "Start break"}
              </Button>
            )}
            <Button variant="outline" onClick={finish} title="Finish this phase now">
              <SkipForward /> {st.phase === "focus" ? "Done" : "Skip break"}
            </Button>
            <Button variant="ghost" onClick={reset}>
              <RotateCcw /> Reset
            </Button>
          </div>

          <div className="flex flex-wrap gap-4 text-sm">
            <label className="flex items-center gap-2">
              <Switch checked={st.autoBreak} onCheckedChange={(v) => update({ autoBreak: v })} />
              Start breaks automatically
            </label>
            <label className="flex items-center gap-2">
              <Switch checked={st.sound} onCheckedChange={(v) => update({ sound: v })} />
              {st.sound ? <Bell className="size-4" /> : <BellOff className="size-4" />} Sound
            </label>
          </div>

          <div className="border-t pt-3 text-sm">
            <p>
              Today: <b className="tabular-nums">{today.length}</b> blocks,{" "}
              <b className="tabular-nums">
                {Math.floor(focusToday / 60)}h {focusToday % 60}m
              </b>{" "}
              focused
            </p>
            {today.length > 0 && (
              <ul className="mt-2 grid gap-1 text-muted-foreground">
                {today.map((s) => (
                  <li key={s.at} className="flex gap-2">
                    <span className="tabular-nums">
                      {new Date(s.at).toLocaleTimeString("en-US", {
                        hour: "numeric",
                        minute: "2-digit",
                      })}
                    </span>
                    <span>
                      {s.minutes} min{s.label ? ` · ${s.label}` : ""}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
