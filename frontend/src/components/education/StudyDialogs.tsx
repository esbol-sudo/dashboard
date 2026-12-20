import { useState, type FormEvent } from "react";

import type { StudyGoal, StudySession } from "@/api/client";
import { useDeleteGoal, useDeleteSession, useSaveGoal, useSaveSession } from "@/api/education";
import { ColorPicker } from "@/components/common";
import { FormFooter, Pill } from "@/components/formbits";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { nextColor } from "@/lib/colors";
import { todayISO } from "@/lib/dates";
import { tr } from "@/lib/i18n";

import { fmtMinutes } from "./study";

const DIALOG = "max-h-[90svh] overflow-y-auto sm:max-w-lg";
const num = (s: string) => (s.trim() === "" ? null : Number(s.trim().replace(",", ".")));

export function GoalDialog({
  goal,
  count,
  onClose,
}: {
  goal?: StudyGoal;
  count: number;
  onClose: () => void;
}) {
  const save = useSaveGoal();
  const del = useDeleteGoal();
  const [title, setTitle] = useState(goal?.title ?? "");
  const [exam, setExam] = useState(goal?.exam_on ?? "");
  const [hours, setHours] = useState(goal?.target_hours ? String(goal.target_hours) : "");
  const [color, setColor] = useState<string>(goal?.color ?? nextColor(count));
  const [notes, setNotes] = useState(goal?.notes ?? "");
  const [passed, setPassed] = useState(!!goal?.passed_on);
  const target = num(hours);
  const valid = title.trim() && (target === null || (target > 0 && target <= 10_000));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    save.mutate(
      {
        id: goal?.id,
        data: {
          title,
          exam_on: exam || null,
          target_hours: target,
          color,
          notes: notes || null,
          passed_on: passed ? (goal?.passed_on ?? todayISO()) : null,
        },
      },
      { onSuccess: onClose },
    );
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className={DIALOG}>
        <form onSubmit={submit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>{goal ? tr("Edit goal") : tr("New goal")}</DialogTitle>
            <DialogDescription>
              {tr("With a date and hours you will see how much to study each day.")}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            <Label htmlFor="g-title">{tr("Exam")}</Label>
            <Input
              id="g-title"
              required
              autoFocus={!goal}
              maxLength={200}
              placeholder="CKA"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-2 items-end gap-3">
            <div className="grid gap-2">
              <Label htmlFor="g-exam">{tr("Exam date")}</Label>
              <Input
                id="g-exam"
                type="date"
                value={exam}
                onChange={(e) => setExam(e.target.value)}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="g-hours">{tr("Hours to prepare")}</Label>
              <Input
                id="g-hours"
                inputMode="decimal"
                placeholder="60"
                value={hours}
                onChange={(e) => setHours(e.target.value)}
              />
            </div>
          </div>
          <div className="grid gap-2">
            <Label>{tr("Color")}</Label>
            <ColorPicker value={color} onChange={setColor} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="g-notes">{tr("Notes")}</Label>
            <Textarea
              id="g-notes"
              placeholder={tr("Courses, links, topics to repeat…")}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
          {goal && (
            <label className="flex items-center gap-2 text-sm">
              <Switch checked={passed} onCheckedChange={setPassed} />
              {tr("Exam passed")}
            </label>
          )}
          <FormFooter
            submit={goal ? tr("Save") : tr("Add")}
            disabled={save.isPending || !valid}
            onDelete={
              goal &&
              (() => {
                if (confirm(tr("Delete {0} and all the time logged for it?", goal.title)))
                  del.mutate(goal.id, { onSuccess: onClose });
              })
            }
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}

const QUICK = [30, 60, 90, 120];

export function SessionDialog({
  goals,
  goalId,
  session,
  timed,
  onClose,
}: {
  goals: StudyGoal[];
  goalId?: number;
  session?: StudySession;
  /** Minutes measured by the running timer; saving stops it. */
  timed?: number;
  onClose: () => void;
}) {
  const save = useSaveSession();
  const del = useDeleteSession();
  const initial = session?.minutes ?? timed;
  const [goal, setGoal] = useState(session?.goal_id ?? goalId ?? goals[0].id);
  const [day, setDay] = useState(session?.day ?? todayISO());
  const [h, setH] = useState(initial ? String(Math.floor(initial / 60)) : "");
  const [m, setM] = useState(initial ? String(initial % 60) : "");
  const [note, setNote] = useState(session?.note ?? "");
  const minutes = Math.round((num(h) ?? 0) * 60 + (num(m) ?? 0));
  const valid = minutes >= 1 && minutes <= 24 * 60;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    save.mutate(
      {
        id: session?.id,
        data: { goal_id: goal, day, minutes, note: note || null },
        stopTimer: timed !== undefined,
      },
      { onSuccess: onClose },
    );
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className={DIALOG}>
        <form onSubmit={submit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>{session ? tr("Edit study time") : tr("Log study time")}</DialogTitle>
            <DialogDescription>
              {timed !== undefined
                ? tr("Correct the time if you took a break.")
                : tr("How long you studied and for which exam.")}
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-wrap gap-1.5">
            {goals.map((g) => (
              <Pill key={g.id} active={goal === g.id} onClick={() => setGoal(g.id)}>
                {g.title}
              </Pill>
            ))}
          </div>
          <div className="grid grid-cols-[1fr_1fr_1.6fr] gap-3">
            <div className="grid gap-2">
              <Label htmlFor="s-h">{tr("Hours")}</Label>
              <Input
                id="s-h"
                autoFocus
                inputMode="decimal"
                placeholder="1"
                value={h}
                onChange={(e) => setH(e.target.value)}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="s-m">{tr("Minutes")}</Label>
              <Input
                id="s-m"
                inputMode="numeric"
                placeholder="30"
                value={m}
                onChange={(e) => setM(e.target.value)}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="s-day">{tr("Date")}</Label>
              <Input
                id="s-day"
                type="date"
                required
                value={day}
                onChange={(e) => setDay(e.target.value)}
              />
            </div>
          </div>
          {timed === undefined && (
            <div className="flex flex-wrap gap-1.5">
              {QUICK.map((q) => (
                <Pill
                  key={q}
                  active={minutes === q}
                  onClick={() => {
                    setH(String(Math.floor(q / 60)));
                    setM(String(q % 60));
                  }}
                >
                  {fmtMinutes(q)}
                </Pill>
              ))}
            </div>
          )}
          <div className="grid gap-2">
            <Label htmlFor="s-note">{tr("Note")}</Label>
            <Input
              id="s-note"
              maxLength={2000}
              placeholder={tr("What you studied")}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>
          <FormFooter
            submit={session ? tr("Save") : tr("Log")}
            disabled={save.isPending || !valid}
            onDelete={
              session &&
              (() => {
                if (confirm(tr("Delete this entry?")))
                  del.mutate(session.id, { onSuccess: onClose });
              })
            }
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
