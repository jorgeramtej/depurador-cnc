import { describe, expect, it } from 'vitest';
import { contexto } from '../../../tests/validador/ayuda';
import { validar } from '../validar';
import { E040 } from './E040-compensacion-sin-entrada';
import { E041 } from './E041-compensacion-sin-salida';
import { E042 } from './E042-compensacion-sin-radio-de-punta';
import { E050 } from './E050-ciclo-incompleto';
import { E051 } from './E051-ciclo-incoherente';
import { E052 } from './E052-ciclo-modal-sin-anular';
import { E112 } from './E112-pendiente-de-validar';

const REGLAS_17 = [E040, E041, E042, E050, E051, E052, E112];

/**
 * Programa de clase con la sintaxis del 8055T: cabecera, herramienta T1 D1, contorneado con entrada G42 y salida G40
 * como el ejemplo de la pág. 349, un ciclo G81 y una rosca G86 (ejemplos de las págs. 376 y 394). Desde la tarea 1.18 lleva
 * un comentario, las unidades (G71) y el origen (G54): sin ellos, E102, E100 y E080 lo avisan con razón.
 */
const TIPICO = [
  '; CONTORNO CON COMPENSACION (ejemplo de la pag. 349)',
  'G90 G71 G95 G40',
  'G54',
  'G92 S2000',
  'G96 S180 M03',
  'T1 D1',
  'G00 X240 Z220',
  'G42 G01 X0 Z200 F0.2',
  'G03 X60 Z170 I0 K-30',
  'G01 Z120',
  'G02 X120 Z90 I30 K0',
  'G01 X160',
  'G40 G00 X240 Z220',
  'G00 X41 Z60',
  'G81 X10 Z50 Q30 R20 C4 L1 M1 F0.2',
  'G00 X50 Z10',
  'G86 X40 Z0 Q40 R-30 I4 B1 E0.3 D2 L0.2 C2 A0',
  'G00 X100 Z100',
  'M05',
  'M30',
].join('\n') + '\n';

describe('programa típico de clase: compensación y ciclos sin falsos positivos', () => {
  it('cero diagnósticos con las reglas de compensación y ciclos (con tabla de herramientas completa)', () => {
    const ctx = { ...contexto(TIPICO), herramientas: [{ numero: 1, radioPunta: 0.4, orientacion: 3 }] };
    expect(validar(ctx, REGLAS_17)).toEqual([]);
  });

  it('cero diagnósticos con todas las reglas del registro', () => {
    const ctx = { ...contexto(TIPICO), herramientas: [{ numero: 1, radioPunta: 0.4, orientacion: 3 }] };
    expect(validar(ctx).map((d) => `${d.codigo}@${d.rango.linea}`)).toEqual([]);
  });

  it('variante con G41 y con G40 en bloque propio tras un ciclo que ya anuló la compensación', () => {
    const p = 'T1 D1\nG00 X50 Z5\nG41 G01 X20 Z0 F0.2\nG01 Z-20\nG40 G00 X50\nG00 X41 Z60\nG81 X10 Z50 Q30 R20 C4 L1 M1 F0.2\nM30\n';
    expect(validar(contexto(p), REGLAS_17)).toEqual([]);
  });
});
