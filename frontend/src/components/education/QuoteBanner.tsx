import { Quote, RefreshCw } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { tr } from "@/lib/i18n";

import { QUOTES } from "./quotes";

const randomIndex = (not?: number) => {
  let i = Math.floor(Math.random() * QUOTES.length);
  if (i === not) i = (i + 1) % QUOTES.length;
  return i;
};

/** A different quote on every visit; the arrows pick another. */
export function QuoteBanner() {
  const [i, setI] = useState(() => randomIndex());
  const q = QUOTES[i];
  return (
    <Card className="relative overflow-hidden py-0">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-[0.14]"
        style={{
          background:
            "linear-gradient(120deg, var(--series-violet), var(--series-blue) 50%, var(--series-aqua))",
        }}
      />
      <CardContent className="relative flex items-start gap-4 p-5">
        <Quote
          aria-hidden
          className="mt-1 size-7 shrink-0"
          style={{ color: "var(--series-violet)" }}
        />
        <figure key={i} className="animate-fade-up min-w-0 flex-1">
          <blockquote className="text-lg leading-snug font-medium text-balance sm:text-xl">
            {q.text}
          </blockquote>
          <figcaption className="mt-1.5 text-sm text-muted-foreground">— {q.author}</figcaption>
        </figure>
        <Button
          variant="ghost"
          size="icon"
          aria-label={tr("Another quote")}
          title={tr("Another quote")}
          onClick={() => setI(randomIndex(i))}
        >
          <RefreshCw />
        </Button>
      </CardContent>
    </Card>
  );
}
