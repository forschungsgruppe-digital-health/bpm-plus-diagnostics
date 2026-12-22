// @vitest-environment node
//
// The peer version matrix (K5). test/matrix.json is the single source.
// package.json has to follow it.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import { describe, expect, inject, it } from 'vitest';

import {
  ROOT,
  checkInstalled,
  companionsOf,
  installedVersion,
  loadMatrix,
  nestedCopies,
  specsOf,
  versionsOf
} from '../../tools/peer-matrix.mjs';

const pkg = JSON.parse(readFileSync(resolve(ROOT, 'package.json'), 'utf8'));
const matrix = loadMatrix();

// One-year compatibility baseline of issue #4 (versions published on or before 2025-12-21).
// The baseline table of the maintainers has no entry for dmnlint. Its newest
// version from before that date is 0.2.0. See docs/testing.md.
const BASELINE = {
  'diagram-js': '15.4.0',
  'bpmn-js': '18.9.1',
  'dmn-js': '17.5.0',
  '@bpmn-io/properties-panel': '3.35.1',
  'bpmn-js-properties-panel': '5.45.0',
  'dmn-js-properties-panel': '3.9.0',
  'bpmn-js-bpmnlint': '0.23.0',
  'bpmnlint': '11.7.2',
  'dmnlint': '0.2.0'
};

describe('peer version matrix', () => {

  it('defines the sets lowest and latest', () => {
    expect(matrix.sets).toEqual([ 'lowest', 'latest' ]);
  });

  it('covers exactly the peerDependencies', () => {
    expect(Object.keys(matrix.peers).sort()).toEqual(Object.keys(pkg.peerDependencies).sort());
  });

  it('uses the one-year baseline as the lowest set', () => {
    expect(versionsOf(matrix, 'lowest')).toMatchObject(BASELINE);
  });

  for (const [ peer, { lowest, latest } ] of Object.entries(matrix.peers)) {

    it(`${peer}: the peer range starts at the lowest version`, () => {
      expect(pkg.peerDependencies[peer]).toBe(`>=${lowest}`);
    });

    it(`${peer}: the devDependency installs the latest version by default`, () => {
      expect(pkg.devDependencies[peer]).toBe(`^${latest}`);
    });
  }

  it('builds exact npm specs', () => {
    expect(specsOf(matrix, 'lowest')).toContain('bpmn-js@18.9.1');
    expect(specsOf(matrix, 'lowest')).toHaveLength(
      Object.keys(matrix.peers).length + Object.keys(companionsOf(matrix, 'lowest')).length
    );
  });

  it('pins the view packages of dmn-js to the version of dmn-js', () => {
    const views = [
      'dmn-js-drd',
      'dmn-js-shared',
      'dmn-js-decision-table',
      'dmn-js-literal-expression',
      'dmn-js-boxed-expression'
    ];

    for (const set of matrix.sets) {
      const companions = companionsOf(matrix, set);

      for (const view of views) {
        expect(companions[view], `${view} in ${set}`).toBe(matrix.peers['dmn-js'][set]);
      }

      expect(specsOf(matrix, set)).toContain(`dmn-js-drd@${matrix.peers['dmn-js'][set]}`);
    }
  });

  it('skips a companion that has no version for a set', () => {
    const partial = {
      sets: [ 'lowest', 'latest' ],
      peers: { 'dmn-js': { lowest: '17.5.0', latest: '18.2.0' } },
      companions: { ids: { lowest: '1.0.5' } }
    };

    expect(specsOf(partial, 'lowest')).toEqual([ 'dmn-js@17.5.0', 'ids@1.0.5' ]);
    expect(specsOf(partial, 'latest')).toEqual([ 'dmn-js@18.2.0' ]);
  });

  it('rejects a companion with a range and a companion that is a peer', () => {
    const range = { sets: [ 'lowest' ], peers: {}, companions: { ids: { lowest: '^1.0.5' } } };
    const peer = {
      sets: [ 'lowest' ],
      peers: { 'dmn-js': { lowest: '17.5.0' } },
      companions: { 'dmn-js': { lowest: '17.5.0' } }
    };

    expect(() => companionsOf(range, 'lowest')).toThrow(/no exact version/);
    expect(() => companionsOf(peer, 'lowest')).toThrow(/already a peer/);
    expect(() => companionsOf(range, 'oldest')).toThrow(/unknown matrix set/);
  });

  it('rejects an unknown set', () => {
    expect(() => versionsOf(matrix, 'oldest')).toThrow(/unknown matrix set "oldest"/);
  });

  it('rejects a set with a range instead of an exact version', () => {
    const broken = { sets: [ 'lowest' ], peers: { 'bpmn-js': { lowest: '^18.9.1' } } };

    expect(() => versionsOf(broken, 'lowest')).toThrow(/no exact version/);
  });

  it('reports mismatches between a set and the installed versions', () => {
    const expected = { ...versionsOf(matrix, 'lowest'), ...companionsOf(matrix, 'lowest') };
    const none = () => [];

    const lookup = (name) => {
      if (name === 'bpmn-js') {
        return '18.0.0';
      }

      return name === 'dmn-js' || name === 'dmn-js-drd' ? null : expected[name];
    };

    expect(checkInstalled(matrix, 'lowest', lookup, none)).toEqual([
      'bpmn-js: expected 18.9.1, found 18.0.0',
      'dmn-js: expected 17.5.0, found nothing',
      'dmn-js-drd: expected 17.5.0, found nothing'
    ]);
    expect(checkInstalled(matrix, 'lowest', (name) => expected[name], none)).toEqual([]);
  });

  it('reports a second copy of a peer in another version', () => {
    const expected = { ...versionsOf(matrix, 'lowest'), ...companionsOf(matrix, 'lowest') };
    const lookup = (name) => expected[name];

    const nested = (names) => {
      expect(names).toEqual(Object.keys(matrix.peers));

      return [
        { name: 'diagram-js', version: '15.30.1', path: 'node_modules/dmn-js-drd/node_modules/diagram-js' },
        { name: 'bpmn-js', version: '18.9.1', path: 'node_modules/some-host/node_modules/bpmn-js' }
      ];
    };

    expect(checkInstalled(matrix, 'lowest', lookup, nested)).toEqual([
      'diagram-js: expected 15.4.0 only, found a second copy 15.30.1 in node_modules/dmn-js-drd/node_modules/diagram-js'
    ]);
  });

  it('finds nested copies in node_modules, also below a scope', () => {
    const root = mkdtempSync(join(tmpdir(), 'bpd-matrix-'));

    const add = (path, version) => {
      mkdirSync(join(root, path), { recursive: true });
      writeFileSync(join(root, path, 'package.json'), JSON.stringify({ version }));
    };

    try {
      add('node_modules/diagram-js', '15.4.0');
      add('node_modules/dmn-js-drd', '17.13.0');
      add('node_modules/dmn-js-drd/node_modules/diagram-js', '15.30.1');
      add('node_modules/@scope/host', '1.0.0');
      add('node_modules/@scope/host/node_modules/@bpmn-io/properties-panel', '3.62.0');

      expect(nestedCopies([ 'diagram-js', '@bpmn-io/properties-panel' ], root).sort((a, b) => a.name.localeCompare(b.name))).toEqual([
        {
          name: '@bpmn-io/properties-panel',
          version: '3.62.0',
          path: join('node_modules', '@scope', 'host', 'node_modules', '@bpmn-io', 'properties-panel')
        },
        {
          name: 'diagram-js',
          version: '15.30.1',
          path: join('node_modules', 'dmn-js-drd', 'node_modules', 'diagram-js')
        }
      ]);
      expect(nestedCopies([ 'diagram-js' ], join(root, 'missing'))).toEqual([]);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('has every peer installed for the tests', () => {
    for (const peer of Object.keys(matrix.peers)) {
      expect(installedVersion(peer), peer).toMatch(/^\d+\.\d+\.\d+/);
    }
  });

  it('has one diagram-js for all editors', () => {

    // A second copy means that a part of the editors, for example the DRD of
    // dmn-js, runs against another diagram-js than the one the tests name.
    expect(nestedCopies([ 'diagram-js' ]).filter(({ version }) => version !== installedVersion('diagram-js'))).toEqual([]);
  });

  it('provides the installed versions to the tests', () => {
    const peers = inject('peers');

    for (const peer of Object.keys(matrix.peers)) {
      expect(peers[peer]).toBe(installedVersion(peer));
    }
  });

  it('runs against the requested set if BPD_PEER_SET is given', () => {
    const peerSet = inject('peerSet');

    expect(peerSet).toBe(process.env.BPD_PEER_SET || null);

    if (peerSet) {
      expect(checkInstalled(matrix, peerSet)).toEqual([]);
    }
  });
});
