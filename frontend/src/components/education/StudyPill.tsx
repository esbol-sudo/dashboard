import { Link } from "@tanstack/react-router";
import { GraduationCap } from "lucide-react";

import { useStudy } from "@/api/education";
import { Button } from "@/components/ui/button";
import { useNow } from "@/lib/useNow";

import { fmtClock } from "./study";

/** Header indicator while the study timer runs. */
export function StudyPill() {
  const timer = useStudy().data?.timer;
  return timer ? <Running since={timer.started_at} /> : null;
}

function Running({ since }: { since: string }) {
  const now = useNow(1000);
  return (
    <Button asChild variant="ghost" size="sm" className="tabular-nums">
      <Link to="/education">
        <GraduationCap /> {fmtClock(now.getTime() - Date.parse(since))}
      </Link>
    </Button>
  );
}
