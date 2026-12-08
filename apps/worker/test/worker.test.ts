import { expect, it, vi } from 'vitest';
import { startWorker } from '../src/worker.js';

it('starts and releases its timer on shutdown', () => {
  vi.useFakeTimers();
  const log = vi.fn();
  try {
    const worker = startWorker(log);
    expect(JSON.parse(log.mock.calls[0]![0] as string)).toEqual({
      event: 'worker.started',
      jobsRegistered: 0,
    });
    expect(vi.getTimerCount()).toBe(1);
    worker.stop();
    expect(vi.getTimerCount()).toBe(0);
    expect(JSON.parse(log.mock.calls[1]![0] as string)).toEqual({
      event: 'worker.stopped',
    });
  } finally {
    vi.useRealTimers();
  }
});
