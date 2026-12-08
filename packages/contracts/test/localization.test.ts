import {
  readFileSync,
  mkdtempSync,
  mkdirSync,
  writeFileSync,
  rmSync,
} from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import process from 'node:process';
import { describe, expect, it } from 'vitest';
import {
  apiErrorCodeSchema,
  apiErrorTranslationKeys,
  catalogs,
  roleTranslationKeys,
  statusTranslationKeys,
  translationKeys,
  type TranslationKey,
} from '../src/index.js';
import {
  checkRepository,
  validateCatalogs,
} from '../../../scripts/localization.mjs';

const ios = JSON.parse(
  readFileSync(
    new URL(
      '../../../apps/ios/ScorePrediction/Resources/Localizable.xcstrings',
      import.meta.url,
    ),
    'utf8',
  ),
);
const mappings = apiErrorTranslationKeys;

describe('shared localization contracts', () => {
  it('has matching en/vi/iOS catalogs and up-to-date generated keys', () => {
    expect(checkRepository()).toBe(translationKeys.length);
    expect(Object.keys(catalogs.en).sort()).toEqual(
      Object.keys(catalogs.vi).sort(),
    );
  });
  it('fails for a missing Vietnamese key', () => {
    const broken: Record<string, string> = { ...catalogs.vi };
    delete broken['auth.login'];
    expect(validateCatalogs(catalogs.en, broken, ios, mappings)).toContain(
      'vi: missing key auth.login',
    );
  });
  it('makes the actual CI checker exit nonzero for a missing key in an isolated copy', () => {
    const directory = mkdtempSync(join(tmpdir(), 'scoreprediction-locales-'));
    try {
      const broken: Record<string, string> = { ...catalogs.vi };
      delete broken['auth.login'];
      const fixtures = {
        'scripts/localization.mjs': readFileSync(
          new URL('../../../scripts/localization.mjs', import.meta.url),
          'utf8',
        ),
        'packages/contracts/locales/en.json': JSON.stringify(catalogs.en),
        'packages/contracts/locales/vi.json': JSON.stringify(broken),
        'packages/contracts/locales/api-errors.json': JSON.stringify(mappings),
        'apps/ios/ScorePrediction/Resources/Localizable.xcstrings':
          JSON.stringify(ios),
      };
      for (const [relativePath, contents] of Object.entries(fixtures)) {
        const target = join(directory, relativePath);
        mkdirSync(dirname(target), { recursive: true });
        writeFileSync(target, contents);
      }
      const result = spawnSync(
        process.execPath,
        [join(directory, 'scripts/localization.mjs')],
        { encoding: 'utf8' },
      );
      expect(result.status).toBe(1);
      expect(result.stderr).toContain('vi: missing key auth.login');
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });
  it('fails for an unexpected key or empty translation', () => {
    const broken = {
      ...catalogs.vi,
      'unexpected.key': 'Extra',
      'auth.login': '',
    };
    const issues = validateCatalogs(catalogs.en, broken, ios, mappings);
    expect(issues).toContain('vi: unexpected key unexpected.key');
    expect(issues).toContain('vi: empty/non-string value auth.login');
  });
  it('fails for a missing iOS locale or different translation', () => {
    const broken = structuredClone(ios);
    delete broken.strings['auth.login'].localizations.vi;
    expect(
      validateCatalogs(catalogs.en, catalogs.vi, broken, mappings),
    ).toContain('iOS vi: missing, untranslated or different value auth.login');
    broken.strings['auth.login'].localizations.en.stringUnit.value = 'Wrong';
    expect(
      validateCatalogs(catalogs.en, catalogs.vi, broken, mappings),
    ).toContain('iOS en: missing, untranslated or different value auth.login');
  });
  it('fails if translated interpolation loses its placeholder', () => {
    const broken = { ...catalogs.vi, 'workspace.count': 'Không có tham số' };
    expect(validateCatalogs(catalogs.en, broken, ios, mappings)).toContain(
      'Placeholder mismatch: workspace.count',
    );
  });
  it('maps every API code to an existing bilingual key', () => {
    expect(Object.keys(apiErrorTranslationKeys).sort()).toEqual(
      [...apiErrorCodeSchema.options].sort(),
    );
    for (const key of Object.values(apiErrorTranslationKeys)) {
      expect(catalogs.en[key]).toBeTruthy();
      expect(catalogs.vi[key]).toBeTruthy();
    }
  });
  it('defines bilingual match, betting, bet, sync and role labels without domain models', () => {
    expect(statusTranslationKeys.match.upcoming).toBe('status.match.upcoming');
    expect(statusTranslationKeys.betting.locked).toBe('status.betting.locked');
    expect(statusTranslationKeys.bet.voided).toBe('status.bet.voided');
    expect(statusTranslationKeys.sync.conflict).toBe('status.sync.conflict');
    expect(roleTranslationKeys.viewer).toBe('role.viewer');
    for (const keys of Object.values(statusTranslationKeys))
      for (const key of Object.values(keys)) {
        expect(catalogs.en[key]).toBeTruthy();
        expect(catalogs.vi[key]).toBeTruthy();
      }
  });
  it('exposes a closed TranslationKey type', () => {
    const identity = (key: TranslationKey) => key;
    expect(identity('auth.login')).toBe('auth.login');
    // @ts-expect-error Unknown keys are deliberately rejected by TypeScript.
    identity('this.key.does.not.exist');
  });
});
