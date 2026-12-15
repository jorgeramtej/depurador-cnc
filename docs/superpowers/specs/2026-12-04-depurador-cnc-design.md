# Diseño: depurador pedagógico de programas CNC

Fecha: 2026-12-04 · Estado: aprobado por el profesor (2026-12-04)

## 1. Intención

Herramienta web para las clases de FP de fabricación mecánica (torneado y fresado).
El alumno pega o carga un programa CNC y la herramienta:

- detecta fallos,
- explica en español de España qué ocurre, por qué es un problema y cómo se corrige
  (con un bloque corregido de ejemplo),
- lo apoya con imágenes (SVG generado) y con la trayectoria dibujada,
- permite ejecutar el programa bloque a bloque viendo el estado modal y la posición.

El objetivo pedagógico es que el alumno entienda el porqué de cada fallo y aprenda
a ir al manual. Por eso cada afirmación sobre el comportamiento de un control lleva
su referencia (manual y página).

**Principio rector: primero la teoría.** Los programas que se depuran son los que
escriben los alumnos, y se depuran según la teoría: lo que dicen los manuales que
estudian. La herramienta no depende de cómo esté configurada una máquina concreta del
centro. Donde el manual dice que algo depende de un parámetro máquina, la herramienta
usa lo que el manual presenta como estándar (o lo que usan sus ejemplos), lo deja
elegir en la configuración y lo explica.

Llevar un programa ya depurado a una máquina concreta del centro (versión de software,
parámetros, particularidades) es otra parte distinta: una mejora futura (F7) que se
apoyará en los programas reales y en los datos de los tornos y fresadoras del centro.

Controles: Fagor 8055T, Fagor 8055M, Haas torno (TL-1), Haas fresadora.
El orden del curso es Fagor primero y Haas después, y las fases siguen ese orden.

## 2. Objetivos, no objetivos y antiobjetivos

**Objetivos**
- Diagnóstico fiable, trazado al manual, con lenguaje para alumnos de FP.
- Torno y fresadora desde el primer día en el núcleo.
- Funciona sin conexión: PWA en GitHub Pages y carpeta compilada abierta desde un USB.
- Usable en proyector y en tablet.
- Mantenible por el profesor: casi todo el conocimiento de cada control está en tablas JSON.

**No objetivos**
- Replicar la interfaz de Fagor o de Haas (pantallas, softkeys, logotipos).
- Heidenhain.
- Servidor, cuentas, base de datos.
- Simulación de arranque de material (F6, futuro).
- Adaptación del programa a una máquina concreta del centro (F7, futuro).
- Fagor 8025/8030: su manual está en `docs/manuales/`, pero no es uno de los controles
  del centro. No se convierte ni se usa.

**Antiobjetivos (sería un fracaso aunque funcione)**
- Que la herramienta afirme algo falso sobre un control. Ante la duda: aviso prudente
  y entrada en `docs/DUDAS.md`.
- Que un programa correcto aparezca lleno de errores (falsos positivos). Un alumno que
  deja de fiarse de la herramienta deja de leerla.
- Explicaciones distintas para el mismo concepto según el control.
- Dependencias pesadas o con licencia no permisiva.

## 3. Restricciones

- TypeScript + Vite, aplicación estática. Todo se procesa en el navegador.
- CodeMirror 6 (editor), Canvas/SVG (2D), three.js (3D).
- Solo licencias MIT, BSD o Apache. No copiar código GPL (LinuxCNC, CAMotics…).
- Interfaz, mensajes, comentarios del código y documentación en español de España.
- Windows 11 + PowerShell + Git en el equipo del profesor.
- **No inventar comportamiento.** Fuente de verdad: los PDF de `docs/manuales/`.

## 4. Material de referencia y su estado

| Control | Fichero | Estado |
|---|---|---|
| Fagor 8055T | `Manual-Fagor-CNC-8055T-Torno.pdf` (Ref. 9806, soft v12, 521 págs.; programación desde la pág. 224) | Válido. Es una versión antigua: ver DUDAS |
| Fagor 8055M | `Fagor-CNC-8055-Programming-Manual-Spanish.pdf` (Ref. 1402, soft V01.6x, modelos M y EN) | Válido |
| Haas fresadora | `Manual-Operario-Fresadora-HAAS.pdf` (2025, 588 págs., sin índice de marcadores) | Fuente principal |
| Haas fresadora | `Manual-Operario-Fresadora-HAAS-2.pdf` (2023, 187 págs.) | Secundaria: solo para contrastar |
| Haas torno | `Manual-operacion-Torno-HAAS-TL-1.pdf` (Manual del operador del torno, 2025, 592 págs., sin índice de marcadores) | Válido |
| — | `docs/programas-reales/` | **Vacía.** Mientras tanto se usan programas sintéticos marcados como tales |

## 5. Enfoques considerados

- **A. Tablas que mandan (elegido).** Cada dialecto se describe en JSON (códigos, grupos
  modales, parámetros, referencia al manual, estado de verificación). Las reglas son
  genéricas en TypeScript y consultan las tablas. Solo se escribe código específico
  donde un control se comporta distinto (sintaxis de ciclos, expansión de ciclos).
  Elegido porque explica el mismo fallo igual en todos los controles (didáctico),
  traza cada dato a su página y permite corregir el comportamiento tocando JSON.
- **B. Un intérprete por control.** Descartado: duplica lógica y las explicaciones
  divergirían entre controles. Su única ventaja (código separado más legible) no
  afecta a los alumnos, que nunca ven el código.
- **C. Todo declarativo (reglas en JSON con mini-lenguaje).** Descartado: difícil de
  depurar y de mantener.

## 6. Arquitectura

Flujo: `texto → lexer → parser → intérprete (estado modal + trayectoria) → validador → UI`

```
src/
  nucleo/
    lexer.ts           tokens ISO genéricos, configurables por la sintaxis del dialecto
    parser.ts          Programa { bloques[], subrutinas, etiquetas }
    tipos.ts           TipoMaquina = 'torno' | 'fresa', Vector3, etc.
    estado-modal.ts    estado inmutable + transiciones por grupo modal
    interprete.ts      recorre bloques → Traza (una "foto" por bloque)
    trayectoria.ts     segmentos: rápido, lineal, arco; geometría de arcos
  dialectos/
    esquema.ts         tipos y validación de las tablas JSON
    fagor-8055t/  sintaxis.json  codigos.json  ciclos.json  ciclos.ts
    fagor-8055m/  …
    haas-torno/   …
    haas-fresa/   …
  validador/
    regla.ts           interfaz Regla
    reglas/E001-*.ts … una regla por fichero, con sus tests al lado
    textos/            textos de cada diagnóstico (qué/por qué/cómo) con huecos por dialecto
    figuras/           generadores SVG de las explicaciones
  ui/
    editor/ visor2d/ visor3d/ diagnosticos/ ejecucion/ configuracion/ ficheros/
  main.ts
tests/
  programas/<dialecto>/*.nc + *.esperado.json
```

### 6.1 Lexer y parser
- Genérico ISO: número de bloque N, palabras de dirección (letra + número o expresión),
  comentarios, etiquetas, llamadas a subrutina, parámetros y variables, borrado de bloque.
- Lo que cambia por control (carácter de comentario, formato de etiquetas y subrutinas,
  sintaxis de parámetros, lenguaje de alto nivel de Fagor) se declara en `sintaxis.json`
  con su referencia al manual.
- El parser nunca lanza excepciones ante un programa mal escrito: produce un nodo de
  error con su posición, que el validador convierte en diagnóstico.
- Cada token guarda línea y columnas, para marcarlo en el editor.

### 6.2 Tablas de dialecto (JSON)
Cada entrada de `codigos.json`:

```json
{
  "codigo": "G01",
  "descripcion": "Interpolación lineal",
  "grupoModal": "movimiento",
  "modal": true,
  "tipos": ["torno"],
  "parametros": { "obligatorios": [], "opcionales": ["X", "Z", "F"] },
  "referencia": { "manual": "8055T", "pagina": 287, "seccion": "6.2" },
  "estado": "verificado",
  "notas": ""
}
```

- `estado`: `"verificado"` (sacado del manual sin ambigüedad) o `"pendiente"` (dudoso,
  con su entrada en `docs/DUDAS.md`).
- Los ciclos (`ciclos.json`) declaran también sus parámetros con su significado, sus
  unidades, el rango si el manual lo da y qué combinaciones son incoherentes.
- La **expansión** de cada ciclo a trayectoria es código (`ciclos.ts`) porque es
  geometría, y lleva tests escritos a partir de las figuras del manual.
- Un test comprueba que todas las entradas tienen referencia y que todas las
  `pendiente` aparecen en `DUDAS.md`.

### 6.3 Estado modal
Estado inmutable que se copia en cada bloque: tipo de máquina, plano, G90/G91,
unidades, radio o diámetro (torno), compensación de radio y de longitud, origen de pieza
activo, herramienta y corrector, avance y su tipo (por minuto o por vuelta), velocidad
(rpm o constante, con su límite), sentido del cabezal, ciclo fijo activo y sus
parámetros, y posición actual.

- **Coordenadas internas:** siempre en mm y en coordenadas de pieza. En torno, X se
  guarda internamente como radio. Al mostrarla se expresa como la programó el alumno.
- El intérprete produce una **Traza**: por cada bloque, el estado de entrada, el de
  salida y los segmentos generados. Ir hacia atrás bloque a bloque es leer la foto
  anterior. No hay simulación incremental.
- Subrutinas y saltos: se ejecutan con un límite de iteraciones para no colgar el
  navegador ante bucles infinitos (diagnóstico si se supera).

### 6.4 Validador
```ts
interface Regla {
  codigo: string;            // 'E012'
  gravedad: 'error' | 'aviso' | 'consejo';
  controles: IdDialecto[];   // a qué controles se aplica
  tipos: TipoMaquina[];      // torno, fresa o ambos
  comprobar(ctx: ContextoValidacion): Diagnostico[];
}
```

- Las reglas son independientes y se pueden activar y desactivar. Cada una tiene sus tests.
- Códigos `E001`, `E002`… únicos. La gravedad es un campo aparte. Un catálogo
  (`docs/REGLAS.md`, generado desde el código) lista todas las reglas.
- **Si una regla depende de un dato `pendiente`**, su diagnóstico baja como mucho a
  `aviso` e incluye la frase «Comportamiento pendiente de validar en la máquina».

**Diagnóstico:**
```ts
interface Diagnostico {
  codigo: string; gravedad: Gravedad;
  linea: number; columnas?: [number, number]; indiceBloque: number;
  que: string;        // una frase
  porque: string;     // qué haría la máquina o qué riesgo hay
  como: string;       // cómo corregirlo
  ejemplo?: string;   // bloque corregido, con la sintaxis del control elegido
  figura?: () => SVGElement;
  referencia?: Referencia; // página del manual
}
```
Los textos de un mismo fallo son comunes a todos los controles. Solo cambian los huecos
(el código concreto y el ejemplo) que rellena cada dialecto.

### 6.5 Generador de trayectoria
- Segmentos: rápido, lineal, arco (con centro, sentido y plano), cada uno con su
  herramienta y su índice de bloque.
- Ciclos fijos expandidos a segmentos marcados con el bloque del ciclo.
- Tolerancia de arcos configurable en la interfaz (por defecto 0,01 mm). Es una
  tolerancia de la herramienta, no del control, y así se indica.
- Bruto: cilindro (diámetro, longitud, zona de amarre) en torno y prisma (dimensiones y
  posición del origen de pieza respecto al bruto) en fresa. Las reglas de colisión usan
  el bruto solo si está definido.

### 6.6 Visualización
- Torno: perfil XZ en media sección (Canvas 2D) y vista 3D de revolución (three.js).
- Fresa: vistas XY y XZ (Canvas 2D) y 3D (three.js).
- Rápidos discontinuos, avances continuos, un color por herramienta. Bloque actual y
  bloque del diagnóstico seleccionado resaltados.
- three.js se carga solo al abrir la vista 3D, para que el arranque sea ligero.

### 6.7 Interfaz
- Selector de máquina (4 controles). Cambiarlo revalida el programa.
- Formularios sencillos para el bruto y la tabla de herramientas (número, diámetro o
  radio de punta, longitud, orientación o factor de forma en torno).
- Editor a la izquierda, visualización a la derecha y diagnósticos debajo, agrupados por
  gravedad. En tablet en vertical se apila en pestañas.
- Clic en un diagnóstico: resalta la línea en el editor y el tramo en la trayectoria.
- Barra de ejecución bloque a bloque (inicio, atrás, adelante, fin) con un panel de
  estado modal y posición.
- Cargar y guardar `.nc`, `.txt` y `.pim`. Programas de ejemplo por máquina.
- Modo proyector: tipografía grande y alto contraste.
- Persistencia en `localStorage` del último programa, la máquina, el bruto, las
  herramientas y la tolerancia (no es base de datos y no sale del navegador).
- Diseño visual propio (skill frontend-design). Nada que recuerde a la pantalla de la máquina.

### 6.8 Compilación y despliegue
- **Web/PWA** (GitHub Pages): `vite-plugin-pwa`, base relativa y caché de todo tras la
  primera visita.
- **USB**: segunda compilación con `vite-plugin-singlefile` que genera un `index.html`
  autocontenido. Chrome no carga módulos JS externos ni service workers desde `file://`.
  Los ejemplos van incluidos en el código (nada de `fetch` a ficheros locales).
- Ambas salen del mismo código con dos comandos (`npm run build`, `npm run build:usb`).
- Las licencias de las dependencias se comprueban al instalarlas y se listan en el README.

## 7. Fase 0: manuales a Markdown

- Herramienta: `pymupdf4llm` (PyMuPDF ya está instalado). Los PDF tienen texto, así que
  no hace falta OCR (se comprueba página a página y, si alguna sale vacía, se anota).
- Un fichero por capítulo en `docs/manuales/md/<control>/NN-titulo.md`, con
  `<!-- pág. N -->` al principio de cada página del PDF.
- Capítulos: se toman de los marcadores del PDF cuando los hay (Fagor). El Haas de 2025
  no tiene marcadores, así que se cortará por los títulos de capítulo detectados en el texto.
- Se convierten los de 8055T, 8055M, Haas fresadora 2025 y 2023 y Haas torno 2025.
  El 8025 no se convierte.
- `docs/manuales/CALIDAD.md`: tablas y esquemas perdidos o dudosos, con su página.
- `docs/manuales/INDICE.md`: por control, código o ciclo → fichero y página.
- La carpeta `md/` va al repositorio. Es documentación de trabajo y nunca se sirve en la web.

## 8. Pruebas

- Vitest. TDD estricto en lexer, parser, estado modal, intérprete, trayectoria y reglas.
- Cada regla: un test que la dispara, un test con el programa corregido que no la
  dispara y un test de que no se aplica a controles o tipos de máquina ajenos.
- Programas de prueba en `tests/programas/<dialecto>/`, cada uno con un
  `.esperado.json` (lista de `{codigo, linea}` esperados). Son programas del estilo de
  los que escriben los alumnos y llevan en la cabecera el comentario «SINTÉTICO». Cuando
  lleguen los programas reales del centro, se añaden como casos de prueba extra (sus
  anotaciones pasan a `.esperado.json`) y sirven de base para la F7.
- Test de regresión: todos los programas de ejemplo incluidos en la app deben salir
  sin errores.

## 9. Fases

F0 manuales → F1 núcleo + 8055T + editor y diagnósticos → F2 visualización de torno y
bloque a bloque → F3 8055M y fresado → F4 Haas torno y fresa → F5 PWA, USB, Pages y
README → F6 y F7 (futuro). Al final de cada fase: todos los tests en verde, commit y resumen.
No se empieza la siguiente fase sin el visto bueno.

El repositorio Git se inicializa al empezar la F0 (ahora no lo es).

## 10. Pendiente del profesor

1. ~~Manual del operador del torno Haas~~ (añadido el 2026-12-04).
2. Programas reales en `docs/programas-reales/torno/` y `fresa/`, con sus anotaciones.
   No bloquean ninguna fase: amplían los tests y son la base de la F7.
3. Versión de software y parámetros de las máquinas del centro (fotos de las placas).
   Solo para la F7: la depuración sigue la teoría de los manuales.
4. Cabecera de seguridad que se enseña en clase (para el consejo E100).

## 10 bis. Alcance (decidido por el profesor)

- **Tablas:** todos los códigos G/M y ciclos del manual, con su referencia.
- **Simulación y validación a fondo en 8055T:** G66, G68, G69, G81, G82, G83, G84, G85,
  G86, G87, G88 y G89.
- **Solo en tabla, sin simulación en 8055T:** G60 a G63 (herramienta motorizada) y el
  palpador.
- **Programación paramétrica:** parámetros aritméticos (`P100=…`) y control de flujo
  básico (IF, GOTO, CALL/subrutinas, RPT). Lo que exceda esto se trata como «no simulado».
- Para 8055M y Haas se aplica el mismo criterio (los ciclos del curso típico a fondo y el
  resto en tabla). La lista concreta se propone al profesor al empezar su fase.

## 11. Decisiones tomadas por el constructor (revisables)

- El 8025 no se usa.
- Haas 2025 es la fuente principal y el de 2023 la secundaria.
- Interfaz en TypeScript sin framework.
- Códigos de regla `E###` únicos, con la gravedad como campo aparte.
- Tolerancia de arcos por defecto de 0,01 mm, configurable.
- X de torno interna en radio. Unidades internas en mm.
- Persistencia en `localStorage`.
- Dos compilaciones (PWA y USB de un solo fichero).
- three.js cargado bajo demanda.

- **Estado inicial de la máquina:** el que el manual da como estado por defecto al
  encender. Lo que el manual dice que depende de un parámetro máquina (p. ej. radio o
  diámetro, mm o pulgadas por defecto) se puede configurar en la interfaz, en una sección
  «Configuración de la máquina», y queda marcado como pendiente en DUDAS.
- **Códigos válidos que la herramienta no modela** (palpador, eje C, herramienta
  motorizada…): existen en la tabla con su referencia, nunca dan error por existir y
  generan un `consejo` «Este bloque no se simula» si afectan a la trayectoria.
- **Variables cuyo valor no se puede conocer** (variables del sistema o de máquina): aviso
  en ese bloque y la trayectoria se interrumpe ahí, sin suponer valores.
- **Cabeceras de fichero** (`%nombre,MX,` de Fagor, `%`/`O` de Haas): se tratan según
  `sintaxis.json`, sacadas del capítulo de construcción de programa de cada manual, y
  nunca se analizan como bloques.
- **Qué significa `verificado`:** la entrada se ha sacado de la página citada del PDF,
  leída por el constructor. El profesor revisa `DUDAS.md` y una muestra de reglas al
  cerrar cada fase. Ese visto bueno es la revisión.

## 12. Lo que queda al constructor

Nombres concretos de ficheros y tipos, lista inicial de reglas y su numeración, paleta y
tipografía, detalle del formato de `sintaxis.json`, orden de las tareas dentro de cada fase.
