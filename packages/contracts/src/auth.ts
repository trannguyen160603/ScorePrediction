import { z } from 'zod';

export const emailSchema = z
  .email()
  .max(254)
  .transform((s) => s.toLowerCase());
export const passwordSchema = z.string().min(12).max(128);
export const roleSchema = z.enum(['owner', 'admin', 'viewer']);
export const memberRoleSchema = z.enum(['admin', 'viewer']);
export const loginSchema = z.strictObject({
  email: emailSchema,
  password: z.string().min(1).max(128),
});
export const tokenSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
export const refreshSchema = z.strictObject({ refreshToken: tokenSchema });
export const workspaceSchema = z.strictObject({
  timezone: z
    .string()
    .max(100)
    .refine((value) => {
      try {
        new Intl.DateTimeFormat('en', { timeZone: value });
        return true;
      } catch {
        return false;
      }
    })
    .default('UTC'),
  name: z.string().trim().min(1).max(100),
});
export const inviteSchema = z.strictObject({
  email: emailSchema,
  role: memberRoleSchema,
});
export const acceptInviteSchema = z.strictObject({
  token: tokenSchema,
  password: passwordSchema,
  displayName: z.string().trim().min(1).max(100),
});
export const changeRoleSchema = z.strictObject({
  role: memberRoleSchema,
  expectedVersion: z.number().int().positive(),
});
export const idSchema = z.uuid();
export const adminSchema = z.strictObject({
  id: idSchema,
  email: emailSchema,
  displayName: z.string(),
});
export const tokensSchema = z.strictObject({
  accessToken: tokenSchema,
  refreshToken: tokenSchema,
  accessExpiresAt: z.iso.datetime(),
  refreshExpiresAt: z.iso.datetime(),
});
export const authResponseSchema = z.strictObject({
  admin: adminSchema,
  tokens: tokensSchema,
});
export type AuthResponse = z.infer<typeof authResponseSchema>;
