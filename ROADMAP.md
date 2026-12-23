# Roadmap hacia Quartz Headless 1.0

## Estado actual (2026-12-23)

- **Publicado en npm:** `0.20.0` (Core y Primitives), con las puertas manuales de accesibilidad exceptuadas por el maintainer ([registro](docs/releases/0.20.0-acceptance.md)).
- **Siguiente versión:** `0.21.0`, sin publicar. Su contenido está en `[Unreleased]` del [CHANGELOG](CHANGELOG.md).
- **API:** candidata a congelación, **no congelada**.
- **Pendiente antes de la beta:** revisión manual con lector de pantalla y Autofill, decisión de congelar la API y dos integraciones externas (ver §4, de beta a 1.0).

Las secciones 1 a 8 son el plan original hacia la 1.0; los hitos 0.7–0.40 ya están implementados. Los estados anteriores están en el [historial](#historial-de-estados).

Requisito de producto nuevo: la 1.0 cubre el comportamiento headless de **todos** los componentes de Volt UI ([inventario](docs/api/volt-parity.md)). Por eso la secuencia 0.10/0.11 anterior (consumo y congelación) pasa a 0.17/0.18, detrás de siete hitos de paridad.
Este documento recoge el camino restante hacia 1.0; el hito 0.6 queda archivado en
[0.6 acceptance](docs/releases/0.6-acceptance.md).
Evidencias y resultados: [diagnóstico técnico](docs/releases/V1_AUDIT.md).
Encargos por minor, reparto de responsabilidades y protocolo para modelos:
[manual de ejecución](docs/roadmap/README.md).

## 1. Objetivo de producto

Publicar dos bibliotecas Angular que otro equipo pueda instalar, integrar en su sistema de
diseño y actualizar con confianza. La 1.0 debe garantizar una API documentada, comportamiento
accesible verificado, compatibilidad declarada y releases reproducibles.

No hace falta ampliar el catálogo actual ([lista completa](README.md#-what-is-included)).
La prioridad es reducir incertidumbre en lo que se promete mantener.
Una 1.0 no garantiza ausencia absoluta de bugs; sí contratos explícitos, evidencias repetibles
y un proceso fiable para corregir regresiones sin romper a los consumidores.

### Paridad con Volt UI: tres planos distintos

Quartz es la base headless alternativa de Volt UI 2.0 (junto a ng-primitives). Se separan tres cosas
que no deben confundirse:

| Plano                                      | Qué es                                                                                                                                                                                                   | Se demuestra con                                         | Hito                                                                 |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- | -------------------------------------------------------------------- |
| **A. Paridad de funcionalidad Quartz**     | Cada componente público de Volt (commit fijado en el inventario) tiene un equivalente de comportamiento observable en Quartz, o queda cubierto por HTML nativo/Angular/composición documentada y probada | `docs/api/volt-parity.md` con evidencia por fila (V o N) | 0.9 (inventario + Listbox/Select/controles/Forms), 0.10–0.16 (resto) |
| **B. Compatibilidad Angular / de paquete** | Los tarballs instalados compilan y funcionan en Angular 21.2 **y 22**, con SSR+hidratación reales                                                                                                        | Fixtures externos, matriz en CI                          | 0.17                                                                 |
| **C. Adopción en Volt UI 2.0**             | Volt migra sus componentes sobre Quartz mediante adaptadores propios                                                                                                                                     | Integración consumidora (una de las dos de la beta)      | Beta; **no es trabajo de este repositorio**                          |

Este repositorio implementa A y B. Un “Quartz aceptado en 0.9” **no** significa “Quartz 1.0 compatible
con Volt”: tras 0.9 solo 5 de 46 filas son V (ver inventario).

## 2. Alcance recomendado

Congelar desde ahora la incorporación de nuevos componentes. Clasificar cada export, no solo
cada carpeta, antes de empezar la siguiente familia. Estas categorías son una **propuesta**;
el código actual sigue exportando todo el catálogo.

| Paquete    | Núcleo candidato para 1.0                                                                             | Candidatos condicionados a necesidad y coste de estabilización |
| ---------- | ----------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| Core       | Overlay, Focus, Dismiss, Scroll Lock, Collection, Directionality, Viewport, Splitter (para Resizable) | Drag & Drop, Virtual Scroll                                    |
| Primitives | Dialog, Tooltip, Popover, Menu, Listbox, Select, Tabs, Accordion, Checkbox, Switch, RadioGroup, Toast | Tree, Navbar, Stepper (no existen en Volt)                     |

**Revisión 0.9 (paridad Volt):** lo que Volt exporta ya no es “condicionado indefinidamente”.
Combobox, Slider, Toggle, ToggleGroup, Sidebar y Splitter (equivalente de Resizable) pasan a
**obligatorios para 1.0**, con hito propietario (0.10, 0.11, 0.13, 0.16) y criterios de aceptación
en `docs/api/volt-parity.md`. Siguen siendo decisión de alcance explícita solo las áreas que Volt
no necesita: Tree, Navbar, Stepper, Drag & Drop y Virtual Scroll. Además se añaden familias que no
existen aún (Date/DateRange, RangeSlider, NavigationMenu, Toolbar, Pagination, InputOTP, FileUpload,
Autofill, FormField, Progress, Meter, Avatar) y huecos de Drawer, Tooltip/Popover, Toast y Accordion.

El núcleo permite construir formularios, navegación, confirmaciones y superficies flotantes
sin depender de las áreas más complejas. La categoría condicionada no implica que el código
sea malo: Toggle, por ejemplo, es sencillo; Tree y Combobox tienen muchos más estados.
Se trata de limitar compromisos, no de clasificar calidad por tamaño.

**Decisión registrada en 0.6:** para cada candidato condicionado, elegir una de estas salidas:

1. Incluirlo en 1.0 porque un consumidor lo necesita y asignarle los mismos criterios de
   estabilidad y pruebas que al núcleo, dentro de su familia correspondiente.
2. Retirarlo de los exports de la futura 1.0 durante la etapa 0.x, con guía de migración.
   Los usuarios actuales pueden mantener temporalmente su versión 0.5/0.6; no prometer soporte
   indefinido de esa línea. Si existe demanda activa de evolución, valorar una distribución
   experimental independiente `0.x`, con mantenimiento explícito.

No basta con escribir «experimental» junto a un export que permanece en la API estable.
No crear otro paquete ni borrar componentes durante esta planificación. Registrar primero
consumidores, coste de migración y decisión. Si se conserva todo el catálogo, todo deberá
cumplir los criterios; no exigir nuevos componentes para compensar exclusiones.

## 3. Política de versiones y scopes

- Mantener Core y Primitives sincronizados, como establece el proyecto. Verificar también el
  rango peer de Core y el lockfile. Sincronizar números no obliga a modificar ambos paquetes.
- Antes de 1.0, reservar los cambios incompatibles para minors anunciados, con migración.
  Usar patches para correcciones compatibles. Esta es la política propuesta del proyecto,
  más estricta que la libertad que permite SemVer durante `0.x`.
- Después de 1.0: patch para correcciones compatibles, minor para capacidades compatibles,
  major para cambios incompatibles. Una corrección que cambia un contrato público también
  necesita evaluación de compatibilidad. [Referencia: SemVer](https://semver.org/spec/v2.0.0.html).
- Una minor cierra un objetivo principal. Cada PR contiene un contrato o comportamiento,
  sus pruebas y su documentación. Evitar PRs que mezclen renombrados, nuevas features y CI.
- Los tests se entregan **junto a cada cambio**. La etapa de integración completa las pruebas
  entre paquetes y entornos; no es una fase final para empezar a probar.
- No hay obligación de saltar de `0.9` a `1.0`; el número final de minors lo dictan las familias de paridad pendientes, no un calendario (hoy: `0.10`…`0.18`).

| Scope de trabajo/PR   | Responsabilidad                                                       |
| --------------------- | --------------------------------------------------------------------- |
| `api`                 | Exports, contratos, defaults, modelos, eventos, tipos y deprecaciones |
| `core/<area>`         | Una infraestructura de interacción y su ciclo de vida                 |
| `primitives/<family>` | Flotantes, selección, controles, disclosure o feedback                |
| `testing`             | Cobertura, infraestructura E2E y fixtures de consumidores             |
| `compat`              | Angular, SSR/hidratación, plataformas y empaquetado                   |
| `cli`                 | Copia de fuentes, validación y seguridad de archivos existentes       |
| `release`             | Artefactos, versiones, canales, publicación y recuperación            |
| `docs`                | Instalación, contratos, ejemplos, migraciones y soporte               |

Estos scopes organizan issues y PRs; no obligan a crear nuevos paquetes ni entry points.

## 4. Secuencia de entregas

| Versión objetivo | Resultado principal                                                            | Dependencia                       | Puerta de salida                                                                              |
| ---------------- | ------------------------------------------------------------------------------ | --------------------------------- | --------------------------------------------------------------------------------------------- |
| `0.7.0`          | Core consolidado                                                               | Contratos de 0.6 cerrados         | Ciclo de vida, foco, capas y geometría verificados                                            |
| `0.8.0`          | Flotantes y feedback consolidados                                              | Core de 0.7                       | Dialog, Tooltip, Popover, Menu y Toast funcionan también compuestos                           |
| `0.9.0`          | Selección, controles, Forms e inventario de paridad Volt                       | 0.7 y contratos de 0.8            | Contratos comprobados + `volt-parity.md` completo con hito por hueco                          |
| `0.10.0`         | Selección avanzada (Combobox, Select múltiple/grupos)                          | 0.9                               | Filas `select`, `combobox`, `listbox` en V                                                    |
| `0.11.0`         | Controles de rango y alternancia (Slider, RangeSlider, Toggle\*)               | 0.10                              | Filas `slider`, `range-slider`, `toggle`, `toggle-group` en V                                 |
| `0.12.0`         | Fecha y rango de fechas                                                        | 0.11                              | Filas `date-picker`, `date-range-picker` en V                                                 |
| `0.13.0`         | Navegación y foco rodante (NavigationMenu, Toolbar, Pagination…)               | 0.12                              | Filas `navigation-menu`, `toolbar`, `pagination`, `accordion`, `sidebar`                      |
| `0.14.0`         | Entradas de texto, archivos y form-field                                       | 0.13                              | Filas `input-otp`, `autofill`, `file-upload`, `form-field`                                    |
| `0.15.0`         | Feedback e indicadores de valor                                                | 0.14                              | Filas `progress`, `meter`, `avatar`, `toast`                                                  |
| `0.16.0`         | Drawer, resizable y completitud flotante                                       | 0.15                              | Filas `drawer`, `resizable`, `tooltip`, `popover`, `dropdown-menu`                            |
| `0.17.0`         | Consumo real, Angular 21.2/22, SSR e hidratación (antes 0.10)                  | **Todas las familias de paridad** | Tarballs en Angular 21.2 y 22; SSR→hidratación→interacción por fila                           |
| `0.18.0`         | Distribución, documentación y API congelada (antes 0.11)                       | Matriz de 0.17                    | Publicación ensayada y migración completa                                                     |
| `0.19.0`         | Aceptación y estabilización pre-beta (minor adicional, sin componentes nuevos) | 0.17 y 0.18 implementadas         | Puertas manuales cerradas o exceptuadas por el maintainer; pipeline probado; candidato de API |
| `1.0.0-beta.N`   | Validación en proyectos consumidores                                           | Congelación de 0.18               | Dos integraciones independientes (una es el adaptador de Volt UI 2.0)                         |
| `1.0.0-rc.N`     | Candidato exacto verificable                                                   | Beta aceptada                     | Matriz completa en verde sobre el artefacto candidato                                         |
| `1.0.0`          | Promesa de estabilidad                                                         | RC aceptada                       | Mismos contratos y checklist final firmado                                                    |

**Reglas de la secuencia.** No se congela API mientras falte una capacidad exigida por Volt. La beta
**no puede empezar** mientras alguna fila del inventario siga en C, P o M. 1.0 no se declara por
porcentajes de cobertura unitaria: exige evidencia de comportamiento por fila (unitaria, Forms,
E2E en tres motores, axe, AOT desde tarballs). El número final de minors es consecuencia del
inventario, no un objetivo; si el inventario cambia (p. ej. un nuevo commit de referencia de Volt),
se reabre aquí.

Las versiones son objetivos, no fechas comprometidas. No publicar una minor para cumplir
calendario si su puerta de salida sigue abierta. Los defectos de una familia se corrigen allí;
no se trasladan automáticamente al siguiente hito.

### 0.7.0 — Core: comportamiento y ciclo de vida

**Scopes:** `core/focus`, `core/dismiss`, `core/overlay`, `core/collection`, `core/viewport`.

- **CORE-01:** precisar foco programático frente a recorrido con Tab. Cubrir ancestros ocultos,
  `inert`, disabled, contenedores vacíos, destino eliminado y restauración. La función pública
  `isFocusable` necesita un contrato coherente con su nombre y sus consumidores.
- **CORE-02:** probar coordinación de capas: varias instancias, una sola capa responde a
  Escape/outside-pointer, portales hijos, foco de la capa superior y locks anidados.
  Resolver aislamiento del fondo de los modales y excepciones para portales relacionados.
- **CORE-03:** definir qué hace Overlay ante resize, cambio de tamaño de contenido/ancla,
  scroll, ancla eliminada y destroy del host. Implementar la estrategia necesaria sin
  añadir opciones especulativas. Cancelar callbacks pendientes y evitar DOM/listeners residuales.
- **CORE-04:** especificar recuperación de Collection cuando desaparece o se deshabilita el
  elemento activo, orden DOM, selección, typeahead, orientación y cambios de RTL en ejecución.
- **CORE-05:** verificar Viewport y Directionality con distintas instancias/documentos y
  limpieza de listeners. Definir el primer render SSR; la hidratación real se prueba en 0.17.
- Si Splitter, Drag & Drop o Virtual Scroll entran: asignar contratos y pruebas de interacción,
  cancelación, límites y destrucción aquí. DnD no puede prometer operación completa por teclado
  mientras solo ofrece el modelo nativo de arrastre. Si no caben, resolver alcance, no bajar el listón.

**Aceptación:** cada fallo confirmado tiene regresión unitaria; geometría, foco y composición
tienen E2E en tres motores; no quedan recursos de una instancia tras destruirla; contratos
de Core aprobados. Sin nueva abstracción pública salvo necesidad demostrada de dos consumidores.

### 0.8.0 — Superficies flotantes y feedback

> **Implementada en 0.8.0** — ver [`docs/releases/0.8-acceptance.md`](docs/releases/0.8-acceptance.md).

**Scopes:** `primitives/floating`, `primitives/feedback`.

- **FLOAT-01:** Dialog: nombre accesible, contenido sin controles, apertura/cierre programáticos,
  restauración, navegación de ruta, doble cierre, modales anidados y popup dentro del modal.
  Decidir si los resultados tipados de `DialogRef` son necesarios para los consumidores;
  no posponer una decisión incompatible hasta después de 1.0.
- **FLOAT-02:** Tooltip: hover/focus, Escape, timers, trigger destruido y relación con el nombre
  o descripción accesible. Documentar Popover como alternativa para contenido interactivo.
- **FLOAT-03:** Popover/Menu: orden de eventos, cierre por cada causa, selección de items,
  submenús, checkbox/radio items, teclado, RTL, contenido dinámico y portales.
- **FEED-01:** Toast: anuncios por severidad, duración, pausa al interactuar, cierre manual,
  limpieza de timers y varias notificaciones. Documentar qué garantiza Quartz y qué debe
  aportar la aplicación para mensajes accionables y nombres accesibles.
- Asegurar hooks de estilos suficientes sin imponer colores, fuentes ni presentación visual.

**Aceptación:** unidades y E2E de cada contrato, más recorridos Dialog→Menu/Select y
Dialog→Dialog; nombres y anuncios revisados; cierre exactamente una vez cuando corresponda;
sin foco, scroll bloqueado ni timers residuales tras abandonar la ruta.

### 0.9.0 — Selección, controles y navegación

**Estado: implementada** (acta en [0.9 acceptance](docs/releases/0.9-acceptance.md)): Listbox, Select, Checkbox, Switch, RadioGroup, Tabs y Accordion consolidados; adaptadores Forms en la entrada opcional `@quartz-headless/primitives/forms`; inventario de paridad Volt. Combobox/Slider/Toggle/ToggleGroup/Sidebar **no** se tocaron salvo regresiones: pasan a hitos propios (abajo).

**Scopes:** `primitives/selection`, `primitives/controls`, `primitives/disclosure`.

- **SELECT-01:** Listbox/Select: identidad de objetos, selección inicial, valor no presente,
  options que llegan/desaparecen, disabled, typeahead, eventos y sincronización externa.
- **CTRL-01:** Checkbox/Switch/RadioGroup: interacción nativa del host, teclado, estado
  controlado, disabled y estados especiales. Entregar los adaptadores de Forms diseñados en
  0.6: escritura externa, `valueChanges`, touched/blur, reset, validación y disabled sin bucles
  ni dobles emisiones. Probar dentro de un formulario consumidor real.
- **NAV-01:** Tabs/Accordion: activación manual/automática, orientation/RTL, cambios dinámicos,
  IDs y relaciones ARIA, paneles ocultos, foco y preservación de estado.
- Si entran Combobox/Tree: incluir IME, carga asíncrona, resultados obsoletos, errores y retry,
  cancelación y nodos/opciones deshabilitados. Si entran Slider/Toggle/ToggleGroup: límites,
  paso decimal, pointer capture o selección múltiple según corresponda. Si entran
  Sidebar/Navbar/Stepper: responsive, foco, rutas y estados de navegación. Abrir issues
  separados por comportamiento; dividir esta entrega en minors adicionales si el alcance crece.

**Aceptación:** todos los controles seleccionados funcionan en un formulario de consumo;
teclado y RTL verificados en browser; cada cambio externo/interno tiene la emisión definida;
cada área opcional incluida tiene responsable y evidencia equivalente.

### 0.10.0 – 0.16.0 — Familias de paridad Volt

Una familia coherente por minor; detalle de tareas y aceptación en `docs/roadmap/0.1x-*.md`. Cada
gate exige, por fila del inventario: contrato observable, pruebas unitarias, Forms cuando Volt
expone CVA, E2E en Chromium/Firefox/WebKit, escaneo axe, AOT estricto desde tarball y actualización
de la clasificación en `docs/api/volt-parity.md` solo con evidencia.

| Minor  | Familia                                                                                                                              | Ficha                                           |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------- |
| `0.10` | Selección avanzada: Combobox, Select múltiple/grupos, Listbox secciones (**implementada**, [acta](docs/releases/0.10-acceptance.md)) | [0.10](docs/roadmap/0.10-advanced-selection.md) |
| `0.11` | Rango y alternancia: Slider, RangeSlider, Toggle, ToggleGroup (**implementada**, [acta](docs/releases/0.11-acceptance.md))           | [0.11](docs/roadmap/0.11-range-controls.md)     |
| `0.12` | Fecha y rango de fechas                                                                                                              | [0.12](docs/roadmap/0.12-date-range.md)         |
| `0.13` | Navegación: NavigationMenu, Toolbar, Pagination, Accordion/Sidebar                                                                   | [0.13](docs/roadmap/0.13-navigation.md)         |
| `0.14` | Texto/archivos: InputOTP, Autofill, FileUpload, FormField                                                                            | [0.14](docs/roadmap/0.14-text-file-input.md)    |
| `0.15` | Feedback: Progress, Meter, Avatar, Toast (contenido)                                                                                 | [0.15](docs/roadmap/0.15-feedback.md)           |
| `0.16` | Drawer, Resizable, flechas Tooltip/Popover, grupos de Menu                                                                           | [0.16](docs/roadmap/0.16-drawer-resizable.md)   |

### 0.17.0 — Compatibilidad y consumo fuera del repositorio (antes 0.10)

> **Estado:** implementado en rama, **no aceptado**. Peers `^21.2.0 \|\| ^22.0.0` verificados (21.0 falla: el template de Toast usa funciones flecha, Angular ≥ 21.2). Puertas: `autofill` real quedó verificado en Chrome (0.19, `docs/releases/0.19-autofill-verification.md`); la revisión manual con lector de pantalla sigue **pendiente**. Ver `docs/releases/0.17-acceptance.md`.

**Scopes:** `compat`, `testing`, `cli`. Entrada: **todas** las familias de paridad (0.9–0.16) cerradas.

- **COMPAT-01:** evolucionar el smoke de tarballs a una app Angular externa: AOT con
  `strictTemplates`, build de producción y ejecución E2E. Solo imports públicos, sin aliases
  a fuentes ni symlinks del workspace. Cubrir cada familia incluida, no solo importar clases.
- **COMPAT-02:** fixture SSR real con hidratación y varias peticiones en el mismo proceso:
  IDs/ARIA, estado inicial, Viewport, render condicional, portales y destroy. Verificar consola,
  DOM e interacción después de hidratar. Un mock con `defaultView: null` no sustituye esto.
- **COMPAT-03:** fijar versiones exactas de CI para el mínimo y el extremo superior del rango
  Angular declarado, Node y TypeScript compatibles. Hoy los peers son `^21.0.0`: no anunciar
  Angular 22+ sin ampliar y verificar esa matriz. **Volt exige `^21.2.0 \|\| ^22.0.0`**: la
  fixture de Angular 22 real es una puerta de paridad obligatoria antes de la beta. Ajustar
  `engines` a lo que realmente se soporta.
- **COMPAT-04:** controlar tree shaking con builds de consumidores representativos y presupuestos
  de incremento frente a una app vacía equivalente. Comprobar que no se duplica Core ni se
  arrastran dependencias visuales de la demo. Medir antes de fijar límites numéricos.
- **CLI-01:** comprobar copia y compilación Angular fuera del repo. Repetir el comando sobre
  archivos modificados: rechazar sobrescritura por defecto y hacer explícita su autorización.
  Validar argumentos, componentes desconocidos, archivos faltantes y dependencias transitivas.
  Mantener documentado el uso desde checkout; una CLI publicada independiente puede esperar.

**Aceptación:** fixtures reproducibles con tarballs, matriz de compatibilidad en CI,
SSR→hidratación→interacción en verde y pruebas CLI de conservación de archivos existentes.
No confundir «E2E de la documentación» con «E2E del producto empaquetado».

### 0.18.0 — Release reproducible, documentación y congelación (antes 0.11)

**Scopes:** `release`, `docs`, `api`.

- **REL-01:** construir una vez, empaquetar, verificar e instalar los mismos tarballs que se
  publicarán. El job de publicación debe reutilizar ese artefacto o verificar identidad.
  Incluir README y LICENSE en ambos; eliminar divergencias entre el build validado y el publicado.
- **REL-02:** verificar versiones sincronizadas, peer range y changelog antes de publicar.
  Distinguir «versión inexistente» de error de red/autenticación al consultar npm. Definir
  recuperación si Core se publica y Primitives falla; no regenerar ni sobrescribir versiones.
- **REL-03:** separar explícitamente prereleases (`next`, GitHub prerelease) de estable (`latest`).
  El workflow actual no distingue esos canales. Documentar promoción, hotfix, deprecación y
  recuperación de una release defectuosa mediante una versión posterior.
- **DOC-02:** guía inicial que compile, API por área, ejemplos accesibles, composición,
  integración con Forms, SSR, CSS hooks, limitaciones, troubleshooting y migración `0.5→1.0`.
  Aclarar responsabilidades del consumidor: estilos, nombres, contenido y errores de negocio.
- **DOC-03:** política de soporte y compatibilidad, contribución, reporte reproducible de bugs,
  criterios de aceptación y canal para vulnerabilidades. Evitar prometer tiempos de atención
  que el equipo no pueda mantener.
- **API-05:** congelar todos los contratos incluidos, también DOM documentado y eventos.

**Aceptación:** ensayo completo sin publicar de forma accidental, tarballs revisados,
documentación sincronizada y migración probada. Ninguna pregunta sobre contratos queda para RC.

### Beta, RC y 1.0

**Beta:** _no empieza_ mientras el inventario `docs/api/volt-parity.md` tenga filas en C, P o M. Integrar paquetes instalados desde el canal de pruebas en dos proyectos fuera del
workspace: al menos una app de formularios/CRUD y una integración con SSR/hidratación.
Pueden pertenecer al mismo equipo, pero no depender de aliases ni de dependencias de la demo.
Registrar feedback, versión exacta, escenarios y resolución. Proponer un mínimo de dos semanas
de uso antes de RC; el tiempo transcurrido por sí solo no constituye aceptación.

**RC:** solo correcciones de bloqueantes, documentación y validación. Si cambia un contrato,
actualizar migración y repetir beta de los flujos afectados. Cero tests flaky conocidos en la
suite de release: cinco ejecuciones completas consecutivas sin retries sobre el candidato,
además de revisar el historial de CI. Guardar trazas y resultados; los retries no borran fallos.
(0.26: this is executed by `.github/workflows/release-stability.yml` / `pnpm e2e:stability` and enforced by the release preflight check
`rc-stability` — see [0.26](docs/roadmap/0.26-rc-stability-evidence.md).)

**1.0:** publicar cuando todos los requisitos siguientes se cumplan, sin añadir funcionalidades
en la promoción final:

- [ ] Todos los exports incluidos figuran en el contrato y están documentados.
- [ ] Cada fila del inventario Volt está en V o N con evidencia de comportamiento (no solo cobertura unitaria).
- [ ] Angular 21.2 y 22 verificados con tarballs instalados; SSR con hidratación real por fila interactiva.
- [ ] Cero defectos abiertos que rompan contratos de la API estable; cero P0/P1 pendientes.
- [ ] El 100 % de los requisitos aplicables tiene evidencia unitaria, de integración o E2E.
- [ ] Todas las áreas interactivas tienen E2E de sus flujos críticos, incluidas composiciones.
- [ ] Matriz de compatibilidad, empaquetado, AOT y SSR/hidratación en verde.
- [ ] Pruebas automáticas de accesibilidad y revisión manual con tecnologías de asistencia.
- [ ] Dos integraciones consumidoras aceptadas, sin parches locales necesarios en Quartz.
- [ ] Artefactos, canales npm, changelog y guía de migración revisados.
- [ ] Responsable de release identificado y procedimiento de hotfix ensayado.

## 5. Qué significa «todo cubierto»

No equivale a un porcentaje global alto ni a un archivo spec junto a cada archivo fuente.
Cada requisito debe tener una prueba que falle al romper el comportamiento prometido.

| Dimensión      | Evidencia mínima donde aplique                                                  |
| -------------- | ------------------------------------------------------------------------------- |
| API y tipos    | Imports públicos, inferencia, bindings válidos/erróneos, declarations revisadas |
| Estado         | Inicial, interacción, actualización externa, reset, disabled, valores límite    |
| Eventos        | Orden, payload, número de emisiones y distinción programático/usuario           |
| Ciclo de vida  | Open/close repetido, destroy abierto, ruta, cancelación, cleanup                |
| Teclado y foco | Tab/Shift+Tab, flechas, Home/End, Escape, typeahead, restauración               |
| Accesibilidad  | Nombre, roles/estados, relaciones ARIA, anuncios y revisión manual              |
| Composición    | Múltiples instancias, overlays anidados, foco superior y scroll locks           |
| Plataforma     | Tres motores, viewport móvil, RTL dinámico, SSR/hidratación                     |
| Distribución   | Tarball externo, AOT, runtime, dependencias, CLI y upgrade                      |

**Objetivos propuestos de cobertura para 1.0**, recalculados después de corregir la configuración:
por paquete, ≥95 % statements/lines/functions y ≥90 % branches; por archivo de lógica,
≥90 % statements/lines/functions y ≥85 % branches. Para Focus, Dismiss, Scroll Lock y rutas
de cleanup, cubrir el 100 % de los escenarios críticos especificados. Son metas del proyecto,
no una norma universal ni prueba de accesibilidad.

0.6 deja un baseline correcto que no puede empeorar; elevarlo por familia hasta esos objetivos.
Revisar ramas generadas por Angular y excluir únicamente código generado,
declaraciones sin ejecución y barrels con justificación. Nunca ocultar lógica propia para
alcanzar el número. Cualquier exclusión se revisa; un fallo de contrato no queda dispensado
por cumplir porcentajes.

Las pruebas automáticas de accesibilidad se complementan con teclado y combinaciones
documentadas de lector/navegador, por ejemplo NVDA/Firefox y VoiceOver/Safari. Registrar
versiones y alcance; no anunciar certificación general WCAG a partir de un escáner.
[WAI-ARIA APG: comprobación de patrones](https://www.w3.org/WAI/ARIA/apg/).

## 6. Gestión del trabajo

Crear un milestone por versión y un issue por ID de este documento. Usar estados
`por definir → preparado → en desarrollo → en validación → cerrado`. Asignar una persona
responsable de cada issue y una revisión explícita para cambios de contrato; en un proyecto
individual, separar la revisión del momento de implementación.

Cada issue debe contener problema y consumidor afectado, contrato esperado, alcance excluido,
dependencias, impacto SemVer, criterios comprobables, pruebas necesarias y documentación.
No cerrar un issue únicamente porque el código esté escrito.

Ejemplo: **CORE-03 / Overlay ante resize**. Reproducir el popup desalineado; decidir y documentar
reposicionamiento/cierre; implementar; comprobar coordenadas en Chromium/Firefox/WebKit;
verificar cleanup tras destroy; actualizar docs. No mezclarlo con un renombrado general de API.

Prioridad: **P0** bloqueo grave/crash/pérdida de interacción; **P1** ruptura de contrato,
accesibilidad esencial o instalación; **P2** mejora compatible; **P3** ampliación.
Reclasificar como bloqueante cualquier P2 anterior que impida cumplir la promesa concreta de 1.0.

No fijar una fecha de 1.0 hasta medir 0.7 y 0.8 con los contratos ya preparados. Estimar cada
familia según los exports que se mantienen; reservar capacidad de cada entrega para regresiones y
feedback. Si hay que recortar, recortar alcance antes de recortar validación.

## 7. Primer ciclo de ejecución

1. Abrir **0.7 Core** desde los contratos de `docs/ai/specs/v1-core-contract.md`.
2. Resolver primero Focus, Dismiss/Layering, Overlay lifecycle y Viewport SSR.
3. Mantener Splitter, Drag and drop y Virtual scroll como candidatos condicionales hasta que
   tengan contrato y evidencia equivalente.
4. Preparar los checks de API/tipos que quedaron como siguiente paso de tooling.
5. Cerrar 0.7 solo con cobertura, unit tests, build y E2E de composición pertinentes.

El trabajo de esta revisión termina en el diagnóstico y esta propuesta. La implementación
de los milestones, cambios de API y publicaciones son trabajos posteriores.

## 8. Planes de trabajo para los modelos implementadores

Leer únicamente la minor activa y la tarea asignada, además del contexto obligatorio del
repositorio. Un modelo no recibe «hacer 0.7 entera»: recibe, por ejemplo, `07-03`, con contrato
resuelto, archivos permitidos y aceptación concreta. Los encargos se detallan aquí:

| Documento                                                              | Encargos                                                |
| ---------------------------------------------------------------------- | ------------------------------------------------------- |
| [Responsabilidades y protocolo](docs/roadmap/README.md)                | Cómo asignar, implementar, revisar y transferir trabajo |
| [0.7 — Core](docs/roadmap/0.7-core.md)                                 | `07-01` a `07-08`                                       |
| [0.8 — Flotantes y feedback](docs/roadmap/0.8-floating.md)             | `08-01` a `08-07`                                       |
| [0.9 — Selección y controles](docs/roadmap/0.9-controls.md)            | `09-01` a `09-08`                                       |
| [0.10 — Selección avanzada](docs/roadmap/0.10-advanced-selection.md)   | `10-01` a `10-05`                                       |
| [0.11 — Controles de rango](docs/roadmap/0.11-range-controls.md)       | `11-01` a `11-04`                                       |
| [0.12 — Fecha y rango](docs/roadmap/0.12-date-range.md)                | `12-01` a `12-05`                                       |
| [0.13 — Navegación](docs/roadmap/0.13-navigation.md)                   | `13-01` a `13-05`                                       |
| [0.14 — Texto y archivos](docs/roadmap/0.14-text-file-input.md)        | `14-01` a `14-06`                                       |
| [0.15 — Feedback](docs/roadmap/0.15-feedback.md)                       | `15-01` a `15-04`                                       |
| [0.16 — Drawer y resizable](docs/roadmap/0.16-drawer-resizable.md)     | `16-01` a `16-05`                                       |
| [0.17 — Consumidores y compatibilidad](docs/roadmap/0.17-consumers.md) | `17-01` a `17-09` (antes `10-xx`)                       |
| [0.18 — Release y congelación](docs/roadmap/0.18-release.md)           | `18-01` a `18-07` (antes `11-xx`)                       |
| [Beta → RC → 1.0](docs/roadmap/1.0-validation.md)                      | `V1-REL-01` a `V1-REL-05`                               |

Los números de tarea identifican encargos; no indican que ya estén implementados o aprobados.

## Historial de estados

Registro de estados anteriores, del más reciente al más antiguo. «Actual», «en curso» o «candidate» se refieren a la fecha de cada bloque.

> **Development · 0.40.** [Native overlay interactions and trigger orchestration](docs/roadmap/0.40-native-overlay-interactions.md) (engineering milestone; prepares npm `0.20.0`, unpublished; latest published `0.19.0`; API **not frozen**). Handoff for Volt UI: [docs/integrations/volt-ui-0.40-handoff.md](docs/integrations/volt-ui-0.40-handoff.md).

> **Development · 0.39.** [Consumer-driven interaction contracts](docs/roadmap/0.39-consumer-interaction-contracts.md) (engineering milestone; intended npm `0.19.0`; `0.18.0` still an unpublished candidate on `main`; latest published `0.17.0`; API **not frozen**). Handoff for Volt UI: [docs/integrations/volt-ui-0.39-handoff.md](docs/integrations/volt-ui-0.39-handoff.md).

[0.36 Virtualized selection and notification lifecycle](docs/roadmap/0.36-virtualized-selection-notification-lifecycle.md)

> **Development · 0.35.** [Advanced overlay and consumer interaction contracts](docs/roadmap/0.35-advanced-overlay-consumer-contracts.md).

> **Status · 2026-12-11 (0.34).** PR #75 (0.33) is integrated (`main` `5f5d07a`, post-merge run `48734196576` green). On branch: [0.34 — consumer runtime reliability and integration diagnostics](docs/roadmap/0.34-consumer-runtime-reliability.md). The recurring local WebKit `page.goto` / `browserContext.close` timeouts are explained: macOS WebKit under Playwright 1.59 stops navigating after 63 pages in one browser process (reproduced without Quartz; Linux unaffected); the test suites now give each WebKit process a page budget. Latest published `0.16.0`, candidate `0.17.0` (unpublished, bytes unchanged), API **not frozen**, manual gates pending, no adopter. Older status blocks below are history.
>
> **Status · 2026-12-10 (0.33).** PRs #72–#74 are integrated (`main` `bd68484`, run `47347042510` green; scheduled `47844718083` green). On branch: [0.33 — developer experience, version-aware documentation and adoption readiness](docs/roadmap/0.33-developer-experience-adoption-readiness.md). Latest published `0.16.0`, candidate `0.17.0` (unpublished), API **not frozen**, manual gates pending, no adopter. Older status blocks below are history.
>
> **Status · 2026-12-03 (0.31).** 0.30 is integrated (PR #68, `1d8589e`; its post-merge run `47136533324` failed on a Firefox test race), as is PR #69 (npm Trusted Publishing, `0f96b15`). On branch: [0.31 — distribution accuracy, Toast focus return, release integrity](docs/roadmap/0.31-distribution-accessibility-assurance.md). Latest published `0.16.0`, candidate `0.17.0` (unpublished), API **not frozen**, manual gates pending. Older status blocks below are history.
>
> **Status · 2026-12-03 (0.30).** 0.29 is **integrated**: PR #67 merged as `main` `622669d`, post-merge workflow `47082872245` green. On branch: **0.30 — pre-publication API cleanup**
> ([roadmap](docs/roadmap/0.30-prepublication-api-cleanup.md)), an engineering milestone, not an npm version. Latest published `0.16.0`, candidate `0.17.0` (unpublished), API **not frozen**, manual gates pending. Open decisions: [register](docs/api/v1-scope.md#v1-decision-register). Older status blocks below are history.
>
> **Status · 2026-12-03 (0.29).** 0.28 is **integrated**: PR #66 merged as `main` `61a07c2`, post-merge workflow `46961305475` green. Then in progress: **0.29 — Core foundation contracts**
> ([roadmap](docs/roadmap/0.29-core-foundation-contracts.md)). Engineering milestones are not npm versions: latest published `0.16.0`, candidate `0.17.0` (unpublished), API **not frozen**, no external adopter accepted, manual gates pending.
> The table in §4 below records the original 0.7–0.19 plan; every one of those milestones has since been implemented, and its `0.x` labels were never all npm releases. The remaining path is §4's beta → RC → 1.0 rows. The previous status follows.
>
> **Status · 2026-12-02 (0.28).** Then in progress: **0.28 — release consolidation** ([roadmap](docs/roadmap/0.28-release-consolidation.md)), an engineering milestone that **prepares** npm `0.17.0` and publishes nothing. Against the real
> npm `0.16.0` tarballs the surface has 0 BREAKING and 11 ADDITIVE changes ([report](docs/releases/0.17.0-compatibility-report.md)); the upgrade from `0.16.0` is executed by `pnpm verify:consumer:upgrade` and described in the
> [migration guide](src/content/docs/migration/upgrading-to-0-17.md). Latest published: `0.16.0`. Candidate: `0.17.0` (supersedes the unpublished `0.16.1`). The API is a freeze candidate, **not frozen**; manual screen-reader and Autofill gates remain
> **pending** a human. The previous status follows.
>
> **Status · 2026-12-02 (0.27).** 0.26 is **integrated**: PR #64 merged as `main` `63d8da6`, post-merge workflow `46471491247` green and Cloudflare Pages
> deployed; nothing published. In progress: **0.27 — public surface hardening** ([roadmap](docs/roadmap/0.27-public-surface-hardening.md)): the five non-Volt families
> (Drag & Drop, Virtual Scroll, Tree, Navbar, Stepper) were audited, 19 defects fixed with regressions, verified through the installed packages in three engines and given a
> V1 scope _recommendation_ in [`docs/api/v1-scope.md`](docs/api/v1-scope.md) (maintainer decides). 0.26's acceptance record was never committed and is reconstructed from verifiable
> facts only ([`0.26-acceptance.md`](docs/releases/0.26-acceptance.md)); the first hosted five-round run **has not happened**. The previous status follows.
>
> **Status · 2026-11-30 (0.26).** 0.25 is **integrated**: PR #63 merged as `main` `7668388`, post-merge workflow `46395525596` green
> and Cloudflare Pages deployed; npm and the GitHub Release were skipped (nothing published; latest published `0.16.0`, manifests the unpublished
> `0.16.1`). 0.26 — RC stability evidence ([roadmap](docs/roadmap/0.26-rc-stability-evidence.md)): the five-round, three-engine, zero-retry runner
> (`pnpm e2e:stability`), the dispatch-only `release-stability.yml` workflow, the `rc-stability` preflight gate for `-rc.N` / `1.0.0`, and the fix
> for the Firefox catalogue flake. The RC gate itself is **not** satisfied (no candidate exists). Open gates unchanged: manual screen-reader matrix
> (rows 1–13 PENDING), genuine Firefox/Safari Autofill, API freeze decision, `npm-release` environment, first guarded publication, two external
> integrations. The Spanish paragraph below is the previous status and is kept as history.
>
> **Estado · 2026-11-30.** Integrados en `main`: 0.15 (PR #46), 0.16 (PR #49), 0.17 (PR #50), 0.18 (PR #51), 0.19 (PR #52), 0.20 (PR #53), 0.21 (PR #54),
> 0.22 (PR #57), 0.23 (PR #58), preparación de 0.16.1 (PR #61) y 0.24 (PR #62, `dc40b04`, workflow post-merge `45977898831` verde). Desde 0.17 cada
> "0.x" es un **hito de ingeniería, no una versión npm**: la última versión publicada es `0.16.0`; las manifests contienen `0.16.1` preparada y **no
> publicada**. La API es candidata a congelación, **no congelada**; no existe beta 1.0. En curso: **0.25 — contratos de accesibilidad y tecnología de
> asistencia** ([roadmap](docs/roadmap/0.25-accessibility-contracts.md)). Puertas abiertas: matriz manual de lector de pantalla (filas 1–13 PENDING),
> Autofill genuino en Firefox/Safari (solo Chrome verificado), decisión de congelación de la API, primera publicación guardada.
> Estado histórico (2026-10-29), conservado: 0.16 (Drawer, Resizable, flechas Tooltip/Popover, grupos de Menu) está implementado en `feat/quartz-0.16-drawer-resizable-floating`; ver [0.16 acceptance](docs/releases/0.16-acceptance.md). Estado anterior (2026-10-28): PR #45 integró 0.14; el workflow `40654239949` falló E2E y omitió npm/Pages. Las manifests siguen en 0.13.0, cuya publicación también sigue sin verificar. 0.15 está implementado en `feat/quartz-0.15-feedback-indicators` (PR #46, borrador); la rama de mantenimiento de versiones y E2E (PR #47, borrador) sigue validándose. Los gates pendientes están en [0.15 acceptance](docs/releases/0.15-acceptance.md). No integrar/publicar antes de reconciliar versiones y E2E anteriores.
