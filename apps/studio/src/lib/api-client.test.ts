import { describe, expect, it, vi } from "vitest";

import { createApiClient } from "./api-client";

/** A fetch that records each request and answers with an empty library. */
const recordingFetch = () => {
  const requests: Request[] = [];
  const fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    requests.push(new Request(input, init));
    return Response.json({ mascots: [] });
  });
  return { fetch, requests };
};

describe("createApiClient", () => {
  it("calls the API at its base URL", async () => {
    const { fetch, requests } = recordingFetch();
    const api = createApiClient({
      baseUrl: "https://api.example",
      getToken: async () => "t",
      fetch
    });

    const res = await api.mascots.$get();

    expect(await res.json()).toEqual({ mascots: [] });
    expect(requests[0]?.url).toBe("https://api.example/mascots");
  });

  it("asks for a fresh token on every request, since Clerk's tokens live a minute", async () => {
    const { fetch, requests } = recordingFetch();
    const tokens = ["first", "second"];
    const getToken = vi.fn(async () => tokens.shift() ?? null);
    const api = createApiClient({ baseUrl: "https://api.example", getToken, fetch });

    await api.mascots.$get();
    await api.mascots.$get();

    expect(getToken).toHaveBeenCalledTimes(2);
    expect(requests.map(r => r.headers.get("authorization"))).toEqual([
      "Bearer first",
      "Bearer second"
    ]);
  });

  it("sends no Authorization header when there is no session", async () => {
    const { fetch, requests } = recordingFetch();
    const api = createApiClient({
      baseUrl: "https://api.example",
      getToken: async () => null,
      fetch
    });

    await api.mascots.$get();

    expect(requests[0]?.headers.has("authorization")).toBe(false);
  });
});
