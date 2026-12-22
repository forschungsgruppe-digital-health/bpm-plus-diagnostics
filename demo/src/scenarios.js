// The scenarios of the demo. Each one reproduces one numbered state of the
// editor sketch (docs/mockups/editor-mockup.html) with synthetic data.
//
// A scenario is plain data. `main.js` applies it to a fresh editor:
//
// 1. `diagram` builds the diagram that is imported.
// 2. `serverUnreachable` lets the synthetic producer report the server.
// 3. `foreignSender` adds the synthetic foreign plugin to the editor.
// 4. `select`, `showEntry`, `openMarker`, `focusCounter` and `activate` put
//    the display of the state in front.
//
// Two scenarios belong to an option control of the shell. `option` names it.
// The footer then also says what the chosen value shows.
//
// `recommended` starts a scenario with the displays of `diagnostics.json`:
// markers, panel and list. Every other scenario starts with all displays. See
// `displays.js`.
import { ENTRIES } from './data.js';
import { EMPTY_ENTRY_MESSAGE } from './lint.js';

const EVERYTHING = Object.freeze({
  missingId: true,
  inactiveCode: true,
  outdatedVersion: true,
  unparsable: true,
  emptyRule: true
});

/**
 * @typedef {Object} Scenario
 * @property {string} id   the value of the URL parameter `scenario`
 * @property {number} [number]   the number in the sketch
 * @property {string} label
 * @property {string} hint   what to look at
 * @property {import('./data.js').DiagramOptions} [diagram]
 * @property {boolean} [serverUnreachable]
 * @property {boolean} [foreignSender]   a foreign plugin writes its own messages to the panel
 * @property {boolean} [recommended]   starts with the recommended set of displays
 * @property {'precedence' | 'render'} [option]   the option control that the scenario demonstrates
 * @property {'first' | 'second'} [select]   the element to select
 * @property {string} [showEntry]   the entry to open in the properties panel
 * @property {'first' | 'second'} [openMarker]   the element whose marker list opens
 * @property {boolean} [focusCounter]
 * @property {{ bpmn: Function, dmn: Function }} [activate]   picks the row to activate in the findings list
 */

/** @type {ReadonlyArray<Scenario>} */
export const SCENARIOS = Object.freeze([
  {
    id: 'all',
    label: 'All states (sketch)',
    hint: 'Every display of the sketch at once. All data is synthetic.',
    diagram: EVERYTHING,
    serverUnreachable: true,
    select: 'first',
    showEntry: ENTRIES.CODING
  },
  {
    id: 'recommended',
    label: 'Recommended set',
    hint: 'The findings of "All states" with the defaults of the library: markers, panel and findings list. Only the list shows "Retry" for the unreachable server, above all other warnings, and the import warning. The switches 1, 3 and 9 turn on the banner, the counter and the toast.',
    diagram: EVERYTHING,
    serverUnreachable: true,
    recommended: true,
    select: 'first',
    showEntry: ENTRIES.CODING
  },
  {
    id: '1',
    number: 1,
    label: '1 Banner for the system status',
    hint: 'The synthetic server tx.example.org is unreachable. One banner shows above the canvas. "Retry" is the action of the finding.',
    serverUnreachable: true
  },
  {
    id: '2',
    number: 2,
    label: '2 Marker with a findings list',
    hint: 'The first element has an error and a warning. Its marker has the focus, so the list is open.',
    diagram: { missingId: true, inactiveCode: true, outdatedVersion: true },
    openMarker: 'first'
  },
  {
    id: '3',
    number: 3,
    label: '3 Counter in the canvas',
    hint: 'The counter in the lower left corner counts per severity. It has the focus. It shows and hides the markers.',
    diagram: EVERYTHING,
    serverUnreachable: true,
    focusCounter: true
  },
  {
    id: '4',
    number: 4,
    label: '4 Badge at the group',
    hint: 'The closed group "Synthetic terminology" shows the badge of its most severe entry.',
    diagram: { missingId: true, inactiveCode: true },
    select: 'first'
  },
  {
    id: '5',
    number: 5,
    label: '5 Error at the field',
    hint: 'A synthetic lint rule reports the missing annotation ID. The error shows at the entry.',
    diagram: { missingId: true },
    select: 'first',
    showEntry: ENTRIES.ANNOTATION_ID
  },
  {
    id: '6',
    number: 6,
    label: '6 Warning with an action',
    hint: 'Code DEMO-042 is inactive. The warning shows the check time and one action.',
    diagram: { inactiveCode: true },
    select: 'first',
    showEntry: ENTRIES.CODING
  },
  {
    id: '7',
    number: 7,
    label: '7 Hint at an entry',
    hint: 'The banner says what happened. The hint at "Search concept" says what it means for the search. It has its own text. The banner keeps the action.',
    serverUnreachable: true,
    select: 'first',
    showEntry: ENTRIES.SEARCH
  },
  {
    id: '8',
    number: 8,
    label: '8 Findings list',
    hint: 'A row was activated. The list selected the element and opened its entry. In DMN it opened the decision table.',
    diagram: EVERYTHING,
    serverUnreachable: true,
    activate: {
      bpmn: (finding) => finding.source === 'bpmnlint',
      dmn: (finding) => finding.message === EMPTY_ENTRY_MESSAGE
    }
  },
  {
    id: '9',
    number: 9,
    label: '9 Toast after the import',
    hint: 'The import reported one warning. The toast shows it with one action.',
    diagram: { unparsable: true }
  },
  {
    id: 'precedence',
    option: 'precedence',
    label: 'Precedence: own finding and foreign message',
    hint: 'A synthetic foreign plugin and the library claim the entries "Annotation ID" and "Coding". The marker and the list keep all four messages. The control "Precedence" decides what each entry shows.',
    diagram: { missingId: true, inactiveCode: true },
    foreignSender: true,
    select: 'first',
    showEntry: ENTRIES.CODING
  },
  {
    id: 'render',
    option: 'render',
    label: 'Render hook: banner and toast',
    hint: 'The banner and the import toast show at once. The control "Host rendering" switches between the default notice and a render hook of the host.',
    diagram: { unparsable: true },
    serverUnreachable: true
  },
  {
    id: 'clean',
    label: 'No findings',
    hint: 'A diagram without findings. Edit "Coding" to DEMO-042 or clear "Annotation ID" to produce one.',
    select: 'first',
    showEntry: ENTRIES.CODING
  }
]);

/** The scenario that the demo starts with. */
export const DEFAULT_SCENARIO = 'all';

/**
 * @param {string | null | undefined} id
 *
 * @return {Scenario} the scenario with the ID, or the default scenario
 */
export function findScenario(id) {
  return SCENARIOS.find((scenario) => scenario.id === id)
    || SCENARIOS.find((scenario) => scenario.id === DEFAULT_SCENARIO);
}
