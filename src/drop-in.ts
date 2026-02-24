/** Drop-in getPrompt() function for zero-ceremony prompt fetching. */

import { Client } from "./client.js";
import type { ConfigureOptions, GetPromptOptions } from "./types.js";

// ── Module-level state ──

let _client: Client | null = null;
let _clientConfig: [string, string] = ["", ""]; // [apiKey, baseUrl]
const _defaults: Partial<ConfigureOptions> = {};
const _cache = new Map<string, { text: string; expiry: number }>();

export function configure(options: ConfigureOptions): void {
  if (options.apiKey !== undefined) _defaults.apiKey = options.apiKey;
  if (options.baseUrl !== undefined) _defaults.baseUrl = options.baseUrl;
  if (options.defaultLabel !== undefined)
    _defaults.defaultLabel = options.defaultLabel;
  if (options.defaultTtl !== undefined) _defaults.defaultTtl = options.defaultTtl;

  // Rebuild singleton with new config
  const resolvedKey = _defaults.apiKey ?? "";
  const resolvedUrl = _defaults.baseUrl ?? "";
  const newConfig: [string, string] = [resolvedKey, resolvedUrl];
  if (
    newConfig[0] !== _clientConfig[0] ||
    newConfig[1] !== _clientConfig[1]
  ) {
    _client = new Client({
      apiKey: resolvedKey || undefined,
      baseUrl: resolvedUrl || undefined,
    });
    _clientConfig = newConfig;
    _cache.clear();
  }
}

function getClient(apiKey?: string, baseUrl?: string): Client {
  const resolvedKey = apiKey || _defaults.apiKey || "";
  const resolvedUrl = baseUrl || _defaults.baseUrl || "";
  const requested: [string, string] = [resolvedKey, resolvedUrl];

  if (
    _client !== null &&
    requested[0] === _clientConfig[0] &&
    requested[1] === _clientConfig[1]
  ) {
    return _client;
  }

  // First call or config matches defaults — create/update singleton
  if (!apiKey && !baseUrl) {
    if (_client === null) {
      _client = new Client({
        apiKey: resolvedKey || undefined,
        baseUrl: resolvedUrl || undefined,
      });
      _clientConfig = requested;
    }
    return _client;
  }

  // Per-call overrides differ from singleton — use a separate client
  return new Client({
    apiKey: resolvedKey || undefined,
    baseUrl: resolvedUrl || undefined,
  });
}

function cacheKey(
  slug: string,
  label: string,
  variables?: Record<string, string>
): string {
  let varPart = "";
  if (variables) {
    varPart = JSON.stringify(
      Object.keys(variables)
        .sort()
        .map((k) => [k, variables[k]])
    );
  }
  return `${slug}:${label}:${varPart}`;
}

export async function getPrompt(
  slug: string,
  options?: GetPromptOptions
): Promise<string | null> {
  const resolvedLabel =
    options?.label ||
    _defaults.defaultLabel ||
    process.env.AIPROMPTBUCKET_DEFAULT_LABEL ||
    "production";

  const resolvedTtl =
    options?.ttl !== undefined ? options.ttl : (_defaults.defaultTtl ?? null);

  // Check cache
  if (resolvedTtl) {
    const key = cacheKey(slug, resolvedLabel, options?.variables);
    const entry = _cache.get(key);
    if (entry !== undefined) {
      if (Date.now() < entry.expiry) {
        return entry.text;
      }
      _cache.delete(key);
    }
  }

  try {
    const client = getClient(options?.apiKey, options?.baseUrl);

    const resp = await client.render(slug, {
      label: resolvedLabel,
      variables: options?.variables ?? {},
    });

    if (resp.ok && resp.data) {
      const text = resp.data.rendered_text;

      // Store in cache
      if (resolvedTtl) {
        const key = cacheKey(slug, resolvedLabel, options?.variables);
        _cache.set(key, { text, expiry: Date.now() + resolvedTtl * 1000 });
      }

      return text;
    }

    console.warn(`aipromptbucket: fetch failed for '${slug}': ${resp.error}`);
    return options?.fallback ?? null;
  } catch (err) {
    console.warn(`aipromptbucket: unexpected error for '${slug}':`, err);
    return options?.fallback ?? null;
  }
}
