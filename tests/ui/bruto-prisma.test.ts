// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { formularioBruto } from '../../src/ui/configuracion/bruto';
import { ORIGENES, origenYDimensiones, prismaDesde } from '../../src/ui/configuracion/bruto-prisma';
import { crearAlmacen, estadoPorDefecto, guardarEstado, leerEstado } from '../../src/ui/estado-app';

describe('bruto prisma: dimensiones y origen', () => {
  it('esquina inferior izquierda: el material va de X0 Y0 a X+ Y+ y de Z-altura a Z0', () => {
    expect(prismaDesde({ x: 100, y: 60, z: 20 }, 'esquina-sw')).toEqual({ tipo: 'prisma', min: { x: 0, y: 0, z: -20 }, max: { x: 100, y: 60, z: 0 } });
  });
  it('centro de la cara superior y las otras esquinas', () => {
    expect(prismaDesde({ x: 100, y: 60, z: 20 }, 'centro')).toEqual({ tipo: 'prisma', min: { x: -50, y: -30, z: -20 }, max: { x: 50, y: 30, z: 0 } });
    expect(prismaDesde({ x: 100, y: 60, z: 20 }, 'esquina-ne')).toEqual({ tipo: 'prisma', min: { x: -100, y: -60, z: -20 }, max: { x: 0, y: 0, z: 0 } });
    expect(prismaDesde({ x: 100, y: 60, z: 20 }, 'esquina-se')?.min).toEqual({ x: -100, y: 0, z: -20 });
    expect(prismaDesde({ x: 100, y: 60, z: 20 }, 'esquina-nw')?.min).toEqual({ x: 0, y: -60, z: -20 });
  });
  it('rechaza dimensiones que no son positivas', () => {
    expect(prismaDesde({ x: 0, y: 60, z: 20 }, 'centro')).toBeUndefined();
    expect(prismaDesde({ x: 10, y: -1, z: 20 }, 'centro')).toBeUndefined();
    expect(prismaDesde({ x: 10, y: 1, z: Number.NaN }, 'centro')).toBeUndefined();
  });
  it('origenYDimensiones deshace prismaDesde para todos los orígenes', () => {
    for (const o of ORIGENES) {
      const p = prismaDesde({ x: 80, y: 40, z: 15 }, o.valor)!;
      expect(origenYDimensiones(p)).toEqual({ dim: { x: 80, y: 40, z: 15 }, origen: o.valor });
    }
  });
});

describe('formulario del bruto en la fresa', () => {
  const almacenFresa = () => crearAlmacen({ ...estadoPorDefecto(), dialecto: 'fagor-8055m' }, () => {});

  it('pide X, Y, Z con unidades en mm y ofrece los orígenes', () => {
    const caja = formularioBruto(almacenFresa());
    const etiquetas = [...caja.querySelectorAll('label')].map((l) => l.textContent);
    expect(etiquetas).toEqual(expect.arrayContaining(['Dimensión X (mm)', 'Dimensión Y (mm)', 'Altura Z (mm)']));
    expect(caja.querySelectorAll('select option')).toHaveLength(ORIGENES.length);
  });

  it('guarda un prisma con coma decimal y el origen elegido', () => {
    const almacen = almacenFresa();
    const caja = formularioBruto(almacen);
    (caja.querySelector('input[type=checkbox]') as HTMLInputElement).click();
    const [x, y, z] = [...caja.querySelectorAll('input.campo-texto')] as HTMLInputElement[];
    x!.value = '100,5'; x!.dispatchEvent(new Event('change'));
    y!.value = '60'; y!.dispatchEvent(new Event('change'));
    z!.value = '20'; z!.dispatchEvent(new Event('change'));
    const sel = caja.querySelector('select') as HTMLSelectElement;
    sel.value = 'centro'; sel.dispatchEvent(new Event('change'));
    expect(almacen.obtener().bruto).toEqual({ tipo: 'prisma', min: { x: -50.25, y: -30, z: -20 }, max: { x: 50.25, y: 30, z: 0 } });
  });

  it('el estado guardado con y sin prisma se lee (compatibilidad con estados antiguos)', () => {
    const p = prismaDesde({ x: 50, y: 50, z: 10 }, 'esquina-sw')!;
    guardarEstado({ ...estadoPorDefecto(), dialecto: 'fagor-8055m', bruto: p }, localStorage);
    expect(leerEstado(localStorage).bruto).toEqual(p);
    localStorage.setItem('depuradorCNC.v1', JSON.stringify({ dialecto: 'fagor-8055m' }));
    expect(leerEstado(localStorage).bruto).toBeUndefined();
  });

  it('el formulario del torno no cambia: pide los cuatro campos del cilindro', () => {
    const caja = formularioBruto(crearAlmacen(estadoPorDefecto(), () => {}));
    expect(caja.querySelectorAll('input.campo-texto')).toHaveLength(4);
    expect(caja.querySelector('select')).toBeNull();
  });
});
