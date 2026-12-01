# Plan de implementación — Social y aprendizaje con IA

Estado: **Fases 0 a 6 completadas** (§6). Pendiente: temporadas, chat y moderación (§7).
(`apps/api`), cuentas con sesión por cookie, partidas contra bots guardadas por cuenta, leaderboard simple y
la tienda. El diseño de multijugador en tiempo real de `ROADMAP.md` §3 sigue siendo la referencia.

## 1. Principios

1. **Privacidad primero.** Todo es privado por defecto. Un jugador decide si tiene perfil público y si aparece
   en rankings. Nada público expone el email ni datos que el jugador no haya publicado.
2. **El servidor manda.** Relojes, legalidad de jugadas, resultados y ratings se deciden en el servidor.
3. **Un motor de reglas.** El servidor reutiliza el motor de `apps/web/src/chess` (se extrae a un paquete compartido
   en la Fase 4). No se escribe una segunda implementación.
4. **Cada fase se entrega sola** y con tests. Nada en la UI promete algo que aún no existe.
5. **Lo que refuerza el producto va primero:** aprendizaje con IA antes que lo social genérico.

## 2. Mapa de fases

| Fase | Entrega | Depende de | Servidor nuevo |
|---|---|---|---|
| 0 | Sincronizar partidas guardadas con la cuenta (multi-dispositivo) | — | no |
| 1 | `handle` único, privacidad, **perfil público con link**, leaderboard por categorías opt-in | — | no |
| 2 | Compartir una partida analizada con link de solo lectura | 0, 1 | no |
| 3 | **Amigos**: solicitudes, lista, búsqueda por handle, ranking de amigos | 1 | no |
| 4 | **Partidas en vivo**: sala con link, WebSocket, reloj del servidor, reconexión | 1, paquete de reglas | WebSocket |
| 5 | Retos a amigos, notificaciones, puzzle del día compartido | 3, 4 | no |
| 6 | Ratings online Glicko-2 por ritmo, temporadas | 4 | no |

Pista paralela de **aprendizaje con IA** (solo cliente, sin servidor): repaso de errores propios → puzzles,
entrenador que explica, plan diario, repetición espaciada, repertorio de aperturas.

## 3. Modelo de datos

```
User        + handle (único, minúsculas, 3–20 [a-z0-9_]), profileVisibility ('private'|'public'),
              leaderboardOptIn (bool), bio (≤160)
Game        + shareToken? (Fase 2)  — enlace público de solo lectura, revocable
Friendship  id, requesterId, addresseeId, status ('pending'|'accepted'|'blocked'), createdAt   (Fase 3)
Room        id, code, hostId, guestId?, color, timeControl, status, createdAt                    (Fase 4)
RoomMove    roomId, ply, uci, san, clockMs, createdAt                                            (Fase 4)
Rating      userId, pool ('bullet'|'blitz'|'rapid'), rating, rd, vol, games                      (Fase 6)
```

## 4. API (por fase)

**Fase 1**
- `PATCH /api/account/profile` acepta además `handle`, `profileVisibility`, `leaderboardOptIn`, `bio`.
- `GET /api/public/profiles/:handle` — sin sesión. 404 si el perfil no existe **o es privado** (no revela cuál).
- `GET /api/leaderboard?category=rating|tactics|xp|streak|wins` — solo jugadores con `leaderboardOptIn`.
- La disponibilidad del handle se resuelve al guardar (error `409 handle_taken`); un endpoint de búsqueda llega con la Fase 3 y su límite de frecuencia.

**Fase 3:** `POST /friends/requests`, `POST /friends/requests/:id/accept|decline`, `DELETE /friends/:id`,
`POST /friends/block`, `GET /friends`, `GET /friends/leaderboard`.

**Fase 4:** `POST /rooms` (crea sala y devuelve link `/play/room/:code`), `GET /rooms/:code`, y WebSocket
`/ws` con mensajes `join`, `move {uci, clientPly}`, `resign`, `offer-draw`, `chat`.

## 5. Seguridad y abuso

- Handles con lista de palabras reservadas y validación estricta; límite de cambios (1 cada 30 días, Fase 3).
- Límite de frecuencia por IP y cuenta en búsqueda, solicitudes de amistad y creación de salas.
- Bloqueo y reporte antes de abrir cualquier chat. Sin chat libre en la primera versión de salas (solo
  reacciones predefinidas).
- Menores: la app enseña ajedrez, así que perfiles públicos y chat quedan opt-in y sin datos personales.
- Anti-trampas: solo medidas básicas (partidas con rating exigen cuenta; sin ayuda del analizador en vivo).

## 6. Fase 1 — detalle y estado

| Paso | Estado |
|---|---|
| Schema: `handle`, `profileVisibility`, `leaderboardOptIn`, `bio` | hecho |
| Validación de handle (formato, reservados, único) | hecho |
| `PATCH /account/profile` con los campos nuevos | hecho |
| `GET /public/profiles/:handle` | hecho |
| Leaderboard por categoría solo con opt-in | hecho |
| Tests de API | hecho |
| UI: ajustes de privacidad y handle (`PublicProfileSettings`) | hecho |
| UI: página `/u/:handle` y botón copiar link (`PublicProfilePage`) | hecho |
| UI: leaderboard con categorías (en Perfil → Cuenta) | hecho |

## 6b. Fases 0 y 2 — entregadas

| Pieza | Estado |
|---|---|
| `GET /account/games` devuelve PGN, precisión y enlace (hasta 100) | hecho |
| `PATCH /account/games/:id` (precisión), `DELETE /account/games/:id` | hecho |
| `POST|DELETE /account/games/:id/share` (token revocable, mismo enlace si se repite) | hecho |
| `GET /public/games/:token` sin sesión; muestra el handle solo si el perfil es público | hecho |
| Mismo id local y de servidor por partida; fusión al iniciar sesión (`mergeRemoteGames`) | hecho |
| Biblioteca: compartir, copiar enlace, dejar de compartir (Análisis y Perfil → Historial) | hecho |
| Página `/g/:token`: el análisis corre en el navegador de quien mira | hecho |

Límites conocidos: una partida jugada **sin sesión** no está en el servidor y no se puede compartir ni recuperar en
otro navegador; subirla pagaría recompensas dos veces, así que queda para una importación sin recompensas.
El perfil público aún no tiene límite de frecuencia por IP.

## 6c. Fase 3 — amigos (entregada)

| Pieza | Estado |
|---|---|
| Modelo `Friendship` (una fila por pareja; `pending`, `accepted`, `blocked`) | hecho |
| `GET /friends` (amigos, recibidas, enviadas, bloqueados), `GET /friends/search?q=` | hecho |
| `POST /friends/requests {handle}`; pedir de vuelta una solicitud cruzada la acepta | hecho |
| `POST /friends/:id/accept`, `DELETE /friends/:id` (rechazar, cancelar, quitar, desbloquear), `POST /friends/:id/block` | hecho |
| `GET /friends/leaderboard?category=` (yo + mis amigos) | hecho |
| UI: sección **Amigos**, botón «Añadir amigo» en `/u/:handle` | hecho |
| Tests de API: privacidad, duplicados, bloqueo, ranking (6 casos) | hecho |

Reglas: solo se puede encontrar o añadir a quien tiene perfil **público**; «no existe», «privado» y «te bloqueó» dan la
misma respuesta; el bloqueado no ve que lo bloquearon; solo quien bloquea puede desbloquear; búsqueda limitada a
30 por minuto por jugador; máximo 200 amigos y 50 solicitudes pendientes.

Pendiente: aviso de solicitudes pendientes en el menú (insignia) y notificaciones; llegan con la Fase 5.

## 6d. Fase 4 — partidas en vivo (entregada)

**Desvío respecto al diseño original:** el tiempo real usa **Server-Sent Events + REST** en vez de WebSocket. Las jugadas
viajan por `POST` y el servidor empuja el estado completo por un stream SSE. Evita una dependencia nueva, funciona
con la cookie de sesión y con el proxy de Vite, y se reconecta solo. Un WebSocket solo haría falta para chat o espectadores
masivos.

| Pieza | Estado |
|---|---|
| Paquete compartido `packages/chess-core` (motor de reglas); el front lo re-exporta desde `src/chess/*` | hecho |
| Modelo `Room` (código de 6 caracteres, jugadas en JSON, reloj, versión para concurrencia optimista) | hecho |
| `POST /rooms`, `GET /rooms/mine`, `GET /rooms/:code`, `GET /rooms/:code/events` (SSE), `POST /rooms/:code/join` | hecho |
| `POST /rooms/:code/move|resign|abort|draw|draw/accept|draw/decline` | hecho |
| El servidor rehace la partida con el motor en cada jugada: legalidad, turno, mate, tablas, reloj | hecho |
| Reloj del servidor con incremento; no corre hasta que cada bando mueva una vez; bandera automática (temporizador + comprobación perezosa) | hecho |
| Al terminar: PGN, fila `Game` (modo `pvp`) y contadores de ambos jugadores | hecho |
| Salas esperando más de 1 h se cancelan solas; máximo 3 partidas abiertas por jugador | hecho |
| UI: lobby `/online` (ritmos 3+2…30+0, color, unirse por código o enlace, partidas abiertas) | hecho |
| UI: `/play/room/:code` (tablero, relojes, jugadas, tablas, rendirse, resultado, «Analizar partida») | hecho |
| Login con `?next=` para llegar a la sala desde un enlace | hecho |
| Botón «Retar» en Amigos (crea sala y abre el enlace para compartir) | hecho |
| Tests de API (7 casos: reglas, mate, tablas, rendición, bandera, SSE, límites) | hecho |

Límites conocidos: la coronación siempre es a dama; las partidas online **no tienen rating** (Fase 6) ni recompensas;
no hay chat; un solo proceso de API (los suscriptores SSE y temporizadores viven en memoria; tras un reinicio los relojes
se re-arman desde la base de datos); sin anti-trampas más allá de exigir cuenta.

## 6e. Fase 5 — retos y notificaciones (entregada)

| Pieza | Estado |
|---|---|
| Modelo `Notification` (tipo, datos, leída, fecha); se borran a los 60 días | hecho |
| Avisos: solicitud de amistad, solicitud aceptada, reto a una partida | hecho |
| `GET /notifications` (no leídas + últimas 30), `POST /notifications/read` (solo las propias) | hecho |
| `POST /friends/:id/challenge`: crea la sala con el ritmo elegido y avisa al amigo; una vez por minuto por amigo | hecho |
| UI: campana en la cabecera con contador; al abrir se marcan leídas; el aviso lleva a la sala o a Amigos | hecho |
| UI: «Retar» abre el lobby con el amigo ya elegido (ritmo y color) | hecho |
| Tests de API (4 casos) | hecho |

Las notificaciones se consultan cada 15 s mientras la pestaña está visible (no hay push). Un fallo al crear un aviso nunca
deshace la acción (amistad o sala). Pendiente: puzzle del día compartido y avisos por correo o push.

## 6f. Fase 6 — ratings online Glicko-2 (entregada)

| Pieza | Estado |
|---|---|
| `domain/glicko2.ts`: actualización Glicko-2 (verificada con el ejemplo del paper: 1464.06 / 151.52 / 0.05999) | hecho |
| Tres pools por ritmo: bullet (<3 min estimados), blitz (<8 min), rápida; estimado = base + 40 × incremento | hecho |
| Modelo `Rating` (rating, desviación, volatilidad, partidas) por jugador y pool; inicio 1500 / RD 350 | hecho |
| Cada partida online con rating actualiza a ambos desde sus valores previos; cambio guardado en la sala y en `Game.ratingDelta` | hecho |
| Partidas amistosas (sin rating) y partidas de menos de 4 jugadas no cuentan | hecho |
| Sala: rating del pool de la partida, «?» si aún es provisional (RD > 110), banner «Rápida: 1500 → 1662 (+162)» | hecho |
| Perfil público: ratings online por pool; ranking por pool (solo con consentimiento y ≥ 5 partidas) | hecho |
| Lobby: interruptor «Partida con rating» (activado por defecto); los retos a amigos también lo usan | hecho |
| Tests: 4 de Glicko-2 y 3 de API | hecho |

Los saltos de los primeros partidos son grandes a propósito (RD 350); se estabilizan con las partidas. Un periodo de
rating equivale a una partida (simplificación habitual en juego en línea).

Pendiente de Fase 6: **temporadas** (reinicio o archivo periódico del ranking; necesita un planificador) y detección de
abuso entre pares que se enfrentan una y otra vez (hoy solo lo frena el mínimo de 4 jugadas).

## 7. Fuera de alcance por ahora

Chat libre, torneos, espectadores, vídeo/voz, login social, verificación de email. Están pensados, no simulados.
