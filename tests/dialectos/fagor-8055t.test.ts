import { describe, expect, it } from 'vitest';
import { cargarDialecto, dialectoDisponible } from '../../src/dialectos/cargar';
import { analizar } from '../../src/nucleo/parser';

/**
 * Tests de muestreo de las tablas del Fagor 8055T. Cada comprobación cita la
 * página del PDF (marca `<!-- pág. N -->` del Markdown) donde se ha leído el dato.
 */
const cargar = () => cargarDialecto('fagor-8055t');

describe('dialecto fagor-8055t: registro', () => {
  it('está registrado y es de torno', () => {
    expect(dialectoDisponible('fagor-8055t')).toBe(true);
    expect(cargar().tipo).toBe('torno');
  });

  it('tiene las 76 funciones G y las 14 funciones M de las listas del manual', () => {
    // Tabla de funciones G, págs. 274-275; funciones M, págs. 288-290 (docs/manuales/INDICE.md).
    const codigos = [...cargar().codigos.keys()];
    expect(codigos.filter((c) => c.startsWith('G'))).toHaveLength(76);
    expect(codigos.filter((c) => c.startsWith('M'))).toHaveLength(14);
  });
});

describe('dialecto fagor-8055t: muestreo de códigos', () => {
  it('G01 es modal y del grupo movimiento', () => {
    // Pág. 274: G01 con la marca M (modal). Pág. 293: «La función G01 es modal e
    // incompatible con G00, G02, G03 y G33».
    const g01 = cargar().codigos.get('G01');
    expect(g01?.modal).toBe(true);
    expect(g01?.grupoModal).toBe('movimiento');
  });

  it('G96 existe y es de torno', () => {
    // Pág. 279, apartado 5.4.1: velocidad de corte constante.
    const g96 = cargar().codigos.get('G96');
    expect(g96).toBeDefined();
    expect(g96?.tipos).toContain('torno');
    expect(g96?.grupoModal).toBe('velocidad');
  });

  it('M30 existe', () => {
    // Pág. 288, apartado 5.5.5.4: final de programa con vuelta al comienzo.
    expect(cargar().codigos.get('M30')).toBeDefined();
  });

  it('G17 existe en el 8055T (plano XY), modal y sin «por defecto» fijo', () => {
    // Pág. 274: G17 «Plano principal X-Y y longitudinal Z» con marcas M ? V; el «?»
    // significa que el por defecto depende de parámetros máquina (pág. 275).
    // Pág. 251-252: G16-G19 modales e incompatibles entre sí; al encender, plano según «IPLANE».
    const g17 = cargar().codigos.get('G17');
    expect(g17).toBeDefined();
    expect(g17?.modal).toBe(true);
    expect(g17?.grupoModal).toBe('plano');
    expect(g17?.porDefecto).not.toBe(true);
  });

  it('solo son «por defecto» las funciones con la marca D', () => {
    // Págs. 274-275: marca D (asterisco) en G10, G29, G40, G78 y G97.
    const porDefecto = [...cargar().codigos.values()].filter((c) => c.porDefecto === true).map((c) => c.codigo);
    expect(porDefecto.sort()).toEqual(['G10', 'G29', 'G40', 'G78', 'G97']);
  });

  it('G60-G63 (herramienta motorizada) y el palpador no se simulan', () => {
    // Págs. 407-417 (G60-G63) y 419 (G75, G76).
    const d = cargar();
    for (const c of ['G60', 'G61', 'G62', 'G63', 'G75', 'G76']) expect(d.codigos.get(c)?.simulado).toBe(false);
  });

  it('G40-G42 y los traslados G54-G59 (también los aditivos G58/G59) se simulan', () => {
    // Págs. 338 (G40-G42) y 266-269 (G54-G59). Se sigue su estado y se dibuja la
    // trayectoria programada, para no llenar de E110 los programas habituales.
    const d = cargar();
    for (const c of ['G40', 'G41', 'G42', 'G54', 'G55', 'G56', 'G57', 'G58', 'G59'])
      expect(d.codigos.get(c)?.simulado).toBe(true);
  });
});

describe('dialecto fagor-8055t: muestreo de ciclos', () => {
  it('G81 tiene como obligatorios exactamente X, Z, Q, R y C', () => {
    // Págs. 376-377, apartado 9.4: «G81 X Z Q R C D L M F H». X, Z, Q, R y C no tienen
    // valor por omisión; D («Cuando no se programa el parámetro D…»), L y M («Si no se
    // programa, se tomará el valor 0») y F y H («Si no se programa o se programa con
    // valor 0…») son opcionales.
    const g81 = cargar().ciclos.get('G81');
    expect(g81).toBeDefined();
    const obligatorios = g81!.parametros.filter((p) => p.obligatorio).map((p) => p.letra);
    expect(obligatorios.sort()).toEqual(['C', 'Q', 'R', 'X', 'Z']);
    expect(g81!.parametros.map((p) => p.letra)).toEqual(['X', 'Z', 'Q', 'R', 'C', 'D', 'L', 'M', 'F', 'H']);
  });

  it('G86 y G87 tienen L obligatorio (fe de erratas)', () => {
    // Pág. 512, «Modificaciones al manual de programación»: apartados 9.9 y 9.10,
    // parámetro "L": «Hay que definirlo siempre». Corrige las págs. 395 y 400.
    const d = cargar();
    for (const c of ['G86', 'G87']) {
      expect(d.ciclos.get(c)?.parametros.find((p) => p.letra === 'L')?.obligatorio).toBe(true);
      expect(d.codigos.get(c)?.parametros.obligatorios).toContain('L');
      expect(d.codigos.get(c)?.parametros.opcionales).not.toContain('L');
    }
  });

  it('el paso C de G86 y G87 admite signo (no tiene mínimo 0)', () => {
    // Pág. 519, versión 12.02 §16: en roscas cónicas C positivo es el paso según la
    // inclinación del cono y C negativo el paso según el eje asociado.
    const d = cargar();
    for (const c of ['G86', 'G87']) {
      const pc = d.ciclos.get(c)?.parametros.find((p) => p.letra === 'C');
      expect(pc).toBeDefined();
      expect(pc!.minimo).toBeUndefined();
      expect(pc!.significado).toMatch(/negativo/);
    }
  });

  it('están los ciclos G66, G68, G69 y G81-G89', () => {
    // Pág. 351, apartado 9.
    const ciclos = [...cargar().ciclos.keys()].sort();
    expect(ciclos).toEqual(['G66', 'G68', 'G69', 'G81', 'G82', 'G83', 'G84', 'G85', 'G86', 'G87', 'G88', 'G89']);
  });
});

describe('dialecto fagor-8055t: sintaxis con el parser real', () => {
  it('analiza sin errores los ejemplos de GOTO y RPT de la pág. 476', () => {
    // Pág. 476 (leída en el PDF: el Markdown aplana los bloques), apartado 12.4.
    const fuente = [
      'G00 X30 Z10 T2 D4',
      'X30 Z20',
      '(GOTO N22) ; Sentencia de salto',
      'X20 Z20 ; No se ejecuta',
      'X20 Z10 ; No se ejecuta',
      'N22 G01 X10 Z10 F1000 ; La ejecución continúa en este bloque.',
      'G02 X0 Z40 I-10 K0',
      'N10 G91 G01 X-20 Z-20',
      'X10',
      'G02 X10 Z-10 I10 K0',
      'N20 Z-10',
      'N30 (RPT N10, N20) N3',
      'N40 G01 X20',
      'M30',
    ].join('\r\n');
    const p = analizar(fuente, cargar().sintaxis);
    expect(p.bloques.flatMap((b) => b.errores)).toEqual([]);
    expect(p.bloques[2].sentencia).toEqual({ tipo: 'salto', destino: 'N22' });
    expect(p.bloques[11].sentencia).toEqual({
      tipo: 'repeticion', desde: 'N10', hasta: 'N20', veces: { tipo: 'numero', valor: 3 },
    });
    expect(p.etiquetas.get('N22')).toBe(5);
  });

  it('analiza sin errores el ejemplo de MCALL/MDOFF y subrutina de la pág. 482', () => {
    // Pág. 482 (leída en el PDF), apartado 12.5: subrutina modal con parámetros globales.
    const fuente = `%EJEMPLO PAG 482,MX,
(P100=20, P101=-10)
G90 G01 X80 Z330
(MCALL 10)
G90 G01 X80 Z260
(P100=30, P101=-15)
G90 G01 X200 Z200
G90 G01 X200 Z115
(MDOFF)
M30

(SUB 10)
G91 G01 ZP101
XP100 ZP101
XP100
ZP101
(RET)`;
    const p = analizar(fuente, cargar().sintaxis);
    expect(p.cabecera?.linea).toBe(1);
    expect(p.bloques.flatMap((b) => b.errores)).toEqual([]);
    expect(p.subrutinas.get('10')).toBeDefined();
    expect(p.bloques[0].sentencia?.tipo).toBe('secuencia');
    expect(p.bloques[2].sentencia).toMatchObject({ tipo: 'otra', palabraClave: 'MCALL' });
  });

  it('una sentencia de alto nivel con funciones y variables del sistema se analiza', () => {
    // Págs. 471-472, apartados 11.5.1 y 11.5.2 (expresiones de ejemplo del manual).
    const fuente = [
      '(P100 = ORGX 55)',
      '(PLCM5008 = PLCM5008 OR 1)',
      '(IF ((P8 EQ 12.8) OR (ABS(SIN(P24)) GT SPEED)) AND (CLOCK LT (P9 * 10.99)) GOTO N100)',
      '(IF (P8 EQ 12.8) CALL 3 ELSE PCALL 5, A2, B5, D8)',
    ].join('\n');
    const p = analizar(fuente, cargar().sintaxis);
    expect(p.bloques.flatMap((b) => b.errores)).toEqual([]);
  });
});
