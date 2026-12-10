/**
 * Decides which origins may call the API (CORS) and may have been issued a token (`azp`), so the
 * two checks can never disagree. Exact origins, plus an optional preview pattern where `*` stands
 * for one or more of `a-z`, `0-9` and `-`: never a dot, so it can't reach into another domain.
 *
 * The pattern has exactly one `*`. Two or more could match the same hyphens in many ways, and a
 * long crafted `Origin` would then make the regex backtrack for seconds, before any auth runs.
 */
export const createOriginPolicy = (origins: string[], previewPattern?: string) => {
  if (previewPattern !== undefined && !hasOneWildcard(previewPattern)) {
    throw new Error("The preview origin pattern needs exactly one *");
  }
  const exact = new Set(origins);
  const preview = previewPattern ? patternToRegExp(previewPattern) : undefined;
  return (origin: string): boolean => exact.has(origin) || (preview?.test(origin) ?? false);
};

export const hasOneWildcard = (pattern: string) => pattern.split("*").length === 2;

/** Text matched as itself inside a regular expression. */
const literal = (text: string) => text.replaceAll(/[.*+?^${}()|[\]\\/]/g, String.raw`\$&`);

const patternToRegExp = (pattern: string) =>
  new RegExp(`^${pattern.split("*").map(literal).join("[a-z0-9-]+")}$`);
