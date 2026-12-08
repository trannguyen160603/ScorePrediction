import { expect, it } from 'vitest';
import { can, type Permission, type Role } from '../src/index.js';

for (const role of ['owner', 'admin', 'viewer'] as Role[]) {
  for (const permission of [
    'manageMembers',
    'lock',
    'settle',
    'reopen',
    'editSensitive',
  ] as Permission[]) {
    it(`${role}: ${permission}`, () => {
      expect(can(role, permission)).toBe(
        permission === 'manageMembers' ? role === 'owner' : role !== 'viewer',
      );
    });
  }
}
