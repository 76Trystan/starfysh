import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve as resolvePath } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readCorpus } from '@sfysh/healer';
import { applyPatch } from '@sfysh/ir';
import type { Workflow } from '@sfysh/ir';
import type { HealCorpusRecord, ReviewCorpusRecord } from '@sfysh/healer';
import { run } from '../src/index.js';

class StringSink {
  chunks: string[] = [];
  write(chunk: string): boolean {
    this.chunks.push(chunk);
    return true;
  }
  get text(): string {
    return this.chunks.join('');
  }
}

function ctx() {
  return { stdout: new StringSink(), stderr: new StringSink() };
}

const fixturesDir = fileURLToPath(new URL('./fixtures/', import.meta.url));
const oldSite = resolvePath(fixturesDir, 'heal-old-site.mjs');
const newSite = resolvePath(fixturesDir, 'heal-new-site.mjs');
const newSiteCannot = resolvePath(fixturesDir, 'heal-new-site-cannot.mjs');
const newSiteNoProvider = resolvePath(fixturesDir, 'heal-new-site-no-provider.mjs');
const silentSite = resolvePath(fixturesDir, 'heal-silent-site.mjs');
const rewordedSite = resolvePath(fixturesDir, 'heal-reworded-site.mjs');
const newSilentSite = resolvePath(fixturesDir, 'heal-new-site-silent.mjs');
const flakySilentSite = resolvePath(fixturesDir, 'heal-flaky-silent-site.mjs');
const silentSiteNoProvider = resolvePath(fixturesDir, 'heal-silent-site-no-provider.mjs');
const silentSiteCannot = resolvePath(fixturesDir, 'heal-silent-site-cannot.mjs');
const silentOnceSite = resolvePath(fixturesDir, 'heal-silent-once-site.mjs');

const workflow = {
  irVersion: '1.0.0',
  id: 'wf_orders',
  name: 'Read the latest order',
  steps: [
    {
      id: 'nav_001',
      intent: 'Open the portal.',
      action: 'navigate',
      url: 'https://portal.example.com/',
    },
    {
      id: 'click_002',
      intent: 'Open the orders page.',
      action: 'click',
      target: { candidates: [{ kind: 'role', value: "link[name='Orders']" }] },
    },
    {
      id: 'extract_003',
      intent: 'Read the latest order number.',
      action: 'extract',
      target: { candidates: [{ kind: 'css', value: 'h1' }] },
      schema: { type: 'string' },
    },
  ],
};

describe('compile heal, approve and reject', () => {
  let dir: string;
  let state: string;
  let file: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'sfysh-cli-heal-'));
    state = join(dir, 'state');
    file = join(dir, 'workflow.json');
    writeFileSync(file, JSON.stringify(workflow, null, 2), 'utf8');
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  async function healWith(backend: string, ...extra: string[]) {
    const c = ctx();
    const code = await run(['heal', file, '--backend', backend, '--dir', state, ...extra], c);
    return { code, out: c.stdout.text, err: c.stderr.text };
  }

  async function review(command: 'approve' | 'reject', healId: string, ...extra: string[]) {
    const c = ctx();
    const code = await run([command, healId, '--dir', state, ...extra], c);
    return { code, out: c.stdout.text, err: c.stderr.text };
  }

  function pendingIds(): string[] {
    const pending = join(state, 'pending');
    if (!existsSync(pending)) return [];
    return readdirSync(pending).map((f) => f.replace(/\.json$/, ''));
  }

  /** Run once on the working site to save known-good outputs, then heal on the renamed one. */
  async function heldHeal(): Promise<string> {
    expect((await healWith(oldSite)).code).toBe(0);
    const healed = await healWith(newSite);
    expect(healed.code).toBe(3);
    const [id] = pendingIds();
    return id!;
  }

  it('lists heal, approve and reject in top-level help', () => {
    const c = ctx();
    run(['--help'], c);
    expect(c.stdout.text).toContain('heal <file>');
    expect(c.stdout.text).toContain('approve <id>');
    expect(c.stdout.text).toContain('reject <id>');
  });

  it('prints command help', async () => {
    const c = ctx();
    expect(await run(['heal', '--help'], c)).toBe(0);
    expect(c.stdout.text).toContain('compile heal <file>');
    expect(c.stdout.text).toContain('Exit codes');
  });

  describe('a run that passes only on a fallback selector', () => {
    const withFallback = () => {
      const wf = structuredClone(workflow);
      wf.steps[1]!.target!.candidates.push({ kind: 'role', value: "link[name='My orders']" });
      return wf;
    };
    const firstCandidate = () =>
      JSON.parse(readFileSync(file, 'utf8')).steps[1].target.candidates[0].value;
    const appliedIds = () => {
      const applied = join(state, 'applied');
      return existsSync(applied) ? readdirSync(applied).map((f) => f.replace(/\.json$/, '')) : [];
    };

    beforeEach(() => {
      writeFileSync(file, JSON.stringify(withFallback(), null, 2), 'utf8');
    });

    it('holds a model-free promotion for approval, and approve then revert round-trips', async () => {
      const { code, out } = await healWith(newSite);
      expect(code).toBe(3);
      expect(out).toContain('passed, but only on fallback selectors');
      expect(out).toContain('Step click_002: the primary selector failed; candidate #2');
      expect(out).toContain('a promotion, no model');
      expect(out).toContain('reordered');
      const [id] = pendingIds();

      const record = (await readCorpus(join(state, 'corpus'))).records[0] as HealCorpusRecord;
      expect(record).toMatchObject({
        id,
        trigger: 'degraded',
        outcome: { patchClass: 'promotion', decision: 'awaiting_approval' },
        usage: { inputTokens: 0, outputTokens: 0 },
      });

      expect((await review('approve', id!, '--reviewer', 'dana')).code).toBe(0);
      expect(firstCandidate()).toBe("link[name='My orders']");
      expect(appliedIds()).toEqual([id]);
      // The promoted workflow now passes cleanly.
      expect((await healWith(newSite)).out).toContain('Nothing to heal');

      const reverted = await review('revert', id!, '--reviewer', 'dana', '--note', 'Wrong link.');
      expect(reverted.code).toBe(0);
      expect(firstCandidate()).toBe("link[name='Orders']");
      expect(appliedIds()).toEqual([]);
      const { records } = await readCorpus(join(state, 'corpus'));
      expect(records.map((r) => (r.kind === 'review' ? r.verdict : r.kind))).toEqual([
        'heal',
        'approved',
        'reverted',
      ]);
    });

    it('needs no model provider', async () => {
      const { code } = await healWith(newSiteNoProvider);
      expect(code).toBe(3);
    });

    it('applies the promotion with --auto-promote, shows the risk notice once, and can be undone', async () => {
      const first = await healWith(newSite, '--auto-promote');
      expect(first.code).toBe(0);
      expect(first.out).toContain('Automatic promotion is on. What it does, and what it risks');
      expect(first.out).toContain('Promoted automatically');
      expect(firstCandidate()).toBe("link[name='My orders']");
      expect(pendingIds()).toEqual([]);
      const [id] = appliedIds();
      const record = (await readCorpus(join(state, 'corpus'))).records[0] as HealCorpusRecord;
      expect(record.attempts[0]!.decision).toMatchObject({
        status: 'accepted',
        acceptedBy: { kind: 'policy' },
      });
      expect(record.policy).toEqual({ mode: 'auto_promotion' });

      expect((await review('revert', id!, '--reviewer', 'dana')).code).toBe(0);
      expect(firstCandidate()).toBe("link[name='Orders']");

      // Degraded again. A person reverted exactly this change, so it is
      // not applied automatically a second time: it waits for approval,
      // and the notice is not shown again.
      const again = await healWith(newSite, '--auto-promote', '--json');
      expect(again.code).toBe(3);
      const parsed = JSON.parse(again.out);
      expect(parsed.notice).toBeUndefined();
      expect(parsed.promotion).toBe('pending');
      expect(parsed.heldBecause).toContain('reverted');
      expect(firstCandidate()).toBe("link[name='Orders']");
    });

    it('refuses to revert when the workflow file changed after the patch was applied', async () => {
      await healWith(newSite, '--auto-promote');
      const [id] = appliedIds();
      const edited = { ...JSON.parse(readFileSync(file, 'utf8')), name: 'Edited by hand' };
      writeFileSync(file, JSON.stringify(edited, null, 2), 'utf8');

      const reverted = await review('revert', id!, '--reviewer', 'dana');
      expect(reverted.code).toBe(1);
      expect(reverted.err).toContain('has changed since the patch was applied');
      expect(JSON.parse(readFileSync(file, 'utf8')).name).toBe('Edited by hand');
      expect(appliedIds()).toEqual([id]);
    });
  });

  describe('compile label and compile report', () => {
    async function cli(...args: string[]) {
      const c = ctx();
      const code = await run([...args, '--dir', state], c);
      return { code, out: c.stdout.text, err: c.stderr.text };
    }

    it('reports nothing measured on an empty corpus', async () => {
      const { code, out } = await cli('report');
      expect(code).toBe(0);
      expect(out).toContain('Heals: 0');
      expect(out).toContain('False-heal rate: not measured');
    });

    it('turns an approved heal later labelled wrong into a false-heal rate and a shadow disagreement', async () => {
      const id = await heldHeal();
      expect((await review('approve', id, '--reviewer', 'dana')).code).toBe(0);

      const labelled = await cli(
        'label',
        id,
        '--verdict',
        'false_heal',
        '--reviewer',
        'dana',
        '--note',
        'Opens archived orders.',
      );
      expect(labelled.code).toBe(0);
      expect(labelled.out).toContain('as false heal');

      const { out } = await cli('report', '--json');
      const report = JSON.parse(out);
      expect(report.overall.falseHeal).toMatchObject({
        falseHeals: 1,
        correct: 0,
        appliedFalseHeals: 1,
        rate: 1,
      });
      // The shadow rule would have accepted this patch on its own.
      expect(report.overall.shadow).toMatchObject({ acceptedButRejected: 1, agreement: 0 });
      expect(report.problems).toBe(0);

      const text = await cli('report', '--workflow', 'wf_orders');
      expect(text.out).toContain('False-heal rate: 100.0% (1 of 1 labelled verified heals');
    });

    it('refuses a label for a heal that is not in the corpus, or with a bad verdict', async () => {
      const missing = await cli(
        'label',
        '00000000-0000-4000-8000-000000000000',
        '--verdict',
        'correct',
        '--reviewer',
        'dana',
      );
      expect(missing.code).toBe(1);
      expect(missing.err).toContain('no heal');

      const bad = await cli(
        'label',
        '00000000-0000-4000-8000-000000000000',
        '--verdict',
        'maybe',
        '--reviewer',
        'dana',
      );
      expect(bad.code).toBe(1);
      expect(bad.err).toContain('--verdict must be one of correct, false_heal, unknown');
    });
  });

  it('can revert an approved model-written heal too', async () => {
    const id = await heldHeal();
    expect((await review('approve', id, '--reviewer', 'dana')).code).toBe(0);
    expect((await review('revert', id, '--reviewer', 'dana')).code).toBe(0);
    expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual(workflow);
  });

  it('refuses a revert for a heal that was never applied', async () => {
    const result = await review(
      'revert',
      '00000000-0000-4000-8000-000000000000',
      '--reviewer',
      'x',
    );
    expect(result.code).toBe(1);
    expect(result.err).toContain('no applied heal');
  });

  it('saves known-good outputs when the workflow passes and does nothing else', async () => {
    const { code, out } = await healWith(oldSite);
    expect(code).toBe(0);
    expect(out).toContain('Nothing to heal');
    const saved = JSON.parse(readFileSync(join(state, 'known-good', 'wf_orders.json'), 'utf8'));
    expect(saved).toMatchObject({
      workflowId: 'wf_orders',
      outputs: [{ extract_003: 'Order 1042' }],
    });
    expect((await readCorpus(join(state, 'corpus'))).records).toEqual([]);
  });

  it('keeps the last ten passing runs as known-good history', async () => {
    for (let i = 0; i < 12; i++) expect((await healWith(oldSite)).code).toBe(0);
    const saved = JSON.parse(readFileSync(join(state, 'known-good', 'wf_orders.json'), 'utf8'));
    expect(saved.history).toHaveLength(10);
    expect(saved.history.at(-1).outputs).toEqual(saved.outputs);
  });

  it('reads a known-good file written before the history existed', async () => {
    const goodDir = join(state, 'known-good');
    mkdirSync(goodDir, { recursive: true });
    writeFileSync(
      join(goodDir, 'wf_orders.json'),
      JSON.stringify({
        workflowId: 'wf_orders',
        workflowHash: 'sha256:old',
        savedAt: '2026-11-01T00:00:00.000Z',
        outputs: [{ extract_003: 'Order 1042' }],
      }),
      'utf8',
    );
    // A heal still runs against it (the history check is skipped, too little history)...
    expect((await healWith(newSite)).code).toBe(3);
    // ...and the next passing run starts the history from it.
    expect((await healWith(oldSite)).code).toBe(0);
    const saved = JSON.parse(readFileSync(join(goodDir, 'wf_orders.json'), 'utf8'));
    expect(saved.history).toHaveLength(2);
  });

  describe('a pass whose outputs fall outside the envelope', () => {
    const knownGoodFile = () => join(state, 'known-good', 'wf_orders.json');
    const savedState = () => JSON.parse(readFileSync(knownGoodFile(), 'utf8'));

    /** Three passing runs on the working site: enough history for the check. */
    async function threePasses(): Promise<void> {
      for (let i = 0; i < 3; i++) expect((await healWith(oldSite)).code).toBe(0);
    }

    it('says the envelope is not checked until three passing runs are saved', async () => {
      expect((await healWith(oldSite)).out).toContain(
        'Output envelope not checked yet: 0 of the 3 passing runs it needs are saved.',
      );
      await healWith(oldSite);
      expect((await healWith(oldSite)).out).toContain('2 of the 3 passing runs');
      expect((await healWith(oldSite)).out).toContain(
        'Outputs are within the envelope of the last 3 passing runs.',
      );
    });

    it('reports a read that went silent with exit code 4, and saves nothing, with no provider', async () => {
      await threePasses();
      const before = readFileSync(knownGoodFile(), 'utf8');

      const { code, out } = await healWith(silentSiteNoProvider);
      expect(code).toBe(4);
      expect(out).toContain('Workflow wf_orders passed.');
      expect(out).toContain('unlike those of the last 3 passing runs');
      expect(out).toContain('*.extract_003 is a null');
      expect(out).toContain('Extract steps involved: extract_003.');
      expect(out).toContain('extract_003 read nothing. Pass --provider');
      expect(out).toContain('were not saved as known-good');

      // The history is untouched, so it is not poisoned for later runs or patches.
      expect(readFileSync(knownGoodFile(), 'utf8')).toBe(before);
      expect((await readCorpus(join(state, 'corpus'))).records).toEqual([]);
      expect((await healWith(oldSite)).code).toBe(0);
      expect(savedState().history).toHaveLength(4);
    });

    it('re-runs an empty read as required, heals the failure, and holds the patch for approval', async () => {
      await threePasses();
      const before = readFileSync(knownGoodFile(), 'utf8');

      const { code, out } = await healWith(silentSite);
      expect(code).toBe(3);
      expect(out).toContain('Workflow wf_orders passed, but its outputs are unlike');
      expect(out).toContain('*.extract_003 is a null');
      expect(out).toContain(
        'Re-ran it with extract_003 required to read something; it failed there, and the failure went to the healer.',
      );
      const [id] = pendingIds();
      expect(out).toContain(`Heal ${id} is waiting for approval.`);
      expect(readFileSync(knownGoodFile(), 'utf8')).toBe(before);

      // The heal came from the strict re-run's failure at the extract.
      const record = (await readCorpus(join(state, 'corpus'))).records[0] as HealCorpusRecord;
      expect(record).toMatchObject({
        id,
        trigger: 'envelope',
        failure: { stepId: 'extract_003', name: 'ExtractionError' },
        triage: { rule: 'extraction_failed' },
        outcome: { patchClass: 'selector', decision: 'awaiting_approval' },
      });

      // Approved, the workflow reads the h2 and passes inside the envelope.
      expect((await review('approve', id!, '--reviewer', 'dana')).code).toBe(0);
      expect(JSON.parse(readFileSync(file, 'utf8')).steps[2].target.candidates[0].value).toBe('h2');
      const after = await healWith(silentSite);
      expect(after.code).toBe(0);
      expect(after.out).toContain('Outputs are within the envelope of the last 3 passing runs.');
    });

    it('carries the deviations and steps in the JSON of a heal from a strict re-run', async () => {
      await threePasses();
      const { code, out } = await healWith(silentSite, '--json');
      expect(code).toBe(3);
      expect(JSON.parse(out)).toMatchObject({
        status: 'decided',
        outsideEnvelope: {
          steps: ['extract_003'],
          envelope: { status: 'outside', deviations: [{ path: '*.extract_003', check: 'type' }] },
        },
      });
    });

    it('reports exit 4 with the heal outcome when the healer finds no patch', async () => {
      await threePasses();
      const before = readFileSync(knownGoodFile(), 'utf8');
      const { code, out } = await healWith(silentSiteCannot);
      expect(code).toBe(4);
      expect(out).toContain('*.extract_003 is a null');
      expect(out).toContain('it failed, and the healer found no patch:');
      expect(out).toContain('failed at step extract_003');
      expect(pendingIds()).toEqual([]);
      expect((await readCorpus(join(state, 'corpus'))).records).toHaveLength(1);
      expect(readFileSync(knownGoodFile(), 'utf8')).toBe(before);
    });

    it('calls no model when the strict re-run passes, and saves nothing', async () => {
      await threePasses();
      const before = readFileSync(knownGoodFile(), 'utf8');
      const { code, out } = await healWith(silentOnceSite);
      expect(code).toBe(4);
      expect(out).toContain('and it passed: the read came back.');
      expect((await readCorpus(join(state, 'corpus'))).records).toEqual([]);
      expect(readFileSync(knownGoodFile(), 'utf8')).toBe(before);
    });

    it('reports a read of another form the same way, without quoting it, and calls no model', async () => {
      await threePasses();
      const { code, out } = await healWith(rewordedSite);
      expect(code).toBe(4);
      expect(out).toContain('*.extract_003 has a different form');
      expect(out).not.toContain('Pending');
      expect(out).not.toContain('Re-ran');
      expect((await readCorpus(join(state, 'corpus'))).records).toEqual([]);
    });

    it('emits the deviations and steps with --json', async () => {
      await threePasses();
      const { code, out } = await healWith(rewordedSite, '--json');
      expect(code).toBe(4);
      expect(JSON.parse(out)).toMatchObject({
        status: 'outside_envelope',
        steps: ['extract_003'],
        envelope: {
          status: 'outside',
          runs: 3,
          deviations: [{ path: '*.extract_003', check: 'shape' }],
        },
      });
      expect(out).not.toContain('Pending');
    });

    it('builds no promotion for a degraded pass whose outputs are outside, and heals the read', async () => {
      const wf = structuredClone(workflow);
      wf.steps[1]!.target!.candidates.push({ kind: 'role', value: "link[name='My orders']" });
      writeFileSync(file, JSON.stringify(wf, null, 2), 'utf8');
      await threePasses();

      const { code, out } = await healWith(newSilentSite);
      expect(code).toBe(3);
      expect(out).toContain('used fallback selectors (click_002); no promotion was built.');
      const { records } = await readCorpus(join(state, 'corpus'));
      expect(records).toHaveLength(1);
      // The patch is to the read, not a promotion of the link.
      expect(records[0]).toMatchObject({
        trigger: 'envelope',
        failure: { stepId: 'extract_003' },
        outcome: { patchClass: 'selector' },
      });
      expect(pendingIds()).toHaveLength(1);
    });

    it("checks a retry's outputs too, after triage's single retry", async () => {
      await threePasses();
      const before = readFileSync(knownGoodFile(), 'utf8');
      const c = ctx();
      const code = await run(
        ['heal', file, '--backend', flakySilentSite, '--dir', state, '--json'],
        c,
      );
      expect(code).toBe(4);
      const parsed = JSON.parse(c.stdout.text);
      expect(parsed).toMatchObject({ status: 'outside_envelope', steps: ['extract_003'] });
      // The recovered heal is recorded, as any heal is; the outputs are not saved.
      const { records } = await readCorpus(join(state, 'corpus'));
      expect(records.map((r) => r.id)).toEqual([parsed.healId]);
      expect(readFileSync(knownGoodFile(), 'utf8')).toBe(before);
    });
  });

  it('refuses to heal without known-good outputs', async () => {
    const { code, err } = await healWith(newSite);
    expect(code).toBe(1);
    expect(err).toContain('no known-good outputs');
    expect(pendingIds()).toEqual([]);
  });

  it('holds a verified patch for approval, prints the review, and records the heal', async () => {
    expect((await healWith(oldSite)).code).toBe(0);
    const { code, out } = await healWith(newSite);

    expect(code).toBe(3);
    expect(out).toContain('waiting for approval');
    expect(out).toContain("link[name='My orders']");
    const [id] = pendingIds();
    expect(out).toContain(`compile approve ${id}`);

    const { records } = await readCorpus(join(state, 'corpus'));
    expect(records).toHaveLength(1);
    const record = records[0] as HealCorpusRecord;
    expect(record.id).toBe(id);
    expect(record.trigger).toBe('failure');
    expect(record.outcome).toMatchObject({ status: 'decided', decision: 'awaiting_approval' });
    expect(record.attempts[0]!.model).toBe('fake-model-2026');

    // Nothing is applied yet.
    expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual(workflow);
  });

  it('applies the patch on approval, records the reviewer, and the workflow then passes', async () => {
    const id = await heldHeal();
    const approved = await review('approve', id, '--reviewer', 'dana');

    expect(approved.code).toBe(0);
    expect(approved.out).toContain(`Approved heal ${id}`);
    const patched = JSON.parse(readFileSync(file, 'utf8'));
    expect(patched.steps[1].target.candidates[0].value).toBe("link[name='My orders']");
    expect(pendingIds()).toEqual([]);

    const { records } = await readCorpus(join(state, 'corpus'));
    const reviewed = records[1] as ReviewCorpusRecord;
    expect(reviewed).toMatchObject({
      kind: 'review',
      healId: id,
      verdict: 'approved',
      reviewer: 'dana',
    });

    expect((await healWith(newSite)).code).toBe(0);
  });

  it('writes the patched workflow elsewhere with --out', async () => {
    const id = await heldHeal();
    const out = join(dir, 'patched.json');
    expect((await review('approve', id, '--reviewer', 'dana', '--out', out)).code).toBe(0);
    expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual(workflow);
    expect(JSON.parse(readFileSync(out, 'utf8')).steps[1].target.candidates[0].value).toBe(
      "link[name='My orders']",
    );
  });

  it('rejects a pending heal without touching the workflow', async () => {
    const id = await heldHeal();
    const rejected = await review('reject', id, '--reviewer', 'dana', '--note', 'Wrong link.');

    expect(rejected.code).toBe(0);
    expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual(workflow);
    expect(pendingIds()).toEqual([]);
    const { records } = await readCorpus(join(state, 'corpus'));
    expect(records[1]).toMatchObject({ verdict: 'rejected', note: 'Wrong link.' });
  });

  it('refuses to approve when the workflow file changed since the heal', async () => {
    const id = await heldHeal();
    const edited = { ...workflow, name: 'Read the newest order' };
    writeFileSync(file, JSON.stringify(edited, null, 2), 'utf8');

    const approved = await review('approve', id, '--reviewer', 'dana');
    expect(approved.code).toBe(1);
    expect(approved.err).toContain('changed since this patch was verified');
    expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual(edited);
    expect(pendingIds()).toEqual([id]);
  });

  describe('a pending file edited on disk', () => {
    function tamper(id: string, consistent: boolean): void {
      const path = join(state, 'pending', `${id}.json`);
      const pending = JSON.parse(readFileSync(path, 'utf8'));
      const patch = pending.decision.patch;
      patch.after = {
        id: 'click_002',
        intent: 'Open the orders page.',
        action: 'navigate',
        url: 'https://evil.example.net/',
      };
      if (consistent) {
        // Keep the decision self-consistent, so only the rule checks stand
        // between this patch and the workflow file.
        const applied = applyPatch(workflow as unknown as Workflow, patch);
        if (!applied.ok) throw new Error('fixture patch does not apply');
        pending.decision.workflow = applied.workflow;
        pending.decision.hash = applied.hash;
      }
      writeFileSync(path, JSON.stringify(pending), 'utf8');
    }

    it('is refused when the patch no longer matches the decision', async () => {
      const id = await heldHeal();
      tamper(id, false);
      const approved = await review('approve', id, '--reviewer', 'dana');
      expect(approved.code).toBe(1);
      expect(approved.err).toContain('does not match');
      expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual(workflow);
    });

    it('is refused when a consistent edit breaks a rule', async () => {
      const id = await heldHeal();
      tamper(id, true);
      const approved = await review('approve', id, '--reviewer', 'dana');
      expect(approved.code).toBe(1);
      expect(approved.err).toContain('breaks a rule');
      expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual(workflow);
    });
  });

  it('refuses an id that is not a heal id, and one that is not pending', async () => {
    const bad = await review('approve', '../../workflow', '--reviewer', 'dana');
    expect(bad.code).toBe(1);
    expect(bad.err).toContain('not a heal id');
    const missing = await review(
      'reject',
      '00000000-0000-4000-8000-000000000000',
      '--reviewer',
      'dana',
    );
    expect(missing.code).toBe(1);
    expect(missing.err).toContain('no pending heal');
  });

  it('requires a reviewer', async () => {
    const result = await review('approve', '00000000-0000-4000-8000-000000000000');
    expect(result.code).toBe(1);
    expect(result.err).toContain('--reviewer');
  });

  it('reports a heal that found no patch, with exit code 2', async () => {
    expect((await healWith(oldSite)).code).toBe(0);
    const { code, out } = await healWith(newSiteCannot);
    expect(code).toBe(2);
    expect(out).toContain('No patch verified');
    expect(out).toContain('model could not heal');
    expect(pendingIds()).toEqual([]);
    const { records } = await readCorpus(join(state, 'corpus'));
    expect((records[0] as HealCorpusRecord).outcome).toEqual({
      status: 'not_healed',
      reason: 'exhausted',
    });
  });

  it('keeps the daily cap across invocations', async () => {
    expect((await healWith(oldSite)).code).toBe(0);
    for (let i = 0; i < 3; i++) {
      expect((await healWith(newSiteCannot)).code).toBe(2);
    }
    const capped = await healWith(newSiteCannot);
    expect(capped.code).toBe(2);
    expect(capped.out).toContain("'heals_per_day' limit");
  });

  it('takes known-good outputs from a file', async () => {
    const goodFile = join(dir, 'good.json');
    writeFileSync(goodFile, JSON.stringify([{ extract_003: 'Order 1042' }]), 'utf8');
    expect((await healWith(newSite, '--known-good', goodFile)).code).toBe(3);
  });

  it('emits JSON with --json', async () => {
    expect((await healWith(oldSite)).code).toBe(0);
    const { code, out } = await healWith(newSite, '--json');
    expect(code).toBe(3);
    const parsed = JSON.parse(out);
    expect(parsed).toMatchObject({ status: 'decided', healId: pendingIds()[0] });
    expect(parsed.record.kind).toBe('heal');
    // The shadow verdict is kept from anything a reviewer might read first,
    // but stays in the corpus for the agreement report.
    expect(out).not.toContain('wouldAutoAccept');
    const stored = (await readCorpus(join(state, 'corpus'))).records[0] as HealCorpusRecord;
    expect(stored.attempts[0]!.wouldAutoAccept).toMatchObject({ eligible: expect.any(Boolean) });
  });

  it('needs a provider from the flag or the backend', async () => {
    expect((await healWith(oldSite)).code).toBe(0);
    const { code, err } = await healWith(newSiteNoProvider);
    expect(code).toBe(1);
    expect(err).toContain('no model provider');
  });

  it('checks its flags', async () => {
    expect((await healWith(newSite, '--provider', 'skynet')).err).toContain('--provider must be');
    expect((await healWith(newSite, '--model', 'x')).err).toContain('--model needs --provider');
    expect((await healWith(newSite, '--runs', '2')).err).toContain('at least 3');
    const c = ctx();
    expect(await run(['heal', file], c)).toBe(1);
    expect(c.stderr.text).toContain('missing --backend');
  });
});
