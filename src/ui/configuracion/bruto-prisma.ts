import type { Bruto } from '../../validador/regla';

export type Prisma = Extract<Bruto, { tipo: 'prisma' }>;

/** Dónde está el origen de pieza (X0 Y0) en la cara superior del bruto; la cara superior es siempre Z0. */
export type OrigenPrisma = 'centro' | 'esquina-sw' | 'esquina-se' | 'esquina-nw' | 'esquina-ne';

export const ORIGENES: { valor: OrigenPrisma; etiqueta: string }[] = [
  { valor: 'esquina-sw', etiqueta: 'Esquina inferior izquierda de la cara superior (X0 Y0 Z0)' },
  { valor: 'esquina-se', etiqueta: 'Esquina inferior derecha de la cara superior' },
  { valor: 'esquina-nw', etiqueta: 'Esquina superior izquierda de la cara superior' },
  { valor: 'esquina-ne', etiqueta: 'Esquina superior derecha de la cara superior' },
  { valor: 'centro', etiqueta: 'Centro de la cara superior' },
];

export interface DimensionesPrisma { x: number; y: number; z: number }

/**
 * Bruto prismático en coordenadas de pieza a partir de sus dimensiones (mm) y de dónde queda el origen.
 * Z0 es la cara superior: el material va de Z−z a Z0. `undefined` si alguna dimensión no es positiva.
 */
export function prismaDesde(dim: DimensionesPrisma, origen: OrigenPrisma): Prisma | undefined {
  const { x, y, z } = dim;
  if (![x, y, z].every((n) => Number.isFinite(n) && n > 0)) return undefined;
  const minX = origen === 'centro' ? -x / 2 : origen === 'esquina-sw' || origen === 'esquina-nw' ? 0 : -x;
  const minY = origen === 'centro' ? -y / 2 : origen === 'esquina-sw' || origen === 'esquina-se' ? 0 : -y;
  return { tipo: 'prisma', min: { x: minX, y: minY, z: -z }, max: { x: minX + x, y: minY + y, z: 0 } };
}

/** Dimensiones y origen que corresponden a un prisma guardado (el origen más cercano de los ofrecidos; por defecto, esquina inferior izquierda). */
export function origenYDimensiones(p: Prisma): { dim: DimensionesPrisma; origen: OrigenPrisma } {
  const dim = { x: p.max.x - p.min.x, y: p.max.y - p.min.y, z: p.max.z - p.min.z };
  const cerca = (a: number, b: number): boolean => Math.abs(a - b) < 1e-6;
  const xCentro = cerca(p.min.x, -dim.x / 2), yCentro = cerca(p.min.y, -dim.y / 2);
  const origen: OrigenPrisma = xCentro && yCentro ? 'centro'
    : (cerca(p.max.x, 0) ? (cerca(p.max.y, 0) ? 'esquina-ne' : 'esquina-se') : (cerca(p.max.y, 0) ? 'esquina-nw' : 'esquina-sw'));
  return { dim, origen };
}
