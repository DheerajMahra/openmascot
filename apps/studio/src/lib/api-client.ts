import type { AppType } from "@openmascot/api";

import { hc } from "hono/client";

export interface ApiClientOptions {
  /** Where the API lives: `NEXT_PUBLIC_API_URL`. */
  baseUrl: string;
  /** The current Clerk session token, or null when signed out. */
  getToken: () => Promise<string | null>;
  /** For tests; the browser's fetch otherwise. */
  fetch?: typeof fetch;
}

/**
 * The API, typed from its own routes: `api.mascots.$get()` knows its URL and its response. Clerk's
 * session tokens live a minute, so each request asks for the current one (Clerk caches and
 * refreshes it) instead of keeping one.
 */
export const createApiClient = ({ baseUrl, getToken, fetch }: ApiClientOptions) =>
  hc<AppType>(baseUrl, {
    fetch,
    headers: async (): Promise<Record<string, string>> => {
      const token = await getToken();
      return token ? { Authorization: `Bearer ${token}` } : {};
    }
  });

export type ApiClient = ReturnType<typeof createApiClient>;

/** The API's base URL for this deployment; the local API when unset. */
export const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8787";
