import { z } from 'zod';

export const apiErrorCodeSchema = z.enum([
  'INVALID_CREDENTIALS',
  'UNAUTHENTICATED',
  'INVALID_REFRESH_TOKEN',
  'NOT_FOUND',
  'FORBIDDEN',
  'ALREADY_MEMBER',
  'INVALID_INVITATION',
  'OWNER_PROTECTED',
  'VERSION_CONFLICT',
  'INVALID_REQUEST',
  'CONFLICT',
  'RATE_LIMITED',
  'INTERNAL_ERROR',
  'RESULT_NOT_READY',
  'BETTING_MUST_BE_LOCKED',
  'ALREADY_SETTLED',
  'PREVIEW_CHANGED',
  'PAYOUT_OVERFLOW',
  'REPORT_NOT_READY',
  'IMPORT_INVALID',
  'BETTING_CLOSED',
  'ODDS_REQUIRED',
  'DUPLICATE_SCORE',
]);
export type ApiErrorCode = z.infer<typeof apiErrorCodeSchema>;

// details carries machine-readable context (e.g. current/submitted version), never a UI sentence.
export const apiErrorResponseSchema = z.strictObject({
  code: apiErrorCodeSchema,
  details: z.record(z.string(), z.unknown()).optional(),
});
