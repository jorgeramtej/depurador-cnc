// Contenido y maquetación de la hoja de pruebas. Lo genera herramientas/hoja-pruebas.mjs.
// Cada prueba: id, dudas que resuelve, título, programas, qué mirar y casillas. `ahora` es lo que hace hoy la herramienta.
const P = (id, dudas, titulo, programas, mira, opciones, ahora, extra = {}) => ({ id, dudas, titulo, programas, mira, opciones, ahora, ...extra });

export const MAQUINAS = [
  {
    clave: 'fagor-8055t', nombre: 'Torno Alecop Eclipse', control: 'Fagor 8055T', primero: 'la lectura de parámetros, T1, T2 y T5',
    leer: {
      titulo: 'Parámetros máquina: solo se leen, no se cambia nada', dudas: ['D-008', 'D-012', 'D-027'],
      filas: [['INCHES (general)', 'unidades al encender'], ['ISYSTEM (general)', 'cotas absolutas o incrementales'], ['IFEED (general)', 'avance por minuto o por vuelta'], ['IMOVE (general)', 'G00 o G01 al encender'], ['DFORMAT (eje X)', 'radios o diámetros']],
    },
    pruebas: [
      P('T1', ['D-008', 'D-027'], 'Movimiento sin G00 ni G01', ['T1-sin-g00-ni-g01'], 'Haz un RESET, simula el programa y mira el bloque X20 Z5.', ['Va en rápido', 'Va con avance', 'Da error'], 'no dibuja el movimiento y avisa', { prioridad: true }),
      P('T2', ['D-026'], 'M03 sin haber programado S', [], 'Tras un RESET, ejecuta en MDI «G97» y después «M03». Anota las rpm de la pantalla.', ['No gira', 'Gira a ______ rpm', 'Da error'], 'avisa y no supone ninguna velocidad', { prioridad: true, peligro: 'Es la única prueba que puede hacer girar el cabezal. Sin pieza, sin llave en el plato, puerta cerrada y la mano en la parada de emergencia.' }),
      P('T3', ['D-028'], 'GOTO al final de una repetición RPT', ['T3-rpt-goto'], 'Simula en bloque a bloque y cuenta cuántas veces pasa por N10.', ['1 vez y sigue en N40', '3 veces', 'Da error'], 'pasa 1 vez por N10 y sigue en N40'),
      P('T4', ['D-001', 'D-002', 'D-003', 'D-004', 'D-005', 'D-006', 'D-007'], 'Operaciones con parámetros', [], 'No mueve ejes. Ejecuta cada línea por separado (un error detiene las demás) y mira P100 en la tabla de parámetros globales. Antes, comprueba que P100 no lo usa otro programa. Anota el valor o el número de error.', [], 'no calcula ninguna de estas y lo avisa, salvo el AND', {
        tabla: ['(P100 = (3 EQ 3))', '(P100 = (3 EQ 4))', '(P100 = -7 MOD 4)', '(P100 = 7 MOD -4)', '(P100 = -8 EXP 0.5)', '(P100 = NOT 1)', '(P100 = NOT 0)', '(P100 = $FFFFFFFF AND $FFFFFFFE)', '(P100 = TAN 90)', '(P100 = ASIN 2)', '(P100 = ACOS 2)', '(P100 = ARG(0,0))', '(P100 = LOG 0)', '(P100 = LOG -1)', '(P100 = SQRT -1)', '(P100 = ROUND 2.5)', '(P100 = ROUND -2.5)', '(P100 = FIX -5.4)', '(P100 = FUP -5.4)', '(P100 = BCD -1)', '(P100 = BCD 12.5)', '(P100 = BIN 171)', '(P100 = BIN $AB)', '(P100 = EXP 1)', '(P100 = LN 2)'],
      }),
      P('T5', ['D-014', 'D-018'], 'G81: distancia D y orden de las pasadas finales', ['T5-g81'], 'a) En la primera retirada a 45°, ¿cuánto sube la cota X en pantalla? b) ¿Qué pasada final va primero, la de desbaste (F0.2) o la de acabado (H0.1)?', ['a) X sube 10 (D en radios)', 'a) X sube 5 (D en diámetros)', 'b) Primero F', 'b) Primero H'], 'X sube 10 (de 84,222 a 94,222) y primero va la de F', { prioridad: true }),
      P('T6', ['D-015'], 'G81 con C, L o D negativos', ['T6a-g81-c-negativa', 'T6b-g81-l-negativa', 'T6c-g81-d-negativa'], 'Anota en cada uno si da error (y su número) o qué dibuja.', ['a) C-2: ____________', 'b) L-1: ____________', 'c) D-1: ____________'], 'no dibuja ninguno de los tres y avisa'),
      P('T7', ['D-013'], 'G81 interior y hacia Z positivo', ['T7a-g81-interior', 'T7b-g81-hacia-z-mas'], 'a) ¿Lo acepta? ¿Las pasadas van de X pequeña a X grande? b) ¿Lo acepta? ¿Hacia dónde corta?', ['a) Error', 'a) Pasadas hacia X mayor', 'b) Error', 'b) Corta hacia Z mayor'], 'a) pasadas de X24 a X80; b) pasadas de X84 a X20, cortando hacia Z mayor'),
      P('T8', ['D-016'], 'G84: demasías y semicírculo', ['T8a-g84-demasias', 'T8b-g84-semicirculo'], 'a) Última pasada de desbaste junto al eje: anota su X y la Z donde acaba. b) ¿Dibuja el semicírculo o da error? Si lo dibuja, ¿hacia qué lado?', ['a) X ______ Z ______', 'b) Error', 'b) Arco hacia X mayor', 'b) Arco hacia X menor'], 'a) X1 Z42; b) no lo dibuja y avisa'),
      P('T9', ['D-017'], 'G83: último paso, H y C', ['T9a-g83-ultimo-paso', 'T9b-g83-retroceso'], 'a) ¿A qué Z llega el tercer paso? b) Tras el primer paso, ¿a qué Z retrocede y a qué Z va después en rápido?', ['a) Z-20', 'a) Z-24', 'b) Retrocede a Z ______', 'b) Va a Z ______'], 'a) Z-20; b) retrocede a Z4 y va a Z5'),
      P('T10', ['D-009', 'D-021'], 'G88: anchura de la cuchilla y D', ['T10a-g88-con-d', 'T10b-g88-sin-d'], 'Usa la simulación con funciones G y un corrector T1 D1 de ranurar con la anchura (NOSEW) rellena. a) Anota la Z de la primera y de la última penetración. b) ¿Lo acepta sin D?', ['Anchura: ______ mm', 'a) Primera Z ______', 'a) Última Z ______', 'b) Error', 'b) Lo acepta'], 'a) de Z0 a Z20, sin contar la anchura; b) avisa de que falta D'),
      P('T11', ['D-010', 'D-019'], 'G87: ángulo A', ['T11a-g87-a0', 'T11b-g87-a30'], 'Compara los dos. Con A30, anota la X a la que empieza a roscar cada pasada.', ['Las pasadas se desplazan en X', 'Se desplazan en Z', 'X: ______ ______ ______ ______ ______'], 'a) siempre X80; b) X81,732, 81,155, 80,577, 80,115 y 80'),
      P('T12', ['D-019', 'D-020'], 'G86: ángulo A y salida J', ['T12a-g86-a30', 'T12b-g86-a-30', 'T12c-g86-salida-j5'], 'a) y b) Anota la Z a la que empieza a roscar cada pasada. c) ¿Cómo es la salida desde Z-25?', ['a) Z: _____ _____ _____ _____ _____', 'b) Z: _____ _____ _____ _____ _____', 'c) Recta inclinada hasta X40 Z-30', 'c) Otra: ____________'], 'a) 0,866, 0,577, 0,289, 0,058 y 0; b) 0,866, -0,577, 0,289, -0,058 y 0; c) recta hasta X40 Z-30'),
      P('T13', ['D-022'], 'G68: demasías y perfil dentro del programa', ['T13a-g68-perfil-tras-m30', 'T13b-g68-perfil-en-medio', 'T13c-g68-l-negativa'], 'a) ¿En qué Z acaba la pasada de X40? b) Al terminar el ciclo, ¿recorre otra vez N10-N20 como movimientos? c) ¿Error o dibujo?', ['a) Z ______', 'b) Los recorre', 'b) Los salta', 'c) Error', 'c) Lo dibuja'], 'a) Z-16; b) los recorre y avisa; c) lo dibuja como L1 y avisa'),
      P('T14', ['D-023'], 'G68 con uno y con dos canales', ['T14-g68-canal', 'T14b-g68-dos-canales'], 'a) En el primero, ¿por dónde entra la herramienta al canal y por dónde sale? b) En el segundo, ¿qué canal hace primero?', ['a) Entra: ____________', 'a) Sale: ____________', 'b) Primero el de Z mayor', 'b) Primero el de Z menor'], 'entra y sale por la pasada que el canal dejó cortada; primero el de Z mayor'),
      P('T15', ['D-024'], 'G66: reparto de las pasadas', ['T15a-g66', 'T15b-g66-con-m', 'T15c-g66-sin-a'], 'a) Cuenta las pasadas y anota la X de arranque de cada una. b) ¿Cambia algo con M1? c) ¿Cambia algo sin A?', ['a) Pasadas: ____  X: ____ ____ ____ ____', 'b) ____________', 'c) ____________'], 'a) 3 pasadas, desde X28, X24 y X22; b) no lo dibuja; c) igual que a)'),
      P('T16', ['D-025'], 'G41 dentro del perfil de un G68', ['T16-g68-con-g41'], 'Usa la simulación con funciones G. ¿Da error o ignora el G41?', ['Error n.º ______', 'Lo ignora', 'Compensa el radio'], 'lo ignora y avisa'),
    ],
  },
  {
    clave: 'fagor-8055m', nombre: 'Fresadora Alecop Odisea', control: 'Fagor 8055M', primero: 'la lectura de parámetros, M1 y M12',
    leer: {
      titulo: 'Parámetros máquina: solo se leen, no se cambia nada', dudas: ['D-029', 'D-030', 'D-035', 'D-040', 'D-073'],
      filas: [['IPLANE', 'plano al encender'], ['INCHES', 'unidades'], ['ISYSTEM', 'absolutas o incrementales'], ['IFEED', 'tipo de avance'], ['IMOVE', 'G00 o G01 al encender'], ['ICORNER', 'esquina al encender'], ['ILCOMP', 'compensación de longitud al encender'], ['INPOSW1 (eje Z)', 'aproximación en G83'], ['INPOSW2 (eje Z)', 'aproximación en G83'], ['SREVM05', 'inversión del giro en G84'], ['STOPTAP', 'paradas en G84'], ['TOFFM06 (general)', 'cambio de herramienta con M06']],
    },
    pruebas: [
      P('M1', ['D-008', 'D-029'], 'Movimiento sin G00 ni G01', ['M1-sin-g00-ni-g01'], 'Haz un RESET, simula el programa y mira el bloque X20 Y5.', ['Va en rápido', 'Va con avance', 'Da error'], 'no dibuja el movimiento y avisa', { prioridad: true }),
      P('M2', ['D-034'], 'G81 sin profundidad I', ['M2-g81-sin-i'], '¿Da error?', ['Error n.º ______', 'Lo acepta; llega a Z ______'], 'dice que falta I y no dibuja el ciclo'),
      P('M3', ['D-032'], 'Con el ciclo activo: solo Z, o solo G98', ['M3-solo-z-solo-g98'], 'Simula en bloque a bloque. ¿Taladra otra vez en «Z10»? ¿Y en «G98»?', ['Z10 taladra', 'Z10 no taladra', 'G98 taladra', 'G98 no taladra'], 'con Z10 taladra otra vez y avisa; con G98 no taladra'),
      P('M4', ['D-036', 'D-039'], 'G79 sin ciclo y G79 con otra función', ['M4a-g79-sin-ciclo', 'M4b-g79-con-g98'], 'a) ¿Da error «G79 Z52»? b) ¿Da error «G79 G98 Z5»? Si no, ¿a qué Z vuelve en X20?', ['a) Error', 'a) No hace nada', 'b) Error', 'b) Vuelve a Z ______'], 'a) no hace nada; b) aplica los dos y vuelve a Z50'),
      P('M5', ['D-041'], 'Profundidad por encima de la referencia', ['M5-referencia-bajo-fondo'], '¿Da error o hace el recorrido de Z2 a Z5?', ['Error n.º ______', 'Va de Z2 a Z5', 'Otro: ____________'], 'lo dibuja de Z2 a Z5 y avisa'),
      P('M6', ['D-030'], 'G83: aproximación entre pasos', ['M6-g83'], 'Simula en bloque a bloque y anota hasta qué Z baja en rápido antes del 2.º y del 3.er paso.', ['2.º paso: Z ______', '3.er paso: Z ______'], 'Z-2 y Z-7 (1 mm antes del fondo anterior)'),
      P('M7', ['D-031'], 'G69: pasos menores que L', ['M7-g69-paso-minimo'], 'Anota la Z de cada paso.', ['Error n.º ______', 'Z: ____ ____ ____ ____ ____ ____ ____ ____ ____'], 'Z-6, -10, -13, -16, -19, -22, -25, -28 y -30'),
      P('M8', ['D-037'], 'G69 del manual (pág. 156)', ['M8-g69-manual-pag156'], 'Anota la Z de cada profundización y cuánto retrocede entre ellas.', ['Z: ____ ____ ____ ____ ____ ____ ____ ____ ____', 'Retrocesos: ____________'], 'Z-112, -121,6, -129,28, -135,424, -140,339, -144,271, -147,417, -150,417 y -152; retrocede 5 mm y, cada 2 pasos, hasta Z-98'),
      P('M9', ['D-035', 'D-038'], 'G84: sin R y con desalojo', ['M9a-g84-sin-r', 'M9b-g84-desalojo'], 'a) ¿Roscado normal o rígido? b) Anota las Z de cada pasada y cómo vuelve tras retroceder.', ['a) Normal', 'a) Rígido', 'a) Error', 'b) Z: ____ ____ ____ ____ ____ ____'], 'a) normal; b) Z1, sube a Z2, vuelve a Z1 y sigue hasta Z-3, y así hasta Z-8, todo en avance'),
      P('M10', ['D-033'], 'G86 en el plano G18', ['M10-g86-en-g18'], '¿En qué ejes se separa la cuchilla al llegar al fondo (D1, E1)?', ['En X y Z', 'En X e Y', 'Error n.º ______'], 'no dibuja la separación y avisa'),
      P('M11', ['D-028'], 'GOTO al final de una repetición RPT', ['M11-rpt-goto'], 'Simula en bloque a bloque y cuenta cuántas veces pasa por N10.', ['1 vez y sigue en N40', '3 veces', 'Da error'], 'pasa 1 vez por N10 y sigue en N40'),
      P('M12', ['D-067'], 'Cajeras G87 y G88: recorrido', ['M12a-g87-j-positiva', 'M12b-g87-j-l-negativas', 'M12c-g88'], 'Pon diámetro 10 en la tabla del control para la herramienta 1. En los tres: ¿hacia dónde sale la espiral y en qué sentido gira? ¿La pasada de acabado entra recta o en curva? ¿Cambia la esquina entre a) y b)?', ['a) Sale hacia X+', 'a) Sale hacia X-', 'a) Gira a derechas', 'a) Gira a izquierdas', 'b) Al revés que a)', 'b) Igual que a)', 'c) Gira a derechas', 'c) Gira a izquierdas', 'Acabado: entra recta', 'Acabado: entra en curva', 'Esquinas de b): ____________'], 'a) y c) salen hacia X+ y giran a derechas; b) al revés; la pasada de acabado entra recta y la esquina no cambia', { prioridad: true }),
      P('M13', ['D-068'], 'G87 con I incremental', ['M13-g87-incremental'], 'Con diámetro 10 en la tabla del control para la herramienta 1, ¿hasta qué Z baja?', ['Z0 (desde la partida)', 'Z-15 (desde la referencia)', 'Error n.º ______'], 'baja hasta Z0 y avisa'),
      P('M14', ['D-069'], 'Cajera más estrecha que la fresa y L demasiado grande', ['M14a-g88-fresa-grande', 'M14b-g88-l-grande'], 'Con diámetro 10 en la tabla del control para la herramienta 1, ¿da error cada uno? Si no, ¿qué dibuja?', ['a) Error n.º ______', 'a) Dibuja: ____________', 'b) Error n.º ______', 'b) Dibuja: ____________'], 'no dibuja ninguno y avisa'),
    ],
  },
  {
    clave: 'haas-torno', nombre: 'Torno Haas TL-1', control: 'Haas NGC', primero: 'la lectura de ajustes, L2, L3, L8 y L9',
    leer: {
      titulo: 'Ajustes: anota el valor antes de tocar nada', dudas: ['D-045', 'D-046', 'D-048', 'D-054'],
      filas: [['Ajuste 9', 'pulgadas o milímetros'], ['Ajuste 33', 'Fanuc o Haas'], ['Ajuste 285', 'X en diámetros o radios'], ['Ajuste 286', 'profundidad de pasada sin D'], ['Ajuste 287', 'retirada en G71 y G72'], ['Ajuste 22', 'retroceso en G74 y G75'], ['Ajustes 95 y 96', 'chaflán de salida de la rosca'], ['Ajustes 99 y 289', 'corte mínimo y acabado de la rosca'], ['Ajuste 232', 'P de G76 por defecto']],
    },
    pruebas: [
      P('L2', ['D-054', 'D-055'], 'G71 y G70: retirada y bloques P a Q', ['L2-g71-g70'], 'a) En cada retirada a 45°, ¿cuánto sube X? b) Entre el G71 y el G70, ¿recorre el perfil N10-N20? c) Repítelo con otro valor del ajuste 287 y anota si cambia a).', ['a) X sube ______', 'b) No lo recorre', 'b) Sí lo recorre', 'c) Cambia a ______'], 'X sube 3 (la D de 1,5 en radio) y no recorre el perfil entre los dos ciclos', { prioridad: true, restaurar: 'ajuste 287' }),
      P('L3', ['D-045'], 'G71 sin D y G71 en dos bloques', ['L3a-g71-sin-d', 'L3b-g71-dos-bloques'], 'a) ¿Qué profundidad de pasada usa? Compárala con el ajuste 286. b) ¿Acepta «G71 U1. R0.5»? ¿Con qué pasada?', ['a) Pasada: ______', 'b) Alarma n.º ______', 'b) Lo acepta; pasada: ______'], 'a) 2,54 mm en radio; b) avisa de que no simula esa forma', { prioridad: true }),
      P('L4', ['D-046'], 'G72: tipo 1 y tipo 2', ['L4a-g72-p-solo-z', 'L4b-g72-p-x-z'], 'Simula los dos con el ajuste 33 en Haas y luego en Fanuc. Anota si cambia el recorrido o si da alarma.', ['a) Haas: ________', 'a) Fanuc: ________', 'b) Haas: ________', 'b) Fanuc: ________'], 'a) pasadas hacia X menor cada 1,5 mm en Z; b) no lo dibuja y avisa', { restaurar: 'ajuste 33' }),
      P('L5', ['D-047'], 'Sentido de G02 y G03, y G71 interior', ['L5a-g02-g03', 'L5b-g71-interior'], 'a) ¿La primera esquina (G03) queda redondeada hacia fuera y la segunda (G02) hacia dentro? b) Con U-0.3, ¿el desbaste deja material en la pared, por dentro de X40?', ['a) Sí', 'a) Al revés', 'b) Sí, llega a X ______', 'b) Alarma n.º ______'], 'a) sí; b) llega a X39,7'),
      P('L6', ['D-054'], 'G71 con I y K, y tipo 2', ['L6a-g71-con-i-k', 'L6b-g71-tipo-2'], 'a) ¿Hace una pasada más, paralela al perfil? ¿A qué distancia? b) En el valle entre Z-14 y Z-32, ¿cómo sigue el perfil y cómo se retira?', ['a) ____________', 'b) ____________', 'b) Alarma n.º ______'], 'no dibuja ninguno de los dos y avisa'),
      P('L7', ['D-057'], 'Programas con fallos', ['L7a-sin-f', 'L7b-coma', 'L7c-arco-sin-centro', 'L7d-radio-pequeno', 'L7e-arco-001', 'L7f-arco-005', 'L7g-sin-m30'], 'Anota el número de alarma de cada uno, o «lo acepta».', ['a) sin F ______', 'b) coma ______', 'c) arco sin centro ______', 'd) radio pequeño ______', 'e) final a 0,01 ______', 'f) final a 0,05 ______', 'g) sin M30 ______'], 'avisa en todos menos en e)'),
      P('L8', ['D-060', 'D-066'], 'G81, G82 y G83: vuelta, sin R y sin Q', ['L8a-g81', 'L8b-g82-sin-r', 'L8c-g83-sin-q'], 'a) ¿A qué Z vuelve al terminar? b) ¿Da alarma sin R? c) ¿Da alarma sin Q? Si no, ¿cada cuánto picotea?', ['a) Z10', 'a) Z2', 'b) Alarma n.º ______', 'b) Baja en rápido a Z ______', 'c) Alarma n.º ______', 'c) Picotea cada ______'], 'a) vuelve a Z10; b) y c) no los dibuja y avisa', { prioridad: true }),
      P('L9', ['D-061'], 'G90 repetido y G80', ['L9-g90-repetido'], 'Simula en bloque a bloque. ¿«X26.» repite el ciclo? ¿Desde qué punto? Tras G80, ¿qué hace «X24.»?', ['X26 repite desde X32 Z2', 'X26 repite desde X ____ Z ____', 'X24 repite el ciclo', 'X24 va en rápido', 'X24 va con avance', 'Alarma n.º ______'], 'X26 repite desde X32 Z2; X24 no lo dibuja y avisa', { prioridad: true }),
      P('L10', ['D-062'], 'G94 con K', ['L10-g94-con-k'], '¿La cara sale inclinada? Anota dónde empieza y dónde acaba el corte.', ['Empieza en X ____ Z ____', 'Acaba en X ____ Z ____', 'Alarma n.º ______'], 'corta de X32 Z-2 a X10 Z0'),
      P('L11', ['D-063'], 'G92: chaflán de salida', ['L11a-g92-m23', 'L11b-g92-m24'], 'a) ¿Dónde empieza el chaflán de salida y dónde acaba? b) ¿Sale sin chaflán?', ['a) Empieza en Z ______', 'a) Acaba en X ____ Z ____', 'b) Sin chaflán', 'b) Con chaflán'], 'a) de X28 Z-18,5 a X31 Z-20; b) sin chaflán'),
      P('L12', ['D-064'], 'G76: P y A', ['L12a-g76-sin-p', 'L12b-g76-p1-a60', 'L12c-g76-p2-a60', 'L12d-g76-p4-a60'], 'Cuenta las pasadas de cada uno y mira si cada pasada empieza en la misma Z o se desplaza.', ['a) Pasadas ____', 'a) Alarma n.º ____', 'b) Pasadas ____ hacia Z+ / Z-', 'c) Pasadas ____ hacia Z+ / Z-', 'd) Pasadas ____ hacia Z+ / Z-'], 'a) 15 pasadas sin desplazarse; b) 15, cada una más hacia Z-, y la última acaba en Z-26; c) 15 y d) 4 sin desplazarse'),
      P('L13', ['D-065', 'D-066'], 'G74 y G75 con D', ['L13a-g74-sin-x', 'L13b-g75-sin-z'], 'Al llegar al fondo, ¿hacia dónde se separa? ¿Dónde acaba el ciclo? ¿Cuánto retrocede en cada picoteo?', ['a) Se separa hacia X ______', 'a) Acaba en X ____ Z ____', 'b) Se separa hacia Z ______', 'b) Acaba en X ____ Z ____', 'Retroceso ______', 'Alarma n.º ______'], 'a) se separa a X22 y acaba en X20 Z2; b) se separa a Z-14 y acaba en X32 Z-15; sin retroceso entre picoteos'),
      P('L14', ['D-072'], 'T con una sola cifra', ['L14-t1'], '¿Qué herramienta y qué corrector quedan activos tras T1?', ['Herramienta ____, corrector ____', 'Alarma n.º ______'], 'herramienta 1, sin cambiar el corrector'),
    ],
  },
  {
    clave: 'haas-fresa', nombre: 'Fresadora Haas TM-1P', control: 'Haas NGC', primero: 'la lectura de ajustes, F2, F6 y F8',
    leer: {
      titulo: 'Ajustes: anota el valor antes de tocar nada', dudas: ['D-049', 'D-056'],
      filas: [['Ajuste 9', 'pulgadas o milímetros'], ['Ajuste 22', 'retroceso en G73'], ['Ajuste 52', 'altura sobre R en G83'], ['Ajuste 56', 'M30 restablece los códigos G']],
    },
    pruebas: [
      P('F2', ['D-051'], 'G81 sin R y G82 sin P', ['F2a-g81-sin-r', 'F2b-g82-sin-p'], 'a) ¿Da alarma? Si no, ¿a qué Z baja en rápido? b) ¿Lo acepta?', ['a) Alarma n.º ______', 'a) Baja en rápido a Z ______', 'b) Alarma n.º ______', 'b) Lo acepta'], 'a) avisa de que falta R y no dibuja el ciclo; b) lo acepta', { prioridad: true, peligro: 'Nunca con movimiento real: no se sabe a qué altura se aproxima sin R.' }),
      P('F3', ['D-052'], 'Salida de G85, G86 y G89', ['F3a-g85', 'F3b-g86', 'F3c-g89'], 'Mira si sube del fondo a R con la línea de avance o con la de rápido.', ['G85: avance', 'G85: rápido', 'G86: avance', 'G86: rápido', 'G89: avance', 'G89: rápido'], 'G85 y G89 en avance; G86 en rápido'),
      P('F4', ['D-053'], 'G73 con K y Q', ['F4-g73-k-q'], '¿Cuántos picoteos hace y cuándo vuelve a R?', ['Picoteos: ______', 'Vuelve a R en Z ______', 'Alarma n.º ______'], 'no lo dibuja y avisa'),
      P('F5', ['D-056'], 'Ajustes 22 y 52, G91 y G84 con Q', ['F5a-g83', 'F5b-g73', 'F5c-g81-incremental', 'F5d-g84-con-q'], 'a) ¿Hasta qué Z sube entre pasos y hasta qué Z vuelve en rápido? Repítelo con otro ajuste 52. b) ¿Cuánto retrocede? Repítelo con otro ajuste 22. c) Desde Z20, ¿a qué Z está R y a qué Z el fondo? d) ¿Picotea cada 4 mm?', ['a) Sube a Z ______', 'a) Vuelve a Z ______', 'b) Retrocede ______', 'c) R en Z ____ y fondo en Z ____', 'd) Picotea', 'd) De una vez'], 'a) sube a Z2 y vuelve al fondo anterior (ajustes a 0); b) 0; c) R en Z2 y fondo en Z-10; d) de una vez', { restaurar: 'ajustes 22 y 52' }),
      P('F6', ['D-049'], 'Ciclo sin G98 ni G99', ['F6-g81-sin-g98-g99'], 'Apaga y enciende antes de simular. Tras el primer agujero, ¿a qué Z sube?', ['Z50 (como G98)', 'Z2 (como G99)'], 'sube a Z50 y avisa', { prioridad: true }),
      P('F7', ['D-057'], 'Programas con fallos', ['F7a-g43-sin-h', 'F7b-circulo-con-r'], 'Anota el número de alarma de cada uno, o qué hace.', ['a) G43 sin H ____________', 'b) círculo con R ____________'], 'avisa en los dos'),
      P('F8', ['D-070'], 'G12 y G13: entrada, salida y corrector D', ['F8a-g13-d01', 'F8b-g12-d00'], 'Anota antes el valor del corrector D01 y el ajuste 40 (radio o diámetro). ¿Cómo entra en el primer círculo? ¿Dónde acaba? ¿Qué radio tiene el último círculo del centro de la fresa?', ['D01 = ______ ; ajuste 40 = ______', 'Entra en recta', 'Entra en curva', 'Acaba en el centro', 'Acaba en X ____ Y ____', 'a) Radio final ______', 'b) Radio ______'], 'entra en recta hacia X+ y acaba en el centro; con una fresa de 10, a) radio 15; b) radio 10', { prioridad: true }),
      P('F9', ['D-071'], 'G12 en casos que el manual no explica', ['F9a-g12-k-sin-q', 'F9b-g12-g90-l2', 'F9c-g12-l0', 'F9d-g12-con-x'], 'a) ¿Da alarma? b) ¿Repite a la misma Z? c) ¿Hace algo? d) ¿Va antes a X30 Y30?', ['a) Alarma n.º ______', 'a) Paso ______', 'b) Misma Z', 'b) Baja a Z ______', 'c) No hace nada', 'c) Hace el círculo', 'd) Va a X30 Y30', 'd) Lo ignora', 'd) Alarma n.º ______'], 'a) y c) no los dibuja y avisa; b) repite a la misma Z; d) no se mueve a X30 Y30'),
    ],
  },
  {
    clave: 'haas-macros', nombre: 'Macros de Haas', control: 'en una de las dos Haas', primero: 'X3 y X4',
    intro: 'Basta con hacerlas en una de las dos máquinas. Estos programas no mueven ejes ni giran el husillo: solo calculan. El resultado queda en la variable #801 (la pantalla puede llamarla #10801). Anota su valor antes de empezar y comprueba que no la usa otro programa, porque estas pruebas la sobrescriben. Si en modo gráfico no cambia, ejecútalos en modo memoria.',
    pruebas: [
      P('X3', ['D-058'], 'Orden de AND y EQ', ['X3a-and-eq-2', 'X3b-and-eq-0'], 'Mira #801: 1 es que no ha saltado; 2, que sí.', ['a) #801 = ______', 'b) #801 = ______'], 'a) 2; b) 1. Otro resultado indica que la máquina lee [#1 AND #2] EQ #3', { prioridad: true }),
      P('X4', ['D-059'], 'Variable sin asignar', ['X4-sin-asignar'], '¿Da alarma o suma como si #5 valiera 0?', ['#801 = 1 (vale 0)', 'Alarma n.º ______', '#801 = ______'], 'se detiene en ese bloque y avisa', { prioridad: true }),
      P('X2', ['D-044'], 'Cero y variable vacía en un IF', ['X2a-cero-y-vacia', 'X2b-if-vacia'], 'Mira #801: 1 es que no ha saltado; 2, que sí.', ['a) #801 = ______', 'b) #801 = ______', 'Alarma n.º ______'], 'se detiene en el IF y avisa'),
      P('X1', ['D-043'], 'Funciones en casos límite', ['X1a-tan90', 'X1b-sqrt-negativo', 'X1c-round-negativo', 'X1d-atan-negativo', 'X1e-atan-dos', 'X1f-mod-negativo', 'X1g-or-negativo'], 'Anota #801 o el número de alarma de cada uno.', ['a) ________', 'b) ________', 'c) ________', 'd) ________', 'e) ________', 'f) ________', 'g) ________'], 'no calcula ninguna y avisa'),
    ],
  },
];

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const CSS = `
@page { size: A4; margin: 14mm 13mm 15mm; @bottom-right { content: counter(page) " / " counter(pages); font: 8pt "Segoe UI", sans-serif; } }
* { box-sizing: border-box; }
body { font: 10pt/1.4 "Segoe UI", system-ui, sans-serif; color: #111; background: #fff; margin: 0 auto; max-width: 196mm; padding: 8mm 5mm; }
h1 { font-size: 21pt; line-height: 1.15; margin: 0 0 3mm; } h2 { font-size: 16pt; margin: 0 0 1mm; } h3 { font-size: 11pt; margin: 0; }
p { margin: 0 0 2mm; } ul, ol { margin: 0 0 3mm; padding-left: 5mm; } li { margin-bottom: 1mm; }
.maquina { break-before: page; } .sub { color: #444; margin-bottom: 4mm; }
.ficha { display: grid; grid-template-columns: 1fr 1fr; gap: 3mm 6mm; margin: 0 0 5mm; } .ficha div { border-bottom: .3mm solid #555; padding-bottom: 5mm; font-size: 9pt; } .ficha .ancho { grid-column: 1 / -1; padding-bottom: 10mm; }
table { width: 100%; border-collapse: collapse; margin: 2mm 0 5mm; } td, th { border: .25mm solid #888; padding: 1.2mm 2mm; text-align: left; font-size: 9pt; } th { background: #eee; } .hueco { width: 34%; }
.prueba { border: .35mm solid #333; margin: 0 0 4mm; break-inside: avoid; }
.cab { display: flex; gap: 3mm; align-items: baseline; padding: 1.5mm 3mm; background: #eee; border-bottom: .25mm solid #333; } .cab b { font-size: 12pt; } .cab span { margin-left: auto; font-size: 8pt; text-align: right; }
.primero { border: .3mm solid #111; padding: 0 1.5mm; font-weight: 600; font-style: normal; margin-right: 2mm; }
.cuerpo { padding: 2.5mm 3mm; } .programas { display: flex; flex-wrap: wrap; gap: 3mm; margin: 0 0 2.5mm; } .programas > div { flex: 1 1 52mm; }
pre { font: 8.2pt/1.35 Consolas, monospace; margin: .5mm 0 0; padding: 1.5mm 2mm; border: .25mm solid #aaa; white-space: pre-wrap; } .nombre { font-size: 8pt; overflow-wrap: anywhere; }
.casillas { display: flex; flex-wrap: wrap; gap: 1.5mm 6mm; margin: 1.5mm 0 2mm; } .casillas span::before { content: ""; display: inline-block; width: 3.2mm; height: 3.2mm; border: .3mm solid #111; margin-right: 1.5mm; vertical-align: -.4mm; }
.ahora { font-size: 8.8pt; color: #333; } .peligro { border: .5mm solid #111; padding: 1.5mm 2mm; font-weight: 600; } .notas { border-bottom: .25mm solid #888; height: 7mm; font-size: 8.5pt; color: #444; }
.expr { columns: 2; column-gap: 5mm; margin: 2mm 0; } .expr div { display: flex; gap: 2mm; font: 8.4pt Consolas, monospace; padding-top: 2mm; break-inside: avoid; white-space: nowrap; } .expr i { flex: 1; border-bottom: .25mm solid #888; }
@media print { body { padding: 0; max-width: none; } .cab, th { print-color-adjust: exact; } }`;

const letra = (n) => /^[A-Z]\d+([a-z])-/.exec(n)?.[1] ?? '';

// Número de programa de cada prueba de las Fagor (el 8055 identifica los programas por número): 9001… en el torno y
// 9101… en la fresa, en el orden de la hoja, para no pisar los programas de los alumnos.
const USB_FAGOR = { 'fagor-8055t': { inicio: 9001, ext: 'pit' }, 'fagor-8055m': { inicio: 9101, ext: 'pim' } };
const NUMEROS = Object.fromEntries(MAQUINAS.filter((m) => USB_FAGOR[m.clave]).flatMap((m) =>
  m.pruebas.flatMap((p) => p.programas).map((n, i) => [n, USB_FAGOR[m.clave].inicio + i])));

function htmlPrueba(p, progs) {
  const programas = p.programas.map((n) => `<div><span class="nombre">${letra(n) ? `<b>${letra(n)})</b> ` : ''}${n}.nc${NUMEROS[n] ? ` · nº ${NUMEROS[n]}` : ''}</span><pre>${esc(progs[n].trimEnd())}</pre></div>`).join('');
  return `<section class="prueba"><div class="cab"><b>${p.id}</b><h3>${esc(p.titulo)}</h3><span>${p.prioridad ? '<em class="primero">Primero</em>' : ''}${p.dudas.join(', ')}</span></div><div class="cuerpo">
${p.peligro ? `<p class="peligro">${esc(p.peligro)}</p>` : ''}${programas ? `<div class="programas">${programas}</div>` : ''}
<p>${esc(p.mira)}</p>${p.tabla ? `<div class="expr">${p.tabla.map((t) => `<div>${esc(t)}<i></i></div>`).join('')}</div>` : ''}
${p.opciones.length ? `<div class="casillas">${p.opciones.map((o) => `<span>${esc(o)}</span>`).join('')}</div>` : ''}
<p class="ahora"><b>La herramienta, hoy:</b> ${esc(p.ahora)}.</p>${p.restaurar ? `<p><b>Al terminar, devuelve a su valor: ${esc(p.restaurar)}.</b></p>` : ''}<div class="notas">Notas:</div></div></section>`;
}

function htmlMaquina(m, progs) {
  const inicio = m.leer ? `<div class="ficha"><div>Fecha</div><div>Versión de software del control</div><div>Recorridos de los ejes</div><div>Revoluciones máximas</div><div class="ancho">Códigos G activos en pantalla recién encendida, antes de tocar nada</div></div>
<h3>${esc(m.leer.titulo)}</h3><table><tr><th>Nombre</th><th>Qué fija</th><th class="hueco">Valor leído</th></tr>${m.leer.filas.map(([a, b]) => `<tr><td>${esc(a)}</td><td>${esc(b)}</td><td></td></tr>`).join('')}</table>` : `<p>${esc(m.intro)}</p>`;
  return `<section class="maquina"><h2>${esc(m.nombre)}</h2><p class="sub">${esc(m.control)}. Si tienes poco tiempo, haz primero ${esc(m.primero)}.</p>${inicio}${m.pruebas.map((p) => htmlPrueba(p, progs)).join('\n')}</section>`;
}

const PORTADA = `<h1>Hoja de pruebas en máquina</h1>
<p>Estas pruebas resuelven los puntos que los manuales no dejan claros (las dudas D-NNN de <code>docs/DUDAS.md</code>). No hace falta hacerlas todas ni en un solo día: cada una es independiente, y las marcadas «Primero» son las que más afectan a lo que ven los alumnos.</p>
<h2>Antes de empezar</h2>
<ol><li><b>Todo en simulación gráfica, sin mover los ejes.</b> Los programas contienen fallos a propósito y cotas que no son de ninguna pieza: no los ejecutes mecanizando. Las excepciones son T2, T4 y las de macros, y cada una lo explica.</li>
<li>En las Haas, el modo gráfico se abre con [GRÁFICOS] y se ejecuta con [INICIO DE CICLO]; la máquina no se mueve. El manual avisa de que no simula todas las funciones: si algo no se ve, anótalo así.</li>
<li>En las Fagor, usa la simulación en <b>recorrido teórico</b>, o en <b>funciones G</b> cuando la prueba lo pida. Ninguna de las dos mueve los ejes ni manda las M, S y T a la máquina. <b>No uses «Plano principal», «Rápido» ni «Rápido [S=0]»: mueven los ejes</b> (y las dos primeras, el cabezal). Evita también «Funciones G, M, S, T»: manda la T a la máquina, y en el torno puede girar la torreta (manual de operación del 8055, pp. 49-51 impresas).</li>
<li>Pasos en las Fagor: teclea el programa en Editar (son cortos) o cópialo a la memoria desde Utilidades; luego [MAIN MENU], Simular, elige el programa y el tipo de simulación, define en Gráficos la zona a visualizar y pulsa [MARCHA]. Con «Bloque a bloque» cada [MARCHA] ejecuta una línea. [RESET], con el programa parado, devuelve las condiciones iniciales.</li>
<li>Haz una foto de la pantalla con el recorrido: vale más que una descripción. Pon en el nombre el número de la prueba.</li>
<li>Si sale un error, anota el número y el texto exacto.</li>
<li>Si una prueba pide cambiar un ajuste, anota antes su valor y devuélvelo al terminar.</li>
<li>No pruebes códigos M que no conozcas: pueden accionar algo de la máquina. Por eso esa parte de D-057 no tiene prueba.</li></ol>
<h2>Cómo se rellena</h2>
<p>Marca la casilla o escribe el valor. «La herramienta, hoy» dice lo que hace el programa mientras la duda sigue abierta: si la máquina hace lo mismo, basta con escribir «igual». Los programas están en <code>docs/hoja-de-pruebas/programas</code>, en una carpeta por máquina, para no copiarlos a mano. Si los copias, ten en cuenta que un bloque largo puede ocupar dos líneas en el papel.</p>
<p>Cuando la tengas, pásame las fotos de las hojas y de las pantallas, aunque falten pruebas.</p>
<table><tr><th>Máquina</th><th>Pruebas</th><th>Primero</th></tr>${MAQUINAS.map((m) => `<tr><td>${esc(m.nombre)} (${esc(m.control)})</td><td>${m.pruebas.length}</td><td>${esc(m.primero)}</td></tr>`).join('')}</table>`;

export function generar({ raiz, PROGRAMAS, dudasMd, writeFileSync, mkdirSync, rmSync, join }) {
  // Cada duda abierta tiene que estar en la hoja, y cada programa, usado una vez.
  const abiertas = [...dudasMd.matchAll(/^## (D-\d{3}) · (.*)$/gm)].filter((m) => !/resuelta\s*$/.test(m[2])).map((m) => m[1]);
  const cubiertas = new Set(MAQUINAS.flatMap((m) => [...(m.leer?.dudas ?? []), ...m.pruebas.flatMap((p) => p.dudas)]));
  const faltan = abiertas.filter((d) => !cubiertas.has(d));
  const sobran = [...cubiertas].filter((d) => !abiertas.includes(d));
  if (faltan.length || sobran.length) throw new Error(`Dudas sin prueba: ${faltan}; dudas cerradas o inexistentes: ${sobran}`);
  for (const m of MAQUINAS) {
    const usados = m.pruebas.flatMap((p) => p.programas).sort().join();
    if (usados !== Object.keys(PROGRAMAS[m.clave]).sort().join()) throw new Error(`Programas de ${m.clave} sin usar o inexistentes`);
  }
  const carpeta = join(raiz, 'docs', 'hoja-de-pruebas');
  rmSync(join(carpeta, 'programas'), { recursive: true, force: true });
  for (const [clave, lista] of Object.entries(PROGRAMAS)) {
    mkdirSync(join(carpeta, 'programas', clave), { recursive: true });
    for (const [n, t] of Object.entries(lista)) writeFileSync(join(carpeta, 'programas', clave, `${n}.nc`), t.replace(/\n/g, '\r\n'), 'ascii');
  }
  // Copia para el USB de las Fagor, con y sin la línea de cabecera «%comentario,MX,»: los manuales no dicen el formato
  // del fichero, así que se prueba primero un programa de cada carpeta (ver LEEME.txt).
  const usb = join(carpeta, 'programas', 'usb-fagor');
  const tabla = [];
  for (const m of MAQUINAS.filter((x) => USB_FAGOR[x.clave])) {
    const { ext } = USB_FAGOR[m.clave];
    for (const variante of ['con-cabecera', 'sin-cabecera']) mkdirSync(join(usb, variante, m.clave), { recursive: true });
    tabla.push('', `${m.nombre} (${m.control}): ficheros .${ext}`);
    for (const p of m.pruebas) for (const n of p.programas) {
      const texto = PROGRAMAS[m.clave][n].replace(/\n/g, '\r\n');
      const fichero = `${NUMEROS[n]}.${ext}`;
      writeFileSync(join(usb, 'con-cabecera', m.clave, fichero), `%${n.slice(0, 20)},MX,\r\n${texto}`, 'ascii');
      writeFileSync(join(usb, 'sin-cabecera', m.clave, fichero), texto, 'ascii');
      tabla.push(`  ${NUMEROS[n]}  prueba ${p.id}  ${n}`);
    }
  }
  writeFileSync(join(usb, 'LEEME.txt'), [
    'Programas de la hoja de pruebas para cargar en las Fagor 8055 por USB.',
    '',
    'Los manuales no dicen qué formato exacto espera el control, así que hay dos versiones:',
    '  con-cabecera  la primera línea es «%nombre,MX,» (comentario y atributos)',
    '  sin-cabecera  solo el programa',
    '',
    'Primera vez, con un solo programa:',
    '  1. Copia a la raíz del USB el fichero 9001 (torno) o 9101 (fresa) de las dos carpetas,',
    '     cambiando el nombre de uno de ellos (por ejemplo 9901) para que no se pisen.',
    '  2. En el control: Utilidades, Copiar, del disco USB a la memoria. Si no aparecen, prueba a',
    '     meterlos en una carpeta Prg del USB.',
    '  3. Abre los dos en Editar. Quédate con la versión que se vea igual que en la hoja, y copia',
    '     el resto de esa carpeta. Si ninguna aparece, teclea los programas en el panel.',
    '',
    'Número de cada programa:',
    ...tabla, ''].join('\r\n'), 'utf8');
  const salida = join(carpeta, 'HOJA-DE-PRUEBAS.html');
  writeFileSync(salida, `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Hoja de pruebas en máquina</title><style>${CSS}</style></head><body>${PORTADA}${MAQUINAS.map((m) => htmlMaquina(m, PROGRAMAS[m.clave])).join('')}</body></html>\n`, 'utf8');
  return { salida, dudas: abiertas.length, pruebas: MAQUINAS.reduce((n, m) => n + m.pruebas.length, 0) };
}
