import type { ElementoCabecera } from '../esquema';

/**
 * Cabecera de seguridad mínima del torno Haas, deducida del manual (HAAS-TORNO): la «línea de arranque
 * seguro» de la pág. 217 (`G00 G18 G20 G40 G80 G99`) más el límite de rpm con G50 de la pág. 383.
 * El manual no da la lista de códigos predeterminados de cada grupo (pág. 462, D-048), así que ningún
 * elemento se marca como valor fijo al encender. Se documentará en docs/REGLAS.md cuando se active E100 (4.5).
 */
export const CABECERA_HAAS_TORNO: ElementoCabecera[] = [
  {
    id: 'plano',
    nombre: 'Plano de trabajo XZ (G18)',
    codigos: ['G18', 'G17', 'G19'],
    propuesto: 'G18',
    cuando: 'siempre',
    siFalta: 'el manual no dice qué plano está activo al encender (D-048); G71, G72 y G70 exigen G18 (págs. 389, 391 y 393)',
    porDefectoFijo: false,
    ejemplosDelManual: 'Todos los ejemplos del torno empiezan con la línea de arranque seguro G00 G18 G20 G40 G80 G99 (pág. 217).',
    referencia: { manual: 'HAAS-TORNO', pagina: 217, seccion: '5.23 Preparación: línea de arranque seguro' },
  },
  {
    id: 'unidades',
    nombre: 'Unidades en pulgadas o milímetros (G20 o G21)',
    codigos: ['G20', 'G21'],
    propuesto: 'G21',
    cuando: 'siempre',
    siFalta: 'el control usa las unidades del ajuste 9: pulgadas con G20 y milímetros con G21 como código predeterminado (pág. 505)',
    porDefectoFijo: false,
    ejemplosDelManual: 'Los ejemplos programan G20 en la línea de arranque seguro (pág. 217); G20 da alarma si el ajuste 9 no está en pulgadas (pág. 371).',
    referencia: { manual: 'HAAS-TORNO', pagina: 371, seccion: '7.1.10 G20 Seleccionar pulgadas / G21 Seleccionar sistema métrico (Grupo 06)' },
  },
  {
    id: 'tipoAvance',
    nombre: 'Avance por minuto o por vuelta (G98 o G99)',
    codigos: ['G98', 'G99'],
    propuesto: 'G99',
    cuando: 'siempre',
    siFalta: 'el manual no dice cuál está activo al encender (D-048); G98 y G99 cambian lo que significa F (pág. 424)',
    porDefectoFijo: false,
    ejemplosDelManual: 'Los ejemplos programan G99 en la línea de arranque seguro (pág. 217).',
    referencia: { manual: 'HAAS-TORNO', pagina: 424, seccion: '7.1.51 G98 Alimentación por minuto / 7.1.52 G99 Avance por revolución (Grupo 10)' },
  },
  {
    id: 'compensacion',
    nombre: 'Compensación de la punta anulada (G40)',
    codigos: ['G40'],
    propuesto: 'G40',
    cuando: 'siempre',
    siFalta: 'el manual no dice si la compensación está anulada al encender (D-048)',
    porDefectoFijo: false,
    ejemplosDelManual: 'La línea de arranque seguro lleva G40 después de cada cambio de herramienta (pág. 217).',
    referencia: { manual: 'HAAS-TORNO', pagina: 375, seccion: 'Compensación de la punta de la herramienta: G40 Cancelación (Grupo 07)' },
  },
  {
    id: 'ciclo',
    nombre: 'Ciclos fijos cancelados (G80)',
    codigos: ['G80'],
    propuesto: 'G80',
    cuando: 'siempre',
    siFalta: 'un ciclo fijo de taladrado o roscado con macho sigue activo hasta G80, G00 o G01 (pág. 463)',
    porDefectoFijo: false,
    ejemplosDelManual: 'La línea de arranque seguro lleva G80 (pág. 217).',
    referencia: { manual: 'HAAS-TORNO', pagina: 408, seccion: '7.1.37 G80 Cancelación de ciclo programado (Grupo 09)' },
  },
  {
    id: 'origen',
    nombre: 'Sistema de coordenadas de trabajo (G54 a G59)',
    codigos: ['G54', 'G55', 'G56', 'G57', 'G58', 'G59'],
    propuesto: 'G54',
    cuando: 'siempre',
    siFalta: 'el manual no dice cuál está activo al encender (D-048)',
    porDefectoFijo: false,
    ejemplosDelManual: 'Los ejemplos programan G54 en el primer movimiento (pág. 217).',
    avisaOtraRegla: 'E080',
    referencia: { manual: 'HAAS-TORNO', pagina: 384, seccion: 'G54 a G59 Sistemas de coordenadas de trabajo (Grupo 12)' },
  },
  {
    id: 'limiteRpm',
    nombre: 'Límite de rpm (G50 S) antes de usar velocidad de corte constante (G96)',
    codigos: ['G50'],
    propuesto: 'G50 S2000',
    cuando: 'velocidadConstante',
    siFalta: 'la velocidad del husillo aumenta al acercarse al centro de la pieza; el manual advierte de que una velocidad excesiva puede soltar la pieza (pág. 423)',
    porDefectoFijo: false,
    ejemplosDelManual: 'Los ejemplos programan G50 S1000 antes de G96 (pág. 217).',
    avisaOtraRegla: 'E022',
    referencia: { manual: 'HAAS-TORNO', pagina: 423, seccion: '7.1.49 G96 Velocidad de superficie constante activada (Grupo 13)' },
  },
];
