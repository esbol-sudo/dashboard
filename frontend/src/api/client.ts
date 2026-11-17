import createClient, { type Middleware } from "openapi-fetch";
import { toast } from "sonner";

import type { components, paths } from "./schema";

// Types are generated from the backend's OpenAPI: `npm run gen:api`
export const api = createClient<paths>({ baseUrl: "/api", credentials: "include" });

export class UnauthorizedError extends Error {}

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

// Surface failed mutations as toasts; 401 is handled by the auth gate instead.
const errors: Middleware = {
  async onResponse({ request, response }) {
    if (!response.ok && response.status !== 401 && request.method !== "GET") {
      const body = await response
        .clone()
        .json()
        .catch(() => null);
      const detail = typeof body?.detail === "string" ? body.detail : `Error ${response.status}`;
      toast.error(detail);
    }
  },
};
api.use(errors);

/** Unwrap an openapi-fetch result: throw on error, return data. */
export function unwrap<T>(res: { data?: T; error?: unknown; response: Response }): T {
  if (res.response.status === 401) throw new UnauthorizedError();
  if (res.error !== undefined || !res.response.ok) {
    const detail = (res.error as { detail?: unknown } | undefined)?.detail;
    throw new ApiError(
      res.response.status,
      typeof detail === "string" ? detail : `API ${res.response.status}`,
    );
  }
  return res.data as T;
}

type S = components["schemas"];
export type Me = S["Me"];
export type Metric = S["MetricOut"];
export type MetricIn = S["MetricIn"];
export type MetricKind = S["MetricKind"];
export type Entry = S["EntryOut"];
export type Habit = S["HabitOut"];
export type HabitIn = S["HabitIn"];
export type HabitCheck = S["HabitCheckOut"];
export type Board = S["BoardOut"];
export type BoardDetail = S["BoardDetail"];
export type Column = S["ColumnOut"];
export type Task = S["TaskOut"];
export type TaskPatch = S["TaskPatch"];
export type Today = S["TodayOut"];
export type JobCard = S["JobCard"];
export type JobDetail = S["JobDetail"];
export type JobProfile = S["ProfileOut"];
export type JobProfilePatch = S["ProfilePatch"];
export type FetchRun = S["RunOut"];
export type JobStatus = NonNullable<JobCard["status"]>;
export type MasterResume = S["MasterResume"];
export type ResumeOut = S["ResumeOut"];
export type ResumeDetail = S["ResumeDetail"];
export type GoogleStatus = S["GoogleStatus"];
export type Application = S["AppOut"];
export type ApplicationDetail = S["AppDetail"];
export type AppStatus = S["AppOut"]["status"];
export type AppPatch = S["AppPatch"];
export type AppStats = S["Stats"];
export type Script = S["ScriptOut"];
export type ScriptIn = S["ScriptIn"];
export type ScriptCategory = S["ScriptIn"]["category"];
export type PrepCategory = S["CategoryOut"];
export type PrepQuestion = S["QuestionOut"];
export type PrepMark = NonNullable<S["QuestionOut"]["status"]>;
export type GCalendar = S["CalendarOut"];
export type GEvent = S["CalEventOut"];
export type GEventIn = S["CalEventIn"];
export type PushConfig = S["PushConfig"];
export type PushPrefs = S["Prefs"];
export type ResumeStyle = S["ResumeStyle"];
