/**
 * Drop-in getPrompt() with production-grade reliability.
 *
 * Fallback chain (evaluated in order):
 *  1. Fresh in-memory/persistent cache → return immediately
 *  2. API fetch (guarded by circuit breaker) → update cache, return
 *  3. Stale cache → return stale value, background-refresh
 *  4. Registered hardcoded fallback → return
 *  5. Per-call options.fallback → return
 *  6. null
 */

import { Client } from "./client.js";
import { PromptCache } from "./cache.js";
import { CircuitBreaker } from "./circuit-breaker.js";
import type {
  CacheEvent,
  ConfigureOptions,
  GetPromptOptions,
} from "./types.js";

// ── Defaults ──

const DEFAULT_STALE_TTL = 3600; // 1 hour

// ── Module-level state ──

let _client: Client | null = null;
let _clientConfig: [string, string] = ["", ""];
const _defaults: Partial<ConfigureOptions> = {};

let _cache = new PromptCache();
let _breaker = new CircuitBreaker();
const _fallbacks = new Map<string, string>();

// ── Public configuration ──

export function configure(options: ConfigureOptions): void {
  if (options.apiKey !== undefined) _defaults.apiKey = options.apiKey;
  if (options.baseUrl !== undefined) _defaults.baseUrl = options.baseUrl;
  if (options.defaultLabel !== undefined)
    _defaults.defaultLabel = options.defaultLabel;
  if (options.defaultTtl !== undefined)
    _defaults.defaultTtl = options.defaultTtl;
  if (options.staleTtl !== undefined) _defaults.staleTtl = options.staleTtl;
  if (options.circuitBreaker !== undefined)
    _defaults.circuitBreaker = options.circuitBreaker;
  if (options.cacheStore !== undefined)
    _defaults.cacheStore = options.cacheStore;
  if (options.onCacheStatus !== undefined)
    _defaults.onCacheStatus = options.onCacheStatus;

  // Rebuild cache with new store if provided
  _cache = new PromptCache(options.cacheStore ?? _defaults.cacheStore);

  // Rebuild circuit breaker
  if (options.circuitBreaker === false) {
    // Disabled — always allow requests
    _breaker = new CircuitBreaker({ threshold: Infinity });
  } else if (options.circuitBreaker) {
    _breaker = new CircuitBreaker(options.circuitBreaker);
  }

  // Rebuild client singleton if credentials changed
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
  }
}

// ── Hardcoded fallback registry ──

/**
 * Register a hardcoded fallback prompt that is used as a last resort
 * when the API is unreachable and no cache entry exists.
 *
 * Call this at app startup to guarantee your system always has a prompt.
 */
export function registerFallback(
  slug: string,
  text: string,
  label?: string
): void {
  _fallbacks.set(fallbackKey(slug, label ?? "*"), text);
}

function fallbackKey(slug: string, label: string): string {
  return `${slug}:${label}`;
}

function getRegisteredFallback(
  slug: string,
  label: string
): string | undefined {
  return _fallbacks.get(fallbackKey(slug, label)) ?? _fallbacks.get(fallbackKey(slug, "*"));
}

// ── Cache-warming ──

/**
 * Pre-fetch and cache a set of prompts at startup.
 * Errors are silently swallowed — this is best-effort warm-up.
 *
 * @example
 * await warmPrompts([
 *   { slug: "greeting" },
 *   { slug: "farewell", label: "staging", variables: { tone: "formal" } },
 * ]);
 */
export async function warmPrompts(
  prompts: Array<{
    slug: string;
    variables?: Record<string, string>;
    label?: string;
  }>
): Promise<void> {
  const resolvedLabel = (label?: string) =>
    label ||
    _defaults.defaultLabel ||
    process.env.AIPROMPTBUCKET_DEFAULT_LABEL ||
    "production";

  const ttl = _defaults.defaultTtl ?? 300; // Warm with 5-min TTL minimum
  const staleTtl = _defaults.staleTtl ?? DEFAULT_STALE_TTL;

  await Promise.allSettled(
    prompts.map(async (p) => {
      const label = resolvedLabel(p.label);
      const client = getClient();
      const resp = await client.render(p.slug, {
        label,
        variables: p.variables ?? {},
      });
      if (resp.ok && resp.data) {
        const key = cacheKey(p.slug, label, p.variables);
        await _cache.set(key, resp.data.rendered_text, ttl, staleTtl);
        emitEvent("refresh", p.slug, label);
      }
    })
  );
}

// ── Internal helpers ──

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

function emitEvent(
  type: CacheEvent["type"],
  slug: string,
  label: string
): void {
  _defaults.onCacheStatus?.({ type, slug, label, timestamp: Date.now() });
}

/**
 * Fire-and-forget background refresh.
 * Updates the cache but does not affect the current caller.
 */
function backgroundRefresh(
  key: string,
  slug: string,
  label: string,
  variables: Record<string, string>,
  ttl: number,
  staleTtl: number,
  apiKey?: string,
  baseUrl?: string
): void {
  if (_cache.isRefreshing(key)) return;
  _cache.markRefreshing(key);

  const client = getClient(apiKey, baseUrl);
  client
    .render(slug, { label, variables })
    .then(async (resp) => {
      if (resp.ok && resp.data) {
        await _cache.set(key, resp.data.rendered_text, ttl, staleTtl);
        _breaker.recordSuccess();
        emitEvent("refresh", slug, label);
      } else {
        _breaker.recordFailure();
      }
    })
    .catch(() => {
      _breaker.recordFailure();
    })
    .finally(() => {
      _cache.clearRefreshing(key);
    });
}

// ── Main entry point ──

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

  const resolvedStaleTtl =
    options?.staleTtl !== undefined
      ? options.staleTtl
      : (_defaults.staleTtl ?? DEFAULT_STALE_TTL);

  const key = cacheKey(slug, resolvedLabel, options?.variables);

  // ── 1. Check cache ──
  if (resolvedTtl) {
    const cached = await _cache.get(key);

    if (cached && !cached.stale) {
      // Fresh hit — return immediately
      emitEvent("hit", slug, resolvedLabel);
      return cached.value;
    }

    if (cached && cached.stale) {
      // Stale hit — return stale value and trigger background refresh
      emitEvent("stale", slug, resolvedLabel);
      if (_breaker.canRequest()) {
        backgroundRefresh(
          key,
          slug,
          resolvedLabel,
          options?.variables ?? {},
          resolvedTtl,
          resolvedStaleTtl,
          options?.apiKey,
          options?.baseUrl
        );
      }
      return cached.value;
    }
  }

  // ── 2. API fetch (guarded by circuit breaker) ──
  if (_breaker.canRequest()) {
    emitEvent("miss", slug, resolvedLabel);
    try {
      const client = getClient(options?.apiKey, options?.baseUrl);
      const resp = await client.render(slug, {
        label: resolvedLabel,
        variables: options?.variables ?? {},
      });

      if (resp.ok && resp.data) {
        const text = resp.data.rendered_text;
        _breaker.recordSuccess();

        if (resolvedTtl) {
          await _cache.set(key, text, resolvedTtl, resolvedStaleTtl);
        }

        return text;
      }

      // API returned an error response
      _breaker.recordFailure();
      console.warn(
        `aipromptbucket: fetch failed for '${slug}': ${resp.error}`
      );
    } catch (err) {
      _breaker.recordFailure();
      console.warn(`aipromptbucket: unexpected error for '${slug}':`, err);
    }
  } else {
    emitEvent("circuit_open", slug, resolvedLabel);
  }

  // ── 3. Stale cache (re-check — may exist even when TTL was not configured earlier) ──
  if (resolvedTtl) {
    const stale = await _cache.get(key);
    if (stale) {
      emitEvent("stale", slug, resolvedLabel);
      return stale.value;
    }
  }

  // ── 4. Registered hardcoded fallback ──
  const registered = getRegisteredFallback(slug, resolvedLabel);
  if (registered !== undefined) {
    emitEvent("fallback", slug, resolvedLabel);
    return registered;
  }

  // ── 5. Per-call fallback ──
  if (options?.fallback !== undefined) {
    emitEvent("fallback", slug, resolvedLabel);
    return options.fallback;
  }

  // ── 6. Nothing available ──
  return null;
}
