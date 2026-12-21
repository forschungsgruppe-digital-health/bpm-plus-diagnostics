/**
 * Producer example: `medicalTerminology.error` becomes findings.
 *
 * `bpmn-extension-medical-terminology` fires `medicalTerminology.error` on the
 * event bus when a terminology request fails. This diagram-js module listens
 * to the event and reports findings with the scope `application`.
 *
 * The file imports nothing. It needs neither this library nor the terminology
 * extension at load time. Copy it into a host or into an extension as it is.
 *
 * The guide is `docs/producer-api.md`.
 */

/**
 * The event of `bpmn-extension-medical-terminology`.
 * The extension exports the same value as `TERMINOLOGY_ERROR_EVENT`.
 */
export const TERMINOLOGY_ERROR_EVENT = 'medicalTerminology.error';

/**
 * The source name of the findings.
 */
export const SOURCE = 'medical-terminology';

/**
 * The name of the core service of bpm-plus-diagnostics.
 * A literal keeps the producer free of an import.
 */
export const DIAGNOSTICS_SERVICE = 'bpmPlusDiagnostics';

/**
 * The name of the producer service of this example.
 */
export const PRODUCER_SERVICE = 'medicalTerminologyDiagnostics';

/**
 * The `kind` values of a `TerminologyRequestError`.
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
  network: 'Terminology server {host} could not be reached. Check your network connection and the server URL.',
  timeout: 'Terminology server {host} did not respond in time. Try again later.',
  server: 'Terminology server {host} is currently unavailable. Try again later.',
  authorization: 'Terminology server {host} denied access. Check the server credentials and permissions.',
  redirect: 'Terminology server {host} redirected the request. Configure a redirect-free endpoint.',
  data: 'Terminology server {host} returned invalid terminology data. Check the server compatibility.'
});

/**
 * @typedef {Object} TerminologyErrorEvent
 * @property {{ id?: string }} [element]   the element whose panel entry ran the request
 * @property {unknown} error   usually a `TerminologyRequestError`, but any thrown value
 * @property {string} [operation]   `'search'` today
 * @property {string} [providerId]   the id of the terminology provider, e.g. `'loinc'`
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

/**
 * Classify the payload of `medicalTerminology.error`. A pure function.
 *
 * `TerminologyRequestError` is not exported by the extension. The function
 * reads `kind`, `host` and `status` from whatever was thrown.
 *
 * | kind | banner | severity |
 * |---|---|---|
 * | `network`, `timeout`, `server` with status >= 500 | yes | `warning` |
 * | `authorization`, `redirect`, `data` | yes | `error` |
 * | `aborted`, `server` below 500 or without status | no | none |
 *
 * A missing or unknown `kind` counts as `network`. This is the default of
 * `TerminologyRequestError` too. A missing `host` falls back to the provider
 * id and then to `unknown`.
 *
 * @param {TerminologyErrorEvent} [payload]
 *
 * @return {Classification}
 */
export function classifyTerminologyError(payload) {
  const error = payload && payload.error;
  const source = (error !== null && typeof error === 'object') ? error : {};

  const kind = KINDS.includes(source.kind) ? source.kind : FALLBACK_KIND;

  const host = [ source.host, payload && payload.providerId ].find(nonEmptyString) || FALLBACK_HOST;

  const status = Number.isInteger(source.status) ? source.status : undefined;

  let severity = null;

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
 * The de-duplication key of a classified failure.
 *
 * @param {{ kind: string, host: string }} classification
 *
 * @return {string}
 */
export function keyOf({ kind, host }) {
  return `${kind}:${host}`;
}

function defaultTranslate(template, replacements = {}) {
  return template.replace(/{([^}]+)}/g, (match, name) => (name in replacements ? replacements[name] : match));
}

/**
 * Map the payload of `medicalTerminology.error` to a finding. A pure function.
 *
 * @param {TerminologyErrorEvent} payload
 * @param {Object} [options]
 * @param {(template: string, replacements?: Object) => string} [options.translate]
 * @param {number} [options.checkedAt]   time of the failure in milliseconds since the epoch
 *
 * @return {Object | null} the finding, or `null` if the failure gets no banner
 */
export function toFinding(payload, options = {}) {
  const classification = classifyTerminologyError(payload);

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
 * The producer. It keeps the open findings and reports the complete list on
 * every change.
 *
 * The diagnostics service is optional. Without it the producer does nothing.
 * The terminology extension still shows the error at its panel entry.
 */
export class MedicalTerminologyDiagnostics {

  /**
   * @param {{ on: Function }} eventBus
   * @param {{ get: (name: string, strict?: boolean) => any }} injector
   */
  constructor(eventBus, injector) {
    this._injector = injector;

    /** @type {Map<string, Object>} */
    this._findings = new Map();

    eventBus.on(TERMINOLOGY_ERROR_EVENT, (event) => {
      this.report(event);
    });

    // The diagnostics service drops its findings with the diagram.
    eventBus.on('diagram.destroy', () => {
      this._findings.clear();
    });
  }

  /**
   * Report a failed terminology request.
   *
   * @param {TerminologyErrorEvent} payload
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

    this._findings.set(finding.key, finding);
    this._publish(diagnostics);

    return finding;
  }

  /**
   * Remove one finding. Call it when the user closes the banner or when the
   * host knows that the server answers again.
   *
   * @param {string} key   `${kind}:${host}`
   *
   * @return {boolean} whether a finding was removed
   */
  dismiss(key) {
    if (!this._findings.delete(key)) {
      return false;
    }

    this._publish(this._getDiagnostics());

    return true;
  }

  /**
   * Remove all findings of this producer.
   */
  clear() {
    this._findings.clear();

    this._publish(this._getDiagnostics());
  }

  /**
   * The open findings of this producer.
   *
   * @return {Object[]}
   */
  getFindings() {
    return [ ...this._findings.values() ];
  }

  // The lookup is not strict and happens per call. The producer loads without
  // the service and in any module order.
  _getDiagnostics() {
    return this._injector.get(DIAGNOSTICS_SERVICE, false) || null;
  }

  _publish(diagnostics) {
    if (diagnostics) {
      diagnostics.set(SOURCE, this.getFindings());
    }
  }
}

MedicalTerminologyDiagnostics.$inject = [ 'eventBus', 'injector' ];

/**
 * The diagram-js module. Add it to `additionalModules` of bpmn-js.
 */
export default {
  __init__: [ PRODUCER_SERVICE ],
  [PRODUCER_SERVICE]: [ 'type', MedicalTerminologyDiagnostics ]
};
