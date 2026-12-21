// The producer example for `medicalTerminology.error` (issue #10).
//
// The terminology extension is not installed here. The tests fire its event
// with a synthetic payload. All hosts and provider ids are synthetic.
import { afterEach, describe, expect, it, vi } from 'vitest';

import Diagram from 'diagram-js';

import BpmPlusDiagnosticsModule, {
  CHANGED_EVENT,
  NOTIFY_EVENT,
  SERVICE_NAME,
  createDiagnosticsStore,
  normalizeFinding
} from '../../../src/core/index.js';

import MedicalTerminologyDiagnosticsModule, {
  DIAGNOSTICS_SERVICE,
  KINDS,
  MedicalTerminologyDiagnostics,
  PRODUCER_SERVICE,
  SOURCE,
  TERMINOLOGY_ERROR_EVENT,
  classifyTerminologyError,
  keyOf,
  toFinding
} from '../../../examples/producers/medical-terminology.js';

import { bootstrapBpmnModeler, createContainer, simpleBpmn } from '../../helpers/index.js';

const HOST = 'tx.example.org';

/**
 * A stand-in for `TerminologyRequestError`. The class is not exported by the
 * extension, so a producer sees these fields only.
 */
function requestError(kind, { host = HOST, status } = {}) {
  const error = new Error(`Synthetic terminology failure (${kind}).`);

  error.name = 'TerminologyRequestError';
  error.kind = kind;
  error.host = host;

  if (status !== undefined) {
    error.status = status;
  }

  return error;
}

function payload(error, overrides = {}) {
  return {
    element: { id: 'Task_1' },
    error,
    operation: 'search',
    providerId: 'synthetic-provider',
    ...overrides
  };
}

// One row per kind. `server` has two rows, because its status decides.
const CASES = [
  { kind: 'network', banner: true, severity: 'warning' },
  { kind: 'timeout', banner: true, severity: 'warning' },
  { kind: 'server', status: 500, banner: true, severity: 'warning' },
  { kind: 'server', status: 503, banner: true, severity: 'warning' },
  { kind: 'authorization', status: 401, banner: true, severity: 'error' },
  { kind: 'authorization', status: 403, banner: true, severity: 'error' },
  { kind: 'redirect', status: 302, banner: true, severity: 'error' },
  { kind: 'redirect', banner: true, severity: 'error' },
  { kind: 'data', banner: true, severity: 'error' },
  { kind: 'aborted', banner: false, severity: null },
  { kind: 'server', status: 400, banner: false, severity: null },
  { kind: 'server', status: 404, banner: false, severity: null },
  { kind: 'server', status: 499, banner: false, severity: null },
  { kind: 'server', banner: false, severity: null }
];

const label = ({ kind, status }) => (status === undefined ? kind : `${kind} ${status}`);

/** @type {Array<() => void>} */
const cleanups = [];

afterEach(() => {
  vi.useRealTimers();

  while (cleanups.length) {
    cleanups.pop()();
  }
});

function createDiagram(modules, options = {}) {
  const container = createContainer();

  const diagram = new Diagram({ ...options, canvas: { container }, modules });

  cleanups.push(() => {
    diagram.destroy();
    container.remove();
  });

  const eventBus = diagram.get('eventBus');

  const changes = [];
  const notifications = [];

  eventBus.on(CHANGED_EVENT, (event) => {
    changes.push(event);
  });
  eventBus.on(NOTIFY_EVENT, (event) => {
    notifications.push(event.finding);
  });

  return {
    diagram,
    eventBus,
    producer: diagram.get(PRODUCER_SERVICE),
    diagnostics: diagram.get(SERVICE_NAME, false),
    changes,
    notifications,
    fire: (error, overrides) => eventBus.fire(TERMINOLOGY_ERROR_EVENT, payload(error, overrides))
  };
}

const withService = () => createDiagram([ BpmPlusDiagnosticsModule, MedicalTerminologyDiagnosticsModule ]);

describe('examples/producers/medical-terminology', () => {

  describe('names', () => {

    it('uses the service name of the library without importing it', () => {
      expect(DIAGNOSTICS_SERVICE).toBe(SERVICE_NAME);
    });

    it('covers every kind in the test table', () => {
      expect(KINDS).toHaveLength(7);
      expect([ ...new Set(CASES.map((entry) => entry.kind)) ].sort()).toEqual([ ...KINDS ].sort());
    });
  });

  describe('classifyTerminologyError', () => {

    for (const entry of CASES) {

      it(`${label(entry)}: banner ${entry.banner}, severity ${entry.severity}`, () => {
        const result = classifyTerminologyError(payload(requestError(entry.kind, { status: entry.status })));

        expect(result.kind).toBe(entry.kind);
        expect(result.host).toBe(HOST);
        expect(result.status).toBe(entry.status);
        expect(result.banner).toBe(entry.banner);
        expect(result.severity).toBe(entry.severity);
      });
    }

    it('treats an error without kind as network and falls back to the provider id', () => {
      const result = classifyTerminologyError(payload(new TypeError('Synthetic failure.')));

      expect(result).toEqual({ kind: 'network', host: 'synthetic-provider', banner: true, severity: 'warning' });
      expect(keyOf(result)).toBe('network:synthetic-provider');
    });

    it('treats an unknown kind as network', () => {
      expect(classifyTerminologyError(payload(requestError('synthetic-kind'))).kind).toBe('network');
    });

    for (const [ name, value ] of [
      [ 'no payload', undefined ],
      [ 'an empty payload', {} ],
      [ 'a null error', { error: null } ],
      [ 'a string error', { error: 'Synthetic failure.' } ],
      [ 'blank fields', { error: { kind: '', host: '  ' }, providerId: '' } ]
    ]) {

      it(`never yields an undefined key for ${name}`, () => {
        expect(keyOf(classifyTerminologyError(value))).toBe('network:unknown');
      });
    }

    for (const [ name, value ] of [
      [ 'no payload', undefined ],
      [ 'a payload without error', { providerId: 'synthetic-provider' } ],
      [ 'a null error', { error: null, providerId: 'synthetic-provider' } ]
    ]) {

      // The event reports failures. A payload without an error is no failure.
      it(`gives no banner for ${name}`, () => {
        const result = classifyTerminologyError(value);

        expect(result.banner).toBe(false);
        expect(result.severity).toBe(null);
        expect(toFinding(value)).toBe(null);
      });
    }

    it('gives a banner for a thrown string', () => {
      expect(classifyTerminologyError({ error: 'Synthetic failure.' })).toMatchObject({
        kind: 'network',
        banner: true,
        severity: 'warning'
      });
    });

    it('ignores a status that is no integer', () => {
      const error = requestError('server');

      error.status = '503';

      expect(classifyTerminologyError(payload(error)).banner).toBe(false);
    });
  });

  describe('toFinding', () => {

    for (const entry of CASES) {

      it(`${label(entry)}: ${entry.banner ? 'maps to a valid finding' : 'maps to no finding'}`, () => {
        const finding = toFinding(payload(requestError(entry.kind, { status: entry.status })), { checkedAt: 1 });

        if (!entry.banner) {
          expect(finding).toBe(null);

          return;
        }

        expect(finding.key).toBe(`${entry.kind}:${HOST}`);
        expect(finding.source).toBe(SOURCE);
        expect(finding.severity).toBe(entry.severity);
        expect(finding.scope).toEqual({ type: 'application' });
        expect(finding.message).toContain(HOST);
        expect(finding.message).not.toMatch(/[{}]/);
        expect(finding.detail).toBe(
          entry.status === undefined ? `Host ${HOST}` : `Host ${HOST}, HTTP ${entry.status}`
        );
        expect(finding.checkedAt).toBe(1);

        // The finding passes the contract of the library.
        expect(() => normalizeFinding(finding)).not.toThrow();
      });
    }

    it('passes every text through translate', () => {
      const translate = vi.fn((template) => `[de] ${template}`);

      const finding = toFinding(payload(requestError('server', { status: 503 })), { translate });

      expect(translate).toHaveBeenCalledWith(expect.stringContaining('{host}'), { host: HOST });
      expect(translate).toHaveBeenCalledWith('Host {host}, HTTP {status}', { host: HOST, status: '503' });
      expect(finding.message).toMatch(/^\[de\] /);
      expect(finding.detail).toMatch(/^\[de\] /);
      expect(finding).not.toHaveProperty('checkedAt');
    });
  });

  describe('with the diagnostics service', () => {

    for (const entry of CASES) {

      it(`${label(entry)}: ${entry.banner ? `notifies with severity ${entry.severity}` : 'reports nothing'}`, () => {
        const { diagnostics, fire, notifications } = withService();

        fire(requestError(entry.kind, { status: entry.status }));

        if (!entry.banner) {
          expect(diagnostics.getAll()).toEqual([]);
          expect(notifications).toEqual([]);

          return;
        }

        expect(notifications).toHaveLength(1);
        expect(notifications[0]).toMatchObject({
          key: `${entry.kind}:${HOST}`,
          source: SOURCE,
          severity: entry.severity,
          scope: { type: 'application' }
        });
        expect(diagnostics.getBySource(SOURCE)).toEqual(notifications);
      });
    }

    it('de-duplicates the same cause by key and notifies once', () => {
      vi.useFakeTimers({ now: 1000 });

      const { diagnostics, fire, notifications, changes } = withService();

      fire(requestError('network'));

      vi.setSystemTime(2000);

      fire(requestError('network'), { element: { id: 'Task_2' } });

      expect(diagnostics.getAll()).toHaveLength(1);
      expect(diagnostics.getAll()[0].checkedAt).toBe(2000);
      expect(notifications).toHaveLength(1);

      // The second report changes `checkedAt` only.
      expect(changes).toHaveLength(2);
    });

    it('keeps one finding per kind and host', () => {
      const { diagnostics, fire, notifications } = withService();

      fire(requestError('network'));
      fire(requestError('network', { host: 'fhir.example.org' }));
      fire(requestError('authorization', { status: 401 }));

      expect(diagnostics.getBySource(SOURCE).map((finding) => finding.key)).toEqual([
        `network:${HOST}`,
        'network:fhir.example.org',
        `authorization:${HOST}`
      ]);
      expect(notifications).toHaveLength(3);
    });

    it('leaves the findings of other sources alone', () => {
      const { diagnostics, fire, producer } = withService();

      diagnostics.set('sample-source', [ {
        key: 'sample',
        severity: 'info',
        scope: { type: 'diagram' },
        message: 'Synthetic finding.'
      } ]);

      fire(requestError('data'));
      producer.clear();

      expect(diagnostics.getSources()).toEqual([ 'sample-source' ]);
    });

    it('dismisses one finding and notifies again when the cause returns', () => {
      const { diagnostics, fire, notifications, producer } = withService();

      fire(requestError('timeout'));
      fire(requestError('data'));

      expect(producer.dismiss(`timeout:${HOST}`)).toBe(true);
      expect(producer.dismiss(`timeout:${HOST}`)).toBe(false);
      expect(diagnostics.getAll().map((finding) => finding.key)).toEqual([ `data:${HOST}` ]);

      fire(requestError('timeout'));

      expect(notifications.map((finding) => finding.key)).toEqual([
        `timeout:${HOST}`,
        `data:${HOST}`,
        `timeout:${HOST}`
      ]);
    });

    it('clears all its findings', () => {
      const { diagnostics, fire, producer } = withService();

      fire(requestError('network'));
      fire(requestError('redirect'));

      producer.clear();

      expect(diagnostics.getAll()).toEqual([]);
      expect(producer.getFindings()).toEqual([]);
    });

    it('reports nothing for an event without an error', () => {
      const { diagnostics, fire, notifications } = withService();

      fire(null);
      fire(undefined);

      expect(diagnostics.getAll()).toEqual([]);
      expect(notifications).toEqual([]);
    });

    it('does not stop the event for other listeners', () => {
      const { eventBus, fire } = withService();

      const listener = vi.fn();

      eventBus.on(TERMINOLOGY_ERROR_EVENT, 1, listener);

      fire(requestError('network'));

      expect(listener).toHaveBeenCalledTimes(1);
    });

    it('works whatever the module order is', () => {
      const { diagnostics, fire } = createDiagram([ MedicalTerminologyDiagnosticsModule, BpmPlusDiagnosticsModule ]);

      fire(requestError('network'));

      expect(diagnostics.getAll()).toHaveLength(1);
    });
  });

  describe('with a store that several diagrams share', () => {

    const withStore = (store) => createDiagram(
      [ BpmPlusDiagnosticsModule, MedicalTerminologyDiagnosticsModule ],
      { bpmPlusDiagnostics: { store } }
    );

    it('keeps the findings that another diagram reported', () => {
      const store = createDiagnosticsStore();

      const first = withStore(store);
      const second = withStore(store);

      first.fire(requestError('network'));
      second.fire(requestError('data', { host: 'fhir.example.org' }));

      expect(store.getBySource(SOURCE).map((finding) => finding.key)).toEqual([
        `network:${HOST}`,
        'data:fhir.example.org'
      ]);
      expect(first.producer.getFindings()).toEqual(second.producer.getFindings());
    });

    it('dismisses a finding that outlived the diagram that reported it', () => {
      const store = createDiagnosticsStore();

      const first = withStore(store);
      const second = withStore(store);

      first.fire(requestError('network'));
      first.diagram.destroy();

      // A shared store outlives the diagram.
      expect(store.getBySource(SOURCE)).toHaveLength(1);
      expect(second.producer.getFindings()).toHaveLength(1);

      expect(second.producer.dismiss(`network:${HOST}`)).toBe(true);
      expect(store.getAll()).toEqual([]);
    });
  });

  describe('without the diagnostics service', () => {

    it('loads and stays silent', () => {
      const { diagram, producer, fire } = createDiagram([ MedicalTerminologyDiagnosticsModule ]);

      expect(diagram.get(SERVICE_NAME, false)).toBeFalsy();
      expect(producer).toBeInstanceOf(MedicalTerminologyDiagnostics);

      expect(() => fire(requestError('network'))).not.toThrow();

      expect(producer.report(payload(requestError('data')))).toBe(null);
      expect(producer.getFindings()).toEqual([]);
      expect(producer.dismiss(`network:${HOST}`)).toBe(false);
      expect(() => producer.clear()).not.toThrow();
    });
  });

  describe('in bpmn-js', () => {

    it('reports a translated finding', async () => {
      const translate = (template, replacements = {}) => {
        const text = template.replace(/{([^}]+)}/g, (_, name) => replacements[name]);

        return `[x] ${text}`;
      };

      const { get } = await bootstrapBpmnModeler({
        modules: [
          BpmPlusDiagnosticsModule,
          MedicalTerminologyDiagnosticsModule,
          { translate: [ 'value', translate ] }
        ],
        xml: simpleBpmn
      });

      get('eventBus').fire(TERMINOLOGY_ERROR_EVENT, payload(requestError('authorization', { status: 403 }), {
        element: get('elementRegistry').get('Task_1')
      }));

      const [ finding ] = get(SERVICE_NAME).getBySource(SOURCE);

      expect(finding.severity).toBe('error');
      expect(finding.message).toBe(
        `[x] Terminology server ${HOST} denied access. Check the server credentials and permissions.`
      );
      expect(finding.detail).toBe(`[x] Host ${HOST}, HTTP 403`);
      expect(typeof finding.checkedAt).toBe('number');

      // The first import of bpmn-js is slow on a busy machine.
    }, 30000);
  });
});
