import { CABECERA_MINIMA } from './cabecera-seguridad';
import { CODIGOS_DE_INCIDENCIA, type Regla } from './regla';

/** Genera el texto de docs/REGLAS.md a partir del registro de reglas. */
export function generarCatalogo(reglas: Regla[]): string {
  const l: string[] = [];
  l.push('# Catálogo de reglas del validador', '');
  l.push('<!-- Generado por `npm run reglas`. No editar a mano. -->', '');
  l.push('## Reglas registradas', '');
  if (reglas.length === 0) {
    l.push('Todavía no hay reglas registradas (llegan en las tareas 1.14 a 1.18).', '');
  } else {
    l.push('| Código | Título | Gravedad | Controles | Tipos |', '|---|---|---|---|---|');
    for (const r of [...reglas].sort((a, b) => a.codigo.localeCompare(b.codigo))) {
      l.push(`| ${r.codigo} | ${r.titulo} | ${r.notaGravedad ?? r.gravedad} | ${r.controles ? r.controles.join(', ') : 'todos'} | ${r.tipos.join(', ')} |`);
    }
    l.push('');
  }
  l.push('## Cabecera de seguridad mínima (E100)', '');
  l.push(
    'Para revisión del profesor. En clase no se usa una cabecera concreta (decisión del profesor, 2026-12-10): esta lista se deduce del manual del 8055T, elemento a elemento. ' +
    'E100 (consejo) dice qué elementos faltan antes del primer movimiento. Los que ya avisa otra regla no se repiten en E100. ' +
    'Si el profesor fija una cabecera, se sustituye la constante `CABECERA_MINIMA` (src/validador/cabecera-seguridad.ts).', '',
  );
  l.push('| Elemento | Códigos | Propuesto | Cuándo | Qué hace el CNC si falta | El manual fija su valor al encender | Ejemplos del manual | Página | Lo avisa |', '|---|---|---|---|---|---|---|---|---|');
  for (const e of CABECERA_MINIMA) {
    const cuando = e.cuando === 'siempre' ? 'siempre' : 'si se usa G96';
    l.push(`| ${e.nombre} | ${e.codigos.join(', ')} | ${e.propuesto} | ${cuando} | ${e.siFalta} | ${e.porDefectoFijo ? 'sí' : 'no'} | ${e.ejemplosDelManual} | ${e.referencia.pagina} | ${e.avisaOtraRegla ?? 'E100'} |`);
  }
  l.push('');
  l.push('## Incidencias del intérprete y su código', '');
  l.push('| Incidencia | Códigos | Nota |', '|---|---|---|');
  for (const [tipo, v] of Object.entries(CODIGOS_DE_INCIDENCIA)) {
    l.push(`| ${tipo} | ${v.codigos.join(', ')} | ${v.nota} |`);
  }
  l.push('');
  return l.join('\n');
}
