<p align="center">
  <img src="brand/png/social/readme-banner.png" alt="Shatria — Aprende ajedrez con IA" width="100%">
</p>

<p align="center">
  <b>Aprende ajedrez con IA.</b> Academia, entrenador de táctica, arena de bots y plataforma de juego online,
  de código abierto, con una red neuronal que puedes abrir y examinar.
</p>

<p align="center">
  <a href="LICENSE"><img alt="Licencia: MIT" src="https://img.shields.io/badge/licencia-MIT-ffb22e?style=flat-square&labelColor=1c1a17"></a>
  <img alt="Tests" src="https://img.shields.io/badge/tests-166%20pasando-3ecf8e?style=flat-square&labelColor=1c1a17">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-API-3178c6?style=flat-square&labelColor=1c1a17">
  <img alt="React 19" src="https://img.shields.io/badge/React-19-61dafb?style=flat-square&labelColor=1c1a17">
  <img alt="NestJS 11" src="https://img.shields.io/badge/NestJS-11-e0234e?style=flat-square&labelColor=1c1a17">
  <img alt="PostgreSQL" src="https://img.shields.io/badge/PostgreSQL-Prisma-4169e1?style=flat-square&labelColor=1c1a17">
  <a href="CONTRIBUTING.md"><img alt="PRs bienvenidos" src="https://img.shields.io/badge/PRs-bienvenidos-ffb22e?style=flat-square&labelColor=1c1a17"></a>
</p>

<p align="center">
  <a href="#-inicio-rápido">Inicio rápido</a> ·
  <a href="#-funciones">Funciones</a> ·
  <a href="#-arquitectura">Arquitectura</a> ·
  <a href="#-lo-que-demuestra-el-código">Lo que demuestra</a> ·
  <a href="README.md">Read in English</a>
</p>

---

## ¿Qué es Shatria?

Shatria (el nombre hace guiño a *shatranj*, el antepasado del ajedrez) es una plataforma full-stack para
**aprender ajedrez y entender la IA al mismo tiempo**. Estudias una academia de 48 lecciones, entrenas táctica,
juegas contra bots de 400 a 1900, analizas tus partidas, añades amigos y los retas a partidas en vivo con reloj
del servidor. Y después abres el *AI Lab* para ver cómo aprende una red neuronal y un agente de aprendizaje por
refuerzo escritos desde cero.

Está pensado como **proyecto de portafolio de nivel profesional y de código abierto**: cuentas reales, economía
real, juego en tiempo real, un motor de reglas compartido por cliente y servidor, y pruebas que lo cubren todo.
Sin librerías de ML, sin datos falsos, y con el hábito de documentar lo que *no* está hecho.

<p align="center">
  <img src="docs/screenshots/dashboard-dark.png" alt="Panel de Shatria en tema oscuro" width="49%">
  <img src="docs/screenshots/academy-dark.png" alt="Academia con 9 niveles de lecciones" width="49%">
  <img src="docs/screenshots/play-dark.png" alt="Página de juego con tablero y modo AI Thinking" width="49%">
  <img src="docs/screenshots/tactics-light.png" alt="Entrenador de táctica en tema claro" width="49%">
</p>
<p align="center"><sub>Temas oscuro y claro, interfaz en inglés y español. Capturas de una sesión de invitado.</sub></p>

## ✨ Funciones

### Aprender
- **Academia** — 9 niveles, 48 lecciones, ejercicios con nota sobre un tablero real. Desbloqueo secuencial, XP y rachas.
- **Táctica** — puzzles por tema, puzzle diario, rating tipo Elo, pistas y cola de repaso de los que fallaste.
- **Análisis** — pega un PGN o analiza una partida guardada: evaluación por jugada, clasificación (precisa … metedura),
  precisión por bando y momentos críticos. Con honestidad sobre su motor (alfa-beta propio, no Stockfish).

### Jugar
- **Bots** — seis niveles con nombre (400–1900) más los agentes del laboratorio, y un modo *AI Thinking*.
- **Partidas online en vivo** — crea una sala, comparte el enlace y juega con **reloj del servidor**, tablas, rendición
  y reconexión. El servidor revalida cada jugada.
- **Ratings Glicko-2** por ritmo (bullet / blitz / rápida), partidas con rating o amistosas.

### Social (privado por defecto)
- **Perfil público** en `/u/usuario` y **clasificaciones** por categoría — ambos solo si tú lo activas.
- **Amigos** — búsqueda, solicitudes, bloqueo, ranking entre amigos, notificaciones y **retos** a una partida.
- **Partidas guardadas** en tu cuenta, descargables en PGN, y **enlaces de solo lectura** que cualquiera puede abrir y analizar.

### AI Lab (el núcleo educativo)
- Perceptrón multicapa escrito desde cero (propagación, retropropagación, descenso de gradiente) y un agente de
  refuerzo con memoria de repetición y exploración ε-greedy, además de agentes heurístico, minimax y aleatorio.
- Vistas interactivas de neuronas, métricas, experimentos A/B, una arena de agentes y 16 lecciones breves.

### Producto
- **Cuentas y economía** — contraseñas con scrypt, sesiones HttpOnly, XP y monedas decididos por el servidor,
  tienda de cosméticos con compras transaccionales.
- **Sistema de diseño** — identidad cálida *Ink & Amber* con temas claro y oscuro (`brand/`), interfaz bilingüe y
  tablero y navegación accesibles por teclado.

## 🚀 Inicio rápido

Requisitos: **Node.js ≥ 22**, **pnpm ≥ 10** y **PostgreSQL 14+** (o Docker).

```bash
git clone https://github.com/Srfilif/shatria.git
cd shatria
pnpm install

docker compose up -d                      # PostgreSQL (bases de desarrollo y de pruebas). Omítelo si ya tienes uno
cp apps/api/.env.example apps/api/.env    # ajusta DATABASE_URL si hace falta
pnpm dev                                  # API en :4000 y web en :5173
```

Abre <http://localhost:5173>. El esquema se aplica solo al arrancar. El modo invitado funciona sin cuenta; regístrate
para usar la billetera, amigos, ratings y juego online.

| Comando | Qué hace |
|---|---|
| `pnpm dev` | API + web con recarga en caliente |
| `pnpm test` | Todas las pruebas: API (HTTP real + PostgreSQL), motor, plataforma y UI |
| `pnpm build` | Compilación de producción del cliente |
| `pnpm start` | La API sirve el cliente compilado en un solo origen (`:4000`) |
| `pnpm db:reset` | Borra y recrea las tablas (destructivo) |
| `node brand/build.mjs` | Regenera logos, iconos, tokens y la guía de marca |

## 🧱 Arquitectura

```mermaid
flowchart LR
  subgraph Cliente["apps/web — React 19 · HeroUI · Vite"]
    UI[Funciones y páginas]
    Lab[Dominio local: academia · táctica · AI lab]
  end
  subgraph Servidor["apps/api — NestJS 11 · Prisma"]
    REST[REST + Server-Sent Events]
    Rooms[Salas: relojes · jugadas · Glicko-2]
    Social[Amigos · notificaciones · perfiles públicos]
  end
  Core[["packages/chess-core<br/>motor de reglas (ESM)"]]
  DB[(PostgreSQL)]

  UI --> REST
  Lab --> Core
  UI -. mismas reglas .-> Core
  Rooms --> Core
  REST --> DB
  Rooms --> DB
  Social --> DB
```

| Área | Tecnología |
|---|---|
| Cliente | React 19, React Router 7, HeroUI v3 + Tailwind CSS 4, Vite 8 |
| Servidor | NestJS 11, Prisma 6, PostgreSQL, class-validator |
| Tiempo real | Server-Sent Events + REST (sin dependencias extra, funciona con cookies y proxies) |
| Compartido | `packages/chess-core` — un solo motor de reglas para el navegador **y** el servidor |
| Pruebas | `node:test` sobre HTTP real + esquemas PostgreSQL aislados, Vitest + Testing Library, suites de dominio en Node |
| CI | GitHub Actions (pruebas + build), CodeQL, Dependabot |

## 🔧 Lo que demuestra el código

- **Partidas en tiempo real con el servidor como autoridad:** rehace la partida con el motor compartido en cada
  jugada, valida legalidad y turno, lleva los relojes (con incremento y caída automática de bandera) y guarda el resultado.
- **Matemática de rating verificada:** Glicko-2 implementado desde el paper y comprobado con su ejemplo
  (1464.06 / 151.52 / 0.05999), por ritmo, sin contar partidas amistosas ni muy cortas.
- **Un motor, dos entornos:** `packages/chess-core` lo importan el navegador y la API; no hay una segunda implementación.
- **Privacidad por diseño:** lo público es opcional; un perfil privado y uno inexistente dan el mismo `404`; el correo
  nunca aparece en datos públicos ni de amigos; los enlaces compartidos son impredecibles y revocables.
- **Pruebas al nivel correcto:** 166 pruebas, con suites de API de extremo a extremo con dos jugadores simulados,
  un flujo SSE en vivo, un timeout con reloj adelantado y comprobaciones de privacidad.
- **Alcance honesto:** las limitaciones están documentadas (ver [SECURITY.md](SECURITY.md)).

## 🔐 Seguridad

Contraseñas con scrypt, sesiones opacas guardadas como hash en cookies HttpOnly, validación de todos los datos,
recompensas/ratings/resultados decididos por el servidor y cabeceras estrictas (CSP y otras). Política completa,
proceso de reporte y límites conocidos en **[SECURITY.md](SECURITY.md)**.

## 🚧 Limitaciones conocidas

- Sin verificación de correo ni recuperación de contraseña; sin endpoint para borrar la cuenta.
- Un solo proceso de API: el limitador y los suscriptores de partidas viven en memoria (para escalar hace falta, por ejemplo, Redis).
- Las partidas online no tienen antitrampas más allá de exigir cuenta y reglas en el servidor.
- El analizador es la búsqueda alfa-beta propia, **no Stockfish**; el modelo RL es de juguete.
- Faltan temporadas de ranking, chat y herramientas de moderación.
- La academia está escrita en español; la interfaz es totalmente bilingüe.
- No hay auditoría formal de accesibilidad ni prueba de penetración.

## 🧭 Hoja de ruta

- [ ] Entrenador IA: repaso de errores propios convertidos en puzzles, repetición espaciada, plan diario
- [ ] Entrenador de repertorio de aperturas
- [ ] Temporadas y clasificaciones archivadas
- [ ] Verificación de correo, recuperación de contraseña, borrado de cuenta y exportación de datos
- [ ] Chat con moderación y reportes
- [ ] Adaptador opcional de Stockfish por separado

Los planes detallados están en [`docs/`](docs).

## 🤝 Contribuir

Se agradecen reportes, traducciones, puzzles, mejoras de accesibilidad y funciones. Empieza por
**[CONTRIBUTING.md](CONTRIBUTING.md)** y el **[Código de Conducta](CODE_OF_CONDUCT.md)**. ¿Encontraste una
vulnerabilidad? Sigue **[SECURITY.md](SECURITY.md)** en lugar de abrir un issue público.

## 📄 Licencia

El código se publica bajo la **[licencia MIT](LICENSE)**. El nombre *Shatria*, su logo y la identidad de `brand/`
no están licenciados para usarse como identidad de otro proyecto. Las fuentes, librerías y el banco de puzzles
(CC BY-SA 4.0) están en **[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)**.

## 👤 Créditos

Creado y mantenido por **Andres Felipe Angel Imbacuan** ([**Srfilif**](https://github.com/Srfilif)) —
[**www.srfilif.dev**](https://www.srfilif.dev).

Si Shatria te sirve, o eres reclutador o ingeniero y quieres hablar del código, me encantará saber de ti: deja una ⭐,
abre un issue o salúdame desde el sitio web.

Construido gracias a la comunidad de código abierto: React, NestJS, Prisma, HeroUI, Tailwind CSS, Vite y las
tipografías Space Grotesk, Inter y JetBrains Mono. Gracias.

<p align="center"><sub>♟ Aprende · Entrena · Juega</sub></p>
