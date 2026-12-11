# Manual de ejecución del roadmap 1.0

> **Current status · 2026-12-11 (0.34).** PR #75 (0.33) is integrated (`main` `5f5d07a`, post-merge run `48734196576` green). On branch: [0.34 — consumer runtime reliability and integration diagnostics](0.34-consumer-runtime-reliability.md). The recurring local WebKit `page.goto` / `browserContext.close` timeouts are explained: macOS WebKit under Playwright 1.59 stops navigating after 63 pages in one browser process (reproduced without Quartz; Linux unaffected); the test suites now give each WebKit process a page budget. Latest published `0.16.0`, candidate `0.17.0` (unpublished, bytes unchanged), API **not frozen**, manual gates pending, no adopter. Older status blocks below are history.
>
> **Current status · 2026-12-10 (0.33).** PRs #72–#74 are integrated (`main` `bd68484`, run `47347042510` green; scheduled `47844718083` green). On branch: [0.33 — developer experience, version-aware documentation and adoption readiness](0.33-developer-experience-adoption-readiness.md). Latest published `0.16.0`, candidate `0.17.0` (unpublished), API **not frozen**, manual gates pending, no adopter. Older status blocks below are history.
>
> **Current status · 2026-12-03 (0.31).** 0.30 is integrated (PR #68, `1d8589e`; its post-merge run `47136533324` failed on a Firefox test race), as is PR #69 (npm Trusted Publishing, `0f96b15`). On branch: [0.31 — distribution accuracy, Toast focus return, release integrity](0.31-distribution-accessibility-assurance.md). Latest published `0.16.0`, candidate `0.17.0` (unpublished), API **not frozen**, manual gates pending. Older status blocks below are history.
>
> **Current status · 2026-12-03 (0.30).** 0.29 is **integrated**: PR #67 merged as `main` `622669d`, post-merge workflow `47082872245` green. On branch: **0.30 — pre-publication API cleanup**
> ([roadmap](0.30-prepublication-api-cleanup.md)), an engineering milestone, not an npm version. Latest published `0.16.0`, candidate `0.17.0` (unpublished), API **not frozen**, manual gates pending. Open decisions: [register](../api/v1-scope.md#v1-decision-register). Older status blocks below are history.
>
> **Status · 2026-12-03 (0.29).** 0.26, 0.27 and 0.28 are integrated (PRs #64, #65, #66; `main` `61a07c2`). Then in progress: [0.29 — Core foundation contracts](0.29-core-foundation-contracts.md).
> Latest published `0.16.0`; candidate `0.17.0`; API not frozen; manual gates and external adoption pending. Next after 0.29: [1.0 validation](1.0-validation.md). Older status blocks below are history.
>
> **Status · 2026-11-30 (0.26).** 0.25 is **integrated**: PR #63 merged as `main` `7668388`, post-merge workflow `46395525596` green
> and Cloudflare Pages deployed; npm and the GitHub Release were skipped (nothing published; latest published `0.16.0`, manifests the unpublished
> `0.16.1`). In progress: **0.26 — RC stability evidence** ([roadmap](0.26-rc-stability-evidence.md)): the five-round, three-engine, zero-retry runner
> (`pnpm e2e:stability`), the dispatch-only `release-stability.yml` workflow, the `rc-stability` preflight gate for `-rc.N` / `1.0.0`, and the fix
> for the Firefox catalogue flake. The RC gate itself is **not** satisfied (no candidate exists). Open gates unchanged: manual screen-reader matrix
> (rows 1–13 PENDING), genuine Firefox/Safari Autofill, API freeze decision, `npm-release` environment, first guarded publication, two external
> integrations. The Spanish paragraph below is the previous status and is kept as history.
>
> **Estado actual · 2026-11-30.** Integrados en `main`: 0.15 (PR #46), 0.16 (PR #49), 0.17 (PR #50), 0.18 (PR #51), 0.19 (PR #52), 0.20 (PR #53), 0.21 (PR #54),
> 0.22 (PR #57), 0.23 (PR #58), preparación de 0.16.1 (PR #61) y 0.24 (PR #62, `dc40b04`, workflow post-merge `45977898831` verde). Desde 0.17 cada
> "0.x" es un **hito de ingeniería, no una versión npm**: la última versión publicada es `0.16.0`; las manifests contienen `0.16.1` preparada y **no
> publicada**. La API es candidata a congelación, **no congelada**; no existe beta 1.0. En curso: **0.25 — contratos de accesibilidad y tecnología de
> asistencia** ([roadmap](0.25-accessibility-contracts.md)). Puertas abiertas: matriz manual de lector de pantalla (filas 1–13 PENDING),
> Autofill genuino en Firefox/Safari (solo Chrome verificado), decisión de congelación de la API, primera publicación guardada.
> Estado histórico (2026-10-28), conservado: PR #45 integró 0.14, pero el workflow `40654239949` falló E2E y dejó npm/Pages omitidos; las manifests siguen en 0.13.0. La rama `feat/quartz-0.15-feedback-indicators` completa la implementación 0.15 en el PR #46 (borrador, sin version bump); el mantenimiento está en PR #47 (borrador). Ver `docs/releases/0.15-acceptance.md` para provenance, diagnóstico de rutas y puertas abiertas. No integrar/publicar hasta reconciliar 0.13 y 0.14.
> Estado histórico al redactar: 0.11 integrado pero pendiente de release; 0.12 implementado y validado localmente. Requisito de producto: paridad de comportamiento con todos los componentes de Volt UI
> ([inventario](../api/volt-parity.md)); por eso hay siete minors de paridad (0.10–0.16) antes de consumo (0.17) y congelación (0.18). Este directorio contiene documentación, no autorización para publicar.
> Estrategia y alcance: [ROADMAP](../../ROADMAP.md). Evidencias: [diagnóstico](../releases/V1_AUDIT.md).

## 1. Cómo usar este plan con modelos pequeños

El orquestador conserva la visión del producto, resuelve decisiones y entrega encargos
acotados. El implementador ejecuta un contrato, no diseña la biblioteca completa.
El revisor comprueba comportamiento y alcance sin asumir que un resultado verde prueba todo.
Son responsabilidades: no requieren tres personas ni tres modelos concurrentes.

**No lanzar todas las fases a la vez.** Completar la puerta de salida de una minor antes de
integrar cambios dependientes de la siguiente. No delegar a un modelo económico decisiones
abiertas de API, diseño de foco modal o compatibilidad de paquetes.

## 2. Reparto de responsabilidades

| Rol                               | Decide / entrega                                                                                      | No le corresponde                                                     |
| --------------------------------- | ----------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| Responsable de producto           | Alcance 1.0, consumidores objetivo, exclusiones, compromiso de soporte                                | Elegir detalles internos de cada bug fix                              |
| Orquestador / responsable técnico | Contratos, dependencias, especificaciones, asignación, impacto SemVer y cierre de gates               | Dar por terminado trabajo sin evidencia                               |
| Implementador                     | Cambio mínimo, regresiones, ejemplo/documentación de su contrato y registro de comandos               | Cambiar API, dependencies o archivos compartidos fuera del encargo    |
| Revisor                           | Contrastar spec→diff→pruebas; buscar regresiones y sobrealcance                                       | Completar silenciosamente requisitos omitidos por el implementador    |
| Integrador / QA                   | Compatibilidad entre tareas, suites completas, fixtures externos, accesibilidad y aceptación de minor | Sustituir pruebas de cada tarea con una revisión superficial al final |
| Responsable de release            | Artefactos, versionado, canales y publicación expresamente autorizada                                 | Publicar automáticamente porque terminó un encargo de desarrollo      |

Una misma persona puede asumir varios roles en momentos distintos. El trabajo mecánico y los
casos de prueba aislados son buenos encargos para modelos pequeños. Reservar revisión de
contratos y decisiones transversales al responsable técnico.

## 3. Jerarquía de documentos y decisiones

1. Instrucciones y autorizaciones vigentes del usuario y `AGENTS.md`.
2. Especificación aprobada del encargo, compatible con las decisiones de alcance.
3. [ROADMAP](../../ROADMAP.md) para objetivos y gates; ficha de minor para orden operativo.
4. Código/tests reales como evidencia del estado actual; el diagnóstico es una fotografía.

El [WORKFLOW existente](../ai/WORKFLOW.md) pide aprobar la especificación antes de cambios
mayores que un bug fix: «REVIEW → the user approves/edits the spec». El responsable técnico
prepara primero una spec concreta y registra esa aprobación o la autorización ya existente;
no solicitar otra vez aprobación de una decisión ya autorizada. Este roadmap sigue siendo
una propuesta: no simular que sus decisiones abiertas están aprobadas.

Cuando código, spec y docs discrepen, describir la discrepancia y devolverla al orquestador.
No elegir el comportamiento más fácil ni modificar tests para hacer pasar un contrato distinto.

## 4. Contexto que recibe cada encargo

Lectura común: `AGENTS.md`, referencia RTK, `docs/ai/CONTEXT.md`, estado vigente de la tarea en
`docs/ai/STATE.md`, reglas pertinentes de `BEST_PRACTICES.md` y sección aplicable de
`ARCHITECTURE.md`. Añadir solo la ficha de minor, spec aprobada, implementación y specs de su
área. No cargar toda la auditoría ni todas las fichas en cada sesión.

El orquestador prepara un paquete de contexto con:

- ID de tarea, commit de partida y dependencias cerradas.
- Problema y un ejemplo observable de antes/después.
- Contrato aprobado, incluyendo casos límite y decisiones que no debe reinterpretar.
- Lista concreta de archivos editables, archivos solo de lectura y excepciones autorizadas.
- Casos de aceptación, comandos pertinentes y entregable esperado.
- Estado de archivos compartidos y quién los integra.

Las carpetas señaladas en cada ficha son el área de referencia. **Antes de asignar**, el
orquestador reduce ese área a la lista exacta de archivos del encargo; no concede escritura
indiscriminada sobre todo `packages/` o toda la demo.

## 5. Tamaño y orden del trabajo

Cada encargo tiene un solo comportamiento principal. Si una tarea requiere decisiones de
otra familia o cambia varias máquinas de estado, dividirla en subtareas `XX-YY.a`, `.b`, etc.
Una tarea de diseño puede producir varias specs; no es una orden de implementar todas juntas.

Para cada comportamiento:

1. Reproducir o demostrar el hueco de garantía.
2. Escribir la spec y sus casos de aceptación; resolver decisiones antes de implementar.
3. Para un bug confirmado, añadir la regresión que falla por ese bug, no por configuración.
4. Implementar el cambio mínimo y actualizar el ejemplo/documentación afectados.
5. Ejecutar verificación focalizada, después los checks exigidos por el repositorio.
6. Revisar el diff y entregar evidencia. El orquestador decide integración y cierre.

No abrir refactors de estilo al arreglar comportamiento. Si un hallazgo nuevo no pertenece al
encargo, registrarlo con reproducción/prioridad y continuar el trabajo independiente. Si invalida
el contrato asignado, marcar ese encargo bloqueado por decisión y devolverlo al orquestador.

## 6. Archivos con un único integrador

`public-api.ts`, `cli/registry.js`, manifiestos, lockfile, configs de build/tests,
`.github/workflows/deploy.yml`, `CHANGELOG.md`, `STATE.md` y navegación compartida de la demo
tienen un único escritor por lote. Los implementadores describen el cambio necesario en su
entrega si no tienen esos archivos asignados. No editar el mismo E2E monolítico simultáneamente.

Puede haber trabajo independiente sobre specs o carpetas distintas cuando el contrato común
esté cerrado y exista autorización para trabajo paralelo. La independencia se decide por
archivos y dependencias; no por el mero hecho de tener modelos disponibles.

## 7. Verificación sin desperdiciar trabajo

Durante implementación, empezar por el spec afectado. Core debe estar construido antes de
probar Primitives con resolución real por `node_modules`. Para cerrar cambios de biblioteca,
cumplir `pnpm typecheck` y `pnpm test`, además del lint y del E2E pertinente cuando corresponda.
Al cerrar una minor, el integrador ejecuta la suite completa y checks de build/consumo disponibles.

Respetar el prefijo `rtk` de `AGENTS.md`; por ejemplo, `rtk proxy pnpm typecheck` y
`rtk proxy pnpm exec vitest run <spec>`. Estos son comandos de verificación, no órdenes de
publicar. No ejecutar `publish:lib` ni `pages:deploy` como parte de una comprobación.

No repetir suites completas por cada cambio de una frase. Si una herramienta está bloqueada,
registrar el bloqueo y el comando no verificado; no declarar «todo verde» por inferencia.

## 8. Plantilla de encargo para copiar a otro modelo

> Implementa únicamente **[ID / título]**, desde **[commit]**.
>
> Objetivo observable: **[antes → después]**.
> Spec aprobada: **[ruta + estado/aprobación]**.
> Dependencias cerradas: **[IDs + evidencia]**.
> Lee: **[contexto común + archivos concretos]**.
> Puedes editar: **[lista exacta]**.
> Mantén: **[contratos/invariantes que no deben cambiar]**.
> No incluye: **[features/refactors/exports fuera de scope]**.
> Aceptación: **[casos numerados, incluido el fallo o borde principal]**.
> Verificación: **[comandos focalizados y checks obligatorios]**.
>
> Si falta una decisión de contrato, describe el caso y devuélvelo al orquestador; no inventes
> una API. Entrega cambios, pruebas reales, límites y asuntos pendientes. No publiques ni
> cambies de minor. No afirmes que has probado comandos que no ejecutaste.

## 9. Formato de entrega y revisión

El implementador entrega ID, commit/diff, archivos modificados, comportamiento resultante,
tabla criterio→prueba→resultado, comandos con exit code y pendientes. Indicar impacto público
y cambios compartidos que necesita el integrador. Evitar transcripciones largas de logs.

El revisor responde **aceptado**, **requiere cambios** o **bloqueado por decisión**, con
evidencia concreta y archivo. Comprueba al menos: contrato, caso negativo, cleanup, límites de
paquete, naming público, a11y aplicable y ausencia de cambios ajenos. Un comentario «LGTM»
sin comprobación no cierra una puerta de salida.

El integrador registra el cierre en STATE y en la ficha de tarea; actualiza la spec. Los IDs
cerrados no se reutilizan. Un fallo posterior abre regresión enlazada con su tarea de origen.

## 10. Estado inicial de las fases

| Fase            | Estado                                                                    | Condición para iniciar implementación                                                                                                                                                                                                                         |
| --------------- | ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0.7             | Implementada                                                              | Ver `docs/releases/0.7-acceptance.md`                                                                                                                                                                                                                         |
| 0.8             | Implementada                                                              | Ver `docs/releases/0.8-acceptance.md`                                                                                                                                                                                                                         |
| 0.9             | Implementada                                                              | Ver `docs/releases/0.9-acceptance.md`                                                                                                                                                                                                                         |
| 0.10            | Implementada                                                              | Ver `docs/releases/0.10-acceptance.md`                                                                                                                                                                                                                        |
| 0.11            | Implementada                                                              | Ver `docs/releases/0.11-acceptance.md`                                                                                                                                                                                                                        |
| 0.12            | Publicada como 0.12.0 con discrepancia de fuente                          | Evidencia en [`0.12-acceptance.md`](../releases/0.12-acceptance.md); no republicar versión inmutable                                                                                                                                                          |
| 0.13            | Implementación integrada; versión reconciliada en PR #44                  | [`0.13-acceptance.md`](../releases/0.13-acceptance.md); verificar paquetes, release y Pages 0.13.0                                                                                                                                                            |
| 0.14            | Desarrollo aislado iniciado                                               | No merge/publicar hasta verificar el cierre de la cadena 0.13                                                                                                                                                                                                 |
| 0.15            | Implementada e integrada (PR #46)                                         | [`0.15-acceptance.md`](../releases/0.15-acceptance.md); versión 0.15.0 desde su snapshot de fuente                                                                                                                                                            |
| 0.16            | Implementada (PR de feature abierto)                                      | [`0.16-acceptance.md`](../releases/0.16-acceptance.md); no integrar hasta cerrar la cadena 0.13–0.15                                                                                                                                                          |
| 0.17            | Integrada (PR #50); **no aceptada** ni publicada                          | Autofill real verificado en Chrome (0.19); revisión manual con lector de pantalla **pendiente**; ver [`0.17-acceptance.md`](../releases/0.17-acceptance.md)                                                                                                   |
| 0.18            | Integrada (PR #51); **no aceptada** ni publicada                          | Pipeline build-once sin publicación real todavía; API = candidato, no congelada; ver [`0.18-acceptance.md`](../releases/0.18-acceptance.md)                                                                                                                   |
| 0.19            | Ingeniería en rama; **no aceptada**                                       | Minor adicional de aceptación y estabilización pre-beta (sin componentes nuevos); ver [`0.19-acceptance-beta-readiness.md`](0.19-acceptance-beta-readiness.md) y [`0.19-acceptance.md`](../releases/0.19-acceptance.md)                                       |
| 0.20–0.25       | Integradas; 0.25 integrated via PR #63 (`7668388`), not formally accepted | Engineering milestones, not npm releases; see the respective acceptance records ([0.25](../releases/0.25-accessibility-acceptance.md))                                                                                                                        |
| 0.26            | Integrated (PR #64, `63d8da6`); not formally accepted                     | [`0.26-rc-stability-evidence.md`](0.26-rc-stability-evidence.md), [`0.26-acceptance.md`](../releases/0.26-acceptance.md) (reconstructed in 0.27: original never committed); provides the RC five-run gate, does not satisfy it; first hosted run not executed |
| 0.27            | Integrated (PR #65; public surface hardening)                             | [`0.27-public-surface-hardening.md`](0.27-public-surface-hardening.md), [`0.27-acceptance.md`](../releases/0.27-acceptance.md); five non-Volt families audited, fixed, installed-package verified; V1 scope recommendations, no freeze                        |
| 0.28            | Integrated (PR #66; prepares npm `0.17.0`, publishes nothing)             | [`0.28-release-consolidation.md`](0.28-release-consolidation.md), [`0.28-acceptance.md`](../releases/0.28-acceptance.md), [`0.17.0-compatibility-report.md`](../releases/0.17.0-compatibility-report.md)                                                      |
| 0.29            | Integrated (PR #67, `622669d`)                                            | [`0.29-core-foundation-contracts.md`](0.29-core-foundation-contracts.md), [`0.29-acceptance.md`](../releases/0.29-acceptance.md)                                                                                                                              |
| 0.30            | Engineering on branch (pre-publication API cleanup)                       | [`0.30-prepublication-api-cleanup.md`](0.30-prepublication-api-cleanup.md), [`0.30-acceptance.md`](../releases/0.30-acceptance.md)                                                                                                                            |
| Beta / RC / 1.0 | No iniciada                                                               | API congelada, **inventario Volt sin filas C/P/M** y autorización de la release                                                                                                                                                                               |
| 0.32            | Integrated (PR #72, `93893f1`)                                            | [`0.32-release-evidence-integrity.md`](0.32-release-evidence-integrity.md), [`0.32-acceptance.md`](../releases/0.32-acceptance.md)                                                                                                                            |
| 0.33            | Engineering on branch (version-aware docs, first install, CLI)            | [`0.33-developer-experience-adoption-readiness.md`](0.33-developer-experience-adoption-readiness.md), [`0.33-acceptance.md`](../releases/0.33-acceptance.md)                                                                                                  |
