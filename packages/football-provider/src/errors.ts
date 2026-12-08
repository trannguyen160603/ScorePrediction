import type { FootballProviderOperation } from './provider.js';

export type FootballProviderErrorCode =
  | 'RATE_LIMITED'
  | 'UNAUTHORIZED'
  | 'TIMEOUT'
  | 'STALE_DATA'
  | 'INVALID_RESPONSE'
  | 'UNAVAILABLE';
export interface ProviderErrorContext {
  readonly operation?: FootballProviderOperation;
}

// Intentionally excludes upstream bodies/URLs/API keys from error messages.
export class FootballProviderError extends Error {
  constructor(
    public readonly provider: string,
    public readonly code: FootballProviderErrorCode,
    public readonly retryable: boolean,
    public readonly operation: FootballProviderOperation | undefined,
  ) {
    super(`Football provider ${code}`);
    this.name = new.target.name;
  }
}
export class ProviderRateLimitError extends FootballProviderError {
  readonly retryAfterMs: number | null;
  constructor(
    provider: string,
    retryAfterMs: number | null = null,
    context: ProviderErrorContext = {},
  ) {
    super(provider, 'RATE_LIMITED', true, context.operation);
    this.retryAfterMs =
      retryAfterMs !== null &&
      Number.isFinite(retryAfterMs) &&
      retryAfterMs >= 0
        ? retryAfterMs
        : null;
  }
}
export class ProviderUnauthorizedError extends FootballProviderError {
  constructor(provider: string, context: ProviderErrorContext = {}) {
    super(provider, 'UNAUTHORIZED', false, context.operation);
  }
}
export class ProviderTimeoutError extends FootballProviderError {
  constructor(provider: string, context: ProviderErrorContext = {}) {
    super(provider, 'TIMEOUT', true, context.operation);
  }
}
export class ProviderStaleDataError extends FootballProviderError {
  constructor(
    provider: string,
    public readonly lastUpdatedAt: string | null,
    public readonly maxAgeMs: number,
    context: ProviderErrorContext = {},
  ) {
    super(provider, 'STALE_DATA', true, context.operation);
  }
}
export class ProviderInvalidResponseError extends FootballProviderError {
  constructor(provider: string, context: ProviderErrorContext = {}) {
    super(provider, 'INVALID_RESPONSE', false, context.operation);
  }
}
export class ProviderUnavailableError extends FootballProviderError {
  constructor(provider: string, context: ProviderErrorContext = {}) {
    super(provider, 'UNAVAILABLE', true, context.operation);
  }
}
