import { expect, it } from 'vitest';
import { readApiConfig, readDatabaseConfig } from '../src/index.js';

it('provides local defaults and parses environment overrides', () => {
  expect(readApiConfig({}).API_PORT).toBe(3000);
  expect(
    readApiConfig({ API_PORT: '4000', API_HOST: '0.0.0.0' }).API_PORT,
  ).toBe(4000);
});
it.each(['0', '-1', '65536', 'abc', '3.5', ''])(
  'rejects invalid API_PORT %s',
  (port) => {
    expect(() => readApiConfig({ API_PORT: port })).toThrow();
  },
);

it('requires a PostgreSQL URL for the API process', () => {
  expect(() => readDatabaseConfig({})).toThrow();
  expect(() =>
    readDatabaseConfig({ DATABASE_URL: 'https://example.test' }),
  ).toThrow();
  expect(
    readDatabaseConfig({
      DATABASE_URL: 'postgresql://user:password@localhost:5432/test',
    }).DATABASE_URL,
  ).toContain('postgresql:');
});
