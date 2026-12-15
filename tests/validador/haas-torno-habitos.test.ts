import { describe, expect, it } from 'vitest';
import { depurar } from '../../src/validador/depurar';

const e050 = (...lineas: string[]) => depurar(['%', 'O1', 'G18 G21 G40 G99', 'T101', 'G97 S500 M03', ...lineas, 'M30', '%'].join('\n'), 'haas-torno').diagnosticos.filter((d) => d.codigo === 'E050');

describe('T del torno Haas (Tnnoo, pág. 219)', () => {
  it.each([['T202', 2, 2], ['T1203', 12, 3], ['T0100', 1, 0], ['T5', 5, null]])('%s: herramienta %s y corrector %s', (t, herramienta, corrector) => {
    const { contexto } = depurar(`%\nO1\n${t}\nM30\n%`, 'haas-torno');
    expect(contexto.traza.pasos.at(-1)!.despues).toMatchObject({ herramienta, corrector });
  });
});

describe('E050 en los ciclos del grupo 01 del torno Haas', () => {
  it('G92 S sin cotas: dice que el límite de rpm es G50', () => {
    const [d] = e050('G92 S2500');
    expect(d.como).toContain('G50 S');
    expect(d.ejemplo).toBe('G50 S2500');
  });
  it('G90 solo: dice que X y Z ya son absolutas', () => {
    const [d] = e050('G90', 'G00 X40. Z2.');
    expect(d.como).toContain('quita G90');
    expect(d.ejemplo).toBeUndefined();
    expect(d.porque).toContain('otro código del grupo 01');
  });
  it('F es modal: vale la de un bloque anterior en G90, pero no en la rosca', () => {
    const antes = ['G00 X40. Z2.', 'G01 Z1. F0.2', 'G00 X40. Z2.'];
    expect(e050(...antes, 'G90 X30. Z-20.')).toEqual([]);
    expect(e050('G00 X40. Z2.', 'G90 X30. Z-20.')[0].que).toContain('F');
    expect(e050(...antes, 'G92 X30. Z-20.')[0].que).toContain('F');
  });
});
