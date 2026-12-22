// A TEST DOUBLE of the editor plugin dmn-js-dmnlint. It is not the plugin.
//
// dmn-js-dmnlint cannot be a devDependency. Version 0.2.0 depends on
// diagram-js ^15.28.1 and peers on dmnlint ^2.0.0. In the `lowest` peer set
// that nests a second diagram-js below it, and the matrix check rejects the
// set. Version 0.1.1 depends on diagram-js ^5.1.1. See docs/testing.md.
//
// The double rebuilds what the module `DrdLinting` of dmn-js-dmnlint 0.2.0
// does that this library can observe. It follows `dist/index.esm.js` of the
// published package (MIT, bpmn.io) line by line where that matters:
//
// - the services `linting` and `drdLinting` and their public methods,
// - `linting` reads `config.linting` on `diagram.init`,
// - `drdLinting` starts switched off, unless the linter configuration that
//   exists at that time says `active`,
// - it lints on `import.done`, `elements.changed`, `linting.configChanged`
//   and `linting.toggle` with the priority 500, and only while it is on,
// - it drops the result of a run that a newer run overtook,
// - it adds the name of the rule to every report, files a `rule-error` under
//   the root element and groups the reports by `id`,
// - it draws one overlay of the type `linting` per element with reports,
// - it fires `linting.completed` with `{ issues }` and `linting.toggle` with
//   `{ active }`,
// - it clears its issues on `diagram.clear` and when it is switched off,
//   without an event.
//
// It leaves out the toggle button, the issue list inside the overlay and the
// editor action `toggleLinting`. The real plugin imports `Linter` from
// dmnlint. The double takes the class as an argument, so it runs with the
// dmnlint of either peer set.
//
// test/browser/dmn-lint-plugin.test.js runs the same checks against the real
// plugin if it is installed.

const LOW_PRIORITY = 500;

const EMPTY_CONFIG = {
  resolver: {
    resolveRule() {
      return null;
    }
  },
  config: {}
};

/**
 * Create the double of the module `DrdLinting`. Add it to the DRD view.
 *
 * @param {Function} Linter   the `Linter` class of dmnlint
 *
 * @return {Object} a diagram-js module
 */
export function createDrdLintingDouble(Linter) {

  // The service `linting` of the plugin. It holds the dmnlint configuration.
  function Linting(config, eventBus) {
    this._eventBus = eventBus;
    this._linterConfig = EMPTY_CONFIG;

    if (config) {
      eventBus.once('diagram.init', () => {
        if (this.getConfig() !== EMPTY_CONFIG) {
          return;
        }

        try {
          this.setConfig(config);
        } catch {

          // The plugin logs to the console here.
        }
      });
    }
  }

  Linting.$inject = [ 'config.linting', 'eventBus' ];

  Linting.prototype.setConfig = function(linterConfig) {
    if (!linterConfig.config || !linterConfig.resolver) {
      throw new Error('Expected linterConfig = { config, resolver }');
    }

    this._linterConfig = linterConfig;

    this._eventBus.fire('linting.configChanged');
  };

  Linting.prototype.getConfig = function() {
    return this._linterConfig;
  };

  Linting.prototype.lint = function(moddleRoot) {
    return new Linter(this._linterConfig).lint(moddleRoot);
  };

  // The service `drdLinting` of the plugin. It draws the overlays.
  function DrdLinting(viewer, canvas, linting, elementRegistry, eventBus, overlays) {
    this._viewer = viewer;
    this._canvas = canvas;
    this._linting = linting;
    this._elementRegistry = elementRegistry;
    this._eventBus = eventBus;
    this._overlays = overlays;

    this._issues = {};

    const config = linting.getConfig();

    this._active = (config && config.active) || false;

    eventBus.on([
      'import.done',
      'elements.changed',
      'linting.configChanged',
      'linting.toggle'
    ], LOW_PRIORITY, () => {
      if (this.isActive()) {
        this.update();
      }
    });

    eventBus.on('linting.toggle', (event) => {
      if (!event.active) {
        this._clearIssues();
      }
    });

    eventBus.on('diagram.clear', () => {
      this._clearIssues();
    });
  }

  DrdLinting.$inject = [ '_parent', 'canvas', 'linting', 'elementRegistry', 'eventBus', 'overlays' ];

  DrdLinting.prototype.isActive = function() {
    return this._active;
  };

  DrdLinting.prototype.toggle = function(newActive) {
    newActive = typeof newActive === 'undefined' ? !this.isActive() : newActive;

    if (this._active !== newActive) {
      this._active = newActive;

      this._eventBus.fire('linting.toggle', { active: newActive });
    }

    return newActive;
  };

  DrdLinting.prototype.lint = function() {
    return this._linting.lint(this._viewer.getDefinitions());
  };

  DrdLinting.prototype.update = function() {
    if (!this._viewer.getDefinitions()) {
      return;
    }

    const lintStart = this._lintStart = Math.random();

    this.lint().then((results) => {
      if (this._lintStart !== lintStart) {
        return;
      }

      const issues = this._formatIssues(results);

      this._clearOverlays();

      for (const elementId of Object.keys(issues)) {
        this._createElementIssues(elementId, issues[elementId]);
      }

      this._issues = issues;

      this._eventBus.fire('linting.completed', { issues });
    });
  };

  DrdLinting.prototype._formatIssues = function(results) {
    const rootId = this._canvas.getRootElement().id;

    const issues = {};

    for (const rule of Object.keys(results)) {
      for (const report of results[rule]) {
        report.rule = rule;

        // Rule failures are not bound to an element.
        if (report.category === 'rule-error') {
          report.id = rootId;
        }

        (issues[report.id] || (issues[report.id] = [])).push(report);
      }
    }

    return issues;
  };

  DrdLinting.prototype._createElementIssues = function(elementId, elementIssues) {
    const element = this._elementRegistry.get(elementId);

    const known = elementIssues.some(({ category }) => [ 'error', 'warn', 'info', 'rule-error' ].includes(category));

    if (!element || !known) {
      return;
    }

    const html = document.createElement('div');

    html.className = 'djsl-overlay djsl-issues-top-right';
    html.innerHTML = '<div class="djsl-icon"></div>';

    this._overlays.add(element, 'linting', {
      position: element === this._canvas.getRootElement() ? { top: 20, left: 150 } : { top: -7, left: -7 },
      html,
      scale: { min: 0.9 }
    });
  };

  DrdLinting.prototype._clearOverlays = function() {
    this._overlays.remove({ type: 'linting' });
  };

  DrdLinting.prototype._clearIssues = function() {
    this._issues = {};

    this._clearOverlays();
  };

  return {
    __init__: [ 'linting', 'drdLinting' ],
    linting: [ 'type', Linting ],
    drdLinting: [ 'type', DrdLinting ]
  };
}
