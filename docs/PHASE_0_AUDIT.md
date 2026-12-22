# Fase 0 — Auditoría y diagnóstico del sistema de identidad

> Fecha: 2026-12-21
> Alcance: `apps/api`, `apps/web`, `packages/chess-core`, `migrations/`, `docs/`.
> Método: lectura estática de todos los módulos de autenticación, cuenta, admin,
> social, salas, progreso y tienda, del esquema Prisma, de las migraciones, de
> los tests existentes y de la documentación vigente. No se modificó código.
> No se ejecutó la suite: los tests de API necesitan un PostgreSQL real.

## 1. Resumen ejecutivo

La plataforma ya tiene una base sólida y honesta: sesiones opacas en cookie
HttpOnly, hash con sal por usuario, roles leídos de la base de datos en cada
petición, XP/ELO/relojes decididos en el servidor y un panel de administración
mínimo que audita sus acciones. No hay que reconstruir nada.

Lo que falta es el **sistema de identidad moderno**: verificación de correo,
recuperación y cambio de contraseña, Argon2id, sesiones por dispositivo,
MFA, RBAC con permisos, privacidad granular, consentimientos, pedidos de
eliminación, correos transaccionales y auditoría de seguridad. Hoy la entidad
`User` mezcla identidad, perfil y privacidad, y no existe ningún canal de
correo.

Riesgo principal: **cualquier persona puede registrarse con el correo de otra
persona** (no hay verificación) y **un admin puede fijar la contraseña de otro
admin sin reautenticación**. Los dos son de severidad alta.

## 2. Arquitectura actual

Monorepo pnpm con tres paquetes:

| Paquete | Stack | Responsabilidad |
|---|---|---|
| `apps/web` | React 19, Vite, React Router 7, HeroUI v3, Tailwind v4 | SPA. Motor de ajedrez, academia, tácticas, perfil local y UI. |
| `apps/api` | NestJS 11, Prisma 6, PostgreSQL, Express 5 | Cuentas, sesiones, XP/monedas, ratings, tienda, salas, admin. |
| `packages/chess-core` | JavaScript | Reglas compartidas. |

Flujo HTTP: un solo origen. En desarrollo Vite proxya `/api`; en producción
Nest sirve `apps/web/dist`. No hay CORS. El error tiene forma estable
`{ error: { code, message } }`.

Capa de entrada (`apps/api/src/bootstrap.ts`):

- Prefijo global `/api`.
- `ValidationPipe({ whitelist: true, transform: true })`.
- Límite JSON de 512 kB.
- Cabeceras de seguridad: CSP sin inline scripts, `nosniff`, `DENY`,
  `Referrer-Policy`, `Permissions-Policy`, `COOP`, HSTS si `COOKIE_SECURE=true`.
- `Cache-Control: no-store` en `/api`.

Módulos: `auth`, `admin`, `account`, `progress`, `shop`, `social`, `rooms`,
`prisma`. El dominio de economía y el catálogo viven en `src/domain`.

### Autenticación actual

1. `POST /api/auth/register`: valida email/contraseña, crea `users`,
   `accounts`, `loadout`, inventario y ledger en una transacción, y **abre
   sesión de inmediato**. No pide verificación de correo.
2. `POST /api/auth/login`: busca por email (normalizado a minúsculas), verifica
   scrypt con `timingSafeEqual`, rechaza cuentas con `disabledAt`, abre sesión.
3. Sesión: token aleatorio de 32 bytes; se guarda solo su SHA-256 en
   `sessions.token_hash`. Cookie `chess_session` con `HttpOnly`,
   `SameSite=Lax`, `Path=/`, `Secure` si `COOKIE_SECURE=true`, expiración fija
   de 30 días.
4. `SessionGuard` resuelve cookie → sesión → usuario en cada petición.
   `AdminGuard` repite la resolución y exige `user.role === 'admin'`.
5. `POST /api/auth/logout`: borra la sesión actual y limpia la cookie.
6. Rate limit: `AuthRateLimitGuard` en memoria, solo en registro y login:
   60 intentos/15 min por IP y 10 por IP+email.

### Panel de administración actual

Rutas en `/api/admin/*` bajo `AdminGuard`: `overview`, `users` (búsqueda,
filtro por rol o suspendidos, paginación), `PATCH users/:id` (rol y
suspensión), `POST users/:id/password`, `POST users/:id/signout`,
`DELETE users/:id`, `audit`. Reglas: no auto-modificación, no dejar cero
admins activos, suspender o cambiar contraseña cierra sesiones, toda acción
se escribe en `admin_audit`.

El panel web tiene pestañas de resumen, usuarios, contenido y auditoría.
La pestaña de contenido guarda las lecciones **en el navegador del admin**
(está documentado como pendiente); no hay contenido compartido en servidor.

## 3. Modelo de datos actual

`apps/api/prisma/schema.prisma`, PostgreSQL, nombres snake_case por `@map`.

| Tabla | Contenido | Observación |
|---|---|---|
| `users` | `id` (UUID de texto), `email` único, `password_hash`, `password_salt`, `display_name`, `avatar`, `role`, `created_at`, `disabled_at`, `handle`, `profile_visibility`, `leaderboard_opt_in`, `bio` | Identidad + perfil + privacidad + credencial en una tabla. Sin `updated_at`, `last_login_at`, `email_verified_at`, `password_changed_at`. |
| `sessions` | `token_hash`, `user_id`, `created_at`, `expires_at` | Sin IP, user-agent, dispositivo, última actividad ni revocación. |
| `accounts` | XP, monedas, reputación, ratings, contadores, racha | Separada de la identidad; correcto. |
| `lesson_progress`, `exercise_progress`, `tactic_solves`, `games`, `ledger`, `inventory`, `loadout` | Progreso y economía | Propiedad por `user_id`; cascada al borrar. |
| `friendships` | `status`: pending, accepted, blocked | El bloqueo es un estado de amistad, no una entidad propia. |
| `rooms` | Partida en vivo, relojes, movimientos JSON | Resultado y Glicko decididos en servidor. |
| `ratings` | Glicko-2 por pool | Separado del rating contra bots de `accounts`. |
| `notifications` | Aviso in-app | No hay correo. |
| `admin_audit` | Acción de staff con email del actor y del objetivo | Un solo tipo de log; guarda PII. |

No existen: `user_profiles`, `user_preferences`, `user_privacy_settings`,
`user_emails`, `user_consents`, `user_deletion_requests`, `auth_tokens`,
`login_attempts`, `trusted_devices`, `roles`, `permissions`, `user_roles`,
`role_permissions`, `security_events`, `account_security_alerts`,
`moderation_actions`, `user_restrictions`, `email_deliveries`.

Migraciones: hay dos fuentes. `migrations/` (raíz, la aplica Amplify) y
`apps/api/prisma/migrations/` (local con Prisma). Ambas contienen lo mismo.
Esto es un riesgo de deriva que hay que resolver con un único procedimiento.

## 4. Flujos que dependen del usuario

Todos usan el mismo `user.id` de la sesión y ninguna ruta acepta un
identificador de usuario desde el cliente (bien):

- Cuenta y perfil: `PATCH /account/profile`, historial de partidas, ledger.
- Progreso: lecciones, ejercicios, tácticas, partidas contra bots, importación.
- Tienda: compra y equipamiento con propiedad validada en servidor.
- Social: amigos, búsqueda, bloqueo, desafíos, notificaciones, perfil público
  por handle, partida compartida por token.
- Salas: crear, unirse, mover, rendirse, tablas, SSE, reloj y resultado en
  servidor.
- Ranking: público, solo con `leaderboard_opt_in` y perfil público para el
  handle.

## 5. Vulnerabilidades y riesgos

Severidad según impacto real en producción.

| ID | Sev. | Hallazgo | Evidencia | Impacto |
|---|---|---|---|---|
| V1 | Alta | El registro no verifica el correo y abre sesión al instante. | `auth.service.ts` `register()` | Suplantación: una persona registra el correo de otra y la cuenta real no puede usarlo. |
| V2 | Alta | No existe recuperación ni cambio de contraseña. | Rutas de `auth.controller.ts` | Una cuenta con contraseña olvidada queda perdida; no se puede rotar una credencial sospechosa. |
| V3 | Alta | Un admin puede fijar la contraseña de otro admin sin reautenticación ni MFA. | `admin.service.ts` `setPassword()` | Toma de control total de todas las cuentas privilegiadas con una sola sesión de admin. |
| V4 | Alta | No hay MFA, ni siquiera para administradores. | Sin dependencias ni rutas MFA | Una contraseña filtrada da acceso completo al panel. |
| V5 | Alta | Borrado de usuario es físico y en cascada. | `DELETE /admin/users/:id` | Pérdida irreversible de datos; sin anonimización ni solicitud previa; no cumple Ley 1581/2012. |
| V6 | Alta | No hay consentimientos, política acceptada, manejo de menores ni exportación de datos de la cuenta. | Sin tablas ni endpoints | Incumplimiento de protección de datos; el "export" actual es solo del perfil local. |
| V7 | Media | scrypt con parámetros por defecto (`N=16384`) y versión síncrona. | `passwords.ts` | Coste bajo frente a GPU; `scryptSync` bloquea el event loop. El requisito pide Argon2id. |
| V8 | Media | El registro revela si un correo existe (`409 email_taken`). | `auth.service.ts` | Enumeración de cuentas; el login sí es genérico. |
| V9 | Media | Sesiones sin dispositivo, IP, última actividad ni rotación; expiración fija de 30 días. | `sessions` + `issueSession()` | El usuario no puede ver ni cerrar sesiones concretas; una cookie robada dura un mes. |
| V10 | Media | El rate limit es en memoria y por proceso. | `rate-limit.guard.ts` | Se evita con varias instancias o un reinicio; solo cubre 2 endpoints. |
| V11 | Media | No se registran inicios de sesión, fallos, cambios de contraseña ni eventos de seguridad. | Solo `admin_audit` | No hay detección de actividad sospechosa ni respuesta a incidentes. |
| V12 | Media | `admin_audit` guarda emails de actor y objetivo; no hay política de retención. | `schema.prisma` | PII persistente sin necesidad ni plazo. |
| V13 | Media | IDs de lección/puzzle, `rating` del puzzle y `outcome` de partida contra bot vienen del cliente. | `progress.service.ts` | Un cliente fabricado puede acumular XP, monedas y rating de bots (los topes diarios acotan, no eliminan). El rating online de salas sí es íntegro. |
| V14 | Baja | CSRF se apoya solo en `SameSite=Lax` y en que solo se parsea JSON. | `passwords.ts`, `bootstrap.ts` | Un navegador antiguo o un proxy que reescriba el contenido podría abrir un hueco; falta verificación de `Origin`. |
| V15 | Baja | Un solo rol `admin` sin separación de funciones. | `admin.guard.ts` | Cualquier admin puede borrar cuentas y datos de plataforma; no hay `super_admin` ni permisos granulares. |
| V16 | Baja | Cookie sin prefijo `__Host-` y sin rotación del identificador de sesión. | `serialise()` | Defensa en profundidad menor. |
| V17 | Baja | El email se guarda en minúsculas sin tabla de correos; no se puede cambiar ni verificar. | `users.email` | Bloquea verificación, cambio de correo y notificaciones fiables. |

## 6. Problemas de diseño

1. `User` acumula identidad, credenciales, perfil público y privacidad.
2. El hash y la sal están en columnas separadas, atados a scrypt. Argon2id se
   guarda en un solo string codificado; hace falta un campo de algoritmo y
   rehash al iniciar sesión.
3. Falta una máquina de estados de cuenta: hoy `disabled_at = null` significa
   "activa". No existe `pending_verification`, `banned`, `pending_deletion`,
   `deleted`.
4. `role` es texto y hay dos guardias que repiten la autenticación. Falta
   `SessionGuard` + `PermissionsGuard` y una consulta de permisos efectivos.
5. La lógica de sesión está dentro de `AuthService`; no hay `SessionsService`.
6. No hay servicio de correo, plantillas, cola ni registro de entregas.
7. No hay identificador de correlación en logs ni log estructurado.
8. El panel de contenido es local al navegador del admin.
9. Doble fuente de migraciones (Amplify y Prisma).
10. La documentación de arquitectura describe scrypt y "15 checks" de API,
    pero el archivo de tests tiene ~40 subtests. Está desactualizada.

## 7. Funcionalidades inexistentes

Verificación de correo; recuperación de contraseña; cambio de contraseña;
cerrar todas las sesiones; sesiones por dispositivo; MFA (TOTP, WebAuthn,
códigos de recuperación); RBAC con permisos; `super_admin`; panel de sesiones;
detalle de usuario con historial de seguridad; privacidad granular
(estadísticas, actividad, amistad, invitaciones, mensajería); lista de
bloqueados independiente; consentimientos y versiones de política;
exportación de datos de cuenta; solicitudes de eliminación y anonimización;
correos transaccionales; alertas de seguridad; `security_events`;
`login_attempts`; moderación y sanciones; retención de datos; verificación de
`Origin` en mutaciones.

## 8. Funcionalidades incompletas

| Área | Estado | Falta |
|---|---|---|
| Admin | Funcional mínimo | Filtros por estado, detalle de usuario, sesiones, exportación, editor de roles, reautenticación. |
| Auditoría | Solo staff | Eventos de autenticación y seguridad, correlación, protección de integridad. |
| Privacidad | Dos interruptores | Visibilidad por sección, bloqueo persistente, consentimientos, menores. |
| Sesiones | Solo cookie y logout | Lista, cierre remoto selectivo, inactividad, rotación. |
| Contraseñas | Solo alta y login | Cambio, recuperación, verificación de compromiso, rehash. |
| Correo | No existe | Todo el sistema. |
| Contenido admin | Local | Persistencia en servidor (fuera de identidad, pero afecta al panel). |

## 9. Funcionalidades que deben conservarse

- Estructura del monorepo y separación `web`/`api`/`chess-core`.
- Sesión opaca en cookie HttpOnly; el token original nunca se guarda.
- `SessionGuard`/`AdminGuard` leyendo el rol de la base de datos.
- Economía, ELO de bots, Glicko de salas y relojes decididos en el servidor.
- Propiedad por `user_id` en cada consulta (sin IDOR conocido).
- Perfil público opt-in y 404 idéntico para perfil privado o inexistente.
- Formato de error `{ error: { code, message } }` y la validación con
  `class-validator` + `ValidationPipe`.
- Cabeceras de seguridad y origen único sin CORS.
- Tests de API con nodo + esquemas PostgreSQL aislados; Vitest en web.
- i18n EN/ES y el kit de UI compartido.

## 10. Arquitectura objetivo

Se mantiene NestJS + Prisma + PostgreSQL. Se agregan módulos y tablas, no se
reescribe el transporte.

```
apps/api/src/
  auth/            registro, login, verificación, recuperación, cambio de contraseña
  sessions/        sesiones por dispositivo, rotación, revocación
  mfa/             TOTP (secretos cifrados), códigos de recuperación, WebAuthn (fase posterior)
  rbac/            roles, permisos, consulta de permisos efectivos, guard
  privacy/         preferencias por sección, bloqueos, consentimientos, exportación, borrado
  audit/           security_events, audit_logs, alertas, correlación
  mail/            plantillas, cola, reintentos, registro de entregas
  admin/           dashboard ampliado, usuarios, roles, sesiones, moderación
domain/
  identity/        máquina de estados de cuenta
```

Modelo objetivo (todas las tablas nuevas son aditivas):

```
users                 id, status, created_at, updated_at, last_login_at,
                      password_changed_at, email_verified_at, deleted_at
user_credentials      user_id, algo, hash (codificado), updated_at   -- permite Argon2id + rehash
user_emails           id, user_id, email normalizado único, verified_at, is_primary
user_profiles         user_id, display_name, handle único, bio, avatar, country?
user_preferences      user_id, locale, theme, daily_goal_xp, notifications
user_privacy_settings user_id, profile/stats/activity/friends/invites/messages visibility
user_sessions         id, user_id, token_hash, device, user_agent, ip_hash,
                      created_at, last_seen_at, expires_at, revoked_at
auth_tokens           id, user_id, type, token_hash, expires_at, consumed_at
trusted_devices       id, user_id, device_hash, label, last_seen_at
login_attempts        id, email_hash, ip_hash, success, reason, created_at
roles, permissions, user_roles, role_permissions
user_consents         user_id, policy, version, accepted_at, ip_hash
user_deletion_requests user_id, requested_at, scheduled_at, status, reason
security_events       id, actor_id?, target_id?, type, result, ip_hash,
                      correlation_id, detail, created_at  (append-only)
account_security_alerts id, user_id, type, read_at, created_at
moderation_actions, user_restrictions
email_deliveries      id, template, to_hash, status, attempts, sent_at, error_code
```

Reglas transversales:

- Argon2id con parámetros versionados y rehash en login.
- Tokens de verificación/recuperación: aleatorios, hash persistido, un solo
  uso, expiración corta, consumo atómico.
- Correos: cola en base de datos, reintentos, plantillas HTML + texto, EN/ES.
- Auditoría: append-only, sin contraseñas ni tokens, retención definida.
- Permisos validados en backend; el cliente nunca envía rol, XP ni ELO.

## 11. Plan de migración (expand / contract)

Cada fase es un cambio pequeño, con migración versionada y tests. Nada es
destructivo hasta la última fase y con validación previa.

| Fase | Entrega | Datos |
|---|---|---|
| 0 | Esta auditoría y plan | Ninguno |
| 1 | `user_profiles`, `user_preferences`, `user_privacy_settings`, `user_emails`, `user_consents`, `user_deletion_requests`; `users.status`, `updated_at`, `last_login_at`, `email_verified_at` | Aditivas + backfill desde `users`. Se mantienen columnas viejas. Doble escritura de perfil. |
| 2 | Argon2id, verificación de correo, recuperación, cambio de contraseña, `auth_tokens` | `password_algo` + rehash en login; `users.email_verified_at` con backfill a `now()` para cuentas existentes (decisión documentada). |
| 3 | `user_sessions` con dispositivo/IP/actividad, rotación, revocación; `login_attempts` | Copiar `sessions` a `user_sessions`; lectura compatible; retención de IP limitada. |
| 4 | MFA: TOTP cifrado, códigos de recuperación, obligatorio para admin | Tablas nuevas; sin impacto en cuentas. |
| 5 | RBAC: roles, permisos, `PermissionsGuard`; migrar `users.role` a `user_roles` | Backfill: `admin → admin`, `learner → user`. Se conserva `users.role` como espejo temporal. |
| 6 | Panel admin: dashboard, detalle, sesiones, roles, exportación, reautenticación | Sin cambios de datos. |
| 7 | Privacidad: visibilidad granular, bloqueos, consentimientos, exportación y borrado de cuenta | Backfill de preferencias desde `profile_visibility` y `leaderboard_opt_in`. |
| 8 | Auditoría de seguridad y alertas | Tablas nuevas; eventos desde ese momento. |
| 9 | Correos transaccionales (cola, plantillas, entregas) | Tabla nueva. |
| 10 | Integración con ajedrez: validación de IDs/contenido, topes y anti-duplicado | Solo reglas; sin migración. |
| 11 | Pruebas de seguridad automatizadas | Sin datos. |
| 12 | Cierre: eliminar columnas obsoletas **solo** tras validar dependencias | Migración destructiva separada, con rollback y respaldo. |
| 13 | Documentación final | Sin datos. |

Reglas de seguridad de la migración:

1. Toda migración se aplica primero en local y en una copia de producción.
2. Antes de cada fase: respaldo verificado.
3. Los scripts de backfill son idempotentes y se ejecutan en transacción.
4. Se conservan las columnas antiguas hasta que ningún código las lea.
5. El borrado físico de `users` se reemplaza por `status = deleted` +
   anonimización; el borrado duro solo lo ejecuta una tarea de retención.
6. Se unifica la fuente de migraciones: un solo historial, aplicado igual en
   local y en Amplify.

## 12. Decisiones que necesitan aprobación (afectan datos)

1. **Cuentas existentes sin correo verificado**: se marcan como verificadas
   (recomendado, no rompe el acceso) o pasan a `pending_verification` (más
   estricto, bloquea el acceso hasta verificar).
2. **Migración de contraseñas**: rehash transparente en el próximo login
   (recomendado) en lugar de forzar un reinicio de contraseña.
3. **Roles**: mapear `learner → user` y `admin → admin`, y crear `super_admin`
   con el admin actual más antiguo (recomendado).
4. **Retención de IP**: hash con sal del servidor y 90 días (recomendado).
5. **Borrado de cuenta**: solicitud + 30 días de gracia y anonimización, en
   lugar de borrado inmediato.

Ninguna de estas decisiones se aplicará sin confirmación explícita.

## 13. Próxima fase

Fase 1: modelo de identidad normalizado y aditivo (tablas de perfil,
preferencias, privacidad, correos, consentimientos y solicitudes de borrado),
con backfill idempotente, migración versionada y tests de integridad. No se
elimina ninguna columna existente en esa fase.
