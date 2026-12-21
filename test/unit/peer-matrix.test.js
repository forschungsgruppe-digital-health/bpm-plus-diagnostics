// @vitest-environment node
//
// The peer version matrix (K5). test/matrix.json is the single source.
// package.json has to follow it.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, inject, it } from 'vitest';

import {
  ROOT,
  checkInstalled,
  installedVersion,
  loadMatrix,
  specsOf,
  versionsOf
} from '../../tools/peer-matrix.mjs';

const pkg = JSON.parse(readFileSync(resolve(ROOT, 'package.json'), 'utf8'));
const matrix = loadMatrix();

// One-year compatibility baseline of issue #4 (versions published on or before 2025-12-21).
// dmnlint has no entry in the baseline table. See docs/testing.md.
const BASELINE = {
  'diagram-js': '15.4.0',
  'bpmn-js': '18.9.1',
  'dmn-js': '17.5.0',
  '@bpmn-io/properties-panel': '3.35.1',
  'bpmn-js-properties-panel': '5.45.0',
  'dmn-js-properties-panel': '3.9.0',
  'bpmn-js-bpmnlint': '0.23.0',
  'bpmnlint': '11.7.2'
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
    expect(specsOf(matrix, 'lowest')).toHaveLength(Object.keys(matrix.peers).length);
  });

  it('rejects an unknown set', () => {
    expect(() => versionsOf(matrix, 'oldest')).toThrow(/unknown matrix set "oldest"/);
  });

  it('rejects a set with a range instead of an exact version', () => {
    const broken = { sets: [ 'lowest' ], peers: { 'bpmn-js': { lowest: '^18.9.1' } } };

    expect(() => versionsOf(broken, 'lowest')).toThrow(/no exact version/);
  });

  it('reports mismatches between a set and the installed versions', () => {
    const lookup = (peer) => (peer === 'bpmn-js' ? '18.0.0' : peer === 'dmn-js' ? null : matrix.peers[peer].lowest);

    expect(checkInstalled(matrix, 'lowest', lookup)).toEqual([
      'bpmn-js: expected 18.9.1, found 18.0.0',
      'dmn-js: expected 17.5.0, found nothing'
    ]);
    expect(checkInstalled(matrix, 'lowest', (peer) => matrix.peers[peer].lowest)).toEqual([]);
  });

  it('has every peer installed for the tests', () => {
    for (const peer of Object.keys(matrix.peers)) {
      expect(installedVersion(peer), peer).toMatch(/^\d+\.\d+\.\d+/);
    }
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
