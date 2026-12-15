import { describe, it, expect } from 'vitest';
import { cargarDialecto, construirDialecto } from '../../src/dialectos/cargar';
import { sintaxisHaas } from '../../src/dialectos/haas/sintaxis';
import { analizar } from '../../src/nucleo/parser';
import { interpretar, type Traza } from '../../src/nucleo/interprete';
import { fresaJSON } from './fixture-fresa';

/** Correcciones de la revisión de F4: macros y ciclos Haas. Págs. = marca `<!-- pág. N -->` de docs/manuales/md. */
const PENDIENTE = 'Comportamiento pendiente de validar en la máquina.';
const haasMacros = construirDialecto({ ...fresaJSON, sintaxis: sintaxisHaas('HAAS-FRESA') });
const fresa = cargarDialecto('haas-fresa');
const correr = (d: typeof haasMacros, lineas: string[]): Traza =>
  interpretar(analizar(lineas.join('\n'), d.sintaxis), d, { config: {}, toleranciaArco: 0.01, limiteBloques: 100000 });
const incs = (t: Traza) => t.pasos.flatMap((p) => p.incidencias);

describe('precedencia de AND/OR/XOR con relacionales (D-058, págs. 333-335)', () => {
  it('sin corchetes que los separen avisa con D-058 y sigue evaluando', () => {
    const t = correr(haasMacros, ['#1=1', '#2=2', '#3=2', 'IF [#1 AND #2 EQ #3] GOTO5', 'N5 M30']);
    const i = incs(t).filter((x) => x.idDuda === 'D-058');
    expect(i).toHaveLength(1);
    expect(i[0].tipo).toBe('pendienteValidar');
    expect(i[0].detalle).toContain(PENDIENTE);
    expect(i[0].detalle).toContain('corchetes');
    expect(t.completa).toBe(true);
  });
  it('con corchetes no avisa', () => {
    const t = correr(haasMacros, ['#1=1', '#2=2', '#3=2', 'IF [[#1 AND #2] EQ #3] GOTO5', 'N5 M30']);
    expect(incs(t).some((x) => x.idDuda === 'D-058')).toBe(false);
    const u = correr(haasMacros, ['#1=1', '#2=2', '#3=2', 'IF [#1 AND [#2 EQ #3]] GOTO5', 'N5 M30']);
    expect(incs(u).some((x) => x.idDuda === 'D-058')).toBe(false);
  });
  it('la aritmética sola no avisa', () => {
    const t = correr(haasMacros, ['#1=1+2*3', 'IF [#1 EQ 7] GOTO5', 'N5 M30']);
    expect(incs(t).some((x) => x.idDuda === 'D-058')).toBe(false);
  });
});

describe('L acotada en ciclos modales', () => {
  const prog = (l: string) => ['G20 G17 G90 G98', 'G00 G54 X2. Y-2.', 'S1000 M03', 'G43 H01 Z0.1', `G81 Z-0.5 R0.1 F15. L${l}`, 'M30'];
  it('L enorme es ciclo inválido y no cuelga', () => {
    const t = correr(fresa, prog('99999999'));
    expect(incs(t).some((x) => x.tipo === 'cicloInvalido' && x.detalle.includes('10000'))).toBe(true);
  });
  it('L fraccionaria o negativa es inválida', () => {
    for (const l of ['1.5', '-2']) expect(incs(correr(fresa, prog(l))).some((x) => x.tipo === 'cicloInvalido')).toBe(true);
  });
  it('L normal sigue funcionando', () => {
    expect(incs(correr(fresa, prog('3'))).some((x) => x.tipo === 'cicloInvalido')).toBe(false);
  });
});

describe('WHILE sin END', () => {
  it('detiene la ejecución en el WHILE aunque la condición sea verdadera', () => {
    const t = correr(haasMacros, ['#1=0', 'WHILE [#1 LT 3] DO1', '#1=#1+1', 'M30']);
    expect(t.completa).toBe(false);
    expect(incs(t).some((x) => x.tipo === 'destinoInexistente' && x.detalle.includes('END1'))).toBe(true);
    expect(t.pasos.some((p) => p.indiceBloque >= 2)).toBe(false);
  });
});

describe('variable de usuario sin valor en Haas (D-059, pág. 328)', () => {
  it('la parada lleva D-059', () => {
    const t = correr(haasMacros, ['#2=#5+1', 'M30']);
    const i = incs(t).find((x) => x.tipo === 'variableDesconocida');
    expect(i?.idDuda).toBe('D-059');
    expect(t.completa).toBe(false);
  });
});
