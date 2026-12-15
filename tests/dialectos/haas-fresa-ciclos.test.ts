import { describe, expect, it } from 'vitest';
import { cargarDialecto } from '../../src/dialectos/cargar';
import { interpretar, type Segmento, type Traza } from '../../src/nucleo/interprete';
import { analizar } from '../../src/nucleo/parser';

/*
 * Ciclos de taladrado y macho de la fresa Haas (manual HAAS-FRESA, págs. 404-418, 421-422 y 461-463 del PDF).
 * Los programas son los del manual, en pulgadas (G20): los valores esperados se calculan a mano en pulgadas y se
 * pasan a mm con `mm()`. Los ajustes 22 y 52 (págs. 509 y 515) no tienen valor en el manual: por defecto valen 0 y
 * los tests que los usan los dan por la configuración (`ajuste22`, `ajuste52`).
 */

const haas = cargarDialecto('haas-fresa');
const ejecutar = (texto: string, config: Record<string, string> = {}): Traza =>
  interpretar(analizar(texto, haas.sintaxis), haas, { config, toleranciaArco: 0.01, limiteBloques: 100000 });
const todos = (t: Traza): Segmento[] => t.pasos.flatMap((p) => p.segmentos);
const deCiclo = (t: Traza, c: string): Segmento[] => todos(t).filter((s) => s.deCiclo === c);
const incidencias = (t: Traza) => t.pasos.flatMap((p) => p.incidencias);
const mm = (pulgadas: number): number => pulgadas * 25.4;
const PENDIENTE = 'Comportamiento pendiente de validar en la máquina.';
/** Resume un tramo como «tipo hasta Z» en pulgadas (el eje del taladro es Z). */
const zs = (ss: Segmento[]): string[] => ss.map((s) => `${s.tipo === 'rapido' ? 'R' : 'F'}${Math.round((s.hasta.z / 25.4) * 1e4) / 1e4}`);

const CABECERA = 'G20 G17 G90 G98\nG00 G54 X2. Y-2.\nS1000 M03\nG43 H01 Z0.1\n';

describe('G81 (pág. 410, ejemplo O60811)', () => {
  // G81 Z-0.720 R0.1 F15. con la herramienta en Z0.1: el plano de partida y el R coinciden.
  const t = ejecutar(`${CABECERA}G81 Z-0.720 R0.1 F15.\nX2. Y-4.\nX4. Y-4.\nX4. Y-2.\nG00 G90 Z1.\nM30`);
  const g81 = deCiclo(t, 'G81');

  it('hace cuatro agujeros: avance hasta Z-0,72 y retroceso en rápido a la partida', () => {
    expect(g81).toHaveLength(8);
    expect(zs(g81)).toEqual(['F-0.72', 'R0.1', 'F-0.72', 'R0.1', 'F-0.72', 'R0.1', 'F-0.72', 'R0.1']);
  });

  it('cada agujero está en su X, Y (el posicionamiento va en rápido, pág. 462)', () => {
    const xy = g81.filter((s) => s.tipo === 'lineal').map((s) => [s.desde.x / 25.4, s.desde.y / 25.4]);
    expect(xy).toEqual([[2, -2], [2, -4], [4, -4], [4, -2]]);
    const posicionados = todos(t).filter((s) => !s.deCiclo && s.desde.z === s.hasta.z && s.desde.y !== s.hasta.y);
    expect(posicionados.every((s) => s.tipo === 'rapido')).toBe(true);
  });

  it('tras G00 el ciclo queda cancelado (pág. 463)', () => {
    expect(t.pasos[t.pasos.length - 1].despues.ciclo).toBeNull();
  });
});

describe('G98 y G99 (págs. 421 y 422, ejemplo O69899)', () => {
  // G43 H01 Z2.; G81 G99 X1. Z-0.5 F10. R0.1; G98 X2.; X4.
  const t = ejecutar(`G20 G17 G90
G00 G54 X1. Y-0.5
S1000 M03
G43 H01 Z2.
G81 G99 X1. Z-0.5 F10. R0.1
G98 X2.
X4.
G00 Z2.
M30`);
  const g81 = deCiclo(t, 'G81');

  it('el primer agujero con G99: rápido a R, avance a Z-0,5 y vuelta al plano R', () => {
    expect(zs(g81.slice(0, 3))).toEqual(['R0.1', 'F-0.5', 'R0.1']);
    expect(g81[0].desde.z / 25.4).toBeCloseTo(2, 6);
  });

  it('el segundo (G98) sube al plano inicial Z2 y el tercero baja de nuevo hasta R', () => {
    // Segundo: ya está en R (0,1), baja a -0,5 y sube a 2. Tercero: de 2 a 0,1, avance a -0,5 y sube a 2.
    expect(zs(g81.slice(3, 5))).toEqual(['F-0.5', 'R2']);
    expect(zs(g81.slice(5))).toEqual(['R0.1', 'F-0.5', 'R2']);
  });

  it('entre el primer y el segundo agujero el Z se queda en R (pág. 422)', () => {
    const entre = todos(t).find((s) => !s.deCiclo && s.hasta.x / 25.4 === 2);
    expect(entre!.desde.z / 25.4).toBeCloseTo(0.1, 6);
    expect(entre!.hasta.z / 25.4).toBeCloseTo(0.1, 6);
  });

  it('sin G98 ni G99 programados se toma G98 y se marca D-049', () => {
    const s = ejecutar('G20 G17 G90\nG00 G54 X0 Y0\nS1000 M03\nG43 H01 Z1.\nG81 Z-0.5 R0.1 F10.\nM30');
    const c = deCiclo(s, 'G81');
    expect(zs(c)).toEqual(['R0.1', 'F-0.5', 'R1']);
    expect(c[2].idsDuda).toContain('D-049');
  });
});

describe('G91 con L y con R y Z incrementales (pág. 461)', () => {
  it('G81 G99 Z-0.5 R0.1 F6.5 y G91 X-0.5625 L9 hacen 10 agujeros separados 0,5625', () => {
    const t = ejecutar(`G20 G17 G90
G00 G54 X0 Y0
S1000 M03
G43 H01 Z0.5
G81 G99 Z-0.5 R0.1 F6.5
G91 X-0.5625 L9
M30`);
    const x = deCiclo(t, 'G81').filter((s) => s.tipo === 'lineal').map((s) => Math.round((s.desde.x / 25.4) * 1e4) / 1e4);
    expect(x).toHaveLength(10);
    x.forEach((v, i) => expect(v).toBeCloseTo(-0.5625 * i, 4));
  });

  it('L0 en el bloque de G81 no mecaniza (pág. 462)', () => {
    const t = ejecutar('G20 G17 G90\nG00 G54 X0 Y0\nS1000 M03\nG43 H01 Z0.5\nG81 G99 Z-0.5 R0.1 F6.5 L0\nM30');
    expect(deCiclo(t, 'G81')).toHaveLength(0);
  });

  it('con G91, R es incremental desde el plano de partida y Z desde R (D-056)', () => {
    // Partida Z0,5; R0,1 incremental = 0,6; Z-0,7 incremental desde R = -0,1.
    const t = ejecutar('G20 G17 G90\nG00 G54 X0 Y0\nS1000 M03\nG43 H01 Z0.5\nG91 G81 G98 Z-0.7 R0.1 F6.5\nM30');
    const c = deCiclo(t, 'G81');
    expect(zs(c)).toEqual(['R0.6', 'F-0.1', 'R0.5']);
    expect(c.every((s) => s.idsDuda?.includes('D-056'))).toBe(true);
    expect(incidencias(t).some((i) => i.tipo === 'pendienteValidar' && i.idDuda === 'D-056' && i.detalle.includes(PENDIENTE))).toBe(true);
  });

  it('Z en otro bloque con el ciclo activo cambia la profundidad y no mueve el eje (pág. 462)', () => {
    const t = ejecutar('G20 G17 G90\nG00 G54 X0 Y0\nS1000 M03\nG43 H01 Z0.5\nG81 G99 Z-0.5 R0.1 F6.5\nX1. Z-1.\nM30');
    const c = deCiclo(t, 'G81');
    expect(zs(c)).toEqual(['R0.1', 'F-0.5', 'R0.1', 'F-1', 'R0.1']);
  });
});

describe('G82 (pág. 412): como G81 con pausa P', () => {
  it('la pausa no mueve ningún eje', () => {
    const t = ejecutar(`${CABECERA}G82 Z-0.720 P0.3 R0.1 F15.\nM30`);
    expect(zs(deCiclo(t, 'G82'))).toEqual(['F-0.72', 'R0.1']);
  });
});

describe('G83 (págs. 413-414, ejemplo O60831 y ajuste 52 de la pág. 515)', () => {
  // G83 Z-0.720 Q0.175 R0.1 F15.: desde R, picoteos de 0,175 -> -0,075, -0,25, -0,425, -0,6 y -0,72 (último, más corto).
  const t = ejecutar(`${CABECERA}G83 Z-0.720 Q0.175 R0.1 F15.\nM30`);
  const g83 = deCiclo(t, 'G83');

  it('cinco picoteos con retroceso en rápido a R y vuelta en rápido a la profundidad anterior', () => {
    expect(zs(g83)).toEqual([
      'F-0.075', 'R0.1', 'R-0.075', 'F-0.25', 'R0.1', 'R-0.25', 'F-0.425', 'R0.1', 'R-0.425', 'F-0.6', 'R0.1', 'R-0.6', 'F-0.72', 'R0.1',
    ]);
  });

  it('con el ajuste 52 el retroceso sube esa distancia por encima de R (pág. 413)', () => {
    const s = ejecutar(`${CABECERA}G83 Z-0.5 Q0.3 R0.1 F15.\nM30`, { ajuste52: '0.05' });
    const c = deCiclo(s, 'G83');
    // Picoteos: -0,2 y -0,5. Tras el primero sube a R + 0,05 = 0,15 y baja en rápido a -0,2.
    expect(zs(c)).toEqual(['F-0.2', 'R0.15', 'R-0.2', 'F-0.5', 'R0.1']);
    expect(c.filter((x) => x.idsDuda?.includes('D-056')).length).toBeGreaterThan(0);
  });

  it('I, J y K: picoteos I, I-J, ... sin bajar de K (pág. 413)', () => {
    const s = ejecutar(`${CABECERA}G83 Z-0.52 I0.2 J0.05 K0.1 R0.1 F15.\nM30`);
    // Desde R 0,1: 0,2 -> -0,1; 0,15 -> -0,25; 0,1 -> -0,35; 0,1 -> -0,45; el último llega a Z-0,52.
    const f = zs(deCiclo(s, 'G83')).filter((x) => x.startsWith('F'));
    expect(f).toEqual(['F-0.1', 'F-0.25', 'F-0.35', 'F-0.45', 'F-0.52']);
  });

  it('Q cero o negativo es un ciclo inválido y no se dibuja', () => {
    for (const q of ['0', '-0.1']) {
      const s = ejecutar(`${CABECERA}G83 Z-0.5 Q${q} R0.1 F15.\nM30`);
      expect(deCiclo(s, 'G83')).toHaveLength(0);
      expect(incidencias(s).some((i) => i.tipo === 'cicloInvalido')).toBe(true);
    }
  });

  it('sin Q ni I, J, K el ciclo está incompleto', () => {
    const s = ejecutar(`${CABECERA}G83 Z-0.5 R0.1 F15.\nM30`);
    expect(deCiclo(s, 'G83')).toHaveLength(0);
    expect(incidencias(s).some((i) => i.tipo === 'cicloIncompleto')).toBe(true);
  });

  it('un Q diminuto no cuelga el programa', () => {
    const s = ejecutar(`${CABECERA}G83 Z-50. Q0.0000001 R0.1 F15.\nM30`);
    expect(incidencias(s).some((i) => i.tipo === 'cicloInvalido')).toBe(true);
  });
});

describe('G73 (págs. 404-405, ajuste 22 de la pág. 509)', () => {
  it('solo Q: picoteos iguales con retroceso corto (ajuste 22) y vuelta a R al final', () => {
    const t = ejecutar(`${CABECERA}G73 Z-0.5 R0.1 Q0.2 F15.\nM30`, { ajuste22: '0.05' });
    // R 0,1: -0,1, -0,3, -0,5. Entre picoteos sube 0,05 en rápido (alta velocidad, sin salir del agujero).
    expect(zs(deCiclo(t, 'G73'))).toEqual(['F-0.1', 'R-0.05', 'F-0.3', 'R-0.25', 'F-0.5', 'R0.1']);
    expect(deCiclo(t, 'G73').some((s) => s.idsDuda?.includes('D-056'))).toBe(true);
  });

  it('I, J y K: primer picoteo I, cada uno J menos, mínimo K', () => {
    const t = ejecutar(`${CABECERA}G73 Z-0.4 R0.1 I0.2 J0.05 K0.1 F15.\nM30`);
    expect(zs(deCiclo(t, 'G73')).filter((x) => x.startsWith('F'))).toEqual(['F-0.1', 'F-0.25', 'F-0.35', 'F-0.4']);
  });

  it('K y Q a la vez no están confirmados (D-053): no se dibuja y se avisa', () => {
    const t = ejecutar(`${CABECERA}G73 Z-0.5 R0.1 K0.2 Q0.1 F15.\nM30`);
    expect(deCiclo(t, 'G73')).toHaveLength(0);
    expect(incidencias(t).some((i) => i.idDuda === 'D-053' && i.tipo === 'pendienteValidar' && i.detalle.includes(PENDIENTE))).toBe(true);
  });

  it('Q cero es inválido', () => {
    const t = ejecutar(`${CABECERA}G73 Z-0.5 R0.1 Q0 F15.\nM30`);
    expect(deCiclo(t, 'G73')).toHaveLength(0);
    expect(incidencias(t).some((i) => i.tipo === 'cicloInvalido')).toBe(true);
  });
});

describe('G84 (pág. 416, ejemplo O60841)', () => {
  it('avance hasta Z-0,6, retorno también en avance hasta R y rápido a la partida con G98', () => {
    const t = ejecutar('G20 G17 G90 G98\nG00 G54 X2. Y-2.\nS900 M03\nG43 H01 Z0.5\nG84 Z-0.600 R0.1 F56.25\nM30');
    const g84 = deCiclo(t, 'G84');
    expect(zs(g84)).toEqual(['R0.1', 'F-0.6', 'F0.1', 'R0.5']);
  });
});

describe('G85, G86 y G89 (págs. 417-419): G85 y G89 salen en avance; G86 para el husillo y sale en rápido', () => {
  const programa = (g: string): string => `G20 G17 G90 G99\nG00 G54 X2. Y-2.\nS1000 M03\nG43 H01 Z0.5\n${g}\nM30`;
  it('G85: avance hacia el fondo y avance de vuelta a R', () => {
    const t = ejecutar(programa('G85 Z-0.5 R0.1 F10.'));
    expect(zs(deCiclo(t, 'G85'))).toEqual(['R0.1', 'F-0.5', 'F0.1']);
  });
  it('G89 con pausa: igual que G85 en el recorrido', () => {
    const t = ejecutar(programa('G89 Z-0.5 P0.5 R0.1 F10.'));
    expect(zs(deCiclo(t, 'G89'))).toEqual(['R0.1', 'F-0.5', 'F0.1']);
  });
  it('G86: avance hacia el fondo y salida en rápido', () => {
    const t = ejecutar(programa('G86 Z-0.5 R0.1 F10.'));
    expect(zs(deCiclo(t, 'G86'))).toEqual(['R0.1', 'F-0.5', 'R0.1']);
  });
  it('la salida de los tres se marca con D-052 (pendiente: la pág. 417 solo trae figuras)', () => {
    for (const g of ['G85 Z-0.5 R0.1 F10.', 'G86 Z-0.5 R0.1 F10.', 'G89 Z-0.5 P0.5 R0.1 F10.']) {
      const t = ejecutar(programa(g));
      const c = deCiclo(t, g.slice(0, 3));
      expect(c.some((s) => s.idsDuda?.includes('D-052'))).toBe(true);
      expect(incidencias(t).some((i) => i.idDuda === 'D-052' && i.detalle.includes(PENDIENTE))).toBe(true);
    }
  });
});

describe('cancelación de los ciclos (págs. 463 y 464)', () => {
  const base = 'G20 G17 G90 G98\nG00 G54 X0 Y0\nS1000 M03\nG43 H01 Z0.5\nG81 Z-0.5 R0.1 F10.\nX1.\n';
  it('G80 cancela el ciclo: el siguiente X ya no taladra', () => {
    const t = ejecutar(`${base}G80\nX2.\nM30`);
    expect(deCiclo(t, 'G81').filter((s) => s.tipo === 'lineal')).toHaveLength(2);
  });
  it('G00 y G01 también lo cancelan', () => {
    for (const g of ['G00', 'G01 F100']) {
      const t = ejecutar(`${base}${g} X2.\nX3.\nM30`);
      expect(deCiclo(t, 'G81').filter((s) => s.tipo === 'lineal')).toHaveLength(2);
    }
  });
  it('fuera del plano G17 no se dibuja y se avisa', () => {
    const t = ejecutar('G20 G18 G90 G98\nG00 G54 X0 Y0 Z0.5\nS1000 M03\nG81 Z-0.5 R0.1 F10. X1.\nM30');
    expect(deCiclo(t, 'G81')).toHaveLength(0);
    expect(incidencias(t).some((i) => i.tipo === 'noSimulado' && i.detalle.includes('G17'))).toBe(true);
  });
});

describe('corrector de longitud H (pág. 380, G43 y G44; G49 en la pág. 387)', () => {
  const estadoTras = (texto: string) => ejecutar(texto).pasos[ejecutar(texto).pasos.length - 1].despues;
  it('G43 H01 deja activos la compensación y el corrector 1', () => {
    const e = estadoTras('G20 G90\nG00 G54 X0 Y0\nG43 H01 Z0.1\nM30');
    expect(e.compLongitud).toBe(true);
    expect(e.correctorLongitud).toBe(1);
  });
  it('G44 H12 lo cambia y G49 lo cancela', () => {
    expect(estadoTras('G90\nG43 H01 Z0.1\nG44 H12 Z0.1\nM30').correctorLongitud).toBe(12);
    const e = estadoTras('G90\nG43 H01 Z0.1\nG49\nM30');
    expect(e.compLongitud).toBe(false);
    expect(e.correctorLongitud).toBeNull();
  });
  it('al empezar no hay corrector y D no es el corrector de longitud', () => {
    const e = estadoTras('G90\nG00 X0 Y0\nM30');
    expect(e.correctorLongitud).toBeNull();
  });
  it('el Fagor 8055M no tiene corrector de longitud con H', () => {
    const f = cargarDialecto('fagor-8055m');
    const t = interpretar(analizar('G90 G00 X0 Y0\nM30', f.sintaxis), f, { config: {}, toleranciaArco: 0.01, limiteBloques: 100000 });
    expect(t.pasos[t.pasos.length - 1].despues.correctorLongitud).toBeNull();
  });
});

/** Lista completa de tramos: «R» rápido o «F» avance, con X,Y y Z de partida y de llegada en pulgadas. */
const lista = (ss: Segmento[]): string[] => {
  const p = (v: number): number => Math.round((v / 25.4) * 1e4) / 1e4;
  return ss.map((s) => `${s.tipo === 'rapido' ? 'R' : 'F'} (${p(s.desde.x)},${p(s.desde.y)}) Z${p(s.desde.z)}>${p(s.hasta.z)}`);
};

describe('listas completas de G83 y G73 con los ajustes 22 y 52 (revisión F4)', () => {
  // Partida Z0,1 (G98), X2 Y-2, R0,1. Ajustes dados en la configuración: el manual no da su valor (D-056).
  it('G83 Z-0.5 Q0.3 R0.1 con ajuste 52 = 0,05 y ajuste 22 = 0,02 (págs. 413 y 515; 509)', () => {
    const t = ejecutar(`${CABECERA}G83 Z-0.5 Q0.3 R0.1 F15.\nM30`, { ajuste52: '0.05', ajuste22: '0.02' });
    // Picoteos a Z-0,2 y Z-0,5. Tras el primero sube a R + 0,05 = 0,15, baja en rápido a -0,2 + 0,02 = -0,18 y sigue en avance.
    expect(lista(deCiclo(t, 'G83'))).toEqual([
      'F (2,-2) Z0.1>-0.2',
      'R (2,-2) Z-0.2>0.15',
      'R (2,-2) Z0.15>-0.18',
      'F (2,-2) Z-0.18>-0.5',
      'R (2,-2) Z-0.5>0.1',
    ]);
  });

  it('G73 Z-0.5 R0.1 Q0.2 con ajuste 22 = 0,05 (pág. 509); el ajuste 52 no interviene (pág. 515)', () => {
    const t = ejecutar(`${CABECERA}G73 Z-0.5 R0.1 Q0.2 F15.\nM30`, { ajuste22: '0.05', ajuste52: '0.3' });
    // Picoteos a -0,1, -0,3 y -0,5; entre ellos sube 0,05 en rápido; al final retrocede a la partida.
    expect(lista(deCiclo(t, 'G73'))).toEqual([
      'F (2,-2) Z0.1>-0.1',
      'R (2,-2) Z-0.1>-0.05',
      'F (2,-2) Z-0.05>-0.3',
      'R (2,-2) Z-0.3>-0.25',
      'F (2,-2) Z-0.25>-0.5',
      'R (2,-2) Z-0.5>0.1',
    ]);
  });

  it('sin ajustes (valen 0) G83 vuelve a R y baja justo a la profundidad anterior, con D-056 en esos tramos', () => {
    const t = ejecutar(`${CABECERA}G83 Z-0.5 Q0.3 R0.1 F15.\nM30`);
    const c = deCiclo(t, 'G83');
    expect(lista(c)).toEqual([
      'F (2,-2) Z0.1>-0.2',
      'R (2,-2) Z-0.2>0.1',
      'R (2,-2) Z0.1>-0.2',
      'F (2,-2) Z-0.2>-0.5',
      'R (2,-2) Z-0.5>0.1',
    ]);
    expect(c[1].idsDuda).toContain('D-056');
    expect(c[2].idsDuda).toContain('D-056');
  });
});
