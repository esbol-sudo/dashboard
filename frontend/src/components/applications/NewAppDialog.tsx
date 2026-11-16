import { useState, type FormEvent } from "react";

import { useCreateApplication } from "@/api/applications";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/** For applications made outside Job Radar (LinkedIn, referrals, ...). */
export function NewAppDialog({ onClose }: { onClose: () => void }) {
  const create = useCreateApplication();
  const [f, setF] = useState({ company: "", title: "", url: "", location: "" });
  const [applied, setApplied] = useState(true);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    create.mutate(
      {
        company: f.company.trim(),
        title: f.title.trim(),
        url: f.url.trim() || null,
        location: f.location.trim() || null,
        status: applied ? "applied" : "saved",
      },
      { onSuccess: onClose },
    );
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <form onSubmit={submit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>Add an application manually</DialogTitle>
            <DialogDescription>
              For jobs found outside Jobs of the day: LinkedIn, referrals, etc.
            </DialogDescription>
          </DialogHeader>
          {(
            [
              ["company", "Company", true],
              ["title", "Role", true],
              ["url", "Job posting URL", false],
              ["location", "Location", false],
            ] as const
          ).map(([k, label, required]) => (
            <div key={k} className="grid gap-1.5">
              <Label htmlFor={`n-${k}`}>{label}</Label>
              <Input
                id={`n-${k}`}
                required={required}
                value={f[k]}
                onChange={(e) => setF((s) => ({ ...s, [k]: e.target.value }))}
              />
            </div>
          ))}
          <label className="flex items-center gap-2 text-sm">
            <Checkbox checked={applied} onCheckedChange={(c) => setApplied(c === true)} />
            Already applied (today)
          </label>
          <DialogFooter>
            <Button type="submit" disabled={create.isPending}>
              Add
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
