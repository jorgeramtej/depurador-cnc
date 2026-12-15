import { describe, expect, it } from 'vitest';
import { cargarDialecto } from '../../src/dialectos/cargar';
import { interpretar, type Segmento, type Traza } from '../../src/nucleo/interprete';
import { analizar } from '../../src/nucleo/parser';

/*
 * Torno Haas, tarea 6.3: G74, G75, G76, G81, G82, G83, G90, G92 y G94 (HAAS-TORNO págs. 399-413 y 418-422).
 * Los bloques de cada ejemplo del manual se escriben aquí mismo (no se leen de tests/programas/manuales-haas).
 * Las coordenadas esperadas se calculan a mano, en pulgadas (G20, X en diámetro) y se pasan a mm con `mm()`; en el
 * plano ZX interno X es radio.
 */

const haas = cargarDialecto('haas-torno');
const fagor = cargarDialecto('fagor-8055t');
const PENDIENTE = 'Comportamiento pendiente de validar en la máquina.';
const ejecutar = (texto: string, config: Record<string, string> = {}, d = haas): Traza =>
  interpretar(analizar(texto, d.sintaxis), d, { config, toleranciaArco: 0.01, limiteBloques: 100000 });
const segmentos = (t: Traza): Segmento[] => t.pasos.flatMap((p) => p.segmentos);
const deCiclo = (t: Traza, c: string): Segmento[] => segmentos(t).filter((s) => s.deCiclo === c);
const incidencias = (t: Traza) => t.pasos.flatMap((p) => p.incidencias);
const mm = (v: number): number => v * 25.4;
/** Recorrido como lista «r|l x z» en pulgadas (X radio), con 4 decimales. */
const ruta = (ss: Segmento[]): string[] =>
  ss.map((s) => `${s.tipo === 'rapido' ? 'r' : 'l'} ${(s.hasta.x / 25.4).toFixed(4)} ${(s.hasta.z / 25.4).toFixed(4)}`);
const PRE = 'G20 G18 G99\n';

describe('G74 (págs. 399-402)', () => {
  it('O60741: G74 Z-0.5 K0.1 F0.01 desde X3. Z0.1: seis picoteos de 0.1 en un solo ciclo y vuelta a S', () => {
    const t = ejecutar(`${PRE}G00 X3. Z0.1\nG74 Z-0.5 K0.1 F0.01`);
    expect(ruta(deCiclo(t, 'G74'))).toEqual([
      'l 1.5000 0.0000', 'l 1.5000 -0.1000', 'l 1.5000 -0.2000', 'l 1.5000 -0.3000', 'l 1.5000 -0.4000', 'l 1.5000 -0.5000',
      'r 1.5000 0.1000',
    ]);
    expect(t.pasos.at(-1)!.despues.avance).toBe(0.01); // F queda activa (en las unidades del programa)
  });
  it('O60742: con X1.75 e I0.2 desplaza 0.1 de radio por ciclo; el último intervalo (0.025) es menor', () => {
    const t = ejecutar(`${PRE}G00 X3. Z0.1\nG74 X1.75 Z-0.5 I0.2 K0.1 F0.01`);
    const s = deCiclo(t, 'G74');
    const xs = [...new Set(s.filter((x) => x.tipo === 'lineal').map((x) => (x.hasta.x / 25.4).toFixed(4)))];
    expect(xs).toEqual(['1.5000', '1.4000', '1.3000', '1.2000', '1.1000', '1.0000', '0.9000', '0.8750']);
    expect(s.filter((x) => x.tipo === 'lineal')).toHaveLength(8 * 6);
    expect(ruta(s).at(-1)).toBe('r 1.5000 0.1000'); // vuelve a S
    expect(incidencias(t).some((i) => i.tipo === 'pendienteValidar' && i.idDuda === 'D-065' && i.detalle.includes(PENDIENTE))).toBe(true);
  });
  it('D separa en X, alejándose del desplazamiento, antes de volver al plano de S; con ajuste 22 retrocede en cada picoteo', () => {
    const t = ejecutar(`${PRE}G00 X3. Z0.1\nG74 X2.6 Z-0.2 I0.2 K0.1 D0.05 F0.01`, { ajuste22: '0.02' });
    expect(ruta(deCiclo(t, 'G74')).slice(0, 5)).toEqual(['l 1.5000 0.0000', 'r 1.5000 0.0200', 'l 1.5000 -0.1000', 'r 1.5000 -0.0800', 'l 1.5000 -0.2000']);
    // Tras el fondo: D = 0.05 hacia +X (desplazamiento hacia -X) y rápido a Z de S.
    expect(ruta(deCiclo(t, 'G74')).slice(5, 8)).toEqual(['r 1.5500 -0.2000', 'r 1.5500 0.1000', 'r 1.4000 0.1000']);
  });
  it('sin K no hay picoteo; W e U incrementales equivalen a Z y X', () => {
    const t = ejecutar(`${PRE}G00 X3. Z0.1\nG74 W-0.6 U-0.2 I0.2 F0.01`);
    expect(deCiclo(t, 'G74').filter((s) => s.tipo === 'lineal').map((s) => `${(s.hasta.x / 25.4).toFixed(4)} ${(s.hasta.z / 25.4).toFixed(4)}`)).toEqual(['1.5000 -0.5000', '1.4000 -0.5000']);
  });
  it('valores no positivos o sin Z: ciclo inválido o incompleto, y no se dibuja', () => {
    expect(incidencias(ejecutar(`${PRE}G00 X3. Z0.1\nG74 Z-0.5 K0 F0.01`)).map((i) => i.tipo)).toContain('cicloInvalido');
    expect(incidencias(ejecutar(`${PRE}G00 X3. Z0.1\nG74 Z-0.5 D-1. F0.01`)).map((i) => i.tipo)).toContain('cicloInvalido');
    const t = ejecutar(`${PRE}G00 X3. Z0.1\nG74 K0.1 F0.01`);
    expect(incidencias(t).map((i) => i.tipo)).toContain('cicloIncompleto');
    expect(deCiclo(t, 'G74')).toHaveLength(0);
  });
  it('demasiados picoteos: no se simula', () => {
    const t = ejecutar(`${PRE}G00 X3. Z0.1\nG74 Z-0.5 K0.00001 F0.01`);
    expect(deCiclo(t, 'G74')).toHaveLength(0);
    expect(incidencias(t).map((i) => i.tipo)).toContain('noSimulado');
  });
  it('en milímetros (G21) los pasos son los programados', () => {
    const t = ejecutar('G21 G18 G99\nG00 X40. Z2.\nG74 Z-6. K2. F0.2');
    expect(deCiclo(t, 'G74').filter((s) => s.tipo === 'lineal').map((s) => s.hasta.z)).toEqual([0, -2, -4, -6]);
  });
});

describe('G75 (págs. 402-404)', () => {
  it('O60751: G75 X3.25 I0.1 desde X4. Z0.1: picoteos de 0.1 de radio, último de 0.025, y vuelta a S', () => {
    const t = ejecutar(`${PRE}G00 X4. Z0.1\nG75 X3.25 I0.1 F0.01`);
    expect(ruta(deCiclo(t, 'G75'))).toEqual(['l 1.9000 0.1000', 'l 1.8000 0.1000', 'l 1.7000 0.1000', 'l 1.6250 0.1000', 'r 2.0000 0.1000']);
  });
  it('O60752: con Z-1.75 y K0.2 hay ciclos en Z 0.1, -0.1, -0.3 … -1.7 y el último en -1.75', () => {
    const t = ejecutar(`${PRE}G00 X4. Z0.1\nG75 X3.25 Z-1.75 I0.1 K0.2 F0.01`);
    const zs = [...new Set(deCiclo(t, 'G75').filter((s) => s.tipo === 'lineal').map((s) => (s.hasta.z / 25.4).toFixed(4)))];
    expect(zs).toEqual(['0.1000', '-0.1000', '-0.3000', '-0.5000', '-0.7000', '-0.9000', '-1.1000', '-1.3000', '-1.5000', '-1.7000', '-1.7500']);
    expect(deCiclo(t, 'G75').filter((s) => s.tipo === 'lineal')).toHaveLength(11 * 4);
    expect(ruta(deCiclo(t, 'G75')).at(-1)).toBe('r 2.0000 0.1000');
  });
  it('D se separa en Z y vuelve al plano de S; sin X falta un obligatorio; I no positivo es inválido', () => {
    const t = ejecutar(`${PRE}G00 X4. Z0.1\nG75 X3.6 I0.1 D0.05 F0.01`);
    expect(ruta(deCiclo(t, 'G75'))).toEqual(['l 1.9000 0.1000', 'l 1.8000 0.1000', 'r 1.8000 0.1500', 'r 2.0000 0.1500', 'r 2.0000 0.1000']);
    expect(incidencias(ejecutar(`${PRE}G00 X4. Z0.1\nG75 I0.1 F0.01`)).map((i) => i.tipo)).toContain('cicloIncompleto');
    expect(incidencias(ejecutar(`${PRE}G00 X4. Z0.1\nG75 X3.25 I-0.1 F0.01`)).map((i) => i.tipo)).toContain('cicloInvalido');
  });
});

describe('G76 (págs. 405-408)', () => {
  const O60761 = `${PRE}G00 X1.1 Z0.2\nG76 X0.913 Z-0.85 K0.042 D0.0115 F0.0714`;
  it('O60761: primera pasada a K-D de la cresta, raíz a X0.913 y paso 0.0714 in en cada tramo de roscado', () => {
    const t = ejecutar(O60761);
    const s = deCiclo(t, 'G76');
    // Raíz: radio 0.4565; cresta: 0.4985 (K = 0.042); pasada 1 a profundidad 0.0115: radio 0.4870.
    expect(s[0].tipo).toBe('rapido');
    expect((s[0].hasta.x / 25.4)).toBeCloseTo(0.487, 4);
    expect((s[0].hasta.z / 25.4)).toBeCloseTo(0.2, 4);
    // Roscado hasta un paso antes de Z-0.85 y chaflán de salida (M23 por defecto, ajuste 95 = 1 y 96 = 45°).
    expect(s[1].tipo).toBe('lineal');
    expect(s[1].hasta.z / 25.4).toBeCloseTo(-0.85 + 0.0714, 4);
    expect(s[2].hasta.z / 25.4).toBeCloseTo(-0.85, 4);
    expect(s[2].hasta.x / 25.4).toBeCloseTo(0.487 + 0.0714, 4);
    expect(s[1].pasoRosca).toBeCloseTo(mm(0.0714), 6);
    expect(s[2].pasoRosca).toBeCloseTo(mm(0.0714), 6);
    expect(s[0].pasoRosca).toBeUndefined();
    // Salida: rápido en X a la X de S y rápido en Z a S.
    expect(ruta([s[3], s[4]])).toEqual(['r 0.5500 -0.8500', 'r 0.5500 0.2000']);
  });
  it('pasadas a D·√N de profundidad hasta K: la última llega a K (raíz) y hay al menos cuatro', () => {
    const s = deCiclo(ejecutar(O60761), 'G76');
    const entradas = s.filter((x) => x.tipo === 'rapido' && x.hasta.z / 25.4 > 0.19 && x.hasta.x < x.desde.x).map((x) => x.hasta.x / 25.4);
    expect(entradas[0]).toBeCloseTo(0.4985 - 0.0115, 4);
    expect(entradas[1]).toBeCloseTo(0.4985 - 0.0115 * Math.SQRT2, 4);
    expect(entradas[2]).toBeCloseTo(0.4985 - 0.0115 * Math.sqrt(3), 4);
    expect(entradas.at(-1)).toBeCloseTo(0.4565, 4);
  });
  it('P3: profundidad constante N·D; M24 quita el chaflán; G98 no marca el paso', () => {
    const t = ejecutar(`${PRE}M24\nG00 X1.1 Z0.2\nG76 X0.913 Z-0.85 K0.042 D0.014 F0.0714 P3`);
    const s = deCiclo(t, 'G76');
    const entradas = s.filter((x) => x.tipo === 'rapido' && x.hasta.z / 25.4 > 0.19 && x.hasta.x < x.desde.x).map((x) => x.hasta.x / 25.4);
    expect(entradas.map((x) => +x.toFixed(4))).toEqual([0.4845, 0.4705, 0.4565]);
    expect(s.filter((x) => x.tipo === 'lineal').map((x) => (x.hasta.z / 25.4).toFixed(4))).toEqual(['-0.8500', '-0.8500', '-0.8500']);
    const g98 = ejecutar('G20 G18 G98\nG00 X1.1 Z0.2\nG76 X0.913 Z-0.85 K0.042 D0.014 F5. P3');
    expect(deCiclo(g98, 'G76').every((x) => x.pasoRosca === undefined)).toBe(true);
  });
  it('rosca cónica con I: el inicio queda I más allá del fin en X', () => {
    const t = ejecutar(`${PRE}M24\nG00 X1.1 Z0.2\nG76 X0.913 Z-0.85 I-0.1 K0.042 D0.042 F0.0714`);
    const s = deCiclo(t, 'G76').filter((x) => x.tipo === 'lineal');
    expect(s).toHaveLength(1);
    // Una sola pasada a K: sobre la raíz teórica en Z de S (0.2) el radio es 0.4565 + I·(z−Zf)/(Zs−Zf) = 0.4565 − 0.1·(0.2−(−0.85))/1.05 ...
    expect(s[0].hasta.x / 25.4).toBeCloseTo(0.4565, 4);
    expect(s[0].desde.x / 25.4).toBeCloseTo(0.4565 - 0.1, 4);
  });
  it('rosca interior (X de S menor que X): la cresta queda por debajo de la raíz', () => {
    const t = ejecutar(`${PRE}M24\nG00 X0.8 Z0.2\nG76 X1. Z-0.85 K0.04 D0.04 F0.0714`);
    const s = deCiclo(t, 'G76').filter((x) => x.tipo === 'lineal');
    expect(s[0].hasta.x / 25.4).toBeCloseTo(0.5 - 0 , 4);
  });
  it('con A60 cada pasada avanza en el sentido del roscado (corta el borde delantero, pág. 407) y la última acaba en Z (D-064)', () => {
    const t = ejecutar(`${PRE}M24\nG00 X1.1 Z0.2\nG76 X0.913 Z-0.85 K0.042 D0.0115 F0.0714 A60`);
    const primera = deCiclo(t, 'G76')[0];
    expect(primera.hasta.z / 25.4).toBeCloseTo(0.2 + (0.042 - 0.0115) * Math.tan(Math.PI / 6), 4);
    const finales = deCiclo(t, 'G76').filter((s) => s.tipo === 'lineal').map((s) => s.hasta.z / 25.4);
    for (let k = 1; k < finales.length; k++) expect(finales[k]!).toBeLessThan(finales[k - 1]!);
    expect(finales.at(-1)).toBeCloseTo(-0.85, 4);
    expect(incidencias(t).some((i) => i.idDuda === 'D-064')).toBe(true);
  });
  it('parámetros no válidos o sin posibilidad de dibujar', () => {
    const tipos = (g: string) => incidencias(ejecutar(`${PRE}G00 X1.1 Z0.2\n${g}`)).map((i) => i.tipo);
    expect(tipos('G76 X0.913 Z-0.85 K0.042 D0 F0.0714')).toContain('cicloInvalido');
    expect(tipos('G76 X0.913 Z-0.85 K-0.042 D0.01 F0.0714')).toContain('cicloInvalido');
    // P fuera de 1 a 4: manda el ajuste 232 (pág. 526), no es un error.
    expect(tipos('G76 X0.913 Z-0.85 K0.042 D0.01 F0.0714 P5')).not.toContain('cicloInvalido');
    const p5 = `${PRE}G00 X1.1 Z0.2\nG76 X0.913 Z-0.85 K0.042 D0.014 F0.0714 P5`;
    const pasadas = (cfg?: Record<string, string>) => deCiclo(ejecutar(p5, cfg), 'G76').filter((s) => s.tipo === 'rapido' && s.hasta.x < s.desde.x).length;
    expect(pasadas({ ajuste232: '3' })).toBeLessThan(pasadas());
    expect(tipos('G76 X0.913 Z-0.85 K0.042 D0.01 F0.0714 A121')).toContain('cicloInvalido');
    expect(tipos('G76 Z-0.85 K0.042 D0.01 F0.0714')).toContain('noSimulado');
    expect(tipos('G76 X0.913 K0.042 D0.01 F0.0714')).toContain('noSimulado');
    expect(tipos('G76 X0.913 Z-0.85 K0.042 D0.01')).toContain('cicloIncompleto');
    expect(tipos('G76 X0.913 Z-0.85 K0.042 D0.0000001 F0.0714')).not.toContain('cicloInvalido'); // el mínimo (ajuste 99) lo evita
  });
  it('ajuste 99 y ajuste 86 desde la configuración', () => {
    const base = `${PRE}M24\nG00 X1.1 Z0.2\nG76 X0.913 Z-0.85 K0.042 D0.001 F0.0714`;
    const sin = deCiclo(ejecutar(base), 'G76').filter((s) => s.tipo === 'lineal').length;
    const con = deCiclo(ejecutar(base, { ajuste99: '0.005' }), 'G76').filter((s) => s.tipo === 'lineal').length;
    expect(con).toBeLessThan(sin);
    const acabado = deCiclo(ejecutar(base, { ajuste86: '0.01' }), 'G76').filter((s) => s.tipo === 'lineal');
    expect(acabado.at(-1)!.hasta.x / 25.4).toBeCloseTo(0.4565, 4); // la última pasada llega a K
  });
});

describe('G81, G82 y G83 (págs. 409-413)', () => {
  it('G81: rápido a R, avance a Z y rápido a la Z inicial; modal: X nuevo repite', () => {
    const t = ejecutar(`${PRE}G00 X2. Z0.2\nG81 Z-1. R0.1 F0.005\nX1.\nG80`);
    expect(ruta(deCiclo(t, 'G81'))).toEqual(['r 1.0000 0.1000', 'l 1.0000 -1.0000', 'r 1.0000 0.2000', 'r 0.5000 0.1000', 'l 0.5000 -1.0000', 'r 0.5000 0.2000']);
  });
  it('G82: igual que G81 (la pausa P no mueve ejes); sin R es incompleto (D-060: el ejemplo del manual la omite)', () => {
    const t = ejecutar(`${PRE}G00 X2. Z0.2\nG82 Z-1. P1. R0.1 F0.005`);
    expect(ruta(deCiclo(t, 'G82'))).toEqual(['r 1.0000 0.1000', 'l 1.0000 -1.0000', 'r 1.0000 0.2000']);
    const sinR = ejecutar(`${PRE}G00 X2. Z0.2\nG82 Z-1. P1. F0.005`);
    expect(deCiclo(sinR, 'G82')).toHaveLength(0);
    expect(incidencias(sinR).some((i) => i.tipo === 'cicloIncompleto')).toBe(true);
  });
  it('O60831: G83 Z-1.5 Q0.25 R0.1 desde Z0.2: seis picoteos; vuelve a S', () => {
    const t = ejecutar(`${PRE}G00 X2. Z0.2\nG83 Z-1.5 F0.005 Q0.25 R0.1`);
    const l = deCiclo(t, 'G83').filter((s) => s.tipo === 'lineal').map((s) => (s.hasta.z / 25.4).toFixed(4));
    expect(l).toEqual(['-0.1500', '-0.4000', '-0.6500', '-0.9000', '-1.1500', '-1.4000', '-1.5000']);
    expect(ruta(deCiclo(t, 'G83')).at(-1)).toBe('r 1.0000 0.2000');
  });
  it('G83 con ajustes 52 y 22: sube a R+ajuste 52 y baja a la profundidad anterior+ajuste 22 (D-056)', () => {
    const t = ejecutar(`${PRE}G00 X2. Z0.2\nG83 Z-0.4 F0.005 Q0.25 R0.1`, { ajuste52: '0.05', ajuste22: '0.02' });
    expect(ruta(deCiclo(t, 'G83'))).toEqual(['r 1.0000 0.1000', 'l 1.0000 -0.1500', 'r 1.0000 0.1500', 'r 1.0000 -0.1300', 'l 1.0000 -0.3000'.replace('-0.3000', '-0.4000'), 'r 1.0000 0.2000']);
    expect(incidencias(t).some((i) => i.idDuda === 'D-056')).toBe(true);
  });
  it('G83 con I, J y K: 0.2, 0.15, 0.1, 0.1…', () => {
    const t = ejecutar(`${PRE}G00 X2. Z0.\nG83 Z-0.65 F0.005 I0.2 J0.05 K0.1 R0`);
    expect(deCiclo(t, 'G83').filter((s) => s.tipo === 'lineal').map((s) => (s.hasta.z / 25.4).toFixed(4))).toEqual(['-0.2000', '-0.3500', '-0.4500', '-0.5500', '-0.6500']);
  });
  it('G83 con Q negativo, Q con I, o sin Q ni I: inválido o no simulado', () => {
    const tipos = (g: string) => incidencias(ejecutar(`${PRE}G00 X2. Z0.2\n${g}`)).map((i) => i.tipo);
    expect(tipos('G83 Z-1. F0.005 Q-0.1 R0.1')).toContain('cicloInvalido');
    expect(tipos('G83 Z-1. F0.005 Q0.1 I0.2 R0.1')).toContain('cicloInvalido');
    expect(tipos('G83 Z-1. F0.005 R0.1')).toContain('noSimulado');
  });
  it('con C o Y (herramienta motorizada) no se simula el taladrado', () => {
    const t = ejecutar(`${PRE}G00 X2. Z0.2\nG81 Z-1. R0.1 F0.005 C90.`);
    expect(deCiclo(t, 'G81')).toHaveLength(0);
    expect(incidencias(t).some((i) => i.tipo === 'noSimulado' && i.detalle.includes('motorizada'))).toBe(true);
  });
  it('L repite el ciclo con un movimiento incremental', () => {
    const t = ejecutar(`${PRE}G00 X2. Z0.2\nG81 U-0.5 Z-1. R0.1 F0.005 L2`);
    expect(deCiclo(t, 'G81').filter((s) => s.tipo === 'lineal')).toHaveLength(2);
  });
});

describe('G90 (págs. 418-419)', () => {
  it('G90 X1.5 Z-1. desde X2. Z0.2: rápido en X, avance a Z, avance a X de S y rápido a Z de S', () => {
    const t = ejecutar(`${PRE}G00 X2. Z0.2\nG90 X1.5 Z-1. F0.01`);
    expect(ruta(deCiclo(t, 'G90'))).toEqual(['r 0.7500 0.2000', 'l 0.7500 -1.0000', 'l 1.0000 -1.0000', 'r 1.0000 0.2000']);
  });
  it('modal: un bloque con solo X repite desde la misma S; G00 lo cancela', () => {
    const t = ejecutar(`${PRE}G00 X2. Z0.2\nG90 X1.5 Z-1. F0.01\nX1.4\nG00 X3.\nX2.`);
    const s = deCiclo(t, 'G90');
    expect(s).toHaveLength(8);
    expect(ruta(s.slice(4, 8))).toEqual(['r 0.7000 0.2000', 'l 0.7000 -1.0000', 'l 1.0000 -1.0000', 'r 1.0000 0.2000']);
    // Tras G00 X3., el bloque «X2.» es un G00 modal: no repite el ciclo.
    expect(segmentos(t).filter((x) => x.deCiclo === undefined && x.tipo === 'rapido').length).toBeGreaterThan(0);
  });
  it('cónico con I: la entrada va I por encima del objetivo; U y W incrementales', () => {
    const t = ejecutar(`${PRE}G00 X2. Z0.2\nG90 U-0.5 W-1.2 I0.1 F0.01`);
    expect(ruta(deCiclo(t, 'G90'))).toEqual(['r 0.8500 0.2000', 'l 0.7500 -1.0000', 'l 1.0000 -1.0000', 'r 1.0000 0.2000']);
  });
  it('interior (X menor que la de S): el objetivo queda por debajo', () => {
    const t = ejecutar(`${PRE}G00 X1. Z0.2\nG90 X1.4 Z-1. F0.01`);
    expect(ruta(deCiclo(t, 'G90'))).toEqual(['r 0.7000 0.2000', 'l 0.7000 -1.0000', 'l 0.5000 -1.0000', 'r 0.5000 0.2000']);
  });
  it('en milímetros (G21)', () => {
    const t = ejecutar('G21 G18 G99\nG00 X50. Z5.\nG90 X40. Z-20. F0.2');
    expect(deCiclo(t, 'G90').map((s) => [s.hasta.x, s.hasta.z])).toEqual([[20, 5], [20, -20], [25, -20], [25, 5]]);
  });
  it('sin F, X ni Z: ciclo incompleto (E050); el avance F queda activo', () => {
    const t = ejecutar(`${PRE}G00 X2. Z0.2\nG90`);
    expect(incidencias(t).map((i) => i.tipo)).toContain('cicloIncompleto');
    expect(ejecutar(`${PRE}G00 X2. Z0.2\nG90 X1.5 Z-1. F0.01`).pasos.at(-1)!.despues.avance).toBe(0.01);
  });
  it('G90 con otro código del grupo 01 en el mismo bloque no se simula', () => {
    const t = ejecutar(`${PRE}G00 X2. Z0.2\nG90 G00 X1. Z0.`);
    expect(deCiclo(t, 'G90')).toHaveLength(0);
    expect(incidencias(t).some((i) => i.tipo === 'noSimulado')).toBe(true);
  });
});

describe('G92 (págs. 420-421)', () => {
  it('O60921: G92 X.980 Z-1.0 F0.0833 y pasadas siguientes con solo X (modal), con chaflán de salida', () => {
    const t = ejecutar(`${PRE}G00 X1.2 Z0.2\nG92 X.980 Z-1.0 F0.0833\nX.965\nX.899`);
    const s = deCiclo(t, 'G92');
    expect(s).toHaveLength(15);
    expect(ruta(s.slice(0, 5))).toEqual(['r 0.4900 0.2000', 'l 0.4900 -0.9167', 'l 0.5733 -1.0000', 'r 0.6000 -1.0000', 'r 0.6000 0.2000']);
    expect(s[1].pasoRosca).toBeCloseTo(mm(0.0833), 6);
    expect(ruta([s[5]])).toEqual(['r 0.4825 0.2000']);
    expect(ruta([s[10]])).toEqual(['r 0.4495 0.2000']);
  });
  it('M24 quita el chaflán y el roscado llega recto al objetivo', () => {
    const t = ejecutar(`${PRE}M24\nG00 X1.2 Z0.2\nG92 X.980 Z-1.0 F0.0833`);
    expect(ruta(deCiclo(t, 'G92'))).toEqual(['r 0.4900 0.2000', 'l 0.4900 -1.0000', 'r 0.6000 -1.0000', 'r 0.6000 0.2000']);
  });
  it('ajustes 95 y 96 por la configuración; G98 no marca el paso; cónica con I', () => {
    const t = ejecutar(`${PRE}G00 X1.2 Z0.2\nG92 X.980 Z-1.0 F0.1`, { ajuste95: '2', ajuste96: '30' });
    const s = deCiclo(t, 'G92');
    expect(s[1].hasta.z / 25.4).toBeCloseTo(-1 + 0.2, 4);
    expect(s[2].hasta.x / 25.4).toBeCloseTo(0.49 + 0.2 * Math.tan(Math.PI / 6), 4);
    expect(deCiclo(ejecutar('G20 G18 G98\nG00 X1.2 Z0.2\nG92 X.980 Z-1.0 F5.'), 'G92').every((x) => x.pasoRosca === undefined)).toBe(true);
    const c = deCiclo(ejecutar(`${PRE}M24\nG00 X1.2 Z0.2\nG92 X.980 Z-1.0 I-0.1 F0.1`), 'G92');
    expect(c[0].hasta.x / 25.4).toBeCloseTo(0.49 - 0.1, 4);
    expect(c[1].hasta.x / 25.4).toBeCloseTo(0.49, 4);
  });
  it('sin avance de roscado o con el objetivo en la Z de S: incompleto o no dibuja', () => {
    expect(incidencias(ejecutar(`${PRE}G00 X1.2 Z0.2\nG92 X.980 Z-1.0`)).map((i) => i.tipo)).toContain('cicloIncompleto');
    expect(deCiclo(ejecutar(`${PRE}G00 X1.2 Z0.2\nG92 X.980 Z0.2 F0.1`), 'G92')).toHaveLength(0);
  });
});

describe('G94 (págs. 421-422)', () => {
  it('G94 X0.5 Z-0.2 desde X2. Z0.2: rápido en Z al objetivo (más K), avance en X, avance a Z de S y rápido a X de S', () => {
    const t = ejecutar(`${PRE}G00 X2. Z0.2\nG94 X0.5 Z-0.2 F0.01`);
    expect(ruta(deCiclo(t, 'G94'))).toEqual(['r 1.0000 -0.2000', 'l 0.2500 -0.2000', 'l 0.2500 0.2000', 'r 1.0000 0.2000']);
  });
  it('con K cónico: la entrada está K por encima en Z (D-062) y es modal', () => {
    const t = ejecutar(`${PRE}G00 X2. Z0.2\nG94 X0.5 Z-0.2 K0.1 F0.01\nZ-0.3`);
    const s = deCiclo(t, 'G94');
    expect(ruta(s.slice(0, 2))).toEqual(['r 1.0000 -0.1000', 'l 0.2500 -0.2000']);
    expect(ruta(s.slice(4, 6))).toEqual(['r 1.0000 -0.2000', 'l 0.2500 -0.3000']);
    expect(incidencias(t).some((i) => i.idDuda === 'D-062')).toBe(true);
  });
});

describe('modalidad y otros dialectos', () => {
  it('G80 anula G90 (D-061); G01 también', () => {
    expect(deCiclo(ejecutar(`${PRE}G00 X2. Z0.2\nG90 X1.5 Z-1. F0.01\nG80\nX1.4`), 'G90')).toHaveLength(4);
    expect(deCiclo(ejecutar(`${PRE}G00 X2. Z0.2\nG90 X1.5 Z-1. F0.01\nG01 X1.4 F0.01\nX1.3`), 'G90')).toHaveLength(4);
  });
  it('los ciclos se dejan en el estado como ciclo activo y G80 lo limpia', () => {
    const t = ejecutar(`${PRE}G00 X2. Z0.2\nG92 X.9 Z-1. F0.1`);
    expect(t.pasos.at(-1)!.despues.ciclo?.codigo).toBe('G92');
    expect(ejecutar(`${PRE}G00 X2. Z0.2\nG92 X.9 Z-1. F0.1\nG80`).pasos.at(-1)!.despues.ciclo).toBeNull();
  });
  it('8055T: G33 con L lleva el paso de la rosca y el ciclo G86 el paso C, en mm', () => {
    const g33 = ejecutar('G90 G00 X20 Z5\nG33 Z-20 L2\nM30', {}, fagor);
    expect(segmentos(g33).find((s) => s.tipo === 'lineal')!.pasoRosca).toBe(2);
    const g86 = ejecutar('G90 G00 X30 Z5\nG86 X20 Z-20 I2 B0.5 C1.5 L0 Q0 R30 S0 D1\nM30', { cotaX: 'radio' }, fagor);
    const l = deCiclo(g86, 'G86').filter((s) => s.tipo === 'lineal');
    expect(l.length).toBeGreaterThan(0);
    expect(l.every((s) => s.pasoRosca === 1.5)).toBe(true);
  });
  it('el torno Haas sigue sin simular G73, G95, G184 y G186', () => {
    for (const c of ['G73', 'G95', 'G184', 'G186']) expect(haas.codigos.get(c)?.simulado, c).toBe(false);
    for (const c of ['G74', 'G75', 'G76', 'G81', 'G82', 'G83', 'G90', 'G92', 'G94']) {
      expect(haas.codigos.get(c)?.simulado, c).toBe(true);
      expect(haas.ciclos.get(c)?.terminaEn, c).toBe('puntoLlamada');
    }
  });
});
