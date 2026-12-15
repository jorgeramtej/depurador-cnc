import { paginaDe, referenciaDe } from '../paginas';
import { conFragmentosCambiados, ejemploSinErrores } from '../bloques';
import { rangoDelBloque } from '../mecanizado';
import type { Diagnostico, Regla } from '../regla';

/**
 * Herramienta seleccionada con T que no está en la tabla de herramientas que aporta el alumno.
 * Solo se comprueba si el alumno ha dado una tabla (`ctx.herramientas`): sin tabla, no se sabe
 * qué hay en la torreta. Se avisa una vez por número de herramienta.
 */
export const E032: Regla = {
  codigo: 'E032',
  titulo: 'Herramienta que no está en la tabla de herramientas',
  gravedad: 'aviso',
  controles: ['fagor-8055t', 'fagor-8055m'],
  tipos: ['torno', 'fresa'],
  comprobar(ctx) {
    if (ctx.herramientas.length === 0) return [];
    const ds: Diagnostico[] = [];
    const enTabla = new Set(ctx.herramientas.map((h) => h.numero));
    const avisadas = new Set<number>();
    for (const paso of ctx.traza.pasos) {
      const b = ctx.programa.bloques[paso.indiceBloque];
      const t = b?.palabras.find((p) => p.letra === 'T');
      const numero = paso.despues.herramienta;
      if (!b || !t || numero === null || enTabla.has(numero) || avisadas.has(numero)) continue;
      avisadas.add(numero);
      const lista = [...enTabla].sort((x, y) => x - y);
      const existente = lista[0];
      // Si el corrector llevaba el mismo número que la herramienta (T5 D5), se cambian los dos.
      const d = b.palabras.find((p) => p.letra === 'D' && p.valor.tipo === 'numero' && p.valor.valor === numero);
      const propuesto = conFragmentosCambiados(b.texto, [
        { ...t.rango, nuevo: `T${existente}` },
        ...(d ? [{ ...d.rango, nuevo: `D${existente}` }] : []),
      ]).trim();
      ds.push({
        codigo: 'E032',
        gravedad: 'aviso',
        rango: rangoDelBloque(b),
        indiceBloque: b.indice,
        que: `El bloque «${b.texto.trim()}» selecciona la herramienta T${numero}, que no está en tu tabla de herramientas (tienes: ${lista.map((n) => `T${n}`).join(', ')}).`,
        porque: `El CNC trabaja con una tabla de herramientas, donde cada herramienta tiene asociado su corrector con las dimensiones (${paginaDe(ctx.dialecto, 'herramienta')}). Una T que no esté en esa tabla no tiene dimensiones definidas. En tu tabla no aparece la T${numero}, así que o es una errata o falta darla de alta.`,
        como: `Revisa el número: puede ser una errata. Si la herramienta existe en tu ${ctx.dialecto.tipo === 'fresa' ? 'almacén' : 'torreta'}, añádela a la tabla de herramientas con sus dimensiones.`,
        ...(ejemploSinErrores(propuesto, ctx.dialecto) ? { ejemplo: propuesto } : {}),
        referencia: referenciaDe(ctx.dialecto, 'herramienta'),
      });
    }
    return ds;
  },
};
