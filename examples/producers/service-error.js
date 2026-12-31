/**
 * Producer example: the error event of a service becomes findings, and its
 * success event withdraws them.
 *
 * A service of an extension or of a host fires `exampleService.error` on the
 * event bus when a request fails and `exampleService.success` when a request
 * works. This diagram-js module listens to both and reports findings with the
 * scope `application`. All names are made up. Replace them with your own.
 *
 * The file imports nothing. It does not need this library at load time. Copy
 * it into a host or into an extension as it is.
 *
 * The guide is `docs/producer-api.md`.
 */

/**
 * The event of a failed request. Its payload is a {@link ServiceErrorEvent}.
 */
export const ERROR_EVENT = 'exampleService.error';

/**
 * The event of a request that worked. Its payload is a {@link ServiceSuccessEvent}.
 */
export const SUCCESS_EVENT = 'exampleService.success';

/**
 * The source name of the findings.
 */
export const SOURCE = 'example-service';

/**
 * The name of the core service of bpm-plus-diagnostics.
 * A literal keeps the producer free of an import.
 */
export const DIAGNOSTICS_SERVICE = 'bpmPlusDiagnostics';

/**
 * The name of the producer service of this example.
 */
export const PRODUCER_SERVICE = 'exampleServiceDiagnostics';

/**
 * The `kind` values of a request error.
 */
export const KINDS = Object.freeze([
  'network',
  'timeout',
  'aborted',
  'redirect',
  'authorization',
  'server',
  'data'
]);

const FALLBACK_KIND = 'network';

const FALLBACK_HOST = 'unknown';

/**
 * The message per kind. Each one says what happened and what to do.
 * The texts are the keys for the `translate` service.
 */
const MESSAGES = Object.freeze({
  network: 'Service {host} could not be reached. Check your network connection and the service URL.',
  timeout: 'Service {host} did not respond in time. Try again later.',
  server: 'Service {host} is currently unavailable. Try again later.',
  authorization: 'Service {host} denied access. Check the credentials and permissions.',
  redirect: 'Service {host} redirected the request. Configure a redirect-free endpoint.',
  data: 'Service {host} returned invalid data. Check the compatibility of the service.'
});

/**
 * @typedef {Object} ServiceErrorEvent
 * @property {unknown} error   usually an `Error` with `kind`, `host` and `status`, but any thrown value
 * @property {string} [serviceId]   the id of the service, used when the error names no host
 *
 * @typedef {Object} ServiceSuccessEvent
 * @property {string} [host]   the host that answered
 * @property {string} [serviceId]   the id of the service, used when the event names no host
 *
 * @typedef {Object} Classification
 * @property {string} kind   one of {@link KINDS}
 * @property {string} host   never empty
 * @property {number} [status]   the HTTP status, if the error carries one
 * @property {boolean} banner   whether the failure concerns the whole application
 * @property {'error' | 'warning' | null} severity   `null` if there is no banner
 */

function nonEmptyString(value) {
  return typeof value === 'string' && value.trim() !== '';
}

function hostOf(host, serviceId) {
  return [ host, serviceId ].find(nonEmptyString) || FALLBACK_HOST;
}

/**
 * Classify the payload of the error event. A pure function.
 *
 * The function duck-types. It reads `kind`, `host` and `status` from whatever
 * was thrown.
 *
 * | kind | banner | severity |
 * |---|---|---|
 * | `network`, `timeout`, `server` with status >= 500 | yes | `warning` |
 * | `authorization`, `redirect`, `data` | yes | `error` |
 * | `aborted`, `server` below 500 or without status | no | none |
 * | no error at all (`null` or `undefined`) | no | none |
 *
 * A missing or unknown `kind` counts as `network`. A missing `host` falls back
 * to the service id and then to `unknown`.
 *
 * @param {ServiceErrorEvent} [payload]
 *
 * @return {Classification}
 */
export function classifyServiceError(payload) {
  const error = payload && payload.error;
  const source = (error !== null && typeof error === 'object') ? error : {};

  const kind = KINDS.includes(source.kind) ? source.kind : FALLBACK_KIND;

  const host = hostOf(source.host, payload && payload.serviceId);

  const status = Number.isInteger(source.status) ? source.status : undefined;

  let severity = null;

  // The event reports failures. A payload without an error is no failure.
  if (error === null || error === undefined) {
    return { kind, host, banner: false, severity };
  }

  if (kind === 'network' || kind === 'timeout' || (kind === 'server' && status >= 500)) {
    severity = 'warning';
  } else if (kind === 'authorization' || kind === 'redirect' || kind === 'data') {
    severity = 'error';
  }

  return {
    kind,
    host,
    ...(status === undefined ? {} : { status }),
    banner: severity !== null,
    severity
  };
}

/**
 * The de-duplication key of a classified failure. It starts with the source
 * name, because keys are compared across sources.
 *
 * @param {{ kind: string, host: string }} classification
 *
 * @return {string}
 */
export function keyOf({ kind, host }) {
  return `${SOURCE}:${kind}:${host}`;
}

function defaultTranslate(template, replacements = {}) {
  return template.replace(/{([^}]+)}/g, (match, name) => (name in replacements ? replacements[name] : match));
}

/**
 * Map the payload of the error event to a finding. A pure function.
 *
 * @param {ServiceErrorEvent} payload
 * @param {Object} [options]
 * @param {(template: string, replacements?: Object) => string} [options.translate]
 * @param {number} [options.checkedAt]   time of the failure in milliseconds since the epoch
 *
 * @return {Object | null} the finding, or `null` if the failure gets no banner
 */
export function toFinding(payload, options = {}) {
  const classification = classifyServiceError(payload);

  if (!classification.banner) {
    return null;
  }

  const translate = options.translate || defaultTranslate;

  const { kind, host, status, severity } = classification;

  const detail = status === undefined
    ? translate('Host {host}', { host })
    : translate('Host {host}, HTTP {status}', { host, status: String(status) });

  return {
    key: keyOf(classification),
    source: SOURCE,
    severity,
    scope: { type: 'application' },
    message: translate(MESSAGES[kind], { host }),
    detail,
    ...(options.checkedAt === undefined ? {} : { checkedAt: options.checkedAt })
  };
}

/**
 * The producer. It reports the complete list of its open findings on every
 * change.
 *
 * It keeps no list of its own. It reads its findings back from the service.
 * Several diagrams can share one findings store. Each of them has its own
 * producer, and all of them see the same findings this way.
 *
 * The diagnostics service is optional. Without it the producer does nothing.
 * The service that fired the event still shows the error in its own display.
 */
export class ExampleServiceDiagnostics {

  /**
   * @param {{ on: Function }} eventBus
   * @param {{ get: (name: string, strict?: boolean) => any }} injector
   */
  constructor(eventBus, injector) {
    this._injector = injector;

    // A listener must not return a value. diagram-js would stop the event.
    eventBus.on(ERROR_EVENT, (event) => {
      this.report(event);
    });

    eventBus.on(SUCCESS_EVENT, (event) => {
      this.resolve(event);
    });
  }

  /**
   * Report a failed request.
   *
   * @param {ServiceErrorEvent} payload
   *
   * @return {Object | null} the finding, or `null` if nothing was reported
   */
  report(payload) {
    const diagnostics = this._getDiagnostics();

    if (!diagnostics) {
      return null;
    }

    const finding = toFinding(payload, {
      translate: this._injector.get('translate', false) || undefined,
      checkedAt: Date.now()
    });

    if (!finding) {
      return null;
    }

    const findings = diagnostics.getBySource(SOURCE);

    const index = findings.findIndex((known) => known.key === finding.key);

    // The same cause keeps its place in the list.
    if (index === -1) {
      findings.push(finding);
    } else {
      findings[index] = finding;
    }

    diagnostics.set(SOURCE, findings);

    return finding;
  }

  /**
   * Withdraw every finding of a host that answered. This is the clear signal.
   *
   * @param {ServiceSuccessEvent} [payload]
   *
   * @return {number} the number of findings that were withdrawn
   */
  resolve(payload) {
    const host = hostOf(payload && payload.host, payload && payload.serviceId);

    const keys = KINDS.map((kind) => keyOf({ kind, host }));

    return this._remove((finding) => keys.includes(finding.key));
  }

  /**
   * Remove one finding. Call it when the user closes the banner.
   *
   * @param {string} key   the key of the finding
   *
   * @return {boolean} whether a finding was removed
   */
  dismiss(key) {
    return this._remove((finding) => finding.key === key) > 0;
  }

  /**
   * Remove all findings of this producer.
   */
  clear() {
    const diagnostics = this._getDiagnostics();

    if (diagnostics) {
      diagnostics.clear(SOURCE);
    }
  }

  /**
   * The open findings of this producer.
   *
   * @return {Object[]}
   */
  getFindings() {
    const diagnostics = this._getDiagnostics();

    return diagnostics ? diagnostics.getBySource(SOURCE) : [];
  }

  _remove(matches) {
    const diagnostics = this._getDiagnostics();

    if (!diagnostics) {
      return 0;
    }

    const findings = diagnostics.getBySource(SOURCE);

    const remaining = findings.filter((finding) => !matches(finding));

    // Report on a change only.
    if (remaining.length !== findings.length) {
      diagnostics.set(SOURCE, remaining);
    }

    return findings.length - remaining.length;
  }

  // The lookup is not strict and happens per call. The producer loads without
  // the service and in any module order.
  _getDiagnostics() {
    return this._injector.get(DIAGNOSTICS_SERVICE, false) || null;
  }
}

ExampleServiceDiagnostics.$inject = [ 'eventBus', 'injector' ];

/**
 * The diagram-js module. Add it to `additionalModules` of bpmn-js.
 */
export default {
  __init__: [ PRODUCER_SERVICE ],
  [PRODUCER_SERVICE]: [ 'type', ExampleServiceDiagnostics ]
};
