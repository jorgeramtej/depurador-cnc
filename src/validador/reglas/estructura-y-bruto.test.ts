import { describe, expect, it } from 'vitest';
import { contexto, contextoConBruto } from '../../../tests/validador/ayuda';
import { PROGRAMA_DE_CLASE } from '../../../tests/validador/programa-de-clase';
import { validar } from '../validar';

const HERRAMIENTAS = [{ numero: 1, radioPunta: 0.8, orientacion: 3 }, { numero: 2, radioPunta: 0.4, orientacion: 3 }];

describe('programa típico de clase: estructura, seguridad y bruto sin falsos positivos', () => {
  it('cero diagnósticos con TODAS las reglas del registro, con bruto y tabla de herramientas', () => {
    const ctx = { ...contextoConBruto(PROGRAMA_DE_CLASE), herramientas: HERRAMIENTAS };
    expect(validar(ctx).map((d) => `${d.codigo}@${d.rango.linea}`)).toEqual([]);
  });

  it('cero diagnósticos también sin bruto ni tabla de herramientas', () => {
    expect(validar(contexto(PROGRAMA_DE_CLASE)).map((d) => `${d.codigo}@${d.rango.linea}`)).toEqual([]);
  });

  it('el mismo programa con fallos de estructura y seguridad da cada regla una sola vez', () => {
    const malo = PROGRAMA_DE_CLASE
      .replace('; EJE ESCALONADO - PRACTICA 3\n', '')
      .replace(/ ; [^\n]*/g, '')
      .replace('G90 G71 G95 G40\n', '')
      .replace('G54\n', '')
      .replace('X46\nG00 X100 Z100\nM05', 'X46\nT1 D1\nM05') // cambio de herramienta recién terminado el acabado, sin retirar
      .replace('M30\n', '');
    const ds = validar({ ...contextoConBruto(malo), herramientas: HERRAMIENTAS });
    const codigos = ds.map((d) => d.codigo);
    expect([...codigos].sort()).toEqual(['E080', 'E081', 'E100', 'E101', 'E102']);
  });
});
