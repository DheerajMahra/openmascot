import { createApp } from "./app";
import { loadConfig } from "./env";
import { createLogger } from "./logger";

// Vercel entry. `pnpm build` bundles this file to dist/index.js, where Vercel's Hono preset
// finds it (vercel.json sets the output directory) and serves its default export. This runs
// once per instance, at the cold start: a bad environment fails here, and every request then
// gets Vercel's 500 until the variable is fixed and the project redeployed.
const config = loadConfig(process.env);

export default createApp({ logger: createLogger(config.LOG_LEVEL) });
