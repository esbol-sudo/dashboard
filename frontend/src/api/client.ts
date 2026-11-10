import createClient from "openapi-fetch";

import type { components, paths } from "./schema";

// Types are generated from the backend's OpenAPI: `npm run gen:api`
export const api = createClient<paths>({ baseUrl: "/api", credentials: "include" });

export type Me = components["schemas"]["Me"];

export class UnauthorizedError extends Error {}
