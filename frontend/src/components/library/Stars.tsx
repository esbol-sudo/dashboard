import { Star } from "lucide-react";

import { tr } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const fill = "fill-[var(--series-yellow)] text-[var(--series-yellow)]";

/** Five stars, filled up to the rating. */
export function Stars({ value, className }: { value: number | null; className?: string }) {
  if (!value) return null;
  return (
    <span
      className={cn("inline-flex items-center gap-px", className)}
      role="img"
      aria-label={tr("{0} out of 5", value)}
    >
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} className={cn("size-3.5", i <= value ? fill : "text-muted-foreground/40")} />
      ))}
    </span>
  );
}

/** Pick a rating; pressing the current star again clears it. */
export function StarsInput({
  value,
  onChange,
}: {
  value: number | null;
  onChange: (v: number | null) => void;
}) {
  return (
    <div className="flex items-center gap-1" role="radiogroup" aria-label={tr("Rating")}>
      {[1, 2, 3, 4, 5].map((i) => (
        <button
          key={i}
          type="button"
          role="radio"
          aria-checked={value === i}
          aria-label={tr("{0} out of 5", i)}
          onClick={() => onChange(value === i ? null : i)}
          className="rounded p-0.5 transition-transform hover:scale-110"
        >
          <Star className={cn("size-6", value && i <= value ? fill : "text-muted-foreground/40")} />
        </button>
      ))}
    </div>
  );
}
