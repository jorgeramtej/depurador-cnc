# Plan de implementación: depurador pedagógico de programas CNC

> **Para agentes:** SUB-SKILL OBLIGATORIA: usar superpowers:subagent-driven-development (recomendado) o superpowers:executing-plans para ejecutar este plan tarea a tarea. Los pasos usan casillas (`- [ ]`) para el seguimiento.

**Objetivo:** aplicación web estática que analiza programas CNC de Fagor 8055T/M y Haas (torno y fresa), explica los fallos en español y dibuja la trayectoria.

**Arquitectura:** lexer/parser ISO genérico configurado por dialecto → intérprete que produce una Traza (una foto del estado modal por bloque) → validador de reglas independientes que leen tablas JSON por dialecto → UI en TypeScript sin framework con CodeMirror 6, Canvas 2D y three.js.

**Tecnología:** TypeScript, Vite, Vitest, CodeMirror 6, three.js, vite-plugin-pwa, vite-plugin-singlefile; Python 3.13 + pymupdf4llm 2.2 para la F0.

**Diseño:** [docs/superpowers/specs/2026-12-04-depurador-cnc-design.md](superpowers/specs/2026-12-04-depurador-cnc-design.md). Quien ejecute el plan lee los dos documentos.

**Nivel de detalle:** F0 y F1 van desglosadas en pasos. F2 a F5 van como lista de tareas con sus entregables: se desglosan en pasos al empezar cada fase, porque dependen de lo que el profesor valide en la fase anterior (lista de ciclos de cada control, DUDAS resueltas).

## Restricciones globales

- Todo en español de España: interfaz, mensajes, comentarios del código, nombres de dominio (`Bloque`, `Traza`, `Regla`…), documentación y mensajes de commit.
- Solo dependencias MIT, BSD o Apache-2.0. `npm run licencias` debe pasar antes de cada commit que añada una dependencia. Nada de código GPL.
- Nada de backend, cuentas ni base de datos. Todo el procesamiento ocurre en el navegador.
- No inventar comportamiento: cada entrada de tabla lleva `referencia {manual, pagina, seccion}`. Si hay duda: `estado: "pendiente"` y entrada en `docs/DUDAS.md` con el formato de la Tarea 1.5.
- No imitar pantallas, softkeys ni logotipos de Fagor o Haas.
- Torno y fresa desde el principio: ninguna función del núcleo puede suponer un único `TipoMaquina`.
- Unidades internas en mm; en torno, X interna en radio.
- Tolerancia de arcos por defecto: `0.01` mm, configurable.
- Límite de ejecución del intérprete: `100000` bloques ejecutados (protege de bucles infinitos).
- Los diagnósticos que dependen de datos `pendiente` tienen como máximo gravedad `aviso` e incluyen el texto exacto «Comportamiento pendiente de validar en la máquina.».
- Los comandos de los pasos se escriben para PowerShell (Windows 11).
- Al final de cada fase: `npm test` en verde, commit y resumen al profesor. No se empieza la siguiente fase sin su visto bueno.

## Puntos de atención en la revisión

1. **Programas de alumnos «sucios»:** CRLF, tabuladores, minúsculas, espacios al final, líneas vacías, cabecera `%`. No deben dar ningún error. → test en la Tarea 1.2 (`lexer tolera formato de Windows`).
2. **Coma decimal** (`X10,5`, típico con teclado español): diagnóstico E003 claro con ejemplo `X10.5`, nunca un fallo de la app. → test en la Tarea 1.3.
3. **Bucle infinito** (`GOTO` a sí mismo, `RPT` sin fin): el intérprete se detiene en el límite, emite E091 y la UI no se cuelga. → test en la Tarea 1.8.
4. **Arcos límite:** circunferencia completa, semicircunferencia con R, radio muy pequeño, error de redondeo justo en la tolerancia. → tests en la Tarea 1.9.
5. **Programa de fresa con máquina de torno seleccionada (o al revés):** diagnósticos de códigos no válidos (E001), sin excepciones. → test en la Tarea 1.13.

---

## FASE 0: preparación de los manuales

### Task 0.1 (tarea): repositorio y conversión de los PDF a Markdown

**Ficheros:**
- Crear: `.gitignore`, `herramientas/manuales/manuales.json`, `herramientas/manuales/convertir.py`, `herramientas/manuales/requirements.txt` (`pymupdf4llm==2.2`)
- Generar: `docs/manuales/md/<id>/NN-titulo.md`

**Interfaces:**
- Produce: `manuales.json`, una lista de `{ "id": "8055T", "pdf": "Manual-Fagor-CNC-8055T-Torno.pdf", "paginas": [224, 510], "corte": "marcadores" | "titulos", "nivel": 3 }`. Ids: `8055T`, `8055M`, `HAAS-FRESA` (2025), `HAAS-FRESA-2023`, `HAAS-TORNO` (`Manual-operacion-Torno-HAAS-TL-1.pdf`, 2025, 592 págs., sin marcadores). `paginas` es el rango a convertir (para el 8055T, solo la parte de programación y los apéndices; para el 8055M y los Haas, el manual entero).

- [ ] **Paso 1:** `git init`, `.gitignore` (`node_modules/`, `dist/`, `dist-usb/`, `__pycache__/`, `.venv/`) y primer commit con `docs/` tal como está ahora.
- [ ] **Paso 2:** escribir `convertir.py <id>`: abre el PDF, recorre `paginas`, saca el Markdown de cada página con `pymupdf4llm.to_markdown(doc, pages=[i])`, antepone `<!-- pág. N -->` (N = página del PDF, empezando en 1) y agrupa las páginas por capítulos. Con `corte = "marcadores"` usa `doc.get_toc()` al nivel indicado. Con `corte = "titulos"` detecta las líneas de título de capítulo (los Haas no tienen marcadores; el patrón se fija mirando el índice del propio manual). Si una página no tiene texto, escribe `<!-- pág. N: SIN TEXTO -->` y la apunta en la salida.
- [ ] **Paso 3:** ejecutar para cada id: `python -I herramientas/manuales/convertir.py 8055T` (y el resto).
  Esperado: un fichero por capítulo y todas las páginas del rango presentes una sola vez. Comprobarlo con `python -I herramientas/manuales/convertir.py --comprobar <id>`, que cuenta las marcas `<!-- pág.` y las compara con el rango.
- [ ] **Paso 4:** commit `F0: manuales convertidos a Markdown por capítulos`.

### Task 0.2 (tarea): revisión de calidad

**Ficheros:** crear `docs/manuales/CALIDAD.md`.

- [ ] **Paso 1:** para cada control, abrir en el Markdown las tablas de funciones G y M, y las tablas de parámetros de los ciclos del alcance (8055T: G66, G68, G69, G81–G89). Compararlas con la página del PDF renderizada a PNG en la carpeta temporal (`pymupdf`, `page.get_pixmap(dpi=110)`).
- [ ] **Paso 2:** anotar en `CALIDAD.md` cada tabla o esquema perdido o dudoso: `| Manual | Pág. PDF | Qué | Problema | Usar |`, donde `Usar` es «PDF» o «MD».
- [ ] **Paso 3:** commit `F0: informe de calidad de la conversión`.

### Task 0.3 (tarea): índice de códigos

**Ficheros:** crear `herramientas/manuales/indice.py` y generar `docs/manuales/INDICE.md`.

- [ ] **Paso 1:** `indice.py` busca en `md/<id>/` los títulos y las entradas de tabla con `G\d{2,3}`, `M\d{2,3}` y nombres de ciclo, y escribe por control una tabla `| Código | Descripción | Fichero | Pág. PDF |` con la primera aparición *definitoria* (la de título o de tabla de funciones, no una mención suelta).
- [ ] **Paso 2:** revisarlo a mano contra la lista de funciones preparatorias de cada manual (8055T: tabla de funciones G del capítulo 5) y corregir lo que falte. Añadir una columna `Notas` para los códigos que el índice automático no encontró.
- [ ] **Paso 3:** commit `F0: índice de códigos G/M y ciclos por control`.

**Cierre de F0:** resumen al profesor (qué se convirtió, qué hay en CALIDAD.md) y esperar su visto bueno.

---

## FASE 1: núcleo + Fagor 8055T + editor y diagnósticos

### Task 1.1 (tarea): proyecto base

**Ficheros:** crear `package.json`, `tsconfig.json`, `vite.config.ts`, `vitest.config.ts`, `index.html`, `src/main.ts`, `herramientas/licencias.mjs`, `tests/humo.test.ts`.

- [ ] **Paso 1:** `npm init -y`; instalar `typescript vite vitest` y `@codemirror/state @codemirror/view @codemirror/language @codemirror/lint @codemirror/commands`.
- [ ] **Paso 2:** `licencias.mjs` recorre `node_modules/**/package.json` de las dependencias de producción y falla (código 1) si alguna licencia no está en `["MIT","BSD-2-Clause","BSD-3-Clause","Apache-2.0","ISC","0BSD"]`. ISC y 0BSD son permisivas equivalentes a MIT; si el profesor no las acepta, se quitan. Scripts: `test`, `dev`, `build`, `licencias`.
- [ ] **Paso 3:** `tests/humo.test.ts` comprueba que `1 + 1 === 2`. Ejecutar `npm test` → PASA. Ejecutar `npm run licencias` → PASA.
- [ ] **Paso 4:** commit `F1: proyecto base TypeScript + Vite + Vitest`.

### Task 1.2 (tarea): tipos base y lexer

**Ficheros:** crear `src/nucleo/tipos.ts`, `src/nucleo/lexer.ts`, `tests/nucleo/lexer.test.ts`.

**Interfaces (produce):**
```ts
export type TipoMaquina = 'torno' | 'fresa';
export type IdDialecto = 'fagor-8055t' | 'fagor-8055m' | 'haas-torno' | 'haas-fresa';
export interface Rango { linea: number; colIni: number; colFin: number } // línea base 1, columnas base 0
export type TipoToken = 'letra' | 'numero' | 'comentario' | 'palabraClave' | 'parametro'
  | 'operador' | 'parenAbre' | 'parenCierra' | 'coma' | 'cadena' | 'borrado' | 'finLinea' | 'desconocido';
export interface Token { tipo: TipoToken; texto: string; rango: Rango }
export interface SintaxisDialecto {          // se carga desde sintaxis.json (Tarea 1.5)
  comentario: { inicio: string; fin?: string }[];  // p. ej. [{inicio:';'}] o [{inicio:'(',fin:')'}]
  cabecera?: string;                          // regex de la línea de cabecera
  palabrasClave: string[];                    // GOTO, IF, CALL, SUB, RET, RPT…
  prefijoParametro?: string;                  // 'P' en Fagor, '#' en Haas
  borradoBloque?: string;                     // '/'
}
export function tokenizar(fuente: string, sintaxis: SintaxisDialecto): Token[][]; // un array por línea
```

- [ ] **Paso 1: tests que fallan** en `lexer.test.ts`:
  - `tokeniza un bloque simple`: `N10 G01 X20.5 Z-3 F0.2` → letras y números con sus rangos (`X` en col 8, `20.5` col 9–13).
  - `reconoce comentarios según el dialecto`: con `[{inicio:';'}]`, `G00 X0 ; retirada` → último token `comentario` con texto `; retirada`.
  - `lexer tolera formato de Windows`: `"%PROG\r\n\tg01 x10  \r\n\r\nM30\r\n"` → ningún token `desconocido`, las minúsculas se normalizan a mayúsculas en `texto` y las líneas vacías dan array vacío.
  - `marca caracteres desconocidos`: `G01 X10 ¿` → un token `desconocido` en col 8.
  - `separa números con signo y decimales sin cero`: `X-.5` → `numero` con texto `-.5`.
- [ ] **Paso 2:** `npx vitest run tests/nucleo/lexer.test.ts` → FALLA (`tokenizar` no existe).
- [ ] **Paso 3:** implementar `tokenizar` en `lexer.ts`. Lexer a mano con un cursor por línea; nada de regex gigante.
- [ ] **Paso 4:** ejecutar el test → PASA.
- [ ] **Paso 5:** commit `F1: lexer ISO configurable por dialecto`.

### Task 1.3 (tarea): parser

**Ficheros:** crear `src/nucleo/parser.ts`, `src/nucleo/ast.ts`, `tests/nucleo/parser.test.ts`.

**Interfaces:**
- Consume: `tokenizar`, `Token`, `SintaxisDialecto`.
- Produce:
```ts
export type Expresion =
  | { tipo: 'numero'; valor: number }
  | { tipo: 'parametro'; nombre: string }                 // 'P100', '#101'
  | { tipo: 'binaria'; op: '+'|'-'|'*'|'/'|'^'; izq: Expresion; der: Expresion }
  | { tipo: 'unaria'; op: '-'; arg: Expresion }
  | { tipo: 'funcion'; nombre: string; args: Expresion[] };
export interface Palabra { letra: string; valor: Expresion; texto: string; rango: Rango }
export type Sentencia =                                     // lenguaje de alto nivel
  | { tipo: 'asignacion'; destino: string; valor: Expresion }
  | { tipo: 'salto'; destino: string; condicion?: Expresion }        // GOTO / IF … GOTO
  | { tipo: 'llamada'; destino: string; argumentos: Record<string, Expresion> } // CALL / PCALL
  | { tipo: 'repeticion'; desde: string; hasta: string; veces: Expresion }     // RPT
  | { tipo: 'subInicio'; nombre: string } | { tipo: 'subFin' }
  | { tipo: 'otra'; palabraClave: string; texto: string };            // reconocida pero no simulada
export interface ErrorSintaxis { mensaje: string; rango: Rango; sugerencia?: string }
export interface Bloque {
  indice: number; linea: number; numeroN?: number; borrable: boolean;
  palabras: Palabra[]; sentencia?: Sentencia; comentario?: string; etiqueta?: string;
  errores: ErrorSintaxis[]; texto: string;
}
export interface Programa {
  cabecera?: { texto: string; linea: number };
  bloques: Bloque[];
  etiquetas: Map<string, number>;   // etiqueta → índice de bloque
  subrutinas: Map<string, number>;  // nombre → índice del bloque de inicio
}
export function analizar(fuente: string, sintaxis: SintaxisDialecto): Programa;
```
La forma concreta de las etiquetas, las subrutinas y las sentencias del 8055T sale de `sintaxis.json` (Tarea 1.5), que se rellena a partir del capítulo «Construcción de un programa» y de los capítulos 11 y 12 del manual del 8055T. Esta tarea usa una sintaxis de prueba en los tests.

- [ ] **Paso 1: tests que fallan:**
  - `parsea N, palabras y comentario`: `N10 G01 X20 Z-5 F.2 ;des` → `numeroN 10`, 4 palabras y `comentario ';des'`.
  - `línea de cabecera no es bloque`: `%PROG,MX,\nG00 X0` → `cabecera.linea 1` y un solo bloque con `linea 2`.
  - `bloque borrable`: `/G00 X10` → `borrable true`.
  - `expresiones con prioridad`: `X[P1+2*3]` (sintaxis de prueba) → árbol binario `+` con `*` a la derecha.
  - `coma decimal`: `X10,5` → `errores[0].sugerencia === 'X10.5'`, sin excepción.
  - `registra etiquetas y subrutinas`: un programa con una subrutina y un salto → los mapas contienen sus índices.
  - `nunca lanza`: 200 líneas aleatorias de caracteres imprimibles → `analizar` no lanza (bucle con semilla fija).
- [ ] **Paso 2:** ejecutar → FALLA.
- [ ] **Paso 3:** implementar `analizar` (descenso recursivo; las expresiones con precedencia `^` > `* /` > `+ -`).
- [ ] **Paso 4:** ejecutar → PASA.
- [ ] **Paso 5:** commit `F1: parser de bloques, expresiones y alto nivel`.

### Task 1.4 (tarea): evaluador de expresiones

**Ficheros:** crear `src/nucleo/evaluador.ts`, `tests/nucleo/evaluador.test.ts`.

**Interfaces (produce):**
```ts
export type ResultadoEval = { ok: true; valor: number } | { ok: false; motivo: 'desconocido' | 'division0' | 'funcionNoSoportada'; nombre?: string };
export function evaluar(e: Expresion, parametros: ReadonlyMap<string, number>): ResultadoEval;
```
- [ ] **Paso 1: tests:** aritmética `2+3*4 → 14`; parámetro definido; `P999` sin definir → `{ok:false, motivo:'desconocido', nombre:'P999'}`; división por 0; las funciones `SIN`, `COS`, `TAN`, `SQRT`, `ABS` en grados *si así lo dice el manual del 8055T* (comprobarlo en el capítulo 11: si no está claro, la prueba espera `funcionNoSoportada` y se apunta en DUDAS).
- [ ] **Paso 2:** ejecutar → FALLA. **Paso 3:** implementar. **Paso 4:** ejecutar → PASA. **Paso 5:** commit `F1: evaluador de expresiones paramétricas`.

### Task 1.5 (tarea): esquema de tablas de dialecto y control de DUDAS

**Ficheros:** crear `src/dialectos/esquema.ts`, `src/dialectos/cargar.ts`, `docs/DUDAS.md`, `tests/dialectos/integridad.test.ts`.

**Interfaces (produce):**
```ts
export type IdManual = '8055T' | '8055M' | 'HAAS-FRESA' | 'HAAS-FRESA-2023' | 'HAAS-TORNO';
export interface Referencia { manual: IdManual; pagina: number; seccion?: string }
export type EstadoDato = 'verificado' | 'pendiente';
export interface DefCodigo {
  codigo: string;            // 'G01', 'M03'
  descripcion: string;
  grupoModal: string | null; // 'movimiento', 'plano', 'cotas', 'unidades', 'compRadio', 'cabezal', 'ciclo'…
  modal: boolean;
  tipos: TipoMaquina[];
  parametros: { obligatorios: string[]; opcionales: string[] };
  incompatibleCon?: string[];
  porDefecto?: boolean;      // estado al encender según el manual
  simulado: boolean;         // false → E110
  referencia: Referencia; estado: EstadoDato; idDuda?: string; notas?: string;
}
export interface DefParametroCiclo { letra: string; significado: string; obligatorio: boolean; unidad?: 'mm'|'mm/rev'|'grados'|'veces'|'s'; minimo?: number; maximo?: number }
export interface DefCiclo { codigo: string; nombre: string; tipos: TipoMaquina[]; parametros: DefParametroCiclo[]; reglasCoherencia: { id: string; descripcion: string }[]; referencia: Referencia; estado: EstadoDato; idDuda?: string }
export interface Dialecto {
  id: IdDialecto; nombre: string; tipo: TipoMaquina;
  sintaxis: SintaxisDialecto & { referencia: Referencia };
  codigos: Map<string, DefCodigo>; ciclos: Map<string, DefCiclo>;
  configuracionMaquina: { clave: string; descripcion: string; valores: string[]; porDefecto: string; referencia: Referencia; estado: EstadoDato }[];
}
export function cargarDialecto(id: IdDialecto): Dialecto;   // importa los JSON de src/dialectos/<id>/
```
Formato de cada entrada de `docs/DUDAS.md`:
```
## D-001 · 8055T · G96 límite de S
- Dónde: manual 8055T, pág. 312, apartado 5.4
- Qué no está claro: …
- Qué hace la herramienta mientras tanto: aviso prudente (regla E022)
- Cómo comprobarlo en la máquina: …
- Resultado: (pendiente)
```
- [ ] **Paso 0:** crear `docs/DUDAS.md` con una introducción y el formato de entrada. DUDAS recoge solo lo que el manual no deja claro; los datos de las máquinas del centro (versión de software, parámetros) no van aquí, sino a la F7.
- [ ] **Paso 1: tests** de `integridad.test.ts`, que recorren todos los dialectos que existen en disco: toda entrada tiene `referencia.pagina > 0`; toda entrada `pendiente` tiene `idDuda` y ese id existe como título `## D-NNN` en `docs/DUDAS.md`; no hay códigos repetidos; todo `grupoModal` pertenece a la lista cerrada de `esquema.ts`.
- [ ] **Paso 2:** ejecutar → FALLA. **Paso 3:** implementar `cargarDialecto`, la validación del esquema y la lista cerrada de grupos modales. **Paso 4:** ejecutar → PASA (todavía sin dialectos). **Paso 5:** commit `F1: esquema de tablas de dialecto y control de DUDAS`.

### Task 1.6 (tarea): tablas del Fagor 8055T

**Ficheros:** crear `src/dialectos/fagor-8055t/sintaxis.json`, `codigos.json`, `ciclos.json` y `configuracion.json`; ampliar `docs/DUDAS.md`; crear `tests/dialectos/fagor-8055t.test.ts`.

- [ ] **Paso 1:** con `docs/manuales/INDICE.md` y el Markdown del 8055T, rellenar `sintaxis.json` (comentarios, cabecera, etiquetas, subrutinas, parámetros y palabras clave, cada cosa con su referencia).
- [ ] **Paso 2:** rellenar `codigos.json` con **todas** las funciones G y M del manual. `simulado: false` para G60–G63, el palpador y lo que exceda el alcance. Cuando CALIDAD.md diga «Usar: PDF», leer la página del PDF.
- [ ] **Paso 3:** rellenar `ciclos.json` con G66, G68, G69 y G81–G89 (parámetros, significado, obligatoriedad y reglas de coherencia **tal como las enuncia el manual**).
- [ ] **Paso 4:** `configuracion.json`: `cotaX` (`diametro` | `radio`) y cualquier otra opción que el manual remita a parámetros máquina y afecte a la validación. `porDefecto` = lo que el manual presenta como estándar; si no lo fija, lo que usan sus ejemplos (citando la página). Solo es `pendiente` si el propio manual se contradice o no permite decidirlo.
- [ ] **Paso 5: tests de muestreo** que fallan si la tabla está mal: `G01` modal del grupo `movimiento`; `G96` existe y es de tipo torno; `G81` tiene como obligatorios exactamente los que dice el manual (escribir el test leyendo la página, con un comentario que la cite); `M30` existe; `G17` (si el 8055T no lo admite, debe dar `undefined`; comprobarlo en el manual).
- [ ] **Paso 6:** `npm test` → PASA, integridad incluida. **Paso 7:** commit `F1: tablas del Fagor 8055T con referencias al manual`.

### Task 1.7 (tarea): estado modal

**Ficheros:** crear `src/nucleo/estado-modal.ts`, `tests/nucleo/estado-modal.test.ts`.

**Interfaces (produce):**
```ts
export interface Posicion { x: number; y: number; z: number }      // mm, pieza; torno: x en radio
export interface EstadoModal {
  tipo: TipoMaquina; plano: 'XY' | 'ZX' | 'YZ'; cotas: 'absolutas' | 'incrementales';
  unidades: 'mm' | 'pulgadas'; cotaX: 'diametro' | 'radio';
  movimiento: string | null;            // código G activo del grupo movimiento
  compRadio: 'ninguna' | 'izquierda' | 'derecha'; compLongitud: boolean;
  origen: string | null; herramienta: number | null; corrector: number | null;
  avance: number | null; tipoAvance: 'porMinuto' | 'porVuelta';
  velocidad: number | null; velocidadConstante: boolean; limiteRpm: number | null;
  cabezal: 'parado' | 'horario' | 'antihorario';
  ciclo: { codigo: string; parametros: Record<string, number> } | null;
  modalesActivos: Map<string, string>;  // grupoModal → código
  posicion: Posicion; parametros: ReadonlyMap<string, number>;
}
export function estadoInicial(d: Dialecto, config: Record<string, string>): EstadoModal; // códigos con porDefecto
export function aplicarCodigo(e: EstadoModal, def: DefCodigo, palabras: Palabra[]): EstadoModal; // inmutable
```
La correspondencia entre código y campo de `EstadoModal` se declara en `estado-modal.ts` como tabla por `grupoModal`, nunca con `if (codigo === 'G01')` repartidos por el código.

- [ ] **Paso 1: tests:** el estado inicial del 8055T tiene los códigos `porDefecto` de la tabla; aplicar `G91` cambia `cotas` y deja intacto el resto; dos códigos del mismo grupo en un bloque se aplican en orden (el último gana, y el validador lo diagnostica aparte); `aplicarCodigo` no muta su entrada (`Object.freeze` en el test).
- [ ] **Pasos 2–5:** FALLA → implementar → PASA → commit `F1: estado modal inmutable`.

### Task 1.8 (tarea): intérprete y traza

**Ficheros:** crear `src/nucleo/interprete.ts`, `src/nucleo/trayectoria.ts`, `tests/nucleo/interprete.test.ts`.

**Interfaces (produce):**
```ts
export type TipoSegmento = 'rapido' | 'lineal' | 'arco';
export interface Segmento {
  tipo: TipoSegmento; desde: Posicion; hasta: Posicion;
  centro?: Posicion; sentido?: 'horario' | 'antihorario'; plano?: EstadoModal['plano'];
  herramienta: number | null; indiceBloque: number; deCiclo?: string;
}
export interface PasoTraza {
  indiceBloque: number;                 // bloque del programa
  ordenEjecucion: number;               // un bloque dentro de un bucle aparece varias veces
  antes: EstadoModal; despues: EstadoModal; segmentos: Segmento[];
  incidencias: Incidencia[];            // hechos que detecta el intérprete (variable desconocida, límite…)
}
export interface Incidencia { tipo: 'variableDesconocida' | 'limiteEjecucion' | 'destinoInexistente' | 'codigoDesconocido' | 'noSimulado' | 'arcoIncoherente' | 'cicloIncompleto'; detalle: string; rango?: Rango }
export interface Traza { pasos: PasoTraza[]; completa: boolean }
export interface OpcionesInterprete { config: Record<string, string>; toleranciaArco: number; limiteBloques: number }
export function interpretar(p: Programa, d: Dialecto, o: OpcionesInterprete): Traza;
```
- [ ] **Paso 1: tests:**
  - `rápido y lineal en absoluto` (torno, diámetro): `G00 X40 Z2` → `G01 X40 Z-20 F.2` → segmentos con `x = 20` (radio interno).
  - `incremental`: `G91 G01 Z-5` desde Z2 → hasta Z-3.
  - `cota X en radio` con `config.cotaX = 'radio'`: `X40` → `x = 40`.
  - `subrutina`: una llamada que ejecuta dos bloques y vuelve → `ordenEjecucion` creciente y los bloques de la subrutina en la traza.
  - `bucle infinito se detiene`: un salto a sí mismo → `pasos.length === 100000`, `completa false` y la última incidencia `limiteEjecucion`. Debe tardar menos de 2 s (`expect(t).toBeLessThan(2000)`).
  - `variable desconocida corta la trayectoria`: `G01 X[P900]` → incidencia `variableDesconocida` y `completa false`.
  - `código desconocido no rompe`: `G999` → incidencia `codigoDesconocido` y continúa.
- [ ] **Pasos 2–5:** FALLA → implementar (arcos delegados a la Tarea 1.9 mediante `calcularArco`; hasta entonces, un stub que lanza «no implementado», sin test) → PASA → commit `F1: intérprete con traza por bloque`.

### Task 1.9 (tarea): geometría de arcos

**Ficheros:** crear `src/nucleo/arcos.ts`, `tests/nucleo/arcos.test.ts`; modificar `interprete.ts` para usarlo.

**Interfaces (produce):**
```ts
export interface DatosArco { desde: Posicion; hasta: Posicion; plano: EstadoModal['plano']; sentido: 'horario'|'antihorario'; centroIncremental?: { i?: number; j?: number; k?: number }; radio?: number }
export type ResultadoArco = { ok: true; centro: Posicion; radio: number; error: number } | { ok: false; motivo: 'radioPequeno' | 'puntoFueraCircunferencia' | 'datosInsuficientes'; error?: number; radioInicio?: number; radioFin?: number };
export function calcularArco(a: DatosArco, tolerancia: number): ResultadoArco;
```
Si los centros son incrementales o absolutos, y el signo de R para elegir el arco mayor o el menor, se sacan del manual de cada dialecto. El dialecto pasa la interpretación como parámetro: si no está claro, se marca `pendiente`.

- [ ] **Paso 1: tests:** cuarto de círculo con I/K exacto → `ok`, `error 0`; punto final desplazado 0,02 con tolerancia 0,01 → `puntoFueraCircunferencia`, con `radioInicio` y `radioFin`; desplazado 0,0099 → `ok`; circunferencia completa (desde = hasta, con centro) → `ok`; semicircunferencia con R exacto → `ok` y centro único; R menor que la mitad de la cuerda → `radioPequeno`; R = 0,05 sobre una cuerda de 0,1 → `ok`; sin centro ni R → `datosInsuficientes`.
- [ ] **Pasos 2–5:** FALLA → implementar → PASA → commit `F1: geometría de arcos con tolerancia`.

### Task 1.10 (tarea): expansión de ciclos del 8055T (1.10 a 1.12)

**Ficheros:** `src/dialectos/fagor-8055t/ciclos.ts` y `tests/dialectos/fagor-8055t-ciclos.test.ts`.

**Interfaz común (produce):**
```ts
export interface ExpansionCiclo { segmentos: Segmento[]; incidencias: Incidencia[]; posicionFinal: Posicion }
export type ExpansorCiclo = (estado: EstadoModal, parametros: Record<string, number>, programa: Programa, def: DefCiclo) => ExpansionCiclo;
export const expansores: Record<string, ExpansorCiclo>;
```
Método para las tres tareas: cada test reproduce **un ejemplo del propio manual** (página citada en el nombre del test) y comprueba el número de pasadas, la cota de la última pasada, la posición final y que todos los segmentos estén dentro de la zona definida. Cuando la figura del manual no permita deducir un movimiento (p. ej. la retirada entre pasadas), se implementa la opción que el manual sí describe y la duda se apunta en DUDAS.

- **1.10:** G81, G82, G84 y G85 (tramos rectos y curvos) y G83 (taladrado). Commit `F1: ciclos de tramos y taladrado del 8055T`.
- **1.11:** G86 y G87 (roscado) y G88 y G89 (ranurado). Commit `F1: ciclos de roscado y ranurado del 8055T`.
- **1.12:** G66, G68 y G69 (con el perfil definido entre etiquetas, según el manual). Commit `F1: ciclos de desbaste y seguimiento de perfil del 8055T`.

### Task 1.13 (tarea): marco del validador y textos

**Ficheros:** crear `src/validador/regla.ts`, `src/validador/validar.ts`, `src/validador/textos.ts`, `herramientas/catalogo-reglas.mjs` y `docs/REGLAS.md` (generado); crear `tests/validador/marco.test.ts`.

**Interfaces (produce):**
```ts
export type Gravedad = 'error' | 'aviso' | 'consejo';
export interface Diagnostico {
  codigo: string; gravedad: Gravedad; rango: Rango; indiceBloque: number;
  que: string; porque: string; como: string; ejemplo?: string;
  figura?: () => SVGSVGElement; referencia?: Referencia; pendiente?: boolean;
}
export type Bruto =
  | { tipo: 'cilindro'; diametro: number; longitud: number; zCara: number; zAmarre: number } // torno: zCara = Z de la cara frontal; zAmarre = Z donde empieza el plato
  | { tipo: 'prisma'; min: Posicion; max: Posicion };                                        // fresa: esquinas en coordenadas de pieza
export interface Herramienta { numero: number; diametro?: number; radioPunta?: number; longitud?: number; orientacion?: number }
export interface ContextoValidacion { programa: Programa; dialecto: Dialecto; traza: Traza; bruto?: Bruto; herramientas: Herramienta[]; toleranciaArco: number }
export interface Regla { codigo: string; titulo: string; gravedad: Gravedad; controles: IdDialecto[]; tipos: TipoMaquina[]; comprobar(ctx: ContextoValidacion): Diagnostico[] }
export function validar(ctx: ContextoValidacion, reglas?: Regla[]): Diagnostico[]; // ordena por línea y aplica el límite «pendiente → aviso»
export function texto(clave: string, huecos: Record<string, string>): string; // textos comunes con huecos por dialecto
```
- [ ] **Paso 1: tests:** una regla de otro control no se ejecuta; una regla de `fresa` no se ejecuta con el 8055T; un diagnóstico `error` marcado `pendiente` sale como `aviso` y su `porque` termina en «Comportamiento pendiente de validar en la máquina.»; los diagnósticos salen ordenados por línea; `programa de fresa en torno` (un programa Haas de fresa con el 8055T) → solo diagnósticos E001/E003 y ninguna excepción.
- [ ] **Paso 2:** el script `catalogo-reglas.mjs` genera `docs/REGLAS.md` (código, título, gravedad, controles y tipos) a partir del registro de reglas. `npm run reglas`.
- [ ] **Pasos 3–5:** FALLA → implementar → PASA → commit `F1: marco del validador`.

### Task 1.14 (tarea): reglas (1.14 a 1.18)

Cada regla vive en `src/validador/reglas/E0NN-nombre.ts`, con su test al lado (`E0NN-nombre.test.ts`), y con tres tests como mínimo: **se dispara** (programa mínimo con el fallo, comprobando código, línea y que `ejemplo` esté en sintaxis 8055T), **no se dispara** (el mismo programa corregido) y **no se aplica** (otro control o tipo de máquina). La gravedad indicada es la inicial: si el dato del que depende es `pendiente`, el marco la rebaja. Cada tarea termina con `npm test` en verde y un commit `F1: reglas <familia>`.

| Tarea | Código | Regla | Gravedad |
|---|---|---|---|
| 1.14 Sintaxis y existencia | E001 | Código G/M no existe en el control elegido | error |
| | E002 | Dirección o palabra no válida en este control | error |
| | E003 | Error de sintaxis (incluida la coma decimal) | error |
| | E004 | Dos códigos incompatibles en el mismo bloque | error |
| | E110 | Código válido que la herramienta no simula | consejo |
| 1.15 Movimiento y arcos | E010 | Interpolación sin avance programado | error |
| | E011 | Arco: punto final fuera de la circunferencia (tolerancia) | error |
| | E012 | Arco: radio menor que media cuerda o datos insuficientes | error |
| | E070 | Mezcla peligrosa de absolutas e incrementales (G91 activo en un rápido tras un cambio de herramienta u origen) | aviso |
| | E111 | Variable sin valor conocido: la trayectoria se corta | aviso |
| 1.16 Cabezal y herramienta | E020 | Mecanizado con el cabezal parado | error |
| | E021 | Cabezal en marcha sin velocidad S | error |
| | E022 | Velocidad de corte constante sin límite de rpm (torno) | aviso |
| | E030 | Mecanizado sin herramienta activa | error |
| | E031 | Herramienta sin corrector | aviso |
| | E032 | Herramienta usada que no está en la tabla de herramientas | aviso |
| 1.17 Compensación y ciclos | E040 | Compensación de radio activada sin movimiento de entrada, o en un arco | error |
| | E041 | Compensación anulada sin movimiento de salida, o en un arco | error |
| | E042 | Compensación de punta sin radio u orientación en la tabla (torno) | aviso |
| | E050 | Ciclo fijo con parámetros obligatorios ausentes | error |
| | E051 | Parámetros de ciclo incoherentes (las `reglasCoherencia` de la tabla) | error |
| | E052 | Ciclo modal no anulado antes de seguir mecanizando | aviso |
| 1.18 Estructura, seguridad y bruto | E060 | Rápido que entra en el bruto o lo atraviesa | error |
| | E061 | Movimiento con X por debajo de 0 (torno) | aviso |
| | E062 | Movimiento dentro de la zona de amarre del plato | error |
| | E080 | Sin origen de pieza antes del primer movimiento | aviso |
| | E081 | Sin fin de programa | error |
| | E090 | Llamada a subrutina o salto a etiqueta inexistente | error |
| | E091 | Límite de ejecución superado (posible bucle infinito) | error |
| | E100 | Sin cabecera de seguridad (estado modal al inicio) | consejo |
| | E101 | Cambio de herramienta sin retirada previa | aviso |
| | E102 | Programa sin comentarios | consejo |

Contenido de E100: en clase no se usa una cabecera concreta (decisión del profesor, 2026-12-10). La cabecera mínima se deduce del manual del 8055T: lo que el manual dice que debe estar definido antes de mecanizar (cotas absolutas o incrementales, unidades, origen de pieza, compensación anulada, límite de rpm si hay velocidad constante, avance por vuelta o por minuto) y lo que usan sus ejemplos, citando cada página. La lista se documenta en `docs/REGLAS.md` junto a la regla para que el profesor la revise. Si en el futuro el profesor fija una cabecera, se sustituye.

### Task 1.19 (tarea): figuras SVG de los diagnósticos

**Ficheros:** crear `src/validador/figuras/{arco,entrada-compensacion,rapido-bruto}.ts` y `tests/validador/figuras.test.ts` (entorno `happy-dom`, MIT).

**Interfaz:** `export function figuraArco(datos: { desde: Posicion; hasta: Posicion; centro: Posicion; radioInicio: number; radioFin: number }): SVGSVGElement`, y análogas para las otras dos. Las usan E011, E040 y E060.
- [ ] Tests: el SVG tiene `viewBox`, un `<title>` en español y los elementos marcados con `data-papel="final-incoherente"` (o similar) en las coordenadas esperadas una vez escaladas. FALLA → implementar → PASA → commit `F1: figuras explicativas`.

### Task 1.20 (tarea): interfaz (editor y diagnósticos)

**Usar la skill `frontend-design` antes de escribir CSS.** Dirección: herramienta de aula, legible en proyector y tablet, sin parecerse a la pantalla de ningún control.

**Ficheros:** crear `src/ui/app.ts`, `src/ui/estado-app.ts` (estado único y suscriptores), `src/ui/editor/{editor.ts,lenguaje-iso.ts,marcas.ts}`, `src/ui/diagnosticos/lista.ts`, `src/ui/configuracion/{maquina.ts,bruto.ts,herramientas.ts}`, `src/ui/ficheros/{cargar-guardar.ts,ejemplos.ts}`, `src/ui/estilos.css`, `src/ejemplos/fagor-8055t/*.nc`, `tests/ui/estado-app.test.ts`.

**Interfaces:**
```ts
export interface EstadoApp { dialecto: IdDialecto; fuente: string; config: Record<string,string>; bruto?: Bruto; herramientas: Herramienta[]; toleranciaArco: number; modoProyector: boolean; diagnosticoSeleccionado: number | null }
export function crearAlmacen(inicial: EstadoApp, persistir: (e: EstadoApp) => void): { obtener(): EstadoApp; cambiar(p: Partial<EstadoApp>): void; suscribir(f: (e: EstadoApp) => void): () => void };
export function analizarTodo(e: EstadoApp): { programa: Programa; traza: Traza; diagnosticos: Diagnostico[] }; // pura; se ejecuta con un retardo de 300 ms tras escribir
```
- [ ] **Paso 1: tests** de `estado-app.test.ts`: `cambiar` avisa a los suscriptores y persiste; `analizarTodo` con un ejemplo incluido no devuelve ningún `error`; la clave de `localStorage` es `depuradorCNC.v1`, y si su contenido está corrupto se arranca con el estado por defecto sin lanzar.
- [ ] **Paso 2:** FALLA → implementar el almacén y `analizarTodo` → PASA.
- [ ] **Paso 3:** editor CodeMirror 6: resaltado ISO (letras de dirección, números, comentarios, palabras clave del dialecto) con `StreamLanguage`, y diagnósticos con `@codemirror/lint` (subrayado y marca en el margen por gravedad).
- [ ] **Paso 4:** lista de diagnósticos agrupados en Errores, Avisos y Consejos, con contador. Cada tarjeta muestra línea, qué, por qué, cómo, ejemplo (en monoespaciada), la figura si la hay y la referencia «Manual 8055T, pág. N». Al hacer clic, se selecciona y el editor salta a la línea y la resalta.
- [ ] **Paso 5:** selector de máquina (los 4 controles; los que no tienen tabla aparecen deshabilitados con «Disponible en la fase N»), formularios de bruto, herramientas y configuración de máquina (`configuracion.json`), y tolerancia.
- [ ] **Paso 6:** cargar `.nc`, `.txt` y `.pim` (`<input type=file>`, lectura como texto; si no es UTF-8 válido, reintentar en `windows-1252`), guardar con descarga (`Blob`) y menú de ejemplos.
- [ ] **Paso 7:** maquetación: editor a la izquierda y zona de visualización a la derecha (en F1 es un hueco con el texto «La trayectoria llega en la fase 2»), diagnósticos debajo; menos de 900 px → pestañas; botón de modo proyector (letra base de 20 px, alto contraste). Objetivos táctiles de 44 px como mínimo.
- [ ] **Paso 8:** comprobarlo en el navegador (`npm run dev`) con cada ejemplo, en el modo proyector y en vista de tablet (768×1024). Corregir lo que se vea mal.
- [ ] **Paso 9:** commit `F1: interfaz con editor, diagnósticos y configuración`.

### Task 1.21 (tarea): programas de prueba del 8055T y cierre de la fase

**Ficheros:** crear `tests/programas/fagor-8055t/*.nc` y sus `*.esperado.json`, y `tests/programas/programas.test.ts`.

- [ ] **Paso 1:** escribir como mínimo 12 programas sintéticos (cabecera `; SINTÉTICO`): 4 correctos (cilindrado con G81, desbaste G68 con perfil, roscado G86, ranurado G88) y 8 con fallos (sin F, arco incoherente, G96 sin límite, compensación en arco, ciclo sin parámetro, rápido en el bruto, subrutina inexistente, sin M30). `esperado.json` = `[{ "codigo": "E010", "linea": 7 }, …]`.
- [ ] **Paso 2:** `programas.test.ts` recorre la carpeta y compara los diagnósticos (código y línea) con el esperado, **en los dos sentidos**: no puede faltar ninguno ni sobrar ninguno de gravedad error o aviso. También incluye los ejemplos de `src/ejemplos/` y exige cero errores.
- [ ] **Paso 3:** `npm test` → todo PASA; `npm run licencias` → PASA; `npm run reglas` → regenera REGLAS.md.
- [ ] **Paso 4:** revisar que cada `pendiente` tenga su D-NNN en DUDAS.md.
- [ ] **Paso 5:** commit `F1: programas de prueba del 8055T; cierre de la fase 1`.
- [ ] **Paso 6:** resumen al profesor: qué funciona, qué no, qué queda pendiente de validar (con los D-NNN). Esperar su visto bueno.

---

## FASE 2: visualización de torneado y ejecución bloque a bloque

Rama `fase-2` desde `main` (ea927be). Se dibuja la trayectoria **programada** (la del centro de la punta sin compensar): mostrar el desplazamiento de la compensación de radio queda fuera de la F2 (ruling de la Tarea 1.15) y la leyenda lo dice.

### Puntos de atención de la F2

1. **Traza vacía o cortada** (programa vacío, solo comentarios, ejecución detenida por E091/E111): el visor muestra un mensaje («No hay movimientos que dibujar» / «La ejecución se detuvo en la línea N») y nunca calcula una escala con NaN o infinito. → test en la Tarea 2.1 y en la 2.2.
2. **Geometría degenerada o extrema:** un único punto, todos los tramos en la misma cota, cotas de 10 000 mm junto a décimas. El encaje usa un tamaño mínimo de 1 mm y el zoom tiene límites. → test en la Tarea 2.1.
3. **Lo que no se conoce no se dibuja como cierto:** el tramo desde la posición de arranque (desconocida) y los tramos con `posicionIncierta` van con otro trazo y la leyenda lo explica; los tramos con `idsDuda` llevan la marca de «pendiente de validar». → tests en las Tareas 2.0 y 2.2.
4. **Diámetro frente a radio:** internamente X es radio; todo lo que lee el alumno (panel de estado, etiquetas, coordenadas bajo el puntero) va como lo programó (en diámetro si `cotaX` es diámetro). → tests en las Tareas 2.2 y 2.4.
5. **Editar mientras se ejecuta bloque a bloque:** al reanalizar, el cursor se ajusta al nuevo número de pasos y la selección de un diagnóstico cuyo bloque no genera tramos no rompe nada. → test en la Tarea 2.4.

### Task 2.0 (tarea): deuda de la F1 que la F2 necesita

**Ficheros:** modificar `src/nucleo/estado-modal.ts`, `src/nucleo/interprete.ts`, `src/validador/recorrido.ts` (y las reglas E060, E061, E062, E101 que lo usan), `src/validador/regla.ts`, `src/ui/diagnosticos/lista.ts`, `docs/DUDAS.md`; tests en `tests/nucleo/interprete.test.ts` y los de las reglas.

**Interfaces:**
- Produce: `EstadoModal.posicionIncierta` empieza con **todos los ejes del tipo de máquina** (torno: x, z; fresa: x, y, z) sin emitir incidencia; lo aclaran el movimiento absoluto y la preselección, como ya hace `aclarar`. El primer tramo del programa lleva `posicionIncierta: true`. `Diagnostico.idDuda?: string`.
- [ ] **Paso 1:** tests que fallan: (a) `X100 Z50` como primer movimiento → su tramo lleva `posicionIncierta: true` y el siguiente no; (b) `G91 X10` como primer movimiento → incierto, y sigue incierto hasta un absoluto; (c) se sustituye el test «al empezar ningún eje es incierto»; (d) las reglas E060/E061/E062/E101 dan los mismos diagnósticos que antes en todos los programas de `tests/programas/` (esto ya lo cubre `programas.test.ts`: debe seguir en verde).
- [ ] **Paso 2:** implementar en el intérprete, quitar `ejesConocidos` de `recorrido.ts` y hacer que las reglas lean solo las marcas de los tramos.
- [ ] **Paso 3:** `Diagnostico.idDuda`: lo rellenan E013, E021, E050, E112 y toda regla que marque `pendiente`; la tarjeta muestra «Duda D-NNN» junto a la insignia de pendiente. Test: todo diagnóstico `pendiente` de los programas y ejemplos tiene `idDuda` y existe en DUDAS.md.
- [ ] **Paso 4:** D-028 en DUDAS.md: «Un GOTO como último bloque de un RPT: ¿se cuenta la repetición?»; el intérprete emite `pendienteValidar` con D-028 en ese caso (test).
- [ ] **Paso 5:** `npm test`, `npx tsc --noEmit`; commit `F2: posición inicial desconocida en el intérprete e idDuda en los diagnósticos`.

### Task 2.1 (tarea): cámara 2D

**Ficheros:** crear `src/ui/visor2d/camara.ts`, `tests/ui/visor2d/camara.test.ts`.

**Interfaces:**
- Produce: `interface Caja { minH: number; maxH: number; minV: number; maxV: number }` (mm; H = Z, V = X en radio en torno), `interface Camara { escala: number; origenH: number; origenV: number }` (px por mm y punto del mundo en el centro), y funciones puras: `encajar(c: Caja, anchoPx: number, altoPx: number, margenPx = 32): Camara`, `aPantalla(cam, anchoPx, altoPx, h, v): { x: number; y: number }` (V hacia arriba), `aMundo(...)` inversa, `zoomEn(cam, factor, xPx, yPx, anchoPx, altoPx): Camara` (el punto bajo el puntero no se mueve), `desplazar(cam, dxPx, dyPx): Camara`. Límites: escala entre 0,01 y 2000 px/mm; caja de tamaño mínimo 1 mm por lado.
- [ ] **Paso 1:** tests: ida y vuelta `aMundo(aPantalla(p)) ≈ p`; `encajar` deja la caja dentro con su margen y conserva la proporción (misma escala en H y V); caja de un punto o vacía (`minH > maxH`) → cámara finita; `zoomEn` mantiene fijo el punto del puntero; los límites de escala se respetan; valores NaN de entrada no producen NaN.
- [ ] **Paso 2:** implementar; tests en verde; commit `F2: cámara del visor 2D`.

### Task 2.2 (tarea): perfil XZ en media sección

**Ficheros:** crear `src/ui/visor2d/escena.ts` (pura), `src/ui/visor2d/dibujar.ts` (Canvas 2D), `src/ui/visor2d/paleta.ts`, `src/ui/visor2d/visor.ts` (elemento, eventos, `ResizeObserver`, `devicePixelRatio`); modificar `src/ui/app.ts` (sustituye el hueco «La trayectoria llega en la fase 2») y `src/ui/estilos.css`; tests en `tests/ui/visor2d/escena.test.ts`.

**Interfaces:**
- Consume: `Traza`, `Segmento` (`src/nucleo/trayectoria.ts`), `Bruto`, `Herramienta`, `Camara`/`Caja` (2.1).
- Produce: `construirEscena(traza: Traza, bruto: Bruto | undefined, cotaX: 'diametro' | 'radio'): Escena` con `Escena { caja: Caja; tramos: TramoEscena[]; bruto?: {…}; amarre?: {…}; aviso?: string }` y `TramoEscena { indicePaso: number; indiceBloque: number; tipo: TipoSegmento; puntos: {h:number; v:number}[]; herramienta: number | null; color: string; trazo: 'continuo' | 'discontinuo' | 'incierto'; pendiente: boolean }`. Los arcos se discretizan con su centro y sentido reales (error de cuerda ≤ 0,01 mm). `PALETA_HERRAMIENTAS`: 8 colores distinguibles también con daltonismo, legibles en claro y en modo proyector, asignados por número de herramienta (`numero % 8`). `dibujarEscena(ctx, escena, cam, opciones: { resaltados: ReadonlySet<number>; hastaPaso: number | null; tema: 'claro' | 'proyector' })`.
- Dibujo: eje de giro (línea de trazo y punto), bruto como rectángulo en media sección (X de 0 a diámetro/2, de `zCara` a `zCara − longitud`) con relleno suave, zona de amarre rayada desde `zAmarre`, rápidos discontinuos, avances continuos, tramos inciertos con trazo de puntos y gris, tramos pendientes con una marca, flecha de sentido en los arcos y en los avances largos, leyenda (rápido, avance, incierto, pendiente, colores de herramienta) y la nota «Trayectoria programada, sin compensación de radio». Escala gráfica en mm. Coordenadas bajo el puntero como las programó el alumno.
- [ ] **Paso 1:** tests de `construirEscena`: G01 de (X40,Z0) a (X40,Z-20) en diámetro → puntos h 0→−20, v 20; G02 y G03 en ZX con el sentido confirmado de la pág. 294 (el punto medio del arco cae al lado correcto); un arco de 90° de R5 tiene todos sus puntos a 5 ± 0,01 del centro; un tramo con `posicionIncierta` → trazo 'incierto'; con `idsDuda` → pendiente; traza vacía → `aviso` y caja finita; traza incompleta → `aviso` con la línea; dos herramientas → dos colores distintos de la paleta; la caja incluye el bruto.
- [ ] **Paso 2:** implementar `escena.ts` y `paleta.ts` → verde.
- [ ] **Paso 3:** `dibujar.ts` y `visor.ts` con la skill `frontend-design` (misma línea visual que la F1: hoja de plano tranquila, nada que recuerde a la pantalla de un control). Zoom con rueda y con pellizco, arrastre con ratón y un dedo, botón «Encajar», objetivos táctiles de 44 px.
- [ ] **Paso 4:** medir: 20 000 tramos se redibujan en menos de 50 ms (anotarlo en el informe); el redibujado se agrupa con `requestAnimationFrame`.
- [ ] **Paso 5:** `npm test`, `npx tsc --noEmit`, `npm run build`; capturas en escritorio, tablet y proyector con los 4 ejemplos; commit `F2: perfil XZ del torno en media sección`.

### Task 2.3 (tarea): resaltado cruzado

**Ficheros:** crear `src/ui/visor2d/seleccion.ts` (pura); modificar `visor.ts`, `app.ts`, `src/ui/editor/editor.ts`, `src/ui/estado-app.ts`; tests en `tests/ui/visor2d/seleccion.test.ts`.

**Interfaces:**
- Produce: `tramoMasCercano(escena: Escena, cam: Camara, anchoPx, altoPx, xPx, yPx, toleranciaPx = 12): TramoEscena | null` y `bloquesResaltados(seleccion: { diagnostico?: Diagnostico; lineaCursor?: number }, programa: Programa): Set<number>` (índices de bloque). `EstadoApp` gana `bloqueSeleccionado: number | null` (no se persiste).
- Comportamiento: clic en un diagnóstico o cursor del editor en una línea → se resaltan los tramos de ese bloque (en un ciclo, todos los tramos que genera) y, si están fuera de la vista, la cámara los encaja con una transición corta (sin transición con `prefers-reduced-motion`). Clic o toque en un tramo → el editor salta a su línea y la selecciona; si el bloque tiene diagnósticos, se marca el primero en la lista. Teclado: con el visor enfocado, las flechas recorren los tramos.
- [ ] **Paso 1:** tests: el tramo más cercano a un punto a 5 px de un segmento es ese segmento; a 20 px → null; en un arco se mide la distancia al arco, no a la cuerda; un diagnóstico de un bloque sin tramos → conjunto con su bloque y el visor no falla.
- [ ] **Paso 2:** implementar → verde; probar en el navegador; commit `F2: resaltado cruzado entre editor, diagnósticos y trayectoria`.

### Task 2.4 (tarea): ejecución bloque a bloque

**Ficheros:** crear `src/ui/ejecucion/cursor.ts` (puro), `src/ui/ejecucion/panel-estado.ts`, `src/ui/ejecucion/barra.ts`; modificar `app.ts`, `visor.ts`, `estilos.css`; tests en `tests/ui/ejecucion/cursor.test.ts` y `tests/ui/ejecucion/panel-estado.test.ts`.

**Interfaces:**
- Produce: `interface CursorEjecucion { paso: number | null }` (null = programa completo, sin ejecución) con `mover(c, accion: 'inicio' | 'atras' | 'adelante' | 'fin' | { ir: number }, total: number): CursorEjecucion` y `ajustar(c, total)`; `cambiosDeEstado(antes: EstadoModal, despues: EstadoModal): CampoEstado[]` con `CampoEstado { clave: string; etiqueta: string; antes: string; despues: string; cambia: boolean }` en español («Movimiento: G00 → G01», «Avance: 0,2 mm/vuelta», «Cabezal: horario a 180 m/min (máx. 2500 rpm)»…); `posicionComoProgramada(p: Posicion, e: EstadoModal): { etiqueta: string; valor: string }[]` (X en diámetro si `cotaX` es diámetro; los ejes inciertos se muestran como «desconocida»).
- Comportamiento: barra con inicio, atrás, adelante, fin, deslizador y «paso N de M · línea L»; teclas `←`/`→`/`Inicio`/`Fin` cuando la barra tiene el foco. Con un paso elegido, el visor dibuja en firme lo ejecutado, atenúa lo que falta, marca la punta de la herramienta en la posición `despues` y el editor resalta la línea; el panel muestra el estado antes y después con los cambios marcados (no solo con color) y las incidencias del paso. Los pasos de una subrutina o un RPT aparecen en su orden de ejecución.
- [ ] **Paso 1:** tests: `mover` en los extremos no se sale; `ajustar` con un total menor recoloca el cursor; `cambiosDeEstado` de G00→G01 y de un cambio de herramienta; `posicionComoProgramada` con X radio 20 en diámetro → «X 40»; eje incierto → «desconocida»; números con coma (`numeroEs`).
- [ ] **Paso 2:** implementar → verde; probar en el navegador con el ejemplo de subrutina y con un ciclo; commit `F2: ejecución bloque a bloque con estado modal`.

### Task 2.5 (tarea): vista 3D de revolución

**Ficheros:** añadir `three` (MIT) a `dependencies`; crear `src/ui/visor3d/escena3d.ts` (pura: geometría a partir de `Escena`), `src/ui/visor3d/visor3d.ts` (se importa con `import()` al abrir la vista); modificar `app.ts` (selector «2D | 3D» en la zona de trayectoria); tests en `tests/ui/visor3d/escena3d.test.ts`.

**Interfaces:**
- Consume: `Escena` (2.2), `CursorEjecucion` (2.4).
- Produce: `geometria3d(escena: Escena): { bruto?: { radio: number; zCara: number; longitud: number }; lineas: { puntos: [number, number, number][]; color: string; trazo: TramoEscena['trazo'] }[] }`, con el torno en coordenadas de three.js (Z de la máquina a lo largo del eje de giro, X hacia arriba).
- Comportamiento: bruto como cilindro translúcido, zona de amarre como cilindro oscuro, eje de giro, trayectoria en el plano XZ con los mismos colores y trazos que la 2D, plano XZ girable 0–360° con un deslizador, control orbital (OrbitControls de `three/examples`, MIT), botón «Encajar». Respeta el paso del cursor y el resaltado. Si WebGL no está disponible, mensaje claro y se queda la 2D.
- [ ] **Paso 1:** tests de `geometria3d`: el cilindro coincide con el bruto (radio = diámetro/2); una línea a X radio 20 queda a 20 del eje; los trazos se conservan.
- [ ] **Paso 2:** implementar; comprobar con `npm run build` que three.js va en un trozo aparte que solo se carga al abrir la 3D (anotar tamaños); `npm run licencias` en verde; commit `F2: vista 3D de revolución bajo demanda`.

### Task 2.6 (tarea): cierre de la fase 2

- [ ] **Paso 1:** comprobarlo en el navegador con los 4 ejemplos y 3 programas de `tests/programas/`, en escritorio, tablet (768×1024, pestañas) y proyector; con teclado solo; con `prefers-reduced-motion`. Corregir lo que se vea mal.
- [ ] **Paso 2:** `npm test`, `npx tsc --noEmit`, `npm run build`, `npm run licencias` en verde; commit `F2: cierre de la fase 2`.
- [ ] **Paso 3:** resumen al profesor (qué funciona, qué no, qué queda pendiente de validar). Esperar su visto bueno.

## FASE 3: Fagor 8055M y fresado

Al empezar: proponer al profesor la lista de ciclos que se simulan a fondo (taladrado, roscado con macho, cajeras…).

**Lo que la F1 y la F2 dejan supuesto para el torno** (revisiones finales; generalizarlo al principio de la F3):
- `nucleo`: `REF_RPT` y el texto de D-028 en `interprete.ts`; `REGLAS_GRUPO`, `CANCELACIONES`, `CANCELAN_CICLO` y `DESTINO_S` en `estado-modal.ts` → datos del dialecto.
- Reglas limitadas a `fagor-8055t`/torno (E112 incluida: en la fresa un `pendienteValidar` no llegaría al alumno); `cabecera-seguridad.ts` por dialecto.
- `validador/recorrido.ts` (`EjeZX`) y `figuras/comun.ts` (`PuntoZX`).
- Visor: `escena.ts` supone el plano ZX (h = Z, v = X en radio), `cotaX`, el bruto cilíndrico y la zona de amarre; `app.ts` toma `cotaX ?? 'diametro'` y la punta como `{h: z, v: x}`; la vista 3D es de revolución. La escena necesita un campo `plano` y un reparto H/V genérico; en la fresa, vistas XY y XZ.

**Ciclos acordados con el profesor (2026-12-14):** se simulan a fondo los de taladrado y macho: G81, G82, G83, G69, G84, G85, G86 y G89, con G79 (modificar parámetros), G80 (anular) y G98/G99 (plano de retroceso). Las cajeras G87/G88, los mecanizados múltiples G60–G65, el fresado helicoidal G210–G212 y la cajera con islas G66–G68 se reconocen (`simulado: false`, E110) pero no se dibujan.

**Metodología (aprobada por el profesor):** implementadores en sonnet; como mucho 4 capturas por tarea, a escala reducida y una sola vuelta de mirar y corregir; los arreglos pequeños los hace el controlador; revisor solo en las tareas de lógica de riesgo (3.0, 3.2, 3.3); revisión final de la rama en opus.

### Puntos de atención de la F3

1. **Ciclo modal en bloques siguientes:** cada bloque con movimiento dentro de la zona de influencia repite el mecanizado; un bloque sin movimiento no; `N` repite y `N0` solo mueve (pág. 145). → tests en la Tarea 3.2.
2. **El torno no cambia:** la generalización de la 3.0 deja idénticos los diagnósticos de `tests/programas/fagor-8055t/` y de los ejemplos del torno. → `programas.test.ts` en verde en todas las tareas.
3. **Programa de torno con la fresa elegida (y al revés):** E001 claros, ninguna excepción, el visor no se rompe. → tests en las Tareas 3.4 y 3.6.
4. **Plano distinto de G17:** un taladrado en G18/G19 usa el eje perpendicular de ese plano, o se avisa como no simulado si el manual no lo permite. → test en la Tarea 3.3.
5. **Lo que el manual no fija** (p. ej. el comportamiento de G83 con valores límite): `pendiente` con su D-NNN, como en el torno.

### Task 3.0 (tarea): generalizar lo que el torno dejó supuesto

**Ficheros:** `src/nucleo/estado-modal.ts`, `src/nucleo/interprete.ts`, `src/dialectos/esquema.ts` (+ `fagor-8055t/*.json` si hacen falta datos nuevos), `src/validador/recorrido.ts`, `src/validador/reglas/*` (aplicabilidad), `src/validador/cabecera-seguridad.ts`, `tests/comun/capas.test.ts`.

- [ ] **Paso 1:** `REGLAS_GRUPO`, `CANCELACIONES`, `CANCELAN_CICLO` y `DESTINO_S` pasan a datos del dialecto (campos nuevos en el esquema, con `referencia`); `REF_RPT` y el texto de D-028 también. El 8055T obtiene exactamente el comportamiento actual.
- [ ] **Paso 2:** cada regla declara a qué tipos de máquina y controles se aplica según el manual (no «solo 8055T» por defecto); E112 se aplica a todo dialecto. `cabecera-seguridad.ts` lee la cabecera del dialecto.
- [ ] **Paso 3:** `recorrido.ts` y los ejes de los tramos trabajan con los ejes del plano activo, no con X/Z fijos.
- [ ] **Paso 4:** `capas.test.ts` también comprueba que `validador` no importa de `ui` y que los módulos puros de `ui` (`camara`, `escena`, `seleccion`, `cursor`, `escena3d`, `vista`) no importan `three` ni usan el DOM.
- [ ] **Paso 5:** `npm test` (los programas del torno idénticos), `npx tsc --noEmit`; commit `F3: lo supuesto para el torno pasa a datos del dialecto`.

### Task 3.1 (tarea): tablas del Fagor 8055M

Como la Tarea 1.6, con `docs/manuales/md/8055M/`: `src/dialectos/fagor-8055m/{sintaxis,codigos,ciclos,configuracion}.json`, registro en `registro.ts`, DUDAS nuevas y `tests/dialectos/fagor-8055m.test.ts`. Todas las G y M del manual; `simulado: false` para los ciclos no acordados, el palpador y lo que exceda el alcance. `ciclos.json` solo con los ciclos acordados (parámetros, obligatoriedad y reglas de coherencia tal como las enuncia el manual, con página). Tests de muestreo leyendo la página: `G81` y sus obligatorios, `G98`/`G99`, `G43`, `G17`, `M30`, y que `G96` no exista si el manual de fresa no lo tiene. Commit `F3: tablas del Fagor 8055M con referencias al manual`.

### Task 3.2 (tarea): estado modal e intérprete de fresa

- [ ] Ciclo fijo modal: definición, zona de influencia (cada bloque con movimiento repite el mecanizado en el punto alcanzado), `N` repeticiones y `N0`, anulación (G80 y lo que el manual diga que anula), G79 modifica parámetros. `EstadoModal.ciclo` ya existe.
- [ ] G98/G99 (plano de retroceso), G43/G44 (compensación de longitud) y G17/G18/G19 con su eje perpendicular.
- [ ] Tests con los ejemplos numéricos del propio capítulo 9 del manual; los programas del torno siguen idénticos. Commit `F3: ciclos modales, plano de retroceso y compensación de longitud`.

### Task 3.3 (tarea): expansión de los ciclos de taladrado y macho

Expansores de G81, G82, G83, G69, G84, G85, G86 y G89 en `src/dialectos/fagor-8055m/ciclos.ts`, con el plano de referencia, la profundidad (absoluta o incremental), el plano de retroceso G98/G99, temporizaciones y pasos de G83/G69 tal como los dibuja el manual. Lo que el manual no resuelve: `pendienteValidar` con D-NNN. Tests con los ejemplos del manual (valores calculados a mano, citando página). Commit `F3: ciclos de taladrado y macho del 8055M`.

### Task 3.4 (tarea): reglas de fresa

Reglas nuevas (siguiente número libre en `docs/REGLAS.md`): compensación de longitud ausente o desactivada al mecanizar; plano de referencia por debajo de la profundidad o retroceso por debajo del plano de referencia (lo que el manual da como error, error; lo demás, aviso); ciclo definido con G02/G03 activas (pág. 144, error del CNC). Reglas comunes activadas para el 8055M donde el manual las respalde. Programa de torno con la fresa elegida → E001 sin excepciones. Commit `F3: reglas de fresa`.

### Task 3.5 (tarea): bruto prisma

`Bruto` `{ tipo: 'prisma'; min; max }` ya existe: formulario en `src/ui/configuracion/bruto.ts` (dimensiones y posición del origen de pieza respecto al bruto), material restante para la fresa en vista XY/Z (equivalente a `material-torno.ts`), y E060 (rápido en el bruto) para la fresa. Commit `F3: bruto prisma y rápidos en el material en fresa`.

### Task 3.6 (tarea): vistas de fresa

`Escena` con `plano`: vista XY (planta) y XZ (alzado) en 2D con un selector, coordenadas y etiquetas por eje del plano, bruto como rectángulo en cada vista, ciclos dibujados con su punto, la bajada y la subida; 3D con el bruto como prisma translúcido y la trayectoria en 3D real (no de revolución). Resaltado, paso a paso y modo proyector como en el torno. Hasta 4 capturas. Commit `F3: vistas XY, XZ y 3D de fresa`.

### Task 3.7 (tarea): ejemplos, programas de prueba y cierre

3–4 ejemplos de clase del 8055M (sin errores) y uno con fallos; al menos 10 programas sintéticos en `tests/programas/fagor-8055m/` con su esperado escrito antes de ejecutar; `npm test`, `tsc`, `build`, `licencias`; selector de máquina con el 8055M habilitado; resumen al profesor.

## FASE 4: Haas torno (TL-1) y Haas fresadora

- **Fuentes:** torno, `docs/manuales/md/HAAS-TORNO` (manual del operador, 2025); fresa, `docs/manuales/md/HAAS-FRESA` (2025). El de 2023 solo sirve para contrastar.

**Decisiones del profesor (2026-12-15):**
- Torno Haas: se simulan a fondo G71, G72 y G70. Se reconocen sin simular (`simulado: false`, E110) G73, G74, G75, G76, G90, G92, G94, el roscado rígido y las herramientas motorizadas.
- Fresa Haas: se simulan a fondo los de taladrado y macho (G81, G82, G83, G73, G84, G85, G86 y G89, con G98, G99 y G80). Se reconocen sin simular las cajeras, el fresado de caras y los patrones de taladros.
- Macros: alcance básico. Variables `#`, aritmética, IF/GOTO y WHILE se evalúan. Las variables de sistema y DPRNT se reconocen, y desde ahí la trayectoria queda incierta, con un aviso.

**Metodología:** la misma de la F3. Implementadores en sonnet. Revisor de lógica en 4.0, 4.3 y 4.4. Revisión final en opus. Los arreglos pequeños los hace el controlador.

### Puntos de atención de la F4

1. **Fagor sin cambios.** Los programas y ejemplos del 8055T y del 8055M dan los mismos diagnósticos en todas las tareas.
2. **Mismo código, distinto significado.** Hay códigos que significan otra cosa en Fagor y en Haas:
   - G71, G72 y G70: desbaste y acabado en Haas; en Fagor son otra cosa o no existen.
   - G98 y G99: avance en el torno Haas; plano de retroceso en las fresas.
   - G90 y G94: ciclos en el torno Haas; en Fagor, absoluto y avance por minuto.
   - G73: taladrado con rotura de viruta.

   Las tablas siguen al manual de cada control. E001 y los textos de contraste lo explican (4.5).
3. **Torno Haas en diámetro por defecto.** G171 y G172 cambian entre radio y diámetro, y el ajuste por defecto sale de su página.
4. **Sintaxis Haas:** `%`, `O`, comentarios entre paréntesis, `;` como fin de bloque cuando lo use el manual, y decimales obligatorios donde el manual lo diga.
5. **Lo que el manual no fija:** `pendiente` con su D-NNN, como hasta ahora.

### Task 4.0: sintaxis y macros Haas
El lexer, el parser y el evaluador admiten la sintaxis Haas según el dialecto: `%`, `O`, comentarios `( )`, variables `#n`, `#[expr]` y aritmética con las funciones del manual, IF […] GOTO, WHILE […] DO n / END n, y GOTO. Las variables de sistema y DPRNT se reconocen: lo que dependa de ellas queda con la posición incierta y un aviso. La sintaxis Fagor no cambia. Se prueba con TDD a partir de los ejemplos de macros del manual.

### Task 4.1: tablas del torno Haas
Como la Tarea 3.1. Se crea `src/dialectos/haas-torno/{sintaxis,codigos,ciclos,configuracion,estado-modal,interprete}` y su cabecera, con todas las G y M del manual y la página de cada una, el ajuste del modo diámetro y las DUDAS nuevas. Tests de muestreo.

### Task 4.2: tablas de la fresa Haas
Lo mismo con `src/dialectos/haas-fresa/`.

### Task 4.3: G71, G72 y G70 del torno Haas
Expansión según el manual:
- G71 y G72 a partir del perfil P…Q, con D (profundidad de pasada), U/W (creces para el acabado), R y el tipo I o II.
- G70 recorre el perfil de acabado.

Se prueba con los ejemplos de los capítulos 5 y 10 del manual, con valores calculados a mano.

### Task 4.4: ciclos de taladrado y macho de la fresa Haas
Expansores con la misma estructura que los del 8055M, pero con la semántica que da el manual Haas: R, Z, Q, P, G98/G99 y el ajuste 52 para G83. Se prueba con los ejemplos del manual.

### Task 4.5: reglas y diagnósticos de contraste
- Se activan para Haas las reglas que respalda su manual, con las páginas en `paginas.ts`. La cabecera de seguridad sale del manual Haas.
- Un código Fagor en un programa Haas, o al revés, da un texto que explica qué significa en cada control.

### Task 4.6: ejemplos, programas de prueba y cierre
- 3 o 4 ejemplos de clase por máquina Haas, más uno con fallos.
- Al menos 10 programas sintéticos por máquina, con el resultado esperado escrito antes de ejecutarlos.
- Los selectores habilitados.
- `npm test`, `tsc`, `build` y `licencias`.

## FASE 5: PWA, modo sin conexión, despliegue y README

- **5.1 PWA** (cambio al ejecutarla: sin `vite-plugin-pwa`, que arrastra unas 6000 líneas de dependencias y avisos de seguridad; la caché la genera `herramientas/plugin-sin-conexion.ts`): manifiesto en español, icono propio, `base: './'` y caché de todos los recursos. Test manual: primera visita, desconexión y recarga.
- **5.2 Compilación USB** con `vite-plugin-singlefile` (MIT): `npm run build:usb` → `dist-usb/index.html`, con three.js incluido. Test manual en Chrome y en Edge con `file://`, sin red.
- **5.3 GitHub Actions** para publicar en Pages al hacer push a `main`. Antes del primer push hay que sacar del repositorio y de su historial los manuales y `tests/programas/manuales-haas` (derechos de autor).
- **5.4 README** en español con instrucciones paso a paso para Windows 11 y PowerShell: instalar Node, `npm install`, `npm run dev`, `npm test`, crear el repositorio en GitHub, activar Pages, preparar el USB, añadir un código a una tabla y resolver una duda de DUDAS.md. Incluye la lista de licencias de las dependencias.
- **5.5 Cierre.**

## FASE 6: arranque de material y más ciclos

Rama `fase-6` desde `main` (5a2da72). Alcance elegido por el profesor: arranque de material en 2D y 3D, ciclos del torno Haas (G74, G75, G76, G81, G82, G83, G90, G92, G94) y cajeras (8055M G87 y G88; fresa Haas G12 y G13). Quedan fuera los patrones de agujeros, M97/M98/M99 y los redondeos y chaflanes automáticos.

### Decisiones de la F6

1. **El material se calcula a partir de la traza**, en `src/material/` (puro, sin DOM). No cambia los diagnósticos: E060 sigue con su modelo prudente, que da por quitado más material del real; este tiene que enseñar la pieza tal como queda.
2. **Torno:** rodajas en Z, cada una con los intervalos de radio que tienen material (admite ranuras frontales, taladros y mandrinados). **Fresa:** mapa de alturas XY con el radio real de la herramienta. Solo quitan material los tramos de trabajo, nunca los rápidos.
3. **No se supone lo que falta.** Sin diámetro de fresa o de broca, o sin anchura de la plaquita de ranurar, ese corte no quita material y la interfaz dice qué dato falta. Un corte con posición desconocida detiene la simulación y también se dice.
4. **Punta del torno teórica** (sin radio): la pieza dibujada es la programada, no la que deja el radio de la plaquita.
5. **Ciclos:** texto y figuras del manual. Lo que no digan va a DUDAS y se dibuja como pendiente.

### Tareas

- **6.1** Modelos de material de torno y fresa, y pieza en el paso N con instantáneas para poder retroceder.
- **6.2** Pieza mecanizada en 2D y 3D, bloque a bloque, y columnas nuevas en la tabla de herramientas.
- **6.3** Ciclos del torno Haas.
- **6.4** Cajeras del 8055M y de la fresa Haas.
- **6.5** Ejemplos, DUDAS, REGLAS, hoja de pruebas y README.
- **6.6** Revisión final, correcciones, tests y compilaciones.

## FASE 7 (futuro, no ahora)

Adaptación de un programa ya depurado según la teoría a una máquina concreta del centro: perfiles de máquina (versión de software, parámetros como la cota X, particularidades), a partir de los programas reales y de los datos de las máquinas. La depuración teórica no cambia.
