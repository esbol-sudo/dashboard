import { AlignCenter, AlignJustify, AlignLeft, AlignRight, Check, Maximize2 } from "lucide-react";
import { useDeferredValue, useRef, useState } from "react";

import type { MasterResume, ResumeStyle as StyleIn } from "@/api/client";

// the API fills every field, so the UI works with the complete shape
type ResumeStyle = Required<StyleIn>;
import { useMasterPreview, useResumeStyle, useSaveResumeStyle } from "@/api/resumes";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn } from "@/lib/utils";

type Template = ResumeStyle["template"];

/** Picking a template applies its look; everything stays adjustable afterwards. */
const TEMPLATES: { id: Template; label: string; hint: string; preset: Partial<ResumeStyle> }[] = [
  {
    id: "classic",
    label: "Classic",
    hint: "Arial, ruled headings",
    preset: { font: "Arial", font_size: 10.5, header_align: "left", accent: "#000000" },
  },
  {
    id: "modern",
    label: "Modern",
    hint: "Calibri, colour accents",
    preset: { font: "Calibri", font_size: 11, header_align: "left", accent: "#1f3a5f" },
  },
  {
    id: "compact",
    label: "Compact",
    hint: "tight, fits one page",
    preset: { font: "Helvetica", font_size: 9.5, header_align: "left", accent: "#000000" },
  },
  {
    id: "professional",
    label: "Professional",
    hint: "two-column header, icons",
    preset: {
      font: "Arial",
      font_size: 10.5,
      header_align: "left",
      text_align: "justify",
      accent: "#000000",
      icons: true,
    },
  },
  {
    id: "executive",
    label: "Executive",
    hint: "serif, centered header",
    preset: { font: "Georgia", font_size: 10.5, header_align: "center", accent: "#334155" },
  },
];

const FONTS: ResumeStyle["font"][] = [
  "Arial",
  "Calibri",
  "Helvetica",
  "Georgia",
  "Garamond",
  "Times New Roman",
];
const SIZES = [9.5, 10, 10.5, 11, 11.5, 12];
const ACCENTS = [
  { c: "#000000", n: "Black" },
  { c: "#334155", n: "Slate" },
  { c: "#1f3a5f", n: "Navy" },
  { c: "#1d4ed8", n: "Blue" },
  { c: "#0f766e", n: "Teal" },
  { c: "#7f1d1d", n: "Burgundy" },
];

// the preview is a white "paper" page whatever the app theme is
const PAGE_CSS =
  "<style>html{background:#fff}body{background:#fff;color:#000;margin:0;padding:0.6in;" +
  "box-sizing:border-box}</style>";

function Page({ html, className }: { html: string; className?: string }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(1100);
  return (
    <iframe
      ref={frame}
      title="Resume preview"
      sandbox="allow-same-origin"
      srcDoc={html.replace("</head>", `${PAGE_CSS}</head>`)}
      onLoad={() => {
        const doc = frame.current?.contentDocument;
        if (doc) setHeight(Math.max(1100, doc.documentElement.scrollHeight));
      }}
      style={{ height }}
      className={cn("w-full rounded-md border bg-white shadow-sm", className)}
    />
  );
}

export function ResumePreview({ master }: { master: MasterResume }) {
  const saved = useResumeStyle();
  const save = useSaveResumeStyle();
  const [full, setFull] = useState(false);
  // typing in the editor shouldn't re-render the page on every keystroke
  const draft = useDeferredValue(master);
  const style = saved.data as ResumeStyle | undefined;
  const preview = useMasterPreview(draft, style);

  const set = (patch: Partial<ResumeStyle>) => style && save.mutate({ ...style, ...patch });

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 rounded-lg border p-4">
        <div className="grid gap-2">
          <Label>Style</Label>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 2xl:grid-cols-5">
            {TEMPLATES.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => set({ template: t.id, ...t.preset })}
                className={cn(
                  "relative rounded-md border p-2 text-left text-sm hover:bg-muted",
                  style?.template === t.id && "border-primary ring-1 ring-primary",
                )}
              >
                {style?.template === t.id && (
                  <Check className="absolute top-2 right-2 size-3.5 text-primary" />
                )}
                <div className="font-medium">{t.label}</div>
                <div className="text-xs text-muted-foreground">{t.hint}</div>
              </button>
            ))}
          </div>
        </div>

        {style && (
          <div className="flex flex-wrap items-end gap-4">
            <div className="grid gap-1.5">
              <Label className="text-xs">Font</Label>
              <Select
                value={style.font}
                onValueChange={(v) => set({ font: v as ResumeStyle["font"] })}
              >
                <SelectTrigger className="w-40">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {FONTS.map((f) => (
                    <SelectItem key={f} value={f} style={{ fontFamily: f }}>
                      {f}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-1.5">
              <Label className="text-xs">Size</Label>
              <Select
                value={String(style.font_size)}
                onValueChange={(v) => set({ font_size: Number(v) })}
              >
                <SelectTrigger className="w-24">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SIZES.map((s) => (
                    <SelectItem key={s} value={String(s)}>
                      {s} pt
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-1.5">
              <Label className="text-xs">Header</Label>
              <ToggleGroup
                type="single"
                variant="outline"
                value={style.header_align}
                onValueChange={(v) => v && set({ header_align: v as ResumeStyle["header_align"] })}
              >
                <ToggleGroupItem value="left" aria-label="Header left">
                  <AlignLeft />
                </ToggleGroupItem>
                <ToggleGroupItem value="center" aria-label="Header centered">
                  <AlignCenter />
                </ToggleGroupItem>
                <ToggleGroupItem value="right" aria-label="Header right">
                  <AlignRight />
                </ToggleGroupItem>
              </ToggleGroup>
            </div>
            <div className="grid gap-1.5">
              <Label className="text-xs">Text</Label>
              <ToggleGroup
                type="single"
                variant="outline"
                value={style.text_align}
                onValueChange={(v) => v && set({ text_align: v as ResumeStyle["text_align"] })}
              >
                <ToggleGroupItem value="left" aria-label="Text left">
                  <AlignLeft />
                </ToggleGroupItem>
                <ToggleGroupItem value="justify" aria-label="Text justified">
                  <AlignJustify />
                </ToggleGroupItem>
              </ToggleGroup>
            </div>
            {style.template === "professional" && (
              <label className="flex h-9 items-center gap-2 self-end text-sm">
                <Switch checked={style.icons} onCheckedChange={(v) => set({ icons: v })} />
                Icons
              </label>
            )}
            <div className="grid gap-1.5">
              <Label className="text-xs">Accent</Label>
              <div className="flex h-9 items-center gap-1.5" role="radiogroup" aria-label="Accent">
                {ACCENTS.map((a) => (
                  <button
                    key={a.c}
                    type="button"
                    role="radio"
                    aria-checked={style.accent === a.c}
                    aria-label={a.n}
                    title={a.n}
                    onClick={() => set({ accent: a.c })}
                    className={cn(
                      "size-6 rounded-full border-2 border-transparent",
                      style.accent === a.c &&
                        "ring-2 ring-ring ring-offset-2 ring-offset-background",
                    )}
                    style={{ background: a.c }}
                  />
                ))}
              </div>
            </div>
          </div>
        )}
        <p className="text-xs text-muted-foreground">
          The style is used for every new tailored resume. All styles keep every fact as real text
          in reading order, so ATS parsers read them; Professional adds a two-column header and
          icons.
        </p>
      </div>

      <div className="relative">
        {!master.basics.name ? (
          <p className="rounded-md border border-dashed p-8 text-center text-sm text-muted-foreground">
            Fill in your name to see the preview.
          </p>
        ) : preview.data ? (
          <>
            <Button
              size="icon"
              variant="secondary"
              className="absolute top-2 right-2 z-10"
              aria-label="Open full size"
              onClick={() => setFull(true)}
            >
              <Maximize2 />
            </Button>
            <Page html={preview.data} className={cn(preview.isFetching && "opacity-70")} />
          </>
        ) : (
          <Skeleton className="h-[70vh]" />
        )}
      </div>

      <Dialog open={full} onOpenChange={setFull}>
        <DialogContent className="max-h-[95vh] overflow-y-auto sm:max-w-4xl">
          <DialogTitle>Master resume preview</DialogTitle>
          {preview.data && <Page html={preview.data} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}
