import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";

import type { MasterResume } from "@/api/client";
import { useSaveMaster } from "@/api/resumes";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

import { ResumePreview } from "./ResumePreview";

type Exp = MasterResume["experience"][number];

const EMPTY: MasterResume = {
  basics: { name: "", headline: "" },
  summary: "",
  experience: [],
  education: [],
  skills: [],
  certifications: [],
  extra_facts: [],
};

/** Next free bullet id for an experience: "inxy.b9". Ids are what tailored bullets cite. */
function nextBulletId(exp: Exp) {
  const used = new Set(exp.bullets?.map((b) => b.id));
  let n = (exp.bullets?.length ?? 0) + 1;
  while (used.has(`${exp.id}.b${n}`)) n++;
  return `${exp.id}.b${n}`;
}

function slug(company: string, taken: Set<string>) {
  const base =
    company
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "")
      .slice(0, 12) || "job";
  let id = base;
  for (let i = 2; taken.has(id); i++) id = `${base}${i}`;
  return id;
}

function Field({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: string | null | undefined;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  const id = `f-${label}`;
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        value={value ?? ""}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}

type SkillRow = { uid: number; category: string; text: string };
type Skill = MasterResume["skills"] extends (infer T)[] | undefined ? T : never;

const toSkills = (rows: SkillRow[]): Skill[] =>
  rows
    .filter((r) => r.category.trim() || r.text.trim())
    .map((r) => ({
      category: r.category.trim() || "Skills",
      items: r.text
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean),
    }));

/** Rows keep the raw text so typing commas and spaces isn't eaten by re-formatting. */
function SkillsEditor({
  initial,
  onChange,
}: {
  initial: Skill[];
  onChange: (skills: Skill[]) => void;
}) {
  const [rows, setRows] = useState<SkillRow[]>(() =>
    (initial.length ? initial : [{ category: "", items: [] }]).map((g, i) => ({
      uid: i,
      category: g.category,
      text: g.items.join(", "),
    })),
  );
  const [nextUid, setNextUid] = useState(initial.length + 1);
  const commit = (next: SkillRow[]) => {
    setRows(next);
    onChange(toSkills(next));
  };
  const edit = (uid: number, patch: Partial<SkillRow>) =>
    commit(rows.map((r) => (r.uid === uid ? { ...r, ...patch } : r)));

  return (
    <div className="grid gap-2">
      {rows.map((r, i) => (
        <div key={r.uid} className="grid gap-2 sm:grid-cols-[200px_1fr_auto]">
          <Input
            aria-label={`Skill group ${i + 1}`}
            placeholder="Cloud"
            value={r.category}
            onChange={(e) => edit(r.uid, { category: e.target.value })}
          />
          <Input
            aria-label={`Skills in group ${i + 1}`}
            placeholder="AWS, EKS, Terraform"
            value={r.text}
            onChange={(e) => edit(r.uid, { text: e.target.value })}
          />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={`Remove group ${i + 1}`}
            onClick={() => commit(rows.filter((x) => x.uid !== r.uid))}
          >
            <Trash2 />
          </Button>
        </div>
      ))}
      <Button
        type="button"
        variant="outline"
        className="justify-self-start"
        onClick={() => {
          setNextUid(nextUid + 1);
          commit([...rows, { uid: nextUid, category: "", text: "" }]);
        }}
      >
        <Plus /> Add group
      </Button>
    </div>
  );
}

export function MasterEditor({ initial }: { initial: MasterResume | null }) {
  const save = useSaveMaster();
  const [m, setM] = useState<MasterResume>(initial ?? EMPTY);
  const [dirty, setDirty] = useState(false);

  const update = (fn: (draft: MasterResume) => void) => {
    setM((prev) => {
      const next = structuredClone(prev);
      fn(next);
      return next;
    });
    setDirty(true);
  };
  const basics = (k: keyof MasterResume["basics"], v: string) =>
    update((d) => {
      (d.basics as Record<string, string | null>)[k] = v || null;
    });

  return (
    <div className="grid items-start gap-6 xl:grid-cols-2">
      <form
        className="flex min-w-0 flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate(m, { onSuccess: () => setDirty(false) });
        }}
      >
        <div className="sticky top-0 z-10 -mx-1 flex items-center justify-between gap-3 bg-background/90 px-1 py-2 backdrop-blur">
          <p className="text-sm text-muted-foreground">
            The single source of facts: Claude only selects and rephrases what is here.
          </p>
          <Button type="submit" disabled={!dirty || save.isPending}>
            {dirty ? "Save" : "Saved"}
          </Button>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Contact</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2">
            <Field label="Name" value={m.basics.name} onChange={(v) => basics("name", v)} />
            <Field
              label="Title"
              value={m.basics.headline}
              onChange={(v) => basics("headline", v)}
            />
            <Field label="Email" value={m.basics.email} onChange={(v) => basics("email", v)} />
            <Field label="Phone" value={m.basics.phone} onChange={(v) => basics("phone", v)} />
            <Field
              label="Location"
              value={m.basics.location}
              onChange={(v) => basics("location", v)}
            />
            <Field
              label="LinkedIn"
              value={m.basics.linkedin}
              onChange={(v) => basics("linkedin", v)}
            />
            <Field label="GitHub" value={m.basics.github} onChange={(v) => basics("github", v)} />
            <Field
              label="Work authorization"
              value={m.basics.work_authorization}
              placeholder="U.S. Permanent Resident — No Sponsorship Required"
              onChange={(v) => basics("work_authorization", v)}
            />
            <div className="grid gap-1.5 sm:col-span-2">
              <Label htmlFor="f-summary">Summary</Label>
              <Textarea
                id="f-summary"
                rows={4}
                value={m.summary}
                onChange={(e) => update((d) => void (d.summary = e.target.value))}
              />
            </div>
          </CardContent>
        </Card>

        {m.experience.map((exp, ei) => (
          <Card key={exp.id}>
            <CardHeader>
              <CardTitle className="text-base">
                {exp.title || "New position"}
                {exp.company && (
                  <span className="font-normal text-muted-foreground">, {exp.company}</span>
                )}
              </CardTitle>
              <CardDescription>id: {exp.id}</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3">
              <div className="grid gap-3 sm:grid-cols-4">
                <Field
                  label="Title"
                  value={exp.title}
                  onChange={(v) => update((d) => void (d.experience[ei].title = v))}
                />
                <Field
                  label="Company"
                  value={exp.company}
                  onChange={(v) => update((d) => void (d.experience[ei].company = v))}
                />
                <Field
                  label="Start"
                  value={exp.start}
                  onChange={(v) => update((d) => void (d.experience[ei].start = v))}
                />
                <Field
                  label="End"
                  value={exp.end}
                  onChange={(v) => update((d) => void (d.experience[ei].end = v))}
                />
              </div>
              <Label>Achievements (each one is a separate fact)</Label>
              {(exp.bullets ?? []).map((b, bi) => (
                <div key={b.id} className="flex items-start gap-2">
                  <span className="mt-2 w-16 shrink-0 font-mono text-[11px] text-muted-foreground">
                    {b.id}
                  </span>
                  <Textarea
                    rows={2}
                    aria-label={`Achievement ${b.id}`}
                    value={b.text}
                    onChange={(e) =>
                      update((d) => void (d.experience[ei].bullets![bi].text = e.target.value))
                    }
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label="Delete achievement"
                    onClick={() => update((d) => void d.experience[ei].bullets!.splice(bi, 1))}
                  >
                    <Trash2 />
                  </Button>
                </div>
              ))}
              <div className="flex justify-between">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    update((d) => {
                      const e = d.experience[ei];
                      e.bullets = [...(e.bullets ?? []), { id: nextBulletId(e), text: "" }];
                    })
                  }
                >
                  <Plus /> Achievement
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="text-destructive"
                  onClick={() =>
                    confirm("Delete the whole position?") &&
                    update((d) => void d.experience.splice(ei, 1))
                  }
                >
                  Delete position
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
        <Button
          type="button"
          variant="outline"
          onClick={() =>
            update((d) => {
              const id = slug("job", new Set(d.experience.map((e) => e.id)));
              d.experience.unshift({
                id,
                title: "",
                company: "",
                start: "",
                end: "Present",
                bullets: [],
              });
            })
          }
        >
          <Plus /> Add position (on top)
        </Button>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Skills</CardTitle>
            <CardDescription>
              One group per row; skills separated by commas. Only these skills can appear in
              resumes.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <SkillsEditor
              initial={m.skills ?? []}
              onChange={(skills) => update((d) => void (d.skills = skills))}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Education</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4">
            {(m.education ?? []).map((ed, i) => (
              <div key={i} className="grid gap-3 rounded-lg border p-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field
                    label={`Degree ${i + 1}`}
                    value={ed.degree}
                    placeholder="B.S. in Computer Science"
                    onChange={(v) => update((d) => void (d.education![i].degree = v))}
                  />
                  <Field
                    label={`School ${i + 1}`}
                    value={ed.school}
                    placeholder="University name"
                    onChange={(v) => update((d) => void (d.education![i].school = v))}
                  />
                </div>
                <div className="grid gap-3 sm:grid-cols-[1fr_120px_120px]">
                  <Field
                    label={`Location ${i + 1}`}
                    value={ed.location}
                    placeholder="City, Country (optional)"
                    onChange={(v) => update((d) => void (d.education![i].location = v || null))}
                  />
                  <Field
                    label={`Start ${i + 1}`}
                    value={ed.start}
                    placeholder="2014"
                    onChange={(v) => update((d) => void (d.education![i].start = v || null))}
                  />
                  <Field
                    label={`End ${i + 1}`}
                    value={ed.end}
                    placeholder="2018"
                    onChange={(v) => update((d) => void (d.education![i].end = v || null))}
                  />
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="justify-self-start text-destructive"
                  onClick={() => update((d) => void d.education!.splice(i, 1))}
                >
                  <Trash2 /> Remove
                </Button>
              </div>
            ))}
            <Button
              type="button"
              variant="outline"
              className="justify-self-start"
              onClick={() =>
                update((d) => {
                  d.education = [...(d.education ?? []), { degree: "", school: "" }];
                })
              }
            >
              <Plus /> Add education
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Certifications</CardTitle>
            <CardDescription>One per line.</CardDescription>
          </CardHeader>
          <CardContent>
            <Textarea
              aria-label="Certifications"
              rows={6}
              defaultValue={(m.certifications ?? []).join("\n")}
              onChange={(e) =>
                update(
                  (d) =>
                    void (d.certifications = e.target.value
                      .split("\n")
                      .map((x) => x.trim())
                      .filter(Boolean)),
                )
              }
            />
          </CardContent>
        </Card>
      </form>
      <div className="min-w-0 xl:sticky xl:top-4">
        <ResumePreview master={m} />
      </div>
    </div>
  );
}
