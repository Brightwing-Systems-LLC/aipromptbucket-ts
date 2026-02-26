/**
 * CircuitBreaker — prevents repeated calls to a failing service.
 *
 * States:
 *  - CLOSED  — normal operation, requests pass through
 *  - OPEN    — service is failing, requests are rejected immediately
 *  - HALF_OPEN — after resetTimeout, one probe request is allowed
 */

export type CircuitState = "closed" | "open" | "half_open";

export interface CircuitBreakerOptions {
  /** Number of consecutive failures before opening the circuit. Default: 5. */
  threshold?: number;
  /** Milliseconds before an open circuit transitions to half-open. Default: 30 000. */
  resetTimeout?: number;
}

const DEFAULTS = {
  threshold: 5,
  resetTimeout: 30_000,
} as const;

export class CircuitBreaker {
  private state: CircuitState = "closed";
  private consecutiveFailures = 0;
  private lastFailureTime = 0;
  private readonly threshold: number;
  private readonly resetTimeout: number;

  constructor(options?: CircuitBreakerOptions) {
    this.threshold = options?.threshold ?? DEFAULTS.threshold;
    this.resetTimeout = options?.resetTimeout ?? DEFAULTS.resetTimeout;
  }

  /** Current state (evaluates half-open transition lazily). */
  get currentState(): CircuitState {
    if (
      this.state === "open" &&
      Date.now() - this.lastFailureTime >= this.resetTimeout
    ) {
      this.state = "half_open";
    }
    return this.state;
  }

  /** Whether a request should be attempted. */
  canRequest(): boolean {
    const s = this.currentState;
    return s === "closed" || s === "half_open";
  }

  recordSuccess(): void {
    this.consecutiveFailures = 0;
    this.state = "closed";
  }

  recordFailure(): void {
    this.consecutiveFailures++;
    this.lastFailureTime = Date.now();
    if (this.consecutiveFailures >= this.threshold) {
      this.state = "open";
    }
  }

  reset(): void {
    this.consecutiveFailures = 0;
    this.state = "closed";
    this.lastFailureTime = 0;
  }
}
