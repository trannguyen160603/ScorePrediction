export type Role = 'owner' | 'admin' | 'viewer';
export type Permission =
  'manageMembers' | 'lock' | 'settle' | 'reopen' | 'editSensitive';

export function can(role: Role, permission: Permission): boolean {
  return permission === 'manageMembers' ? role === 'owner' : role !== 'viewer';
}
export * from './football.js';
export * from './settlement.js';
export * from './statistics.js';
export * from './report.js';
