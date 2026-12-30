---
title: Quartz, Angular Aria, CDK and ng-primitives
description: Which headless library to choose for Angular, and when not to choose Quartz.
group: Guides
order: 12
---

All four are headless: they bring the behaviour and you bring the styles. If you are on Angular 22 and have no strong reason to look elsewhere, start with Angular Aria and Angular CDK. The Angular team maintains both.

| Library                                                                    | Choose it when                                                                                                                                           | Keep in mind                                                                                 |
| -------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| [Angular Aria](https://angular.dev/guide/aria/overview) 22.3.6             | You want the official ARIA patterns: accordion, combobox, grid, listbox, menu, tabs, toolbar and tree                                                    | Needs Angular CDK. No dialog, toast or date picker                                           |
| [Angular CDK](https://www.npmjs.com/package/@angular/cdk) 22.3.6           | You need proven building blocks: overlay, dialog, drag and drop, virtual scroll, table                                                                   | Low level: you assemble many of the finished patterns yourself                               |
| [ng-primitives](https://github.com/ng-primitives/ng-primitives) 0.132.0    | You want the widest catalogue, with number field, rating, password and context menu                                                                      | Before 1.0, breaking changes can arrive in minor versions. Needs Angular CDK and Floating UI |
| [Quartz](https://www.npmjs.com/package/@quartz-headless/primitives) 0.21.0 | You want overlays, forms, tree, splitter, sidebar and drag and drop under one API, without Angular CDK, or you want to copy the source into your project | Before 1.0, one maintainer, not yet tested by hand with screen readers                       |

Versions, dependencies and documentation were read on 30 December 2026. The other three were not tried in an application.

## When not to choose Quartz

- You need an API that will not change, or a team behind the library.
- Your project requires accessibility already verified with screen readers.
- You are on an Angular version older than 21.2.
- You need a data grid. Angular Aria has one and Quartz does not.
- You want components that already look finished. Use Angular Material or another styled library.

You can mix them. For example, use Angular Aria for tabs and Quartz for the splitter.
