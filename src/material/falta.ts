/**
 * Datos que faltan para saber qué material quita un corte. El modelo no se los inventa: ese
 * corte no quita nada y la interfaz enseña esta falta al alumno.
 */
export type MotivoFaltaMaterial = 'sinDiametro' | 'sinAncho' | 'sinTipo' | 'brocaSinDescribir' | 'fueraDeEje' | 'noCabe';

export interface FaltaMaterial {
  /** Número de la herramienta (T), o null si el programa corta sin haber elegido ninguna. */
  herramienta: number | null;
  motivo: MotivoFaltaMaterial;
  /** Frase para el alumno. */
  texto: string;
}

/** Texto para el alumno de una falta de material. */
export function textoFalta(motivo: MotivoFaltaMaterial, herramienta: number | null): string {
  const de = herramienta === null ? 'la herramienta' : `T${herramienta}`;
  switch (motivo) {
    case 'sinDiametro':
      return `Falta el diámetro de ${de}: lo que corta no se quita de la pieza.`;
    case 'sinAncho':
      return `Falta el ancho de la plaquita de ${de}: lo que corta no se quita de la pieza.`;
    case 'sinTipo':
      return `Falta el tipo de ${de} (exterior, interior, ranurar…): lo que corta no se quita de la pieza.`;
    case 'brocaSinDescribir':
      return `${herramienta === null ? 'La herramienta' : de} avanza por el eje (X0) y no es una broca descrita: falta el tipo broca y su diámetro, y ese corte no se quita de la pieza.`;
    case 'fueraDeEje':
      return `${herramienta === null ? 'La broca' : `La broca ${de}`} no está en el eje (X distinto de 0): ese agujero no se quita de la pieza.`;
    case 'noCabe':
      return `${herramienta === null ? 'La fresa' : `La fresa ${de}`} no cabe en un arco interior del perfil (el arco tiene menos radio que la fresa): ese arco no se quita de la pieza.`;
  }
}

export function crearFalta(motivo: MotivoFaltaMaterial, herramienta: number | null): FaltaMaterial {
  return { herramienta, motivo, texto: textoFalta(motivo, herramienta) };
}
