import type { ElementoCabecera } from '../esquema';

/**
 * Cabecera de seguridad mínima del 8055M. En clase no se usa una cabecera concreta (decisión del
 * profesor, 2026-12-10): esta lista se deduce del manual, elemento a elemento, con su página, igual
 * que la del 8055T. Se documenta en docs/REGLAS.md (lo genera `npm run reglas`) para que el profesor
 * la revise; si en el futuro fija una cabecera, se sustituye esta constante.
 */
export const CABECERA_8055M: ElementoCabecera[] = [
  {
    id: 'plano',
    nombre: 'Plano de trabajo (G17, G18 o G19)',
    codigos: ['G17', 'G18', 'G19'],
    propuesto: 'G17',
    cuando: 'siempre',
    siFalta: 'al encender y tras M02, M30, emergencia o reset, el CNC asume el plano del parámetro máquina general IPLANE (pág. 41)',
    porDefectoFijo: false,
    ejemplosDelManual: 'Los ejemplos de la compensación de longitud y de los ciclos fijos programan G17 de forma explícita (pág. 140) y los de otros planos programan G18 o G19 (pág. 151).',
    referencia: { manual: '8055M', pagina: 41, seccion: '3.2 Selección de planos (G16, G17, G18, G19)' },
  },
  {
    id: 'cotas',
    nombre: 'Cotas absolutas o incrementales (G90 o G91)',
    codigos: ['G90', 'G91'],
    propuesto: 'G90',
    cuando: 'siempre',
    siFalta: 'al encender y tras M02, M30, emergencia o reset, el CNC asume G90 o G91 según el parámetro máquina general ISYSTEM (pág. 43)',
    porDefectoFijo: false,
    ejemplosDelManual: 'Los ejemplos empiezan en G90 y pasan a G91 de forma explícita (págs. 43, 146 y 159).',
    referencia: { manual: '8055M', pagina: 43, seccion: '3.4 Programación absoluta/incremental (G90, G91)' },
  },
  {
    id: 'unidades',
    nombre: 'Unidades en milímetros o pulgadas (G71 o G70)',
    codigos: ['G71', 'G70'],
    propuesto: 'G71',
    cuando: 'siempre',
    siFalta: 'al encender y tras M02, M30, emergencia o reset, el CNC asume las unidades del parámetro máquina general INCHES (pág. 42)',
    porDefectoFijo: false,
    ejemplosDelManual: 'Los ejemplos no programan G70 ni G71 (págs. 151 y 159).',
    referencia: { manual: '8055M', pagina: 42, seccion: '3.3 Milímetros (G71) o pulgadas (G70)' },
  },
  {
    id: 'tipoAvance',
    nombre: 'Avance en mm por minuto o en mm por vuelta (G94 o G95)',
    codigos: ['G94', 'G95'],
    propuesto: 'G94',
    cuando: 'siempre',
    siFalta: 'al encender y tras M02, M30, emergencia o reset, el CNC asume G94 o G95 según el parámetro máquina general IFEED (pág. 66)',
    porDefectoFijo: false,
    ejemplosDelManual: 'Los ejemplos programan F100 y F1000 sin G94 ni G95 (págs. 151 y 159).',
    referencia: { manual: '8055M', pagina: 66, seccion: '5.2.1 Avance en mm/min o pulgadas/minuto (G94)' },
  },
  {
    id: 'compensacion',
    nombre: 'Compensación de radio anulada (G40)',
    codigos: ['G40'],
    propuesto: 'G40',
    cuando: 'siempre',
    siFalta: 'la compensación de radio se anula al encender y tras M02, M30, emergencia o reset (pág. 128), y la tabla de funciones G marca G40 como función por defecto (apéndice A, pág. 437)',
    porDefectoFijo: true,
    ejemplosDelManual: 'La ejecución de un ciclo fijo equivale a G40 (pág. 149).',
    referencia: { manual: '8055M', pagina: 128, seccion: '8.1 Compensación de radio de herramienta (G40, G41, G42)' },
  },
  {
    id: 'origen',
    nombre: 'Origen de pieza (G54 a G57, o preselección G92 X Y Z)',
    codigos: ['G54', 'G55', 'G56', 'G57', 'G92'],
    propuesto: 'G54',
    cuando: 'siempre',
    siFalta: 'no hay origen por defecto: el traslado de origen seleccionado sigue activo hasta que se seleccione otro o se busque la referencia máquina (G74) en modo manual, incluso tras apagar y encender el CNC (pág. 58)',
    porDefectoFijo: false,
    ejemplosDelManual: 'Los ejemplos de traslados aplican G54 antes de mecanizar (pág. 58) y los de compensación de longitud preseleccionan el origen con G92 (págs. 140 y 141).',
    avisaOtraRegla: 'E080',
    referencia: { manual: '8055M', pagina: 58, seccion: '4.4.2 Traslados de origen (G54..G59 y G159)' },
  },
];
