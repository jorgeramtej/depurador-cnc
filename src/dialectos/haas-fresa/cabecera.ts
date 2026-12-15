import type { ElementoCabecera } from '../esquema';

/**
 * Cabecera de seguridad mínima de la fresa Haas, deducida del manual (HAAS-FRESA): la «línea de arranque
 * seguro» que usan los ejemplos (`G00 G90 G17 G40 G49 G54`, pág. 421; `G00 G90 G40 G49 G54`, pág. 410).
 * El manual no da la lista de códigos predeterminados de cada grupo (D-049), salvo G40 (pág. 249), así que
 * solo ese elemento se marca como valor fijo al encender. Se documentará en docs/REGLAS.md cuando se active
 * E100 (4.5).
 */
export const CABECERA_HAAS_FRESA: ElementoCabecera[] = [
  {
    id: 'plano',
    nombre: 'Plano de trabajo (G17, G18 o G19)',
    codigos: ['G17', 'G18', 'G19'],
    propuesto: 'G17',
    cuando: 'siempre',
    siFalta: 'el manual no dice qué plano está activo al encender (D-049); G12 y G13 usan G17 como plano predeterminado (pág. 368)',
    porDefectoFijo: false,
    ejemplosDelManual: 'Algunos ejemplos programan G17 en la línea de arranque seguro (pág. 421).',
    referencia: { manual: 'HAAS-FRESA', pagina: 371, seccion: '7.1.8 Selección de plano G17 XY / G18 XZ / G19 YZ (Grupo 02)' },
  },
  {
    id: 'unidades',
    nombre: 'Unidades en pulgadas o milímetros (G20 o G21)',
    codigos: ['G20', 'G21'],
    propuesto: 'G21',
    cuando: 'siempre',
    siFalta: 'el control usa las unidades del ajuste 9: pulgadas con G20 y milímetros con G21 como código predeterminado (pág. 508)',
    porDefectoFijo: false,
    ejemplosDelManual: 'Los ejemplos de la pág. 410 están en pulgadas y no programan G20 ni G21; G20 da alarma si el ajuste 9 no está en pulgadas (pág. 371).',
    referencia: { manual: 'HAAS-FRESA', pagina: 371, seccion: '7.1.9 G20 Seleccionar pulgadas / G21 Seleccionar sistema métrico (Grupo 06)' },
  },
  {
    id: 'cotas',
    nombre: 'Cotas absolutas o incrementales (G90 o G91)',
    codigos: ['G90', 'G91'],
    propuesto: 'G90',
    cuando: 'siempre',
    siFalta: 'el manual no dice cuál está activo al encender (D-049)',
    porDefectoFijo: false,
    ejemplosDelManual: 'La línea de arranque seguro de los ejemplos lleva G90 (págs. 410 y 421).',
    referencia: { manual: 'HAAS-FRESA', pagina: 419, seccion: '7.1.48 Comandos de posición absoluta G90 / incremental G91 (Grupo 03)' },
  },
  {
    id: 'compensacion',
    nombre: 'Compensación de radio anulada (G40)',
    codigos: ['G40'],
    propuesto: 'G40',
    cuando: 'siempre',
    siFalta: 'G40 es la configuración al encender la máquina (pág. 249); no hace falta si ningún programa anterior dejó G41 o G42 activo',
    porDefectoFijo: true,
    ejemplosDelManual: 'La línea de arranque seguro lleva G40 (págs. 410 y 421).',
    referencia: { manual: 'HAAS-FRESA', pagina: 379, seccion: '7.1.16 Cancelación de la compensación de corte G40 (Grupo 07)' },
  },
  {
    id: 'compLongitud',
    nombre: 'Compensación de longitud anulada (G49)',
    codigos: ['G49'],
    propuesto: 'G49',
    cuando: 'siempre',
    siFalta: 'la compensación de longitud de una herramienta anterior puede seguir activa (pág. 380 y D-050)',
    porDefectoFijo: false,
    ejemplosDelManual: 'La línea de arranque seguro lleva G49 (págs. 410 y 421).',
    referencia: { manual: 'HAAS-FRESA', pagina: 387, seccion: '7.1.20 G49 Cancelación de compensación de longitud de herramienta (Grupo 08)' },
  },
  {
    id: 'origen',
    nombre: 'Sistema de coordenadas de trabajo (G54 a G59)',
    codigos: ['G54', 'G55', 'G56', 'G57', 'G58', 'G59'],
    propuesto: 'G54',
    cuando: 'siempre',
    siFalta: 'el manual no dice cuál está activo al encender (D-049)',
    porDefectoFijo: false,
    ejemplosDelManual: 'La línea de arranque seguro lleva G54 (págs. 410 y 421).',
    avisaOtraRegla: 'E080',
    referencia: { manual: 'HAAS-FRESA', pagina: 393, seccion: '7.1.25 G54-G59 Seleccionar sistema de coordenadas de trabajo n.° 1 - n.° 6 (Grupo 12)' },
  },
  {
    id: 'ciclo',
    nombre: 'Ciclos fijos cancelados (G80)',
    codigos: ['G80'],
    propuesto: 'G80',
    cuando: 'siempre',
    siFalta: 'un ciclo fijo sigue activo hasta G80, G00 o G01 (pág. 463)',
    porDefectoFijo: false,
    ejemplosDelManual: 'Los ejemplos de G70 y de ciclos en bucle cierran con G80 (págs. 402 y 464).',
    referencia: { manual: 'HAAS-FRESA', pagina: 409, seccion: '7.1.40 G80 Cancelación de ciclo enlatado (Grupo 09)' },
  },
];
