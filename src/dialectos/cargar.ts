import type { IdDialecto } from '../nucleo/tipos';
import type { Dialecto, DialectoJSON } from './esquema';
import { REGISTRO } from './registro';

/** Convierte la forma JSON (listas) en la forma de trabajo (mapas por código). */
export function construirDialecto(j: DialectoJSON): Dialecto {
  return {
    id: j.id,
    nombre: j.nombre,
    tipo: j.tipo,
    sintaxis: j.sintaxis,
    codigos: new Map(j.codigos.map((c) => [c.codigo, c])),
    ciclos: new Map(j.ciclos.map((c) => [c.codigo, c])),
    configuracionMaquina: j.configuracionMaquina,
    estadoModal: j.estadoModal,
    interprete: j.interprete,
    ...(j.cabeceraSeguridad ? { cabeceraSeguridad: j.cabeceraSeguridad } : {}),
    convencionArco: j.convencionArco,
    ...(j.convencionArcoCentroAbsoluto ? { convencionArcoCentroAbsoluto: j.convencionArcoCentroAbsoluto } : {}),
    ...(j.expansores ? { expansores: j.expansores } : {}),
  };
}

/** Indica si el dialecto está registrado (existe en `registro.ts`). */
export function dialectoDisponible(id: IdDialecto): boolean {
  return REGISTRO[id] !== undefined;
}

/**
 * Devuelve el dialecto registrado con ese id. Si todavía no existe lanza un
 * error en español; use `dialectoDisponible` para comprobarlo antes.
 */
export function cargarDialecto(id: IdDialecto): Dialecto {
  const json = REGISTRO[id];
  if (!json) throw new Error(`El dialecto «${id}» no está disponible todavía.`);
  return construirDialecto(json);
}
