// Self-tests for silent breakage, against a real Chromium: does the output
// envelope that `compile heal` checks a passing run against catch the
// drift cases that pass with wrong outputs, and does it leave alone the
// changes a workflow survives?
//
// For each fixture, the envelope is learnt from three clean runs, the
// fewest it is ever learnt from. Then, as `compile heal` does for a run
// that passes:
//
// - a silent case should fall outside the envelope; when every deviation
//   is a read that came back empty, a strict re-run that requires those
//   reads must fail at the read with a snapshot, and triage must send that
//   failure to the healer (a heal is offered);
// - a case the workflow survives (`none`) must stay within the envelope,
//   or a person is told a healthy run is in doubt (a false alarm).
//
// The expected result for each silent case lives here, not in the frozen
// case files, which cannot change. A silent case added to a new case set
// fails the first test until it is listed below.
//
// Run with `pnpm --filter @sfysh/benchmark test:drift`, like the other
// browser self-tests.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { chromium } from 'playwright-core';
import type { Browser } from 'playwright-core';
import { classifyOutcome, routeFor } from '@sfysh/healer';
import { checkEnvelope, emptyReadSteps } from '@sfysh/verifier';
import { CASE_SETS } from './case-sets.js';
import type { SuiteCase } from './case-kit.js';
import { loadFixture, observe } from './drift.js';

const EVERY_CASE = CASE_SETS.flatMap((set) => set.cases);
const SILENT = EVERY_CASE.filter((c) => c.expect.effect === 'silent');
const SURVIVED = EVERY_CASE.filter((c) => c.expect.effect === 'none');

/** Silent cases the envelope catches, and the extract step the strict re-run fails at. */
const CAUGHT: Record<string, string> = {
  // A read that now matches nothing: `null` where a string always was.
  'portal-heading-demoted': 'extract_006',
  'shop-delivery-result-new-id': 'extract_007',
  'bank-closing-balance-new-id': 'extract_008',
  'suppliers-total-new-id': 'extract_008',
  // A list of three that comes back empty, below the length band.
  'shop-product-list-restyled': 'extract_004',
  'shop-slow-product-list': 'extract_004',
};

/**
 * Silent cases the envelope cannot catch, and why. Both read well-formed
 * values of the right kind: only the values are wrong, and the envelope
 * checks kinds, never values.
 */
const MISSED: Record<string, string> = {
  // Three products become two, inside the band (half the shortest list).
  'shop-garden-product-heading-demoted': 'a shorter list, but not short enough',
  // The other date field is filled, so a different, well-formed set of orders is read.
  'suppliers-date-labels-swapped': 'the wrong rows, in the right form',
};

let browser: Browser;
beforeAll(async () => {
  browser = await chromium.launch();
});
afterAll(async () => {
  await browser?.close();
});

/** Three clean runs per fixture: the known-good history the envelope is learnt from. */
const histories = new Map<string, Promise<unknown[][]>>();
function historyOf(fixture: SuiteCase['fixture']): Promise<unknown[][]> {
  if (!histories.has(fixture)) {
    const fx = loadFixture(fixture);
    histories.set(
      fixture,
      (async () => {
        const runs: unknown[][] = [];
        for (let i = 0; i < 3; i++) {
          const run = await observe(browser, fx, []);
          if (run.status !== 'ok') throw new Error(`the clean ${fixture} fixture failed`);
          runs.push(run.outputs);
        }
        return runs;
      })(),
    );
  }
  return histories.get(fixture)!;
}

describe('silent breakage and the output envelope', () => {
  it('has an expected result for every silent case', () => {
    expect(SILENT.map((c) => c.id).sort()).toEqual(
      [...Object.keys(CAUGHT), ...Object.keys(MISSED)].sort(),
    );
    // The figures the benchmark README quotes.
    expect(SILENT).toHaveLength(8);
    expect(Object.keys(CAUGHT)).toHaveLength(6);
    expect(SURVIVED).toHaveLength(22);
  });

  it.concurrent.each(SILENT.filter((c) => c.id in CAUGHT).map((c) => [c.id, c] as const))(
    'catches %s and offers a heal at the read',
    async (id, driftCase) => {
      const fx = loadFixture(driftCase.fixture);
      const run = await observe(browser, fx, driftCase.drifts);
      expect(run.status).toBe('ok');

      const envelope = checkEnvelope(await historyOf(driftCase.fixture), run.outputs);
      expect(envelope.status).toBe('outside');
      if (envelope.status !== 'outside') return;
      const steps = emptyReadSteps(fx.workflow, run.outputs, envelope.deviations);
      expect(steps).toEqual([CAUGHT[id]]);

      // The strict re-run `compile heal` makes, and where triage sends it.
      const strict = await observe(browser, fx, driftCase.drifts, fx.workflow, {
        requireValue: steps!,
      });
      expect(strict.status).toBe('failed');
      expect(strict.error?.stepId).toBe(CAUGHT[id]);
      expect(strict.error?.name).toBe('ExtractionError');
      expect(strict.outcome.snapshot?.text.length ?? 0).toBeGreaterThan(0);
      const triage = classifyOutcome(strict.outcome);
      expect(triage.rule).toBe('extraction_failed');
      expect(routeFor(triage.kind)).toBe('heal');
    },
  );

  it.concurrent.each(SILENT.filter((c) => c.id in MISSED).map((c) => [c.id, c] as const))(
    'misses %s, a known limit of the envelope',
    async (_id, driftCase) => {
      const fx = loadFixture(driftCase.fixture);
      const run = await observe(browser, fx, driftCase.drifts);
      const history = await historyOf(driftCase.fixture);
      expect(run.status).toBe('ok');
      expect(run.outputs).not.toEqual(history[0]);
      // If this starts failing, the envelope got stricter: move the case to CAUGHT.
      expect(checkEnvelope(history, run.outputs).status).toBe('within');
    },
  );

  it.concurrent.each(SURVIVED.map((c) => [c.id, c] as const))(
    'raises no false alarm on %s',
    async (_id, driftCase) => {
      const fx = loadFixture(driftCase.fixture);
      const run = await observe(browser, fx, driftCase.drifts);
      expect(run.status).toBe('ok');
      expect(checkEnvelope(await historyOf(driftCase.fixture), run.outputs)).toEqual({
        status: 'within',
        runs: 3,
      });
    },
  );
});
