// The lint runs of both lint sources, without an editor. The suites of the two
// sources check the same rules in bpmn-js and in dmn-js.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import * as bpmnlint from '../../../src/bpmnlint/index.js';
import * as dmnlint from '../../../src/dmnlint/index.js';
import { DEFAULT_DEBOUNCE, createLintRunner, resolveDebounce } from '../../../src/lint/runner.js';

const ROOT = { id: 'Definitions_1' };

describe('lint runner', () => {

  let root, published, pending, createLinter, runner;

  beforeEach(() => {
    vi.useFakeTimers();

    root = ROOT;
    published = [];
    pending = [];

    createLinter = vi.fn(async () => ({
      lint: (model) => new Promise((resolve, reject) => {
        pending.push({ model, resolve, reject });
      })
    }));

    runner = createLintRunner({
      getRoot: () => root,
      createLinter,
      toFindings: (results, model) => Object.keys(results).map((rule) => `${model.id}:${rule}`),
      toFailure: (error) => `failed: ${error.message}`,
      publish: (findings) => published.push(findings),
      getFindings: () => published.at(-1) || [ 'none' ],
      debounce: 100
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  // Lets the runner reach the linter.
  const settle = () => vi.advanceTimersByTimeAsync(0);

  it('publishes the findings of a run', async () => {
    const done = runner.lint();

    await settle();

    expect(pending[0].model).toBe(ROOT);
    expect(published).toEqual([]);

    pending[0].resolve({ 'rule-a': [] });

    await expect(done).resolves.toEqual([ 'Definitions_1:rule-a' ]);

    expect(published).toEqual([ [ 'Definitions_1:rule-a' ] ]);
  });

  it('publishes an empty list without a model and creates no linter', async () => {
    root = undefined;

    await expect(runner.lint()).resolves.toEqual([]);

    expect(published).toEqual([ [] ]);
    expect(createLinter).not.toHaveBeenCalled();
  });

  it('publishes a failure before it rejects', async () => {
    const seen = runner.lint().catch((error) => [ error.message, [ ...published ] ]);

    await settle();

    pending[0].reject(new Error('synthetic'));

    await expect(seen).resolves.toEqual([ 'synthetic', [ [ 'failed: synthetic' ] ] ]);
  });

  it('creates a linter for every run, also after a failed creation', async () => {
    createLinter.mockRejectedValueOnce(new Error('no linter'));

    await expect(runner.lint()).rejects.toThrow('no linter');

    expect(published).toEqual([ [ 'failed: no linter' ] ]);

    for (let index = 0; index < 2; index++) {
      const done = runner.lint();

      await settle();

      pending[index].resolve({});

      await done;
    }

    expect(createLinter).toHaveBeenCalledTimes(3);
  });

  it('drops the result and the failure of an older run', async () => {
    const first = runner.lint();
    const second = runner.lint();
    const third = runner.lint();

    await settle();

    pending[2].resolve({ new: [] });

    await third;

    pending[0].resolve({ old: [] });
    pending[1].reject(new Error('old failure'));

    await expect(first).resolves.toEqual([ 'Definitions_1:new' ]);
    await expect(second).rejects.toThrow('old failure');

    expect(published).toEqual([ [ 'Definitions_1:new' ] ]);
  });

  it('resolves with the findings at the end of the run, also if a newer run ends right after it', async () => {
    const first = runner.lint();

    await settle();

    pending[0].resolve({ a: [] });

    await first;

    const second = runner.lint();
    const third = runner.lint();

    await settle();

    // Both runs end in the same task, the overtaken one first.
    pending[1].resolve({ b: [] });
    pending[2].resolve({ c: [] });

    await expect(second).resolves.toEqual([ 'Definitions_1:a' ]);
    await expect(third).resolves.toEqual([ 'Definitions_1:c' ]);
  });

  it('starts one run for a burst of changes, after the last one', async () => {
    runner.schedule();
    await vi.advanceTimersByTimeAsync(99);
    runner.schedule();
    await vi.advanceTimersByTimeAsync(99);

    expect(pending).toHaveLength(0);

    await vi.advanceTimersByTimeAsync(1);

    expect(pending).toHaveLength(1);

    await vi.advanceTimersByTimeAsync(1000);

    expect(pending).toHaveLength(1);
  });

  it('drops the scheduled run when it lints on demand', async () => {
    runner.schedule();
    runner.lint();

    await vi.advanceTimersByTimeAsync(1000);

    expect(pending).toHaveLength(1);
  });

  it('shows a failure in the background as a finding only', async () => {
    runner.lintInBackground();

    await settle();

    pending[0].reject(new Error('synthetic'));

    // An unhandled rejection would fail the test run.
    await settle();

    expect(published).toEqual([ [ 'failed: synthetic' ] ]);
  });

  it('reset drops every run and publishes an empty list', async () => {
    runner.lintInBackground();

    await settle();

    runner.schedule();
    runner.reset();

    pending[0].resolve({ old: [] });

    await vi.advanceTimersByTimeAsync(1000);

    expect(pending).toHaveLength(1);
    expect(published).toEqual([ [] ]);

    // The runner goes on after a reset.
    runner.schedule();

    await vi.advanceTimersByTimeAsync(100);

    expect(pending).toHaveLength(2);
  });

  it('publishes nothing any more after stop', async () => {
    const running = runner.lint();

    await settle();

    runner.schedule();
    runner.stop();

    pending[0].resolve({ old: [] });

    await running;

    runner.schedule();
    runner.reset();

    await vi.advanceTimersByTimeAsync(1000);

    expect(pending).toHaveLength(1);

    // On demand it still lints. The caller gets the error of the linter.
    const late = runner.lint();

    await settle();

    pending[1].reject(new Error('late'));

    await expect(late).rejects.toThrow('late');

    root = undefined;

    // Not what the source holds. There is no model.
    await expect(runner.lint()).resolves.toEqual([]);

    expect(published).toEqual([]);
  });
});

describe('option debounce', () => {

  it('is 300 milliseconds by default, for both sources', () => {
    expect(DEFAULT_DEBOUNCE).toBe(300);
    expect(bpmnlint.DEFAULT_DEBOUNCE).toBe(DEFAULT_DEBOUNCE);
    expect(dmnlint.DEFAULT_DEBOUNCE).toBe(DEFAULT_DEBOUNCE);

    expect(resolveDebounce(undefined, 'debounce')).toBe(300);
    expect(resolveDebounce(null, 'debounce')).toBe(300);
    expect(resolveDebounce(0, 'debounce')).toBe(0);
  });

  it.each([ -1, NaN, Infinity, '300' ])('rejects %s and names the option', (value) => {
    expect(() => resolveDebounce(value, 'options.debounce'))
      .toThrow('"options.debounce" must be a number of milliseconds that is not negative.');
  });
});
