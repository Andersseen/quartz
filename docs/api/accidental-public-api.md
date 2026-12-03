# Accidental and implementation-facing public API

Members that are exported (so they appear in the API snapshots) but were **never intended as consumer contract**, with an explicit disposition for each. Reviewed in 0.28, resolved in 0.30. Source of truth for what
shipped: the API guard against the published 0.16.0 tarballs ([compatibility report](../releases/0.17.0-compatibility-report.md)).

## Removed in 0.30 (never published, so no npm consumer is affected)

| Member                                   | Added in         | Why it was public                        | Internal mechanism now                                                                                  | Behaviour proven by                                          |
| ---------------------------------------- | ---------------- | ---------------------------------------- | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| `AccordionItemDirective.blurredThisTask` | 0.16.1 candidate | Read by the sibling `AccordionDirective` | `accordion-focus-memory.ts` (existed since 0.28)                                                        | `accordion.directive.spec.ts`                                |
| `DraggableDirective.onPress()`           | 0.27             | Angular host-listener target             | `Renderer2.listen` in the constructor, released on destroy; no host binding, so no public member needed | `draggable.directive.spec.ts`, `drag-drop.lifecycle.spec.ts` |
| `TreeService.tabbableId`                 | 0.27             | Read by `TreeNodeComponent`              | `tree-tab-stop.ts`: one computed per service, derived from public `visibleNodes()` and `activeId()`     | `tree.interaction.spec.ts`                                   |
| `StepperDirective.hasPanelFor()`         | 0.27             | Called by `StepTriggerDirective`         | `stepper-panel-presence.ts`                                                                             | `stepper.contract.spec.ts`                                   |

None of the new files is exported from a package barrel, and no new token, service or export was introduced. `quartz add tree` and `quartz add stepper` copy the new files.

## Retained

| Member                              | First published | Disposition                                                                                                                                   |
| ----------------------------------- | --------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `AccordionItemDirective.hasFocus`   | 0.16.0          | Keep. Published; changing it needs a later breaking change ([QZ-API-03](v1-scope.md#v1-decision-register))                                    |
| `TreeNodeComponent.isFirst` (input) | 0.16.0          | Keep, `@deprecated` (no effect). Removal needs a published minor that carries the deprecation ([QZ-API-02](v1-scope.md#v1-decision-register)) |
| `QzIdGenerator` (Core)              | 0.17.0 (new)    | Intentional infrastructure: application-scoped ids shared by Core and Primitives                                                              |
| `ComboboxDirective.optionCount`     | 0.17.0 (new)    | Intentional API, documented in the Combobox guide                                                                                             |
| `FormFieldDirective.showInvalid`    | 0.17.0 (new)    | Intentional API, documented in the FormField guide                                                                                            |
| `Toast`/`ToastOptions.closeLabel`   | 0.17.0 (new)    | Intentional API (localization), with its default                                                                                              |

`@internal` JSDoc tags on published members (for example `OverlayTriggerDirective.onKeydown`) do not remove them from the typings and are not treated as doing so.
