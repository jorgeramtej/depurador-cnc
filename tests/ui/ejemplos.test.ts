import { describe, expect, it } from 'vitest';
import { EJEMPLOS } from '../../src/ui/ficheros/ejemplos';
import { depurar } from '../../src/validador/depurar';
import { simularPieza } from '../../src/material/pieza';
import { estadoPorDefecto, guardarEstado, leerEstado } from '../../src/ui/estado-app';

describe('programas de ejemplo incluidos en la aplicación', () => {
  it('cada control con ejemplos tiene al menos tres limpios y uno con fallos', () => {
    for (const d of ['fagor-8055t', 'fagor-8055m', 'haas-torno', 'haas-fresa'] as const) {
      expect(EJEMPLOS.filter((e) => e.dialecto === d && !e.conFallos).length, d).toBeGreaterThanOrEqual(3);
      expect(EJEMPLOS.filter((e) => e.dialecto === d && e.conFallos).length, d).toBe(1);
    }
  });

  for (const e of EJEMPLOS.filter((x) => !x.conFallos)) {
    it(`«${e.titulo}» no da ningún error con el validador completo`, () => {
      const r = depurar(e.fuente, e.dialecto, e.contexto);
      expect(r.diagnosticos.filter((d) => d.gravedad === 'error').map((d) => `${d.codigo} L${d.rango.linea}`)).toEqual([]);
      // Solo los avisos o consejos que el propio ejemplo declara en su cabecera.
      for (const d of r.diagnosticos) expect(e.fuente.split('\n').slice(0, 8).join('\n')).toContain(d.codigo);
    });
  }

  it('cada ejemplo trae un bruto de su máquina y las herramientas que usa, sin datos que falten para dibujar la pieza', () => {
    for (const e of EJEMPLOS) {
      const torno = e.dialecto === 'fagor-8055t' || e.dialecto === 'haas-torno';
      expect(e.contexto.bruto.tipo, e.id).toBe(torno ? 'cilindro' : 'prisma');
      const { contexto } = depurar(e.fuente, e.dialecto, e.contexto);
      const fin = simularPieza(contexto.traza, e.contexto.bruto, e.contexto.herramientas).hasta(null);
      if (!e.conFallos) expect({ faltas: fin.faltas, incierta: fin.incierta }, e.id).toEqual({ faltas: [], incierta: false });
      // Con estos datos el ejemplo se puede guardar y volver a leer sin perder nada.
      const estado = { ...estadoPorDefecto(), dialecto: e.dialecto, fuente: e.fuente, ...e.contexto };
      const guardado = new Map<string, string>();
      const almacen = { getItem: (k: string) => guardado.get(k) ?? null, setItem: (k: string, v: string) => { guardado.set(k, v); } };
      guardarEstado(estado, almacen);
      expect(leerEstado(almacen), e.id).toMatchObject(e.contexto);
    }
  });

  it('el programa con fallos del 8055M da errores y avisos', () => {
    const e = EJEMPLOS.find((x) => x.conFallos && x.dialecto === 'fagor-8055m')!;
    const ds = depurar(e.fuente, e.dialecto).diagnosticos;
    expect(new Set(ds.map((d) => d.gravedad))).toContain('error');
    expect(new Set(ds.map((d) => d.gravedad))).toContain('aviso');
    expect(ds.length).toBeGreaterThanOrEqual(5);
  });

  it('los programas con fallos de Haas dan errores y avisos o consejos', () => {
    for (const d of ['haas-torno', 'haas-fresa'] as const) {
      const e = EJEMPLOS.find((x) => x.conFallos && x.dialecto === d)!;
      const ds = depurar(e.fuente, e.dialecto, e.dialecto === 'haas-torno' ? { bruto: { tipo: 'cilindro', diametro: 30, longitud: 60, zCara: 0, zAmarre: -60 } } : { bruto: { tipo: 'prisma', min: { x: 0, y: 0, z: -20 }, max: { x: 100, y: 60, z: 0 } } }).diagnosticos;
      expect(ds.some((x) => x.gravedad === 'error'), d).toBe(true);
      expect(ds.length, d).toBeGreaterThanOrEqual(4);
    }
  });

  it('el programa con fallos da varios diagnósticos de las tres gravedades', () => {
    const e = EJEMPLOS.find((x) => x.conFallos && x.dialecto === 'fagor-8055t')!;
    const ds = depurar(e.fuente, e.dialecto).diagnosticos;
    expect(new Set(ds.map((d) => d.gravedad))).toEqual(new Set(['error', 'aviso', 'consejo']));
    expect(ds.length).toBeGreaterThanOrEqual(5);
  });

  it('los ejemplos usan finales de línea LF', () => {
    for (const e of EJEMPLOS) expect(e.fuente).not.toContain('\r');
  });
});
