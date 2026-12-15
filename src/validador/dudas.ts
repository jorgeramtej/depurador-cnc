/**
 * Resumen en una frase, para el alumno, de cada duda de docs/DUDAS.md en la que se apoya un ciclo
 * del 8055T (las que el intérprete da como `pendienteValidar`, y D-009 de G88). Un test comprueba que
 * cada id usado en los ciclos tiene aquí su frase y que existe en docs/DUDAS.md.
 */
export const RESUMEN_DUDAS: Readonly<Record<string, string>> = {
  'D-009': 'el manual no dice si en G88 el parámetro D es obligatorio o vale 0 cuando falta, como ocurre en G89',
  'D-010': 'el texto y las figuras del manual no coinciden en el eje del que se mide el ángulo de penetración A de G87',
  'D-013': 'las figuras del manual solo muestran mecanizados exteriores, y no dice cómo trabaja el ciclo con la herramienta por el interior de la pieza o hacia Z positivo',
  'D-014': 'el manual no dice si la distancia de seguridad D va en radios o en diámetros cuando las cotas están en diámetros',
  'D-015': 'el manual no dice qué hace el CNC cuando los parámetros C, D, I, L, M, E o J del ciclo son negativos',
  'D-016': 'el manual no dice en qué sentido (G02 o G03) se recorre el arco del perfil ni cómo trata los arcos poco habituales',
  'D-017': 'el manual no dice qué pasa en G83 cuando B no divide a I, con un retroceso H grande ni con valores negativos',
  'D-018': 'el manual no dice si, con F y H programadas a la vez, la pasada final de desbaste va antes que la de acabado',
  'D-019': 'el manual no da la fórmula exacta con la que se desplazan las pasadas según el ángulo de penetración A',
  'D-020': 'el manual no dice cómo es la salida de rosca que se programa con J',
  'D-021': 'el manual no dice qué punto de la cuchilla sigue la cota programada ni cómo se reparte la anchura de la cuchilla',
  'D-022': 'el manual no dice cómo se lee el perfil, cómo es la demasía con L y M distintas ni qué camino siguen los rápidos',
  'D-023': 'el manual no dice por dónde se entra y se sale de cada canal ni en qué orden se mecanizan varios canales',
  'D-024': 'el manual no da el número ni el reparto exacto de las pasadas de seguimiento de perfil',
  'D-025': 'el manual no dice qué hace el CNC con una función que no está en la lista de las permitidas dentro del perfil',
  'D-028': 'el manual no dice qué pasa cuando el último bloque de la parte que repite un RPT es un GOTO: si el salto cuenta como una repetición o si el RPT se abandona',
  'D-030': 'el manual no da los valores de INPOSW1 e INPOSW2, de los que depende a qué distancia del paso anterior se aproxima G83 en rápido entre pasos',
  'D-031': 'el manual no dice qué hace G69 cuando el paso reducido con R baja del mínimo L: si da error o sigue con pasos de valor L',
  'D-033': 'el manual no dice según qué ejes se separa la cuchilla en G86 (D y E) cuando el plano de trabajo no es G17',
  'D-034': 'el manual no da valor por defecto a la profundidad del ciclo y no dice si programarlo sin ella es un error',
  'D-035': 'el manual no dice qué tipo de roscado hace G84 si no se programa R',
  'D-037': 'el manual no dice en qué sentido se mide D en G69 ni cómo se hacen el retroceso H y la aproximación C tras cada paso',
  'D-038': 'el manual no describe cómo vuelve el eje a la profundidad anterior en el roscado con desalojo de G84',
  'D-040': 'el manual no dice si la máquina arranca con la compensación de longitud activa: depende del parámetro general ILCOMP, que la herramienta no conoce',
  'D-041': 'el manual no dice qué hace el CNC cuando el plano de referencia no queda entre el de partida y la profundidad de un ciclo',
  'D-045': 'el manual no dice qué letras lleva el primer bloque de la notación de dos bloques de G71; sin D se usa el ajuste 286, 0,100 pulgadas por defecto (pág. 534), pero esa profundidad puede estar cambiada en la máquina',
  'D-046': 'el manual no aclara el tipo (1 o 2) de G72: la frase sobre el ajuste 33 está truncada y los ejemplos llevan solo Z en el bloque P',
  'D-047': 'el manual solo da en las figuras el signo de U, W, I y K en cada cuadrante de G71, G72, G74, G75, G76, G90, G92 y G94, y el sentido de giro de G02',
  'D-049': 'el manual no dice si la fresa Haas arranca con G98 o con G99: sin ninguno programado se toma G98 (plano inicial)',
  'D-051': 'el manual de Haas no aclara si R es obligatoria en los ciclos de la fresa: la pág. 463 dice que sí, los listados de G81 a G89 (págs. 409-418) la marcan como opcional y los programas de ejemplo de las págs. 240-241 llevan G81 sin R',
  'D-052': 'el manual solo da en figuras la salida de G85, G86 y G89, y no dice si es en avance o en rápido',
  'D-053': 'el manual no aclara qué significan K y Q juntos en G73 ni cuánto retrocede entre picoteos',
  'D-056': 'el manual no da los ajustes 22 y 52 (fresa y torno), no describe la vuelta al picoteo ni dice desde dónde se miden R y Z con G91',
  'D-054': 'el manual no describe la retirada de 45° (valor del ajuste 287), el recorrido del remate, la vuelta a S, las pasadas con I y K ni el desbaste de tipo II de G71 y G72',
  'D-055': 'el manual no dice con palabras que tras G71 o G72 se salten los bloques P a Q; la herramienta lo hace porque lo muestran sus ejemplos',
  'D-057': 'el manual de Haas no dice qué hace el control con una M que no está en su lista, con un fragmento que no entiende, sin avance F, con un arco fuera de tolerancia, sin M30 ni con un G43 sin H',
  'D-058': 'el manual de Haas no da la precedencia de AND, OR y XOR frente a EQ, NE, GT, LT, GE y LE cuando no hay corchetes',
  'D-059': 'el manual de Haas dice que #0 es «indefinido o 0.0 según el contexto» y no aclara qué valor tiene una variable sin asignar',
  'D-060': 'el manual no dice a qué plano vuelven G81, G82 y G83 en el torno, qué hace G82 sin R ni G83 sin Q ni I',
  'D-061': 'el manual no dice qué conservan G90, G92 y G94 entre bloques ni si G80 los anula',
  'D-062': 'el texto de G94 pone K en X y su listado y su figura lo ponen en Z',
  'D-063': 'el manual no describe el chaflán de salida de G76 y G92, cómo sale el ciclo ni el paso con G98',
  'D-064': 'el manual no dice qué hace G76 sin P, el recorrido de P2 y P4, el lado del flanco con A ni el ajuste 86',
  'D-065': 'el manual no dice hacia dónde se separa D en G74 y G75, dónde acaban ni cuánto retrocede el picoteo',
  'D-066': 'los asteriscos y los obligatorios de G74, G75, G76, G81 y G82 no coinciden con sus ejemplos',
  'D-067': 'las figuras de G87 y G88 muestran enlaces redondeados, entrada y salida tangenciales y el sentido de J sin dar radios ni más detalle, y no se dice qué cambia con L negativa',
  'D-068': 'el texto de G87 mide I incremental desde el plano de partida y su figura (pág. 181) la acota desde el plano de referencia',
  'D-069': 'el manual no dice qué hace el CNC si la fresa no cabe en la cajera, si L es demasiado grande, si B, J o K valen 0 o si I no pasa de la superficie',
  'D-070': 'la figura F7.7 de G12 y G13 no muestra la entrada, la salida ni la vuelta al centro, no se dice dónde acaba la herramienta y D puede ser radio o diámetro',
  'D-071': 'el manual no dice qué paso usa G12 o G13 con K sin Q, qué hace L0 ni L con G90, si siguen en XY con G18 o G19, ni qué hace X o Y en su bloque',
  'D-072': 'el manual solo describe la T de cuatro cifras (Tnnoo) y no dice qué hace una T de una o dos',
  'D-039': 'el manual dice que G79 no admite más funciones en su bloque, pero no dice si el CNC da error o las ignora',
};

/** Frase de la duda; si no hay resumen, una genérica que remite a docs/DUDAS.md. */
export function resumenDeDuda(id: string): string {
  return RESUMEN_DUDAS[id] ?? `el manual no deja claro este detalle (está apuntado como ${id} en docs/DUDAS.md)`;
}
