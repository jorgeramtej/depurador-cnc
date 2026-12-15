import { describe, expect, it } from 'vitest';
import type { EstadoPieza } from '../../../src/material/pieza';
import { crearFalta } from '../../../src/material/falta';
import { PiezaTorno } from '../../../src/material/torno';
import {
  AVISOS_MAXIMOS, TEXTO_INCIERTA_SIN_LINEA, TEXTO_SIN_BRUTO, avisoMaterial, lineaDeLaIncertidumbre, textoIncierta,
} from '../../../src/ui/material/avisos';
import { BARRA, lin, rap, trazaDe } from '../../material/ayuda';

const estado = (extra: Partial<EstadoPieza> = {}): EstadoPieza => ({ tipo: 'torno', pieza: new PiezaTorno(BARRA), faltas: [], incierta: false, version: 0, ...extra }) as EstadoPieza;

describe('avisoMaterial', () => {
  it('sin bruto dice que hay que definirlo, esté el conmutador como esté', () => {
    for (const mostrar of [true, false]) {
      const a = avisoMaterial({ hayBruto: false, mostrar, estado: null, lineaIncierta: null });
      expect(a.texto).toBe(TEXTO_SIN_BRUTO);
      expect(a.texto).toContain('Máquina y herramientas');
      expect(a.nota).toBe(true);
    }
  });

  it('sin nada que decir no hay aviso', () => {
    expect(avisoMaterial({ hayBruto: true, mostrar: true, estado: estado(), lineaIncierta: null }).texto).toBe('');
    expect(avisoMaterial({ hayBruto: true, mostrar: true, estado: null, lineaIncierta: null }).texto).toBe('');
  });

  it('con el conmutador apagado no se avisa de lo que falta', () => {
    const e = estado({ faltas: [crearFalta('sinDiametro', 3)] });
    expect(avisoMaterial({ hayBruto: true, mostrar: false, estado: e, lineaIncierta: null }).texto).toBe('');
  });

  it('las faltas llevan el texto del modelo del material', () => {
    const e = estado({ faltas: [crearFalta('sinDiametro', 3), crearFalta('sinAncho', 4)] });
    const a = avisoMaterial({ hayBruto: true, mostrar: true, estado: e, lineaIncierta: null });
    expect(a.texto).toContain('Falta el diámetro de T3');
    expect(a.texto).toContain('Falta el ancho de la plaquita de T4');
    expect(a.nota).toBe(false);
  });

  it('la posición desconocida dice desde qué línea, o sin la línea', () => {
    expect(avisoMaterial({ hayBruto: true, mostrar: true, estado: estado({ incierta: true }), lineaIncierta: 12 }).texto)
      .toBe('Desde la línea 12 no se conoce la posición de la herramienta: el material deja de actualizarse.');
    expect(avisoMaterial({ hayBruto: true, mostrar: true, estado: estado({ incierta: true }), lineaIncierta: null }).texto).toBe(TEXTO_INCIERTA_SIN_LINEA);
    expect(textoIncierta(7)).toContain('línea 7');
  });

  it('muestra como mucho unos pocos avisos y cuenta el resto', () => {
    const faltas = [1, 2, 3, 4, 5].map((n) => crearFalta('sinDiametro', n));
    const t = avisoMaterial({ hayBruto: true, mostrar: true, estado: estado({ faltas }), lineaIncierta: null }).texto;
    expect(t.match(/Falta el diámetro/g)).toHaveLength(AVISOS_MAXIMOS);
    expect(t).toContain('Y 2 avisos más.');
  });
});

describe('lineaDeLaIncertidumbre', () => {
  it('es la línea del primer corte de posición desconocida, sin contar los rápidos', () => {
    const traza = trazaDe([rap(2, 30, 2, 20), lin(2, 20, -5, 20), lin(-5, 20, -10, 20, { posicionIncierta: true }), lin(-10, 20, -20, 20, { posicionIncierta: true })]);
    // Un rápido incierto delante no cuenta.
    traza.pasos[0]!.segmentos[0]!.posicionIncierta = true;
    expect(lineaDeLaIncertidumbre(traza, (i) => 10 + i)).toBe(12);
    expect(lineaDeLaIncertidumbre(trazaDe([lin(2, 20, -5, 20)]), (i) => i)).toBeNull();
  });
});
