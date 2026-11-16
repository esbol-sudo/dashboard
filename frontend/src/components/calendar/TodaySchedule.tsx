import { Link } from "@tanstack/react-router";
import { addDays, format, parseISO, startOfDay } from "date-fns";
import { Video } from "lucide-react";

import { useEvents } from "@/api/calendar";
import { useGoogleStatus } from "@/api/resumes";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

/** Today's Google Calendar events; renders nothing until the calendar is connected. */
export function TodaySchedule() {
  const status = useGoogleStatus();
  const connected = !!status.data?.calendar;
  const start = startOfDay(new Date());
  const events = useEvents(start.toISOString(), addDays(start, 1).toISOString(), connected);
  if (!connected) return null;

  const now = new Date();
  return (
    <Card className="lg:col-span-2">
      <CardHeader>
        <CardTitle className="text-base">Schedule</CardTitle>
        <CardAction>
          <Link
            to="/calendar"
            className="text-sm text-muted-foreground underline-offset-4 hover:underline"
          >
            calendar
          </Link>
        </CardAction>
      </CardHeader>
      <CardContent>
        {events.isError ? (
          <p className="text-sm text-muted-foreground">
            Couldn't load the calendar: {events.error.message}
          </p>
        ) : events.isPending ? (
          <Skeleton className="h-16" />
        ) : !events.data?.length ? (
          <p className="text-sm text-muted-foreground">Nothing on the calendar today.</p>
        ) : (
          <ul className="grid gap-2 text-sm">
            {events.data.map((e) => {
              const past = !e.all_day && parseISO(e.end) < now;
              return (
                <li
                  key={`${e.calendar_id}/${e.id}`}
                  className="flex items-center gap-3 border-l-4 pl-3"
                  style={{ borderLeftColor: e.color, opacity: past ? 0.5 : 1 }}
                >
                  <span className="w-28 shrink-0 text-muted-foreground tabular-nums">
                    {e.all_day
                      ? "All day"
                      : `${format(parseISO(e.start), "h:mm a")} – ${format(parseISO(e.end), "h:mm a")}`}
                  </span>
                  <span className="flex-1 truncate font-medium">{e.title}</span>
                  {e.meet_url && !past && (
                    <a
                      href={e.meet_url}
                      target="_blank"
                      rel="noreferrer"
                      aria-label="Join video call"
                    >
                      <Video className="size-4" />
                    </a>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
