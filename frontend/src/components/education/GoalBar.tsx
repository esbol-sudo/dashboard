import { seriesVar } from "@/lib/colors";
import { tr } from "@/lib/i18n";

/** Time spent out of the time planned. */
export function GoalBar({
  total,
  target,
  color,
}: {
  total: number;
  target: number;
  color: string;
}) {
  const percent = Math.min(100, Math.round((total / target) * 100));
  return (
    <div
      role="progressbar"
      aria-label={tr("Preparation")}
      aria-valuenow={percent}
      aria-valuemin={0}
      aria-valuemax={100}
      className="h-2 overflow-hidden rounded-full bg-[var(--viz-empty)]"
    >
      <div
        className="h-full rounded-full transition-[width]"
        style={{ width: `${percent}%`, background: seriesVar(color) }}
      />
    </div>
  );
}
