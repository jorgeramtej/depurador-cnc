import { describe, expect, it } from 'vitest';
import { cargarDialecto } from '../../src/dialectos/cargar';
import { aplicarCodigo, estadoInicial } from '../../src/nucleo/estado-modal';
import { interpretar, type Segmento, type Traza } from '../../src/nucleo/interprete';
import { analizar } from '../../src/nucleo/parser';

/*
 * Torno Haas: U y W incrementales, G170-G172, cancelación del ciclo y los ciclos G71, G72 y G70.
 * Los programas son los del manual HAAS-TORNO (cap. 10 y cap. 5; la pág. PDF va en cada test). Todos
 * programan en pulgadas (G20) con X en diámetros: los valores esperados se calculan a mano en pulgadas y
 * se pasan a mm (x 25,4) con `mm()`. En el plano ZX interno X es radio.
 */

const haas = cargarDialecto('haas-torno');
const fagor = cargarDialecto('fagor-8055t');
const ejecutar = (texto: string, d = haas, config: Record<string, string> = {}): Traza =>
  interpretar(analizar(texto, d.sintaxis), d, { config, toleranciaArco: 0.01, limiteBloques: 100000 });
const segmentos = (t: Traza): Segmento[] => t.pasos.flatMap((p) => p.segmentos);
const deCiclo = (t: Traza, c: string): Segmento[] => segmentos(t).filter((s) => s.deCiclo === c);
const mm = (pulgadas: number): number => pulgadas * 25.4;
const PENDIENTE = 'Comportamiento pendiente de validar en la máquina.';

function esperaPunto(p: { x: number; z: number }, x: number, z: number): void {
  expect(p.x).toBeCloseTo(mm(x), 4);
  expect(p.z).toBeCloseTo(mm(z), 4);
}

describe('torno Haas: U y W incrementales (pág. 219, apartado 5.26)', () => {
  it('G01 U-2. W-1. desde X4. Z1. (diámetro): X baja 1 de radio y Z baja 1', () => {
    const t = ejecutar('G20 G18\nG00 X4. Z1.\nG01 U-2. W-1. F0.01\nM30');
    const s = segmentos(t);
    expect(s).toHaveLength(2);
    // X4. = radio 2; U-2. en diámetro = -1 de radio → X radio 1. Z: 1 - 1 = 0.
    esperaPunto(s[1].desde, 2, 1);
    esperaPunto(s[1].hasta, 1, 0);
    expect(s[1].tipo).toBe('lineal');
  });

  it('con G171 (radio) U es un radio: U-2. baja 2', () => {
    const t = ejecutar('G20 G18 G171\nG00 X4. Z1.\nG01 U-2. F0.01\nM30');
    esperaPunto(segmentos(t)[1].hasta, 2, 1);
  });

  it('U y W también valen en G00 y en los arcos', () => {
    const t = ejecutar('G20 G18\nG00 X2. Z0.\nG00 W-1.\nG01 F0.01 U1.\nM30');
    const s = segmentos(t);
    esperaPunto(s[1].hasta, 1, -1); // G00 W-1.: solo Z
    esperaPunto(s[2].hasta, 1.5, -1); // U1. diámetro: +0,5 de radio
  });

  it('el dialecto lo declara como dato con su página', () => {
    expect(haas.interprete.cotasIncrementales?.letras).toEqual({ U: 'x', W: 'z' });
    expect(haas.interprete.cotasIncrementales?.referencia.pagina).toBe(219);
  });

  it('el Fagor 8055T no cambia: U no mueve', () => {
    const t = ejecutar('G90 G00 X20 Z10\nG01 U-5 F100\nM30', fagor, { cotaX: 'radio' });
    expect(segmentos(t)).toHaveLength(1);
  });
});

describe('torno Haas: G170, G171, G172 y M02/M30 (pág. 439)', () => {
  const cotaXFinal = (texto: string): string => {
    const t = ejecutar(texto);
    return t.pasos[t.pasos.length - 1].despues.cotaX;
  };
  it('G171 pasa a radio, G172 a diámetro y G170 vuelve al ajuste 285', () => {
    expect(cotaXFinal('G171')).toBe('radio');
    expect(cotaXFinal('G171\nG172')).toBe('diametro');
    expect(cotaXFinal('G171\nG170')).toBe('diametro');
  });
  it('G170 vuelve al valor del ajuste aunque este sea radio', () => {
    const t = ejecutar('G172\nG170', haas, { cotaX: 'radio' });
    expect(t.pasos[t.pasos.length - 1].despues.cotaX).toBe('radio');
  });
  it('M30 y M02 restablecen el ajuste', () => {
    for (const m of ['M30', 'M02']) {
      expect(cotaXFinal(`G171\n${m}`), m).toBe('diametro');
    }
  });
  it('el Fagor no restablece nada con M30', () => {
    const e = estadoInicial(fagor, { cotaX: 'radio' });
    const m30 = fagor.codigos.get('M30')!;
    expect(aplicarCodigo(e, m30, []).estado.cotaX).toBe('radio');
  });
});

describe('torno Haas: cancelanCiclo con G00 y G01 (pág. 463)', () => {
  const conCiclo = (d: typeof haas) => ({ ...estadoInicial(d, {}), ciclo: { codigo: 'G73', parametros: {} } });
  it('G00, G01 y G80 cancelan el ciclo modal', () => {
    for (const c of ['G00', 'G01', 'G80']) {
      const r = aplicarCodigo(conCiclo(haas), haas.codigos.get(c)!, []);
      expect(r.estado.ciclo, c).toBeNull();
    }
  });
  it('G02 no lo cancela', () => {
    expect(aplicarCodigo(conCiclo(haas), haas.codigos.get('G02')!, []).estado.ciclo).not.toBeNull();
  });
  it('el 8055T, sin códigos que cancelen, no cambia con G00', () => {
    expect(aplicarCodigo(conCiclo(fagor), fagor.codigos.get('G00')!, []).estado.ciclo).not.toBeNull();
  });
});

// Manual pág. 571-572 (apartado 10.4, O60711): S = X6. Z0.1; G71 P1 Q2 D0.15 U0.01 W0.005 F0.014.
const G71_10_4 = `%
O60711 (CICLO DE DESBROZADO G71)
T101
G00 G18 G20 G40 G80 G99
G50 S1000
G97 S500 M03
G00 G54 X6. Z0.1
M08
G96 S750
G71 P1 Q2 D0.15 U0.01 W0.005 F0.014
N1 G00 X2.
G01 Z-3. F0.006
X3.5
G03 X4. Z-3.25 R0.25
G01 Z-6.
N2 X6.
G70 P1 Q2
G00 G53 X0 M09
G53 Z0 M05
M30
%`;

describe('G71 tipo I (manual págs. 391-393, ejemplo 10.4 págs. 571-572)', () => {
  /*
   * Radio de S = 3,0; Z de S = 0,1. U/2 = 0,005 en radio, W = 0,005. Perfil desplazado (U/2, W):
   * A (1,005; 0,105)-(1,005; -2,995), B hasta (1,755; -2,995), arco de centro (1,755; -3,245) R 0,25
   * hasta (2,005; -3,245), D hasta (2,005; -5,995) y E hasta (3,005; -5,995).
   * Plano de despeje Z (pág. 392): Z de S + W + K = 0,1 + 0,005 + 0 = 0,105.
   * Niveles de X (pág. 392, «aplicando D a la posición X actual»): 3,0 - k·0,15 = 2,85 … 1,05 (k = 1…13) y,
   * como 3,0 - 14·0,15 = 0,9 < 1,005, la última pasada se queda en 1,005: 14 pasadas.
   * El bloque P es G00: la bajada a cada nivel, en el plano de despeje, es en rápido (pág. 392); la pasada, a avance (F del G71, pág. 391).
   */
  const t = ejecutar(G71_10_4);
  const g71 = deCiclo(t, 'G71');
  const enZ = g71.filter((s) => s.tipo === 'lineal' && Math.abs(s.desde.z - mm(0.105)) < 1e-6 && s.hasta.z < s.desde.z - 1e-6 && Math.abs(s.desde.x - s.hasta.x) < 1e-6);
  const cortes = enZ.slice(0, -1); // el último es el primer tramo del remate

  it('con G00 en P baja a cada nivel en rápido por el plano de despeje y corta a avance', () => {
    for (const c of cortes) {
      const bajada = g71[g71.indexOf(c) - 1];
      expect(bajada.tipo).toBe('rapido');
      expect(bajada.hasta.z).toBeCloseTo(mm(0.105), 6);
    }
    expect(g71.filter((s) => s.tipo === 'rapido' && s.hasta.z < s.desde.z - 1e-6 && s.hasta.z < 0 && s.desde.z > 0)).toHaveLength(0);
  });

  it('con G01 en P la bajada también es a avance', () => {
    const g = deCiclo(ejecutar(G71_10_4.replace('N1 G00 X2.', 'N1 G01 X2.')), 'G71');
    expect(g.slice(0, 2).map((s) => s.tipo)).toEqual(['lineal', 'lineal']);
  });

  it('hace 14 pasadas', () => {
    expect(cortes).toHaveLength(14);
    const niveles = cortes.map((s) => s.desde.x / 25.4);
    for (let k = 1; k <= 13; k++) expect(niveles[k - 1]).toBeCloseTo(3 - k * 0.15, 6);
    expect(niveles[13]).toBeCloseTo(1.005, 6);
  });

  it('primera pasada: X 2,85 hasta la pared Z -5,995 (tramo E)', () => {
    esperaPunto(cortes[0].desde, 2.85, 0.105);
    esperaPunto(cortes[0].hasta, 2.85, -5.995);
  });

  it('última pasada: X 1,005 hasta Z -2,995 (pared B)', () => {
    esperaPunto(cortes[13].desde, 1.005, 0.105);
    esperaPunto(cortes[13].hasta, 1.005, -2.995);
  });

  it('tras la primera pasada se retira 45° (D = 0,15) y vuelve en rápido al plano de despeje', () => {
    const i = g71.indexOf(cortes[0]);
    esperaPunto(g71[i + 1].hasta, 3.0, -5.845);
    esperaPunto(g71[i + 2].hasta, 3.0, 0.105);
  });

  it('remata siguiendo el perfil desplazado al avance del ciclo y vuelve a S', () => {
    const avance = g71.filter((s) => s.tipo !== 'rapido' && !cortes.includes(s));
    expect(avance.map((s) => s.tipo)).toEqual(['lineal', 'lineal', 'arco', 'lineal', 'lineal']);
    esperaPunto(avance[0].hasta, 1.005, -2.995);
    esperaPunto(avance[1].hasta, 1.755, -2.995);
    esperaPunto(avance[2].centro!, 1.755, -3.245);
    esperaPunto(avance[2].hasta, 2.005, -3.245);
    esperaPunto(avance[4].hasta, 3.005, -5.995);
    esperaPunto(g71[g71.length - 1].hasta, 3.0, 0.1);
    const paso = t.pasos.find((p) => p.segmentos.some((s) => s.deCiclo === 'G71'))!;
    esperaPunto(paso.despues.posicion, 3.0, 0.1);
  });

  it('lo no descrito por el manual queda marcado con D-054', () => {
    expect(g71.some((s) => s.idsDuda?.includes('D-054'))).toBe(true);
    const inc = t.pasos.flatMap((p) => p.incidencias).filter((i) => i.idDuda === 'D-054');
    expect(inc.length).toBeGreaterThan(0);
    expect(inc[0].tipo).toBe('pendienteValidar');
    expect(inc[0].detalle).toContain(PENDIENTE);
  });

  it('tras G71 el programa sigue en el bloque posterior a Q: P a Q no se ejecutan como movimientos (pág. 571)', () => {
    // Los bloques de P a Q solo los recorre G70. Entre G71 y G70 no hay ningún otro movimiento.
    expect(t.pasos.flatMap((p) => p.incidencias).filter((i) => i.idDuda === 'D-055')).toHaveLength(0);
    expect(segmentos(t).filter((s) => !s.deCiclo).map((s) => s.tipo)).toEqual(['rapido']);
    const g71Bloque = t.pasos.find((p) => p.segmentos.some((s) => s.deCiclo === 'G71'))!;
    const siguiente = t.pasos[g71Bloque.ordenEjecucion + 1];
    expect(siguiente.segmentos.every((s) => s.deCiclo === 'G70')).toBe(true);
  });

  it('el perfil se corta por G71 y una sola vez por G70 (ejemplo 10.4 completo)', () => {
    const g70 = deCiclo(t, 'G70');
    expect(g70.map((s) => s.tipo)).toEqual(['rapido', 'lineal', 'lineal', 'arco', 'lineal', 'lineal', 'rapido']);
    // Un solo arco en el remate de G71 y otro en G70: el perfil no se recorre una tercera vez.
    expect(segmentos(t).filter((s) => s.tipo === 'arco')).toHaveLength(2);
    // G70 parte de S, no del final del perfil (el perfil no se ejecutó entre medias).
    esperaPunto(g70[0].desde, 3.0, 0.1);
    const ultimoG71 = Math.max(...segmentos(t).map((s, i) => (s.deCiclo === 'G71' ? i : -1)));
    const primeroG70 = segmentos(t).findIndex((s) => s.deCiclo === 'G70');
    expect(primeroG70).toBe(ultimoG71 + 1);
  });
});

describe('G71: casos que el manual no deja cerrados', () => {
  it('tipo II (X y Z en el bloque P, págs. 392-393, ejemplo 10.6): no se dibuja y avisa con D-054', () => {
    const t = ejecutar(`T101
G54
G50 S3000
G96 S1500 M03
G00 X1. Z0.05
G71 P1 Q9 D0.05 U0.015 W0.010 F0.01
N1 G00 X0. Z0.05
N2 G01 Z0.
N3 G01 X0.75
N4 G01 Z-0.5
N5 G01 X0.625 Z-0.75
N6 G01 Z-1.25
N7 G01 X0.875
N8 G01 Z-1.75
N9 G01 X1.
M30`);
    expect(deCiclo(t, 'G71')).toHaveLength(0);
    const inc = t.pasos.flatMap((p) => p.incidencias).filter((i) => i.idDuda === 'D-054' && i.tipo === 'noSimulado');
    expect(inc).toHaveLength(1);
    expect(inc[0].detalle).toContain(PENDIENTE);
  });

  it('con I y K (pág. 393) no se dibuja: el manual no dice dónde acaba la pasada paralela', () => {
    const t = ejecutar(`G20
G00 X6. Z0.1
G71 P1 Q2 D0.1 I0.02 K0.01 U0.01 W0.005 F0.01
N1 G00 X2.
G01 Z-1.
N2 X6.
M30`);
    expect(deCiclo(t, 'G71')).toHaveLength(0);
    expect(t.pasos.flatMap((p) => p.incidencias).some((i) => i.idDuda === 'D-054' && i.tipo === 'noSimulado')).toBe(true);
  });

  it('sin D usa el ajuste 286 (0,100 pulgadas, pág. 534) y lo avisa con D-045', () => {
    const t = ejecutar(`G20
G00 X6. Z0.1
G71 P1 Q2 U0.01 W0.005 F0.01
N1 G00 X2.
G01 Z-1.
N2 X6.
M30`);
    const cortes = deCiclo(t, 'G71').filter((s) => s.tipo === 'lineal' && s.hasta.z < s.desde.z - 1e-6 && Math.abs(s.desde.x - s.hasta.x) < 1e-6);
    esperaPunto(cortes[0].desde, 2.9, 0.105);
    expect(t.pasos.flatMap((p) => p.incidencias).some((i) => i.idDuda === 'D-045')).toBe(true);
  });

  it('una etiqueta P que no existe es un ciclo inválido', () => {
    const t = ejecutar('G20\nG00 X6. Z0.1\nG71 P7 Q8 D0.1 F0.01\nM30');
    expect(t.pasos.flatMap((p) => p.incidencias).some((i) => i.tipo === 'cicloInvalido')).toBe(true);
  });
});

describe('G72 (manual págs. 393-396)', () => {
  it('ejemplo 10.8 (pág. 394): 10 pasadas a lo largo de X, en avance', () => {
    /*
     * S = X6. Z0.1 → radio 3,0, Z 0,1. D 0,075; U/2 = 0,005 y W = 0,005. Perfil: P (3,0; -0,65),
     * (1,5; -0,65), (1,5; -0,3633), (0,8772; 0), (-0,0312; 0), Q (-0,0312; 0,02). Desplazado (U/2, W):
     * (3,005; -0,645), (1,505; -0,645), (1,505; -0,3583), (0,8822; 0,005), (-0,0262; 0,005), (-0,0262; 0,025).
     * Plano de despeje X = 3,0 + U/2 + I = 3,005 (pág. 396). Niveles de Z: 0,1 - k·0,075 = 0,025 … -0,575
     * (k = 1…9); 0,1 - 10·0,075 = -0,65 < -0,645: la décima se queda en -0,645. Las pasadas son «a lo largo
     * del eje X a la velocidad de avance especificada» (pág. 396).
     */
    const t = ejecutar(`%
O60721 (G72 ELIMINACION DE MATERIAL DE LA CARA FINAL EX 1)
T101
G00 G18 G20 G40 G80 G99
G50 S1000
G97 S500 M03
G00 G54 X6. Z0.1
M08
G96 S200
G72 P1 Q2 D0.075 U0.01 W0.005 F0.012
N1 G00 Z-0.65
G01 X3. F0.006
Z-0.3633
X1.7544 Z0.
X-0.0624
N2 G00 Z0.02
G70 P1 Q2
M30
%`);
    const g72 = deCiclo(t, 'G72');
    const cortes = g72.filter((s) => s.tipo === 'lineal' && Math.abs(s.desde.x - mm(3.005)) < 1e-6 && Math.abs(s.desde.z - s.hasta.z) < 1e-6);
    // La 11.ª coincidencia es el primer tramo del remate (la pared Z -0,645 del perfil), igual que la 10.ª pasada.
    expect(cortes).toHaveLength(11);
    const niveles = cortes.map((s) => s.desde.z / 25.4);
    for (let k = 1; k <= 9; k++) expect(niveles[k - 1]).toBeCloseTo(0.1 - k * 0.075, 6);
    expect(niveles[9]).toBeCloseTo(-0.645, 6);
    expect(niveles[10]).toBeCloseTo(-0.645, 6);
    // Primera (Z 0,025): el perfil no supera ese nivel y la pasada llega hasta el último punto, X -0,0262.
    esperaPunto(cortes[0].hasta, -0.0262, 0.025);
    // Segunda (Z -0,05): corta la recta (1,505; -0,3583)-(0,8822; 0,005) con t = (−0,05 + 0,3583) / 0,3633.
    const tt = (-0.05 + 0.3583) / 0.3633;
    esperaPunto(cortes[1].hasta, 1.505 + tt * (0.8822 - 1.505), -0.05);
    // Última (Z -0,645): se detiene en la pared Z (1,505).
    esperaPunto(cortes[9].hasta, 1.505, -0.645);
    esperaPunto(g72[g72.length - 1].hasta, 3.0, 0.1);
    expect(t.pasos.flatMap((p) => p.incidencias).some((i) => i.idDuda === 'D-046')).toBe(true);
  });

  it('ejemplo 10.9 (pág. 395): 6 pasadas', () => {
    /*
     * S = X4.05 Z0.2 → radio 2,025. D 0,2; U/2 = 0,015, W = 0,03. Perfil desplazado (U/2, W): (2,04; -0,97),
     * (0,765; -0,97), (0,515; -0,72), (0,515; 0,03), (0,015; 0,03). Niveles de Z: 0,2 - k·0,2 = 0; -0,2; -0,4;
     * -0,6; -0,8 y, como -1,0 < -0,97, la sexta en -0,97. Fin de cada pasada: X 0,515 para 0; -0,2; -0,4; -0,6
     * (pared vertical); para -0,8, sobre la recta (0,765; -0,97)-(0,515; -0,72) con t = 0,17/0,25 = 0,68:
     * 0,765 - 0,68·0,25 = 0,595; y para -0,97, 0,765.
     */
    const t = ejecutar(`G00 G18 G20 G40 G80 G99
G00 G54 X4.05 Z0.2
G72 P1 Q2 U0.03 W0.03 D0.2 F0.01
N1 G00 Z-1.
G01 X1.5
X1. Z-0.75
G01 Z0
N2 X0
G70 P1 Q2
M30`);
    const cortes = deCiclo(t, 'G72').filter((s) => s.tipo === 'lineal' && Math.abs(s.desde.x - mm(2.04)) < 1e-6 && Math.abs(s.desde.z - s.hasta.z) < 1e-6);
    // 6 pasadas más el primer tramo del remate, que coincide con la sexta (la pared Z -0,97).
    expect(cortes).toHaveLength(7);
    const finales = [0.515, 0.515, 0.515, 0.515, 0.595, 0.765];
    const niveles = [0, -0.2, -0.4, -0.6, -0.8, -0.97];
    cortes.slice(0, 6).forEach((s, i) => esperaPunto(s.hasta, finales[i], niveles[i]));
  });

  it('con I y K (ejemplo 10.10, págs. 576-577) no se dibuja y avisa con D-054', () => {
    const t = ejecutar(`G20
G00 X2.1 Z0.1
G72 P1 Q2 D0.06 I0.02 K0.01 U0.0 W0.01 F0.015
N1 G01 Z-0.46 X2.1 F0.005
X2.
N2 G01 X0.01 Z0
M30`);
    expect(deCiclo(t, 'G72')).toHaveLength(0);
    expect(t.pasos.flatMap((p) => p.incidencias).some((i) => i.idDuda === 'D-054' && i.tipo === 'noSimulado')).toBe(true);
  });
});

describe('G70 (manual págs. 389-390)', () => {
  /*
   * Perfil del ejemplo 10.4 con el perfil después de M30 (el bloque Q no se vuelve a ejecutar, pág. 390).
   * S = (radio 3,0; Z 0,1). N1 G00 X2. lleva a (1,0; 0,1) en rápido; G01 Z-3. a (1,0; -3,0); X3.5 a (1,75; -3,0);
   * G03 X4. Z-3.25 R0.25 a (2,0; -3,25) con centro (1,75; -3,25); G01 Z-6. a (2,0; -6,0); X6. a (3,0; -6,0).
   * Después, un G00 devuelve a la posición inicial S (pág. 390).
   */
  const t = ejecutar(`G00 G18 G20 G40 G80 G99
G00 G54 X6. Z0.1
G70 P1 Q2
M30
N1 G00 X2.
G01 Z-3. F0.006
X3.5
G03 X4. Z-3.25 R0.25
G01 Z-6.
N2 X6.`);
  const g70 = deCiclo(t, 'G70');

  it('sigue el perfil sin pasadas ni creces y vuelve a S en rápido', () => {
    expect(g70.map((s) => s.tipo)).toEqual(['rapido', 'lineal', 'lineal', 'arco', 'lineal', 'lineal', 'rapido']);
    const destinos: [number, number][] = [[1, 0.1], [1, -3], [1.75, -3], [2, -3.25], [2, -6], [3, -6], [3, 0.1]];
    g70.forEach((s, i) => esperaPunto(s.hasta, destinos[i][0], destinos[i][1]));
    esperaPunto(g70[3].centro!, 1.75, -3.25);
    expect(g70[3].sentido).toBe('antihorario');
  });

  it('termina en S y el programa sigue tras la llamada (no ejecuta N1 ni N2)', () => {
    expect(segmentos(t).filter((s) => s.deCiclo !== 'G70').map((s) => s.tipo)).toEqual(['rapido']);
    expect(t.pasos.map((p) => p.indiceBloque).includes(4)).toBe(false);
  });

  it('G70 sin las etiquetas P y Q existentes es un ciclo inválido', () => {
    const e = ejecutar('G20\nG00 X6. Z0.1\nG70 P1 Q2\nM30');
    expect(e.pasos.flatMap((p) => p.incidencias).some((i) => i.tipo === 'cicloInvalido')).toBe(true);
  });
});
