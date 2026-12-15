import { analizar } from '../nucleo/parser';
import { interpretar, LIMITE_BLOQUES_POR_DEFECTO, type OpcionesInterprete } from '../nucleo/interprete';
import { cargarDialecto } from '../dialectos/cargar';
import type { IdDialecto } from '../nucleo/tipos';
import type { Bruto, ContextoValidacion, Diagnostico, Herramienta, Regla } from './regla';
import { validar } from './validar';

export interface OpcionesDepurar extends Partial<OpcionesInterprete> {
  bruto?: Bruto;
  herramientas?: Herramienta[];
  reglas?: Regla[];
}

export interface ResultadoDepurar { contexto: ContextoValidacion; diagnosticos: Diagnostico[] }

/** Atajo para la interfaz: analizar → interpretar → validar. */
export function depurar(fuente: string, idDialecto: IdDialecto, opciones: OpcionesDepurar = {}): ResultadoDepurar {
  const dialecto = cargarDialecto(idDialecto);
  const programa = analizar(fuente, dialecto.sintaxis);
  const toleranciaArco = opciones.toleranciaArco ?? 0.01;
  const traza = interpretar(programa, dialecto, {
    config: opciones.config ?? {},
    toleranciaArco,
    limiteBloques: opciones.limiteBloques ?? LIMITE_BLOQUES_POR_DEFECTO,
    ...(opciones.herramientas ? { herramientas: opciones.herramientas } : {}),
    ...(opciones.expansores ? { expansores: opciones.expansores } : {}),
  });
  const contexto: ContextoValidacion = {
    programa, dialecto, traza, herramientas: opciones.herramientas ?? [], toleranciaArco,
    ...(opciones.bruto ? { bruto: opciones.bruto } : {}),
  };
  return { contexto, diagnosticos: validar(contexto, opciones.reglas) };
}
