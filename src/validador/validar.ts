import { REGLAS } from './reglas';
import type { ContextoValidacion, Diagnostico, Regla } from './regla';
import { texto } from './textos';

export { texto } from './textos';

function aplicarLimitePendiente(d: Diagnostico): Diagnostico {
  if (!d.pendiente) return d;
  const frase = texto('pendiente');
  return {
    ...d,
    gravedad: d.gravedad === 'error' ? 'aviso' : d.gravedad,
    porque: d.porque.endsWith(frase) ? d.porque : `${d.porque} ${frase}`.trim(),
  };
}

function diagnosticoDeFallo(r: Regla, e: unknown): Diagnostico {
  const detalle = e instanceof Error ? e.message : String(e);
  return {
    codigo: 'E000',
    gravedad: 'aviso',
    rango: { linea: 1, colIni: 0, colFin: 1 },
    indiceBloque: 0,
    que: texto('falloRegla', { codigo: r.codigo, titulo: r.titulo }),
    porque: texto('falloReglaPorque', { detalle }),
    como: texto('falloReglaComo'),
  };
}

/**
 * Ejecuta las reglas aplicables al dialecto (por control y por tipo de máquina)
 * y devuelve los diagnósticos ordenados por línea, columna y orden de la regla.
 * Una regla que lanza una excepción no detiene la validación: da un E000.
 * Los diagnósticos `pendiente` salen como mucho como aviso, con el texto de pendiente.
 */
export function validar(ctx: ContextoValidacion, reglas: Regla[] = REGLAS): Diagnostico[] {
  const salida: { d: Diagnostico; orden: number }[] = [];
  reglas.forEach((r, orden) => {
    if ((r.controles && !r.controles.includes(ctx.dialecto.id)) || !r.tipos.includes(ctx.dialecto.tipo)) return;
    let ds: Diagnostico[];
    try {
      ds = r.comprobar(ctx);
    } catch (e) {
      ds = [diagnosticoDeFallo(r, e)];
    }
    for (const d of ds) salida.push({ d: aplicarLimitePendiente(d), orden });
  });
  salida.sort((a, b) => a.d.rango.linea - b.d.rango.linea || a.d.rango.colIni - b.d.rango.colIni || a.orden - b.orden);
  return salida.map((x) => x.d);
}
