/**
 * puzzles.es.js — Spanish overrides for the authored (English) puzzle bank.
 *
 * Keyed by puzzle id; merged by `localizePuzzle`. FEN, solution lines and
 * ratings are locale-free and stay in `src/platform/tactics.js`.
 */

export const PUZZLE_OVERRIDES_ES = {
  'tac-backrank-1': {
    title: 'Mate de pasillo',
    themeLabel: 'Mate de pasillo',
    hints: [
      'El rey negro está atrapado tras sus propios peones.',
      '¿Qué pieza blanca puede llegar a la octava fila en una jugada?',
      'Juega Td8#.',
    ],
    explanation: 'Td8# usa la última fila: el rey no puede escapar a f8 ni h8 porque la torre controla toda la fila, y sus propios peones bloquean f7, g7 y h7.',
  },
  'tac-backrank-2': {
    title: 'Mate de pasillo con torre',
    themeLabel: 'Mate de pasillo',
    hints: [
      'El rey negro no tiene aire (casilla de escape) en la última fila.',
      'Usa la columna d abierta.',
      'Td8#.',
    ],
    explanation: 'Td8# es mate: la torre ataca g8 por la octava fila, mientras f7–g7–h7 bloquean toda huida. El rey blanco en g1 está a salvo.',
  },
  'tac-queen-mate': {
    title: 'Dama en la última fila',
    themeLabel: 'Mate de pasillo',
    hints: [
      'Una dama puede dar el mismo mate de pasillo que una torre.',
      'La columna d está abierta.',
      'Dd8#.',
    ],
    explanation: 'Dd8# controla f8, h8 y toda la octava fila. Los peones negros en f7, g7 y h7 impiden al rey avanzar.',
  },
  'tac-corner-mate': {
    title: 'Mate en la esquina',
    themeLabel: 'Mate de pasillo',
    hints: [
      'El rey está al borde del tablero.',
      'Lleva la torre a la octava fila.',
      'Ta8#.',
    ],
    explanation: 'Ta8# da jaque por la octava fila. El rey no puede ir a h7 ni g7 porque sus peones ocupan esas casillas, y g8 lo cubre la torre.',
  },
  'tac-knight-fork': {
    title: 'Tenaza de caballo',
    themeLabel: 'Tenaza de caballo',
    hints: [
      'Busca una casilla desde la que el caballo ataque dos objetivos valiosos a la vez.',
      'El rey y la torre negros están vulnerables.',
      'Cc7+ pone en tenaza al rey y a la torre.',
    ],
    explanation: 'Cc7+ ataca al rey en e8 y a la torre en a8 a la vez. Tras mover el rey, el caballo captura la torre. Es una clásica tenaza de caballo.',
  },
  'tac-queen-fork': {
    title: 'Tenaza de dama en dos columnas',
    themeLabel: 'Tenaza de dama',
    hints: [
      'La dama es la mejor pieza para tenazas cuando se cruzan líneas.',
      'Encuentra una casilla que dé jaque al rey y ataque a la torre.',
      'De4+ ataca e8 por la columna y a8 por la diagonal.',
    ],
    explanation: 'De4+ da jaque por la columna e y ataca la torre en a8 por la diagonal a8–e4. Las negras deben responder al jaque y la dama toma la torre después.',
  },
  'tac-skewer': {
    title: 'Clava la dama en rayos X',
    themeLabel: 'Rayos X',
    hints: [
      'Un rayos X ataca una pieza valiosa y gana la que está detrás.',
      'El rey y la dama negros comparten la columna a.',
      'Txa4+ gana la dama.',
    ],
    explanation: 'Txa4+ captura la dama dando jaque por la columna a al rey en a8. Un rayos X es lo inverso de una clavada: la pieza valiosa está delante.',
  },
  'tac-discovered-double-check': {
    title: 'Jaque doble a la descubierta',
    themeLabel: 'Ataque a la descubierta',
    hints: [
      'Una pieza bloquea la diagonal del alfil.',
      'Muévela dando jaque ella misma.',
      'Ce6+ descubre al alfil y da jaque doble.',
    ],
    explanation: 'El caballo en d4 bloquea la diagonal b2–g7. Ce6+ mueve el caballo (que a su vez da jaque en g7) y descubre el jaque del alfil. Un jaque doble no se puede bloquear ni capturar — el rey debe mover.',
  },
  'tac-promotion-mate': {
    title: 'Promociona con jaque',
    themeLabel: 'Promoción',
    hints: [
      'El peón está a un paso de promocionar.',
      'Elige la pieza de promoción más fuerte.',
      'g8=D+ promociona con jaque por la octava fila.',
    ],
    explanation: 'g8=D+ promociona el peón y da jaque al rey en a8 por la octava fila. La nueva dama queda activa al instante; el rey blanco también protege g8.',
  },
  'tac-pin-win': {
    title: 'Aprovecha la clavada',
    themeLabel: 'Clavada',
    hints: [
      'El caballo en e7 está clavado al rey.',
      'Una pieza clavada defiende mal — y es un blanco gratis.',
      'Txe7+ gana el caballo porque el alfil protege e7.',
    ],
    explanation: 'El caballo en e7 está clavado en la columna e por la torre. Txe7+ lo captura con jaque. El rey no puede recapturar porque el alfil en b4 defiende e7, así que el caballo se pierde sin más.',
  },
  'tac-double-attack': {
    title: 'Doble ataque en la última fila',
    themeLabel: 'Doble ataque',
    hints: [
      'La torre y el rey están en la misma fila.',
      'Un jaque también puede atacar una pieza.',
      'Dd8+ ataca al rey y a la torre.',
    ],
    explanation: 'Dd8+ da jaque al rey en g8 por la octava fila y a la vez ataca la torre en a8. Las negras deben atender el jaque y la dama captura la torre después.',
  },
  'tac-en-passant': {
    title: 'Captura al paso',
    themeLabel: 'Reglas especiales',
    hints: [
      'El peón negro acaba de avanzar dos casillas.',
      'Un peón captura en diagonal — incluido uno que pasó de largo.',
      'exd6 a.p.',
    ],
    explanation: 'El peón negro movió de d7 a d5 y quedó junto al peón blanco. Las blancas pueden capturarlo como si hubiera movido una sola casilla: exd6 al paso.',
  },
};
