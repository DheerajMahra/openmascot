import type { NextConfig } from "next";

import { withRelatedProject } from "@vercel/related-projects";

/**
 * The API this build talks to. On Vercel it's the related openmascot-api project (vercel.json):
 * a preview gets the API preview of the same branch, production the production API. Elsewhere,
 * NEXT_PUBLIC_API_URL, else the local API.
 */
const apiUrl = withRelatedProject({
  projectName: "openmascot-api",
  defaultHost: process.env.NEXT_PUBLIC_API_URL || "http://localhost:8787"
});

const nextConfig: NextConfig = {
  // Inlined into the browser bundle at build time, where api-client.ts reads it.
  env: { NEXT_PUBLIC_API_URL: apiUrl },
  cacheComponents: true,
  partialPrefetching: true,
  reactCompiler: true,
  experimental: {
    agentUpgrade: "security"
  },
  // The editor steps only exist for a mascot id; without one, go pick a mascot.
  redirects: async () =>
    ["/make", "/animate", "/share"].map(source => ({ source, destination: "/", permanent: false })),
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css"
      }
    }
  }
};

export default nextConfig;
