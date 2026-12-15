import type { ElementoCabecera } from '../esquema';

/**
 * Cabecera de seguridad mínima del 8055T. En clase no se usa una cabecera concreta (decisión del
 * profesor, 2026-12-10): esta lista se deduce del manual, elemento a elemento, con su página. Se
 * documenta en docs/REGLAS.md (lo genera `npm run reglas`) para que el profesor la revise; si en el
 * futuro fija una cabecera, se sustituye esta constante.
 */
export const CABECERA_8055T: ElementoCabecera[] = [
  {
    id: 'cotas',
    nombre: 'Cotas absolutas o incrementales (G90 o G91)',
    codigos: ['G90', 'G91'],
    propuesto: 'G90',
    cuando: 'siempre',
    siFalta: 'al encender y tras M02, M30, emergencia o reset, el CNC asume G90 o G91 según el parámetro máquina ISYSTEM (pág. 254)',
    porDefectoFijo: false,
    ejemplosDelManual: 'Los ejemplos empiezan en G90 y pasan a G91 de forma explícita (págs. 254, 268 y 349).',
    referencia: { manual: '8055T', pagina: 254, seccion: '3.4 Programación absoluta/incremental (G90, G91)' },
  },
  {
    id: 'unidades',
    nombre: 'Unidades en milímetros o pulgadas (G71 o G70)',
    codigos: ['G71', 'G70'],
    propuesto: 'G71',
    cuando: 'siempre',
    siFalta: 'al encender y tras M02, M30, emergencia o reset, el CNC asume las unidades del parámetro máquina INCHES (pág. 253)',
    porDefectoFijo: false,
    ejemplosDelManual: 'Los ejemplos trabajan en milímetros (págs. 293 y 311).',
    referencia: { manual: '8055T', pagina: 253, seccion: '3.3 Milímetros (G71) o pulgadas (G70)' },
  },
  {
    id: 'tipoAvance',
    nombre: 'Avance en mm por vuelta o en mm por minuto (G95 o G94)',
    codigos: ['G95', 'G94'],
    propuesto: 'G95',
    cuando: 'siempre',
    siFalta: 'al encender y tras M02, M30, emergencia o reset, el CNC asume G94 o G95 según el parámetro máquina IFEED (pág. 277)',
    porDefectoFijo: false,
    ejemplosDelManual: 'El ejemplo de G01 da el avance en mm/min (F150, pág. 293).',
    referencia: { manual: '8055T', pagina: 277, seccion: '5.2 Funciones de avance (G94, G95)' },
  },
  {
    id: 'compensacion',
    nombre: 'Compensación de radio anulada (G40)',
    codigos: ['G40'],
    propuesto: 'G40',
    cuando: 'siempre',
    siFalta: 'la compensación de radio se anula al encender y tras M02, M30, emergencia o reset (pág. 338), y la tabla de funciones G marca G40 como función por defecto (pág. 274)',
    porDefectoFijo: true,
    ejemplosDelManual: 'El ejemplo de compensación activa G42 en el contorno y la anula con G40 en la salida (pág. 349).',
    referencia: { manual: '8055T', pagina: 338, seccion: '8.1 Compensación de radio de herramienta (G40, G41, G42)' },
  },
  {
    id: 'origen',
    nombre: 'Origen de pieza (G54 a G57, o preselección G92 X Z)',
    codigos: ['G54', 'G55', 'G56', 'G57', 'G92'],
    propuesto: 'G54',
    cuando: 'siempre',
    siFalta: 'no hay origen por defecto: el traslado de origen seleccionado sigue activo hasta que se seleccione otro o se busque la referencia máquina en modo MANUAL, incluso tras apagar y encender el CNC (pág. 269)',
    porDefectoFijo: false,
    ejemplosDelManual: 'Los ejemplos de traslados aplican G54 antes de mecanizar (pág. 270) o preseleccionan el origen con G92 (pág. 268).',
    avisaOtraRegla: 'E080',
    referencia: { manual: '8055T', pagina: 269, seccion: '4.4.2 Traslados de origen (G54..G59)' },
  },
  {
    id: 'limiteRpm',
    nombre: 'Límite de rpm (G92 S) antes de usar velocidad de corte constante (G96)',
    codigos: ['G92'],
    propuesto: 'G92 S2000',
    cuando: 'velocidadConstante',
    siFalta: 'el único tope de las rpm es el de los parámetros máquina MAXGEAR de la gama (pág. 281); G92 S limita la velocidad por programa (pág. 268)',
    porDefectoFijo: false,
    ejemplosDelManual: 'G92 S se programa solo en su bloque (pág. 268).',
    avisaOtraRegla: 'E022',
    referencia: { manual: '8055T', pagina: 268, seccion: '4.4.1 Preselección de cotas y limitación del valor de S (G92)' },
  },
];
