/**
 * lessons.js — Content for the "Learn" section.
 *
 * Each lesson pairs a concise explanation with a demo descriptor the UI
 * renders as a small interactive widget. Keep explanations honest: these
 * are simplified, educational mental models, not formal definitions.
 */

export const LESSONS = [
  {
    id: 'what-is-ai',
    number: 1,
    title: '¿Qué es una IA?',
    summary: 'Programas que realizan tareas que normalmente requieren inteligencia humana.',
    body: `Una Inteligencia Artificial es un sistema que toma decisiones para alcanzar un objetivo.
      En este laboratorio el objetivo es "ganar la partida de ajedrez". Existen muchos enfoques:
      reglas escritas por humanos (agente heurístico), búsqueda exhaustiva (como Deep Blue) o
      aprendizaje a partir de datos y recompensas (nuestro agente RL). Todos son IA: se diferencian
      en DE DÓNDE obtienen su conocimiento.`,
    demo: { type: 'agent-compare' },
  },
  {
    id: 'what-is-ml',
    number: 2,
    title: '¿Qué es Machine Learning?',
    summary: 'En lugar de programar reglas, el programa aprende patrones a partir de ejemplos.',
    body: `Programación clásica: Reglas + Datos → Respuestas.
      Machine Learning: Datos + Respuestas → Reglas (el "modelo").
      En el laboratorio: el agente juega miles de partidas (datos) y ajusta su red neuronal para
      estimar qué posiciones son buenas. Nadie le programó "la dama vale 9": puede descubrirlo
      solo a partir de las recompensas.`,
    demo: { type: 'pipeline' },
  },
  {
    id: 'what-is-rl',
    number: 3,
    title: '¿Qué es Reinforcement Learning?',
    summary: 'Aprender por ensayo y error usando recompensas.',
    body: `El RL aprende de la INTERACCIÓN, no de ejemplos etiquetados. El agente ejecuta una acción,
      recibe una recompensa y ajusta su comportamiento para maximizar la recompensa total a largo
      plazo. Es el bucle: Estado → Acción → Recompensa → Nuevo estado → …
      Actívalo en la sección Training y observa cómo el agente mejora con los episodios.`,
    demo: { type: 'rl-loop' },
  },
  {
    id: 'agent',
    number: 4,
    title: '¿Qué es un agente?',
    summary: 'El que observa, decide y actúa dentro del entorno.',
    body: `Un agente es la entidad que percibe el entorno (el tablero), decide (usa su política)
      y actúa (mueve una pieza). En Chess AI Lab tienes 4 agentes: Random, Heurístico, RL y
      Red Neuronal. Todos usan el mismo "cuerpo" (el motor de ajedrez) pero distinto "cerebro".`,
    demo: { type: 'agent-compare' },
  },
  {
    id: 'state',
    number: 5,
    title: '¿Qué es un estado?',
    summary: 'Una descripción completa de la situación en un instante dado.',
    body: `En ajedrez un estado incluye: posición de las 32 piezas, de quién es el turno, derechos
      de enroque, posibilidad de captura al paso y contador de 50 movimientos. El agente no ve la
      partida "en video": solo el estado actual. Por eso la representación (Board → Input) es crítica:
      si un dato importante no está en el estado, el agente no puede usarlo.`,
    demo: { type: 'board-encoding' },
  },
  {
    id: 'action',
    number: 6,
    title: '¿Qué es una acción?',
    summary: 'Cada decisión disponible que el agente puede ejecutar.',
    body: `Una acción es un movimiento legal. Desde la posición inicial hay 20 acciones posibles
      (16 movimientos de peón + 4 de caballo). En posiciones complejas existen más de 50. El conjunto
      de acciones cambia en cada estado, y algunas acciones que parecen buenas ("capturar la dama")
      pueden ser trampas ("…y pierdes el caballo al turno siguiente").`,
    demo: { type: 'actions-demo' },
  },
  {
    id: 'reward',
    number: 7,
    title: '¿Qué es una recompensa?',
    summary: 'El número que le dice al agente si algo le fue bien o mal.',
    body: `La recompensa es la ÚNICA señal de "bueno/malo" en RL. Capturar una pieza, dar jaque o
      ganar la partida producen recompensas; perder material o la partida producen castigos. En la
      sección Chess → REWARD CONFIGURATION puedes cambiar estos valores: sube "Capture Pawn" a +10
      y observa cómo el agente se vuelve un cazador de peones.`,
    demo: { type: 'reward-demo' },
  },
  {
    id: 'policy',
    number: 8,
    title: '¿Qué es una política?',
    summary: 'La estrategia del agente: qué hacer en cada estado.',
    body: `La política π es la función que asigna a cada estado una acción (o una probabilidad de
      cada acción). En nuestro laboratorio la política es implícita: la red neuronal estima el valor
      de cada posición y el agente elige el movimiento que lleva al estado más valioso. Entrenar =
      mejorar la política. El agente heurístico tiene una política escrita por humanos; la del agente
      RL emerge del entrenamiento.`,
    demo: { type: 'policy-demo' },
  },
  {
    id: 'neural-network',
    number: 9,
    title: '¿Qué es una red neuronal?',
    summary: 'Capas de unidades matemáticas que transforman números en predicciones.',
    body: `Una red neuronal artificial es una pila de transformaciones matemáticas:
      multiplicaciones por pesos, sumas de biases y funciones de activación. Nada místico: es
      álgebra lineal encadenada. Explora la sección Neural Network de este laboratorio: cada círculo
      es un número calculado en tiempo real y cada línea un peso real de la red.`,
    demo: { type: 'nn-mini' },
  },
  {
    id: 'weights',
    number: 10,
    title: '¿Qué son los pesos?',
    summary: 'Los números ajustables que codifican lo aprendido.',
    body: `Un peso w multiplica una entrada: w·x. Si w es grande y positivo, esa entrada "empuja"
      fuerte hacia arriba; si es negativo, hacia abajo. Todo lo que la red "sabe" está almacenado en
      sus pesos: entrenar es encontrar mejores pesos, no cambiar el código. En el visualizador, las
      líneas gruesas azules son pesos positivos fuertes; las rojas, negativos.`,
    demo: { type: 'weights-demo' },
  },
  {
    id: 'activation',
    number: 11,
    title: '¿Qué es una función de activación?',
    summary: 'La curva que decide cuánto "pasa" cada neurona.',
    body: `Sin activaciones no lineales (tanh, ReLU, sigmoid), apilar capas sería inútil: el producto
      de transformaciones lineales es otra transformación lineal. La activación dobla/comprime el
      resultado y permite que la red represente curvas y decisiones complejas. Prueba la mini-red en
      la demo: cambia la activación y mira cómo cambia la salida.`,
    demo: { type: 'activation-demo' },
  },
  {
    id: 'backpropagation',
    number: 12,
    title: '¿Qué es backpropagation?',
    summary: 'Repartir la culpa del error hacia atrás por la red.',
    body: `Tras una predicción, calculamos el error (diferencia entre predicción y objetivo). Con la
      regla de la cadena, ese error se reparte hacia atrás: cada peso recibe su parte de culpa
      proporcional a cuánto influyó. Así se ajustan los pesos en la dirección que reduce el error.
      Es "solo" derivadas aplicadas en cadena — mira la demo para ver el flujo de error.`,
    demo: { type: 'backprop-demo' },
  },
  {
    id: 'gradient-descent',
    number: 13,
    title: '¿Qué es gradient descent?',
    summary: 'Descender por la montaña del error, paso a paso.',
    body: `Imagina el error como un paisaje montañoso y los pesos como tu posición. El gradiente
      apunta hacia arriba; para minimizar el error, caminas en dirección contraria. El learning rate
      es el tamaño del paso: muy grande → te saltas el valle; muy pequeño → tardas una eternidad.
      Ajusta el learning rate en Training y compara las curvas de pérdida.`,
    demo: { type: 'gradient-demo' },
  },
  {
    id: 'exploration-exploitation',
    number: 14,
    title: '¿Qué es exploration vs exploitation?',
    summary: 'El dilema entre probar cosas nuevas o usar lo que ya funciona.',
    body: `Con ε = 1.0 el agente siempre explora (juega al azar): descubre mucho pero gana poco.
      Con ε = 0 siempre explota: repite su mejor jugada conocida aunque sea mediocre. La solución
      clásica es decaer ε con el tiempo: explorar de joven, explotar de adulto. Muévelo en el slider
      de la sección Training y observa el efecto en las curvas.`,
    demo: { type: 'epsilon-demo' },
  },
  {
    id: 'overfitting',
    number: 15,
    title: '¿Qué significa overfitting?',
    summary: 'Memorizar los ejemplos en lugar de aprender el patrón.',
    body: `Un agente con overfitting rinde genial en las posiciones que ya vio y fatal en una nueva.
      En RL se parece a un agente que solo sabe jugar sus aperturas memorizadas. Remedios: más
      variedad de posiciones (ε alto al inicio), redes más pequeñas, replay memory, y detener el
      entrenamiento cuando el error en posiciones nuevas empieza a subir.`,
    demo: { type: 'overfit-demo' },
  },
  {
    id: 'why-hard',
    number: 16,
    title: '¿Por qué entrenar una IA de ajedrez es difícil?',
    summary: 'Inmensidad del espacio de estados y recompensas escasas.',
    body: `El ajedrez tiene más posiciones posibles que átomos en el universo observable (≈10⁴³).
      La recompensa clave (ganar/perder) llega solo AL FINAL de la partida: es el "credit assignment
      problem" — ¿cuál de los 40 movimientos fue el responsable? Con pocas partidas y una red
      pequeña, el agente aprende material básico antes que estrategia. Por eso nuestro laboratorio
      es un modelo educativo: DeepMind necesitó millones de partidas para AlphaZero.`,
    demo: { type: 'scale-demo' },
  },
];
