/** Textos comunes de los diagnósticos, con huecos `{nombre}` que rellena `texto`. */
export const TEXTOS = {
  pendiente: 'Comportamiento pendiente de validar en la máquina.',
  codigoNoValido: 'El código {codigo} no existe en el control {control}.',
  codigoNoValidoPorque: 'El control {control} no reconoce {codigo}, así que no sabría qué hacer con ese bloque.',
  falloRegla: 'La herramienta falló al comprobar la regla {codigo} ({titulo}).',
  falloReglaPorque: 'Se produjo un error interno: {detalle}. El resto de comprobaciones continúan, pero esta puede haberse quedado sin hacer.',
  falloReglaComo: 'Revise el programa a mano en lo que afecta a esta regla y comunique el fallo al profesor.',
} as const;

export type ClaveTexto = keyof typeof TEXTOS;

/**
 * Devuelve el texto común `clave` con los huecos rellenos. Un hueco sin valor
 * (o una clave inexistente) es un error de programación: lanza una excepción
 * para que los tests lo detecten enseguida.
 */
export function texto(clave: string, huecos: Record<string, string> = {}): string {
  if (!Object.prototype.hasOwnProperty.call(TEXTOS, clave)) throw new Error(`No existe el texto común «${clave}».`);
  const plantilla: string = TEXTOS[clave as ClaveTexto];
  return plantilla.replace(/\{(\w+)\}/g, (_, nombre: string) => {
    if (!Object.prototype.hasOwnProperty.call(huecos, nombre)) throw new Error(`Falta el hueco «${nombre}» del texto «${clave}».`);
    return huecos[nombre];
  });
}
