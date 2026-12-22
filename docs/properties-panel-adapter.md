# Properties panel adapter

The panel adapter shows findings at the entries of the properties panel. It
covers the sketch numbers 4, 5, 6 and 7 of the
[editor mockup](mockups/editor-mockup.html). The panel renders the messages
itself. The adapter only tells it which message belongs to which entry. A
stylesheet draws a [box](#message-box) and a [severity icon](#severity-icons) at each
message.

[ADR-0003](adr/0003-panel-ownership-and-compatibility-modes.md)
describes the decision. This page describes the implementation and the
points that ADR-0003 left to issue #7. The ADR has since taken over the
channel `auto` from this page.

## Setup

```js
import BpmnModeler from 'bpmn-js/lib/Modeler';
import { BpmnPropertiesPanelModule, BpmnPropertiesProviderModule } from 'bpmn-js-properties-panel';
import PanelAdapterModule from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/properties-panel';

import '@forschungsgruppe-digital-health/bpm-plus-diagnostics/properties-panel/properties-panel.css';

const modeler = new BpmnModeler({
  container: '#canvas',
  propertiesPanel: { parent: '#panel' },
  additionalModules: [
    BpmnPropertiesPanelModule,
    BpmnPropertiesProviderModule,
    PanelAdapterModule
  ]
});

modeler.get('bpmPlusDiagnostics').set('sample-source', [
  {
    key: 'sample:Task_1:name',
    severity: 'error',
    scope: { type: 'entry', elementId: 'Task_1', entryId: 'name' },
    message: 'The name is missing.'
  }
]);
```

The module registers the service `bpmPlusDiagnosticsPanelAdapter`. It brings
the core module along. It imports no properties panel package. The panel stays
an optional peer. The stylesheet is optional too. Without it the panel looks as it
does without this library.

## Options

All options live under `config.bpmPlusDiagnostics.propertiesPanel`.

| Option | Values | Default | Meaning |
|---|---|---|---|
| `mode` | `owner`, `consumer` | `owner` | Who sends the panel map. |
| `channel` | `auto`, `diagnostics`, `errors` | `auto` | Which panel event carries the map. |
| `precedence` | `foreign-first`, `own-first`, `most-severe`, `merge` or a function | `foreign-first` | What an entry shows that a foreign sender and this library both claim. See [Precedence](#precedence-between-own-findings-and-foreign-messages). |
| `fallbackEntryId` | an entry id or `(finding, element) => entryId` | none | The entry of findings that resolve to no entry. |
| `mirror` | a mirror rule or a list of rules | none | The entries that show application findings as hints. See [Mirrored hints](#mirrored-hints-number-7). |
| `formatCheckedAt` | `(checkedAt, finding) => text` or `false` | time of day | The format of the check time. See [Check time](#check-time-number-6). |

An unknown value throws a `TypeError` when the editor starts.

The display is on by default. The switch
`config.bpmPlusDiagnostics.displays.propertiesPanel` turns it off in both modes.
The adapter then sends nothing and stops nothing. The messages of other plugins
stay in the panel. They become no findings of the source `external`. See
[Display switches](displays.md).

## What the adapter sends

The panel map is keyed by entry id. It holds no element id. The adapter
therefore computes the map for the element that the panel shows.

- One selected element: this element. A label stands for its target.
- No selection: the root element.
- Several selected elements: an empty map.

The adapter computes the map again on `selection.changed`, on `root.set`, on
`import.done` and on every `bpmPlusDiagnostics.changed` event. It sends the map
only if it differs from the map that the panel holds.

The panel subscribes to its events when it renders. It misses every earlier
event. The adapter therefore sends the map again on `propertiesPanel.attach`
and on `propertiesPanel.rendered`.

## Entry resolution

A finding with the scope `entry` or `element` can appear in the panel. The
first step that yields an entry wins.

| Step | Source of the entry |
|---|---|
| 1 | `finding.scope.entryId` |
| 2 | `finding.report.propertiesPanel.entryIds` |
| 3 | `propertiesPanel.getEntryId(element, finding.report.path)` |
| 4 | The option `fallbackEntryId` |
| 5 | No entry. The finding shows in the canvas and in the list only. |

- Step 2 can name several entries. The finding then appears at each of them.
- Step 3 needs bpmn-js-properties-panel 5.63.0 or later. The adapter checks
  whether the method exists. Without it the order continues with step 4.
- The standard BPMN provider of 5.65.4 maps a path that ends in `documentation` only. Step 3 pays
  off with providers that implement `getEntryId`.
- `report` is not part of the finding contract. The contract keeps unknown
  properties, so a lint source can attach the report to its findings. The
  adapter reads `report.path` and `report.propertiesPanel.entryIds` only.
- Findings with the scope `diagram` or `application` have no entry. The option
  `mirror` can show an application finding as a hint at an entry.

`resolveEntryIds(finding, context)` is exported as a pure function. The service
method `resolveEntryIds(finding, element)` adds `getEntryId` and the fallback.
It also knows every entry of
[one foreign message at several entries](#one-foreign-message-at-several-entries).

## Severity, action and the rule for several findings

| Finding | Diagnostic |
|---|---|
| `severity` `error`, `warning`, `info` | the same `severity` |
| `message` | `message` |
| `message` and `checkedAt` | `message` that ends with the check time |
| `action` | `action` with `label` and `onClick` |

The panel renders one message per entry. The adapter picks it in three steps.

1. **The findings of this library on one entry collapse to the most severe
   one.** Among findings of the same severity the first one in the order of
   the core service wins. That order sorts the sources by name and keeps the
   order inside a source. The foreign panel messages on one entry collapse in
   the same way.
2. **If both sides claim the entry, the option `precedence` decides.** The
   default shows the foreign message.
3. **A mirrored hint comes last.** It shows only at an entry that nothing
   else claims.

The other findings stay in the core service. They show in the canvas and in
the findings list.

## Precedence between own findings and foreign messages

A foreign panel message is a message of another sender that the adapter took
over. It is a finding of the source `external`. Every other finding at the
entry is an own finding, whatever its source.

The option `precedence` names the rule for an entry that both sides claim.

| Value | The entry shows | The other message |
|---|---|---|
| `foreign-first` | the foreign message, whatever the severities | stays a finding |
| `own-first` | the own finding, whatever the severities | stays a finding |
| `most-severe` | the more severe one. A tie goes to the foreign message. | stays a finding |
| `merge` | both as one message | nothing is hidden |
| a function | what the function returns | stays a finding |

```js
const modeler = new BpmnModeler({
  additionalModules: [ PanelAdapterModule /* and the panel modules */ ],
  bpmPlusDiagnostics: {
    propertiesPanel: { precedence: 'merge' }
  }
});
```

- The default is `foreign-first`. Foreign results are adopted. A foreign
  sender always finds its own message in the panel.
- `most-severe` is the fixed rule of the versions before this option existed.
- Whatever the entry shows, both messages stay findings. The canvas marker
  counts both. The findings list has a row for each. The foreign one has the
  source `external`.
- The rule runs only for a conflict. An entry that one side claims alone
  shows the most severe message of that side.
- The entry falls back to the other message as soon as the shown one goes
  away.
- `PANEL_PRECEDENCES` holds the names. `DEFAULT_PANEL_PRECEDENCE` is the
  default. `getPrecedence()` of the service returns the value in use.
- The subpath also exports the pure functions behind the option.
  `normalizePrecedence(value)` checks a value. `applyPrecedence(precedence,
  { entryId, element, foreign, own })` returns the findings that an entry
  shows, in the order of display. `joinDiagnostics(diagnostics, { translate })`
  joins several diagnostics to the one that the panel renders.
- An unknown value throws a `TypeError` when the editor starts.

### The strategy `merge`

- The entry shows one message: the foreign message, then the own one.
- The template is `{first} · {second}`. It runs through the `translate`
  service with the replacements `first` and `second`. `PANEL_TEXTS.MERGED`
  holds it.
- The severity is the higher one of both.
- The action is the action of the foreign message. Without one it is the
  action of the own finding. A diagnostic carries one action only.
- Two equal messages show once.
- The merged message is no finding. The core service holds the two parts.

### A function

The function decides per entry. It receives one object.

| Property | Value |
|---|---|
| `entryId` | the entry that both sides claim |
| `element` | the diagram element that the panel shows |
| `foreign` | the foreign messages at the entry as findings, the most severe one first |
| `own` | the own findings at the entry, the most severe one first |

It returns one of these values.

| Result | The entry shows |
|---|---|
| the name of a strategy | what that strategy shows |
| one finding of `foreign` or `own` | that finding |
| a list of such findings | all of them as one message, in the order of the list |
| anything else, for example `undefined` | what the default shows |

```js
function precedence({ entryId, foreign, own }) {
  if (entryId === 'documentation') {
    return 'merge';
  }

  return own[0].severity === 'error' && foreign[0].severity !== 'error' ? own[0] : 'foreign-first';
}
```

- The object and its lists are frozen. The function must not change them.
- The function runs with every computation of the map. It must be fast and
  free of side effects.
- The function is not guarded, like every other callback of the host. An
  error that it throws is not caught. The panel map is not sent then.
- A finding that is not in `foreign` or `own` is ignored.
- [`examples/integration/panel-precedence.js`](../examples/integration/panel-precedence.js)
  holds a tested sample.

### The legacy event `propertiesPanel.setErrors`

That event carries errors only. Its map is therefore decided separately,
among the errors of an entry.

- An entry shows a warning in the full map and an error in the error map, if
  the winner of the precedence is a warning and the other side has an error.
- Example: `foreign-first`, a foreign warning and an own error. A panel with
  `setDiagnostics` shows the foreign warning. A panel without it cannot show
  a warning. It shows the own error.
- With `merge` the error map joins the errors only.
- A rule function decides the error map as well. In that run `foreign` and
  `own` hold errors only.

### Why the default is `foreign-first`

A foreign sender then sees its own message in the panel.
`usePropertiesPanelErrors` withdraws an error only while the panel still shows
exactly its text. If another text covered the error, the hook would never
withdraw it. The stored copy would outlive the error. See
[Known limits](#known-limits).

## Native panel states (numbers 4 to 6)

The panel renders these states itself. The adapter only sends the map. Browser
tests prove each state in the real bpmn-js-properties-panel.

The hosted demo shows each state:
[4](https://forschungsgruppe-digital-health.github.io/bpm-plus-diagnostics/?scenario=4), [5](https://forschungsgruppe-digital-health.github.io/bpm-plus-diagnostics/?scenario=5), [6](https://forschungsgruppe-digital-health.github.io/bpm-plus-diagnostics/?scenario=6) and
[7](https://forschungsgruppe-digital-health.github.io/bpm-plus-diagnostics/?scenario=7).

| Number | State | What the panel renders |
|---|---|---|
| 4 | Badge at the group | A dot in the group header with the highest severity of the entries of the group. `error` beats `warning`. The dot has a `title` such as "Section contains an error". |
| 5 | Error at the field | The message below the field and the class `has-error` at the entry. |
| 6 | Warning with an action | The message, the class `has-warning` and one button. |
| 7 | Hint at an entry | The message with an info icon. No class at the entry and no badge. |

The table describes the panel without the stylesheet of this library. With it each of
the messages 5 to 7 stands in a box and has the icon of its severity. See
[Message box](#message-box) and [Severity icons](#severity-icons).

- A hint with the severity `info` marks neither the entry nor the group. That
  is the behaviour of `@bpmn-io/properties-panel` 3.62.0.
- A closed group hides its entries. An error or a warning still shows as the
  badge. A hint in a closed group stays invisible until the user opens the
  group.
- The warning badge, hints and actions need a panel with `setDiagnostics`
  (3.56.0 or later). The baseline 3.35.1 shows the error badge and the field
  error only.

### Message box

The panel shows a message as coloured text below the field. The stylesheet
`properties-panel/properties-panel.css` draws a box around it. The box has a border and a
light background in the colour of the severity. The edge at the start of the text is
thicker than the others. The icon, the text and the action are inside the box.

| Part | Value |
|---|---|
| Border | 1 pixel, 3 pixels at the start of the text, a radius of 3 pixels |
| Width | the width of the input |
| Gap to the input and to a description | at least 4 pixels |
| Room inside | 5 pixels above and below, 8 pixels at the sides, 20 pixels for the icon |
| Colours | See [theming.md](theming.md#message-box-in-the-properties-panel). |

- The host imports the file. No JavaScript of the library does. The switch
  `displays.propertiesPanel` has no effect on it. A host without the adapter can import
  it as well.
- **It covers every message in an entry.** This includes a finding of this library, a
  mirrored hint, a message of another extension and the result of the validation of a
  field. The severity decides, not the sender.
- An element without any content gets no box. A message that an extension places outside
  of an entry stays as it is. So do a tooltip and the FEEL popup.
- The text is dark in every severity, because the colours of the panel are too light on
  the background. The rule wins against the rule of the panel in every order of the
  stylesheets.
- A long message wraps. A long word breaks at the edge of the text. The label of a long
  action wraps in its button. A panel of 250 pixels gets no horizontal scroll bar.
- In a right-to-left panel the thick edge and the icon stand at the right.
- The field keeps the look that the panel gives it. The panel shows no message at a toggle
  switch. So there is no box either.
- The panel pulls a checkbox up to the checkbox before it. A box at a checkbox leaves the
  usual 6 pixels to the next one. The panel pulls no field of another kind up and no
  checkbox inside a checkbox group. A box at a checkbox leaves 14 pixels there.
- The panel shows the action directly behind the text, or below it if the line is full. The
  box does not change that.
- The dmn-js-properties-panel 3.13.1 ships an older stylesheet. It has no rule for the
  action, so the button has the look of the browser. A host that loads the stylesheet of
  `@bpmn-io/properties-panel` gets the button of the panel in DMN as well.

### Severity icons

The panel draws an icon for an info only. An error and a warning are coloured text. The
stylesheet `properties-panel/properties-panel.css` draws one icon per severity in front
of the message. They are the icons of the markers and of the findings list.

| Severity | Icon | Panel that shows it |
|---|---|---|
| `error` | circle with a cross | every supported version |
| `warning` | triangle with `!` | `@bpmn-io/properties-panel` 3.56.0 or later |
| `info` | circle with `i` | `@bpmn-io/properties-panel` 3.56.0 or later |

- The icon covers the same messages as the box. The same file draws both.
- A message has exactly one icon. The stylesheet hides the info icon of the panel.
- A long message and its action start at the same edge, next to the icon. A message
  without a text shows the icon and its action. An element without any content gets no
  icon.
- The badge of a group and the marked field stay as they are.
- The icon is decorative. It has no name for a screen reader. Write the message so that
  it makes sense without the icon.
- Colours come from the tokens of `@bpmn-io/theme`. The contrast is at least 3:1 against
  the background of the box and against the panel. In
  forced colours the icon has the text colour. See [theming.md](theming.md#severity-icons).
- The file loads no image and no font.

The stylesheet names classes of the panel. They are no documented API of bpmn.io.
[ADR-0009](adr/0009-stylesheet-for-the-properties-panel.md) explains this and lists the
limits.

### Own rules of the host

There is no option for the box or for the icon. An own stylesheet of the host can change
both with the same selectors. Load it after the stylesheet of the library.

This rule takes the box away and keeps the icon. The text keeps its dark colour.

```css
.bio-properties-panel-entry .bio-properties-panel-error:not(:empty),
.bio-properties-panel-entry .bio-properties-panel-warning:not(:empty),
.bio-properties-panel-entry .bio-properties-panel-info:not(:empty) {
  border: 0;
  background: none;
  padding: 0;
  padding-inline-start: 20px;
}
```

These rules take the icon of an error away and keep the box.

```css
.bio-properties-panel-entry .bio-properties-panel-error:not(:empty)::before {
  display: none;
}

.bio-properties-panel-entry .bio-properties-panel-error:not(:empty) {
  padding-inline-start: 8px;
}
```

### Check time (number 6)

A finding can carry `checkedAt`, the time of the check in milliseconds since
the epoch. A panel diagnostic has a severity, a message and an action. It has
no field for a time. The adapter therefore appends the check time to the
message.

```text
The code could not be checked. (checked at 14:05)
```

- The template is `{message} (checked at {time})`. It runs through the
  `translate` service with the replacements `message` and `time`. A host
  translates it like every other text. `PANEL_TEXTS` holds the templates of
  the adapter. [i18n.md](i18n.md) lists every key of the library.
- The default format comes from `Intl.DateTimeFormat` with the locale of the
  runtime. A check on the current day shows the time of day. A check on another
  day shows the date and the time.
- The time is absolute, not relative. A text such as "5 minutes ago" would go
  stale, because the adapter sends only on a change.
- The option `formatCheckedAt` replaces the format. It receives `checkedAt` and
  the finding. For a mirrored hint it receives the hint. An empty result hides
  the check time. `false` hides it always.
- A new `checkedAt` changes the message. The adapter then sends the map again.
- The legacy event `propertiesPanel.setErrors` carries the same text.
- A foreign panel message stays unchanged.
- A finding has at most one action. The contract rejects a list. So a
  diagnostic carries exactly one action or none.

`formatCheckedAt(checkedAt, { now, locale })` is exported for hosts that render
the time elsewhere.

## Mirrored hints (number 7)

An application-wide problem such as an unreachable server has no entry. The
findings list shows it. So does the banner of the host, if the host turns it on. The
banner is off by default. The option `mirror` also shows the problem as a hint at
the entries that depend on the cause.

```js
const modeler = new BpmnModeler({
  additionalModules: [ PanelAdapterModule /* and the panel modules */ ],
  bpmPlusDiagnostics: {
    propertiesPanel: {
      mirror: [
        { source: 'medical-terminology', key: /^network:/, entryIds: [ 'terminologyCode' ] }
      ]
    }
  }
});
```

| Property | Values | Meaning |
|---|---|---|
| `source` | a source name or a list | The sources that the rule covers. The default is every source. |
| `key` | a text or a `RegExp` | A text must equal the key of the finding. A pattern must match it. |
| `entryIds` | an entry id, a list or `(finding, element) => entryIds` | The entries that show the hint. |
| `message` | a non-empty text | The text of the hint. The default is the message of the finding. See [Own text of a hint](#own-text-of-a-hint). |

A rule needs `source` or `key`. With both, both must match. An invalid rule
throws a `TypeError` when the editor starts. The error names the rule by its
position, for example `config.bpmPlusDiagnostics.propertiesPanel.mirror[0]`.

The rules of the mirror:

- Only a finding with the scope `application` is mirrored.
- The hint has the severity `info`. The findings list and the banner carry the real
  severity.
- The hint shows the message of the finding, or the `message` of the rule. The
  check time of the finding follows. The hint carries no action. The action
  stays at the row of the findings list and at the banner.
- The hint is no finding. The adapter never stores it in the core service. The
  banner, the findings list and the counter still see one finding per `key`.
  This is how the hint is de-duplicated with the banner.
- The core service de-duplicates findings by `key`. Two sources that report the
  same cause yield one hint.
- An entry shows one hint. The most severe matching finding provides it.
- A finding of the entry itself covers the hint, also one with the severity
  `info`.
- The cause is application wide. The hint shows at the configured entry of
  every element that has this entry. A function as `entryIds` can restrict it
  by element.
- The hint goes away when the source clears the finding. Closing the banner
  does not remove the hint, because the finding still exists.

### Own text of a hint

The finding says what happened. The hint says what it means for the field. With
`message` a rule gives the hint a text of its own. Without it the hint repeats
the message that the findings list and the banner show.

The rule works in a JSON file:

```json
{
  "propertiesPanel": {
    "mirror": [
      {
        "source": "medical-terminology",
        "entryIds": [ "terminologyCode" ],
        "message": "Bundled code systems only."
      }
    ]
  }
}
```

The file holds the object that the host passes as `bpmPlusDiagnostics`. See
[Display switches](displays.md#the-configuration-file). JSON has no patterns and
no functions. A rule in a file names a `source` or an exact `key`, and it lists
its entries.

- Only the entry shows the text. The finding in the core service keeps its
  message. So do the banner and the row in the findings list.
- The host translates the text itself, like every message of a finding. The
  library does not pass it to `translate`. A host with several languages builds
  the rule in code or keeps one file per language.
- The text is fixed. It holds no placeholders.
- The check time follows the text if the finding has one. `formatCheckedAt`
  gets the hint as its second argument. Its `message` is the own text. Its `key`
  and its `source` are those of the finding.
- Several rules can name the same entry for one finding. The first rule with a
  `message` provides the text. A rule without one hides no text of another rule.
- If several findings claim the entry, the most severe one provides the hint.
  The text then comes from the rules that match this finding.
- An own text does not change what covers a hint. A finding of the entry and a
  foreign message still win with every [precedence](#precedence-between-own-findings-and-foreign-messages).
  The strategy `merge` joins no hint.
- The [echo detection](#echoes) compares with the text that the adapter sent. So
  the own text is recognised when it comes back. A foreign message that equals
  the message of the finding is no echo then, because the adapter never sent it
  to this entry. It covers the hint.

### The service and the mode `consumer`

`getMirrorEntryIds(finding, element?)` of the service returns the entries of an
application finding. `resolveEntryIds` stays unchanged. It returns no entry for
an application finding.

In the mode `consumer` the maps of `getDiagnostics(element?)` and
`mergeDiagnostics(foreign, element?)` contain the hints. `mergeErrors` holds
errors only, so it contains none.

## Mode `owner`

The panel events `propertiesPanel.setDiagnostics` and
`propertiesPanel.setErrors` replace the whole map. Several senders overwrite
each other. In the mode `owner` the adapter is the only sender that reaches the
panel.

### Interception, the only exception to K7

K7 forbids global side effects and monkey-patching. The mode `owner` is the
one documented exception.

- The adapter listens to both panel events with the priority 5000. The panel
  listens with the default priority 1000.
- An event without the marker `bpmPlusDiagnostics: true` is a foreign event.
- The adapter stops the propagation of a foreign event. The panel never
  renders the partial foreign map.
- The adapter stores the foreign messages as findings of the source
  `external`. Their scope is `entry` with the element that the panel shows.
- The adapter then sends the merged map as its own event.

The interception uses the public event bus API. It patches no object and no
prototype. No other part of the library changes what other modules observe.

A foreign listener with a priority below 5000 does not see the foreign event.
It sees the merged event of the adapter instead. The hook
`usePropertiesPanelErrors` of bpmn-extension-medical-terminology listens to
`propertiesPanel.setErrors` with the default priority. With the channel `auto`
or `errors` it receives the merged error map with every send.

### Foreign messages

- The adapter keeps one snapshot per foreign event name. A foreign `setErrors`
  event replaces the `setErrors` snapshot only. The same holds for
  `setDiagnostics`.
- An empty foreign map removes the snapshot of its event.
- A `setErrors` value becomes an `error`. A `setDiagnostics` value keeps its
  severity, its message and its action. The adapter sends the original
  diagnostic back unchanged, including `ariaLabel` and `tooltip` of the action.
- A diagnostic without a message gets the label of its action as the message
  of the finding. Without an action it gets a translated placeholder.
- A snapshot belongs to the element that the panel showed when the event
  arrived. It is dropped when the panel shows another element. Senders that
  track the selection send again.
- While several elements are selected, the panel shows no entries. A foreign
  event then passes untouched. The next own event replaces it.

### One foreign message at several entries

A group shows its dot only if one of its own entries has a message. An extension with
a field deeper inside therefore reports its text twice: once for the field and once for
the entry of the group. `bpmn-extension-medical-terminology` does. It is one problem, so
the adapter stores one finding (issue #84).

| Display | What it shows |
|---|---|
| Properties panel | The message at every entry that the sender named. The dot of the group stays. |
| Findings list | One row. |
| Canvas marker and counter | One finding. |

The rule for two messages:

- **They merge if the panel event, the element, the severity and the text are equal.** Each
  difference keeps two findings.
- Only foreign messages of one panel merge. A finding of a source of this library never
  does. Neither does a finding that a host puts into the source `external` itself.
- The adapter merges before it stores. So every reader of the core service sees one
  finding: a display, `getCounts()` and a listener of `bpmPlusDiagnostics.changed`.
- The finding keeps the message of every entry in `panelEntries`. That property is not part
  of the finding contract. A message at one entry has no such property.
- An action that only one of the messages has becomes the action of the finding. In the
  panel each entry shows its own action.
- The order of the entries in the foreign map does not matter.

The finding lives as long as one of its entries carries the message. It keeps its key
then, so its row stays in the list and keeps the focus. This also holds while the entry
of the group shows the problem of another field. The key moves on only if the entry in the
key gets another message that has no other key to take.

**The row leads to the entry that the panel shows.** `scope.entryId` of a merged finding
is one of the entries. It does not say which one the user can see, because a map holds
entry ids only. The adapter therefore reads the document at the time of the click. It
looks for the elements with the attribute `data-entry-id`, like the panel itself does.

1. An entry without an element is no target. Neither is an entry whose own element is
   hidden. An entry in a closed group is a target. The panel renders it, and
   `propertiesPanel.showEntry` opens the group.
2. An entry that contains another one of the finding is no target. The inner one is the
   field.
3. Among several targets the first one outside of a closed group wins. If all of them are
   in closed groups, the first one in the document wins.
4. Without any target the adapter takes `scope.entryId`. This is the entry of the message
   with an action, else the first entry id in alphabetical order.

`resolveEntryIds(finding)` of the service returns every entry, the target first.

### Echoes

Some senders read the complete map from the panel and send it back with their
own changes. `usePropertiesPanelErrors` does that. The adapter removes the echo
before it stores the rest. An entry is an echo when both conditions hold.

- It equals a diagnostic that the adapter sent under the same entry id since
  the panel shows the element. For `setErrors` the comparison uses the message
  of a sent error.
- The sent diagnostic did not come from the snapshot of this event name.

An entry from the snapshot of the same event is no echo. Its sender repeats it
to keep it and omits it to remove it.

A merged message of the strategy `merge` is an echo as well. The adapter then
keeps the parts that came from the snapshot of this event. The sender did
repeat its own message, inside the merged text. So an echoed merged message
never grows and never becomes a finding itself.

The adapter remembers the sent diagnostics per entry, not only the last map.
The hook keeps the message that it displaced at an entry. It restores that
message when its own error goes away. The finding behind the message can be
gone by then. The memory holds up to eight diagnostics per entry. It is
cleared when the panel shows another element.

### Loop prevention

- Every own event carries `bpmPlusDiagnostics: true` in its payload. The
  adapter ignores marked events. Two copies of the library recognise each
  other, because the marker is a plain string key.
- The adapter does not send a map that equals the map the panel holds.
- Storing the `external` findings fires the change event of the core service.
  A guard keeps this change from starting a second send.
- The core service fires no change event for an identical list.

A unit test runs a sender that echoes every event it sees. The exchange ends
after one round in every channel and with every precedence.

## Mode `consumer`

Another part of the host owns the panel map, for example
`@camunda/linting/modeler`.

- The adapter sends no `propertiesPanel.setDiagnostics` and no
  `propertiesPanel.setErrors` event.
- It registers no listener for these events. It intercepts nothing.
- `mergeDiagnostics(foreign, element?)` merges the map of the owner with the
  findings of an element. The option `precedence` decides an entry that both
  sides claim. The map of the owner is the foreign side.
- `mergeErrors(foreign, element?)` does the same for the payload of
  `propertiesPanel.setErrors`.
- Both methods store nothing and send nothing. They read a foreign map the
  way the panel reads it. A text is an error. Of a list the most severe
  diagnostic counts.
- `getDiagnostics(element?)` returns the map of the findings alone.
- `resolveEntryIds(finding, element)` stays available.

```js
const adapter = modeler.get('bpmPlusDiagnosticsPanelAdapter');

eventBus.fire('propertiesPanel.setDiagnostics', {
  diagnostics: adapter.mergeDiagnostics(ownDiagnostics)
});
```

Both methods also work in the mode `owner`. A host can ask what an entry would
show.

## Panels without `setDiagnostics`

`propertiesPanel.setDiagnostics` exists from `@bpmn-io/properties-panel`
3.56.0 on. The baseline of this library is 3.35.1.

Verified in the source of 3.35.1 (`dist/index.esm.js`):

- The panel subscribes to `propertiesPanel.setErrors` only. The handler is
  `({ errors }) => setErrors(errors)`. Every event replaces the whole map.
- The map holds one text per entry id. An entry reads it with `useError(id)`
  and renders it in `.bio-properties-panel-error`.
- The panel has no listener for `propertiesPanel.setDiagnostics`. Such an
  event has no effect.

Verified in the source of 3.62.0: both events write the same state. A
`setErrors` event becomes a map of errors.

### The channel `auto`

ADR-0003 asks for a capability detection that does not compare version
strings. The event bus has no public way to ask whether the panel listens to
an event. The panel package cannot be imported either, because it is an
optional peer. The adapter therefore needs no detection at all.

- It sends `propertiesPanel.setErrors` first. The map holds the error findings
  only. Each value is the message.
- It sends `propertiesPanel.setDiagnostics` second, with the full map.
- A panel with `setDiagnostics` takes both. It ends with the full map. Both
  events arrive in the same tick.
- A panel without `setDiagnostics` ignores the second event. It shows the
  errors.

On a panel without `setDiagnostics` warnings, hints and actions do not appear
in the panel. They stay in the core service for the canvas, the findings list
and the host channels. Foreign errors survive in the same way as on a newer
panel. A foreign `setDiagnostics` event even gains something. Its errors reach
the old panel through `setErrors`.

The host can override the channel. `diagnostics` sends `setDiagnostics` only.
`errors` sends `setErrors` only.

Browser tests run against both peer sets. The `lowest` set proves the error
path and the survival of foreign errors on 3.35.1.

## Without a properties panel

The adapter looks up the service `propertiesPanel` once. Without it the
adapter registers no listener and sends no event (K4). `isActive()` returns
`false`.

## Known limits

- A sender that echoes a stale map after the selection changed binds the stale
  entries to the new element. They stay until its next event or the next
  selection change. Upstream shows stale entries in the same situation. The
  hook `usePropertiesPanelErrors` does this in the channel `diagnostics`. When
  its entry unmounts, it sends the error map of the previous element back. An
  own error of that element then shows at the new element as a foreign one.
  With the channels `auto` and `errors` the hook sees every merged error map
  and sends nothing stale. A browser test proves that with a copy of the hook.
  Hosts that run such a sender keep the default channel `auto`.
- Two foreign senders on the same event still overwrite each other. This
  matches the upstream behaviour.
- The hook `usePropertiesPanelErrors` withdraws its error only while the
  panel shows exactly its text. With `own-first`, `merge` or a function that
  covers its text, the hook sends nothing when its error goes away. The
  finding of the source `external` then stays until the panel shows another
  element. This holds only for an entry that the hook and a finding share.
  `foreign-first` and `most-severe` always show the text of a `setErrors`
  sender. Hosts that run this hook keep one of the two. A browser test proves
  the limit.
- Two fields of one element that report the same text through the same event are
  one row, for example two times "Enter a value.". The adapter cannot tell them from
  a field and its group. The row leads to the first of the two. The panel shows the
  message at both. The row stays until both are fixed. It leads to the field that is left.
- The panel focuses an entry only if the component of the entry listens to
  `propertiesPanel.showEntry`. The entries of `@bpmn-io/properties-panel` do. The entry
  `annotation-search` of `bpmn-extension-medical-terminology` does not. The row then
  names the right entry and selects the element, but the panel does not move.
- The strategy `merge` joins the most severe message of each side. A third
  message at the same entry stays a finding and shows in the canvas and in
  the list only.
- A foreign message counts as an echo if it equals a message that this
  library sent at the same entry since the panel shows the element. This also
  holds after the finding behind that message went away.
- A diagram that shares its store with another diagram also shares the source
  `external`. Each adapter marks its snapshots and touches only its own. With a
  shared store the owner is part of the key. An adapter withdraws its snapshots
  on `diagram.clear` and `diagram.destroy`. See [dmn.md](dmn.md) and
  [ADR-0007](adr/0007-dmn-coordinator-on-manager-level.md).
- The findings list and the markers still show the snapshot of another
  diagram on the same store. Two bpmn-js instances on one store are such a
  case. dmn-js clears a view before it opens another one, so its views never
  hold snapshots at the same time.
- A mirrored hint in a closed group is not visible. The panel shows no badge
  for the severity `info`.
- The check time is part of the message text. A screen reader reads it with
  the message. It cannot be styled on its own.

## Tests

| File | Proves |
|---|---|
| `test/unit/properties-panel/entries.test.js` | every step of the entry resolution order |
| `test/unit/properties-panel/diagnostics.test.js` | severity and action mapping, the collapse rule, the legacy error map |
| `test/unit/properties-panel/adapter.test.js` | both modes, the channels, K2, echoes, no event loop, the inert state without a panel, two adapters on a shared store |
| `test/unit/properties-panel/precedence.test.js` | the option `precedence` as pure functions: every strategy, the function form, the fallbacks, the joined diagnostic |
| `test/unit/properties-panel/adapter-precedence.test.js` | the option in the adapter: every strategy, the function form and the default in both modes and on both events, the error map, echoes of a merged message, no event loop |
| `test/browser/panel-precedence.test.js` | the option in the real panel on both peer sets: every strategy, the function form, the default, the mode `consumer`, a copy of the hook next to `merge`, the limit of the hook with `own-first` |
| `test/unit/properties-panel/duplicates.test.js` | one foreign message at several entries as pure functions: what merges, the keys over time, the way back to the panel, the entry that a row leads to |
| `test/unit/properties-panel/adapter-duplicates.test.js` | the same message in the adapter with the findings list, the marker and the counter: one row and one count, both entries in the panel, the events of the store, the navigation |
| `test/browser/panel-duplicates.test.js` | the same message in the real panel on both peer sets: the dot of the group, one row, the focus in the field of a closed group |
| `test/unit/properties-panel/mirror.test.js` | the mirror rules: validation, matching by source and key, one hint per entry, the text of a rule |
| `test/unit/properties-panel/checkedAt.test.js` | the format of the check time and the translated message |
| `test/unit/properties-panel/adapter-mirror.test.js` | hints and check time in the adapter: one hint per cause, no extra finding, echoes, the mode `consumer` |
| `test/unit/properties-panel/adapter-mirror-message.test.js` | the own text of a hint in the adapter: the unchanged finding, a rule from JSON, every precedence and every channel, echoes, both modes |
| `test/browser/panel-mirror.test.js` | the sketch numbers 4 to 7 in the real panel: group badge, field error, warning with one action and the check time, mirrored hint |
| `test/browser/panel-mirror-message.test.js` | the own text of a hint in a BPMN host and in a DMN host with the banner, the findings list and the real panel, next to a copy of the hook, in both modes |
| `test/browser/panel-adapter.test.js` | rendering in the real panel in both modes, K2 with both foreign events, the legacy path on the `lowest` set, the DRD of dmn-js |
| `test/panel-icons.test.mjs` | the stylesheet and `src/shared/severity-icon.js` have the same shapes. It changes nothing but the box, the text colour and the icon, and it loads nothing. |
| `test/browser/panel-icons.test.js` | the severity icons in the real panels of bpmn-js and dmn-js: one icon per message for own, mirrored and foreign messages, the layout, the contrast of the rendered pixels, forced colours, the panel without the stylesheet |
| `test/browser/panel-box.test.js` | the message box in the same panels: the computed colours and their contrast, the order of the stylesheets, every kind of entry, long words, a narrow and a right-to-left panel, the focus ring of the action, forced colours, the samples of [Own rules of the host](#own-rules-of-the-host) |
| `test/browser/matrix/` | the integration matrix: K2 next to a double and the real bpmn-extension-medical-terminology (case c), next to the real `@camunda/linting/modeler` in both modes (case d) and in dmn-js-properties-panel (case e). See [testing.md](testing.md#integration-matrix-a-to-e). |
| `test/browser/panel-adapter-echo.test.js` | a copy of the hook `usePropertiesPanelErrors` inside the real panel: its errors survive, no echo of own findings, no event loop, no stale message when the hook and a finding share an entry |

The browser test also writes a screenshot of the panel with the states 4 to
7. This command writes it to the git-ignored folder `docs/screenshots/`. CI
uploads it as an artifact. The repository holds no screenshots. See [testing.md](testing.md#screenshots).

```bash
VITE_BPD_SCREENSHOTS=1 npm run test:browser -- panel-mirror
```
