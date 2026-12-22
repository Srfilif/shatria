# Identidad y datos personales

Este documento describe el modelo de identidad normalizado (Fase 1), la
contraseña, la verificación de correo y la recuperación de cuenta (Fase 2), las
sesiones por dispositivo y el segundo factor TOTP (Fase 3), el cambio de
correo verificado, la caducidad absoluta de sesión y el RBAC (Fase 4), y las
reglas de migración. Privacidad completa y el servicio de correo llegan en las
fases siguientes.

## 1. Principio

`users` conserva la identidad mínima y el estado de la cuenta. El perfil
público, las preferencias, la privacidad, los correos, los consentimientos y
las solicitudes de eliminación viven en tablas propias, una fila por usuario.

En la Fase 1 las columnas antiguas de `users` siguen siendo la fuente de
lectura. Las tablas nuevas se escriben en la misma transacción (doble
registro). Ninguna columna se elimina.

## 2. Tablas

| Tabla | Clave | Contenido |
|---|---|---|
| `users` | `id` | Credencial, email principal, `status`, fechas (`created_at`, `updated_at`, `last_login_at`, `email_verified_at`, `password_changed_at`, `deleted_at`). |
| `user_profiles` | `user_id` | `display_name`, `handle` único, `bio`, `avatar`. |
| `user_preferences` | `user_id` | Idioma, tema, meta diaria de XP, notificaciones. |
| `user_privacy_settings` | `user_id` | Visibilidad de perfil, estadísticas, actividad y amigos; invitaciones, mensajes, ranking. Privado por defecto. |
| `user_emails` | `id` | Correos del usuario; `email` único, `is_primary`, `verified_at`. |
| `user_consents` | `id` | Política y versión aceptadas, fecha y hash de IP. |
| `user_deletion_requests` | `id` | Solicitud de borrado: estado, motivo, fecha programada. |
| `data_migrations` | `id` | Backfills de datos ya aplicados. |
| `sessions` | `token_hash` | Una fila por dispositivo con sesión abierta: `id` público, hash del token, vencimiento, último uso, agente de usuario y hash de IP. |
| `mfa_credentials` | `user_id` | Secreto TOTP cifrado, `enabled_at` y último uso. |
| `mfa_recovery_codes` | `id` | Hash SHA-256 de cada código de recuperación, `used_at`. |

Todas las tablas hijas tienen `ON DELETE CASCADE` hacia `users` y RLS activo
en la migración de despliegue (la API es el único lector y escritor).

## 3. Estados de cuenta

`users.status` acepta:

- `active`
- `pending_verification`
- `suspended`
- `banned`
- `pending_deletion`
- `deleted`

Desde la Fase 2 el alta crea cuentas `pending_verification`. La cuenta pasa a
`active` cuando el jugador abre el enlace del correo. El login responde 403
`email_not_verified` mientras tanto. `disabled_at` se mantiene como espejo: las
guardias actuales lo leen y el panel de administración escribe ambos campos.

Una sesión abierta deja de valer si la cuenta pasa a `suspended`, `banned`,
`deleted` o `pending_deletion`.

## 4. Backfill

`apps/api/src/prisma/identity-backfill.ts` corre en cada arranque de la API.

1. Crea las filas hijas que falten con `ON CONFLICT DO NOTHING`. Es seguro
   repetirlo.
2. Aplica una sola vez las decisiones heredadas, solo si falta la marca
   `identity_legacy_v1` en `data_migrations`:
   - las cuentas que ya existían quedan con `email_verified_at = created_at`
     (decisión aprobada);
   - una cuenta con `disabled_at` pasa a `status = 'suspended'`.

La migración inserta la misma marca, así que una cuenta nueva nunca se marca
como verificada por accidente.

## 5. Contraseñas

- Algoritmo: Argon2id con 19 MiB, 2 pasadas y 1 carril (base OWASP). El hash
  codificado guarda sus parámetros en `users.password_hash`;
  `users.password_salt` queda vacío.
- Rehash transparente: un hash scrypt antiguo se verifica con el esquema
  viejo. Si la contraseña es correcta, el login lo reemplaza por Argon2id en la
  misma petición.
- Política: entre 10 y 128 caracteres, sin recortar espacios y contando puntos
  de código Unicode. Se rechazan las contraseñas de una lista local de las más
  usadas y la que coincide con el correo o su parte local. No hay reglas de
  mayúsculas ni símbolos (NIST SP 800-63B).
- El login acepta correo o `handle` en `email` o `identifier`. Un identificador
  desconocido ejecuta una verificación Argon2id completa antes de responder,
  para no revelar cuentas por tiempo de respuesta.

La lista local de contraseñas comunes no es una base de filtraciones. En la
Fase 9 se puede añadir una consulta k-anonymity a una API de brechas.

## 6. Tokens de un solo uso

`auth_tokens` guarda solo el SHA-256 del token. El valor en claro viaja una vez
en el enlace del correo.

| Tipo | Vigencia | Uso |
|---|---|---|
| `email_verification` | 24 h | Activa la cuenta. |
| `password_reset` | 1 h | Cambia la contraseña y cierra todas las sesiones. |
| `email_change` | 24 h | Confirma una dirección nueva; el correo pendiente viaja en `context`. |
| `mfa_challenge` | 5 min | Identifica un login que espera el segundo factor. |

Emitir un token del mismo tipo invalida los anteriores sin usar. El consumo es
una actualización condicional (`consumed_at IS NULL AND expires_at > now`), así
que dos peticiones simultáneas no pueden usar el mismo enlace.

## 7. Sesiones por dispositivo

`POST /api/auth/login` guarda una fila en `sessions` con el hash del token,
el agente de usuario recortado y el hash SHA-256 de la IP (sal
`IP_HASH_SALT`). La IP nunca se guarda en claro. `last_used_at` se actualiza
como máximo una vez cada 5 minutos por sesión, no en cada petición.

Cada sesión recibe un `id` UUID público. El listado muestra `userAgent`,
creación, último uso, vencimiento y `current`. El hash del token no sale del
servidor. El dueño puede cerrar una sesión concreta o todas las demás; la API
vuelve a comprobar la propiedad antes de borrar.

## 8. Segundo factor TOTP

- Algoritmo: TOTP (RFC 6238) con SHA-1, 6 dígitos y pasos de 30 segundos, el
  formato que aceptan todas las apps de autenticación. Se admite un paso de
desviación de reloj.
- Secreto: 20 bytes aleatorios en base32. Se guarda cifrado con AES-256-GCM
  (`MFA_ENCRYPTION_KEY`, formato `v1.<iv>.<tag>.<ciphertext>`). Un volcado de
  la base no permite generar códigos.
- Alta: `mfa/setup` exige la contraseña y devuelve el secreto y la URL
  `otpauth://` una sola vez. `mfa/enable` confirma con un código y devuelve 10
  códigos de recuperación; solo se guarda su hash SHA-256.
- Login: si la cuenta tiene MFA, la contraseña correcta devuelve
  `{ mfaRequired, challenge }` sin cookie. `POST /api/auth/login/mfa` consume
  el reto de 5 minutos y el código o un código de recuperación, y recién ahí
  abre la sesión.
- Anti-repetición: se guarda el paso TOTP que abrió la sesión; el mismo código
  no vale otra vez durante su ventana de 30 segundos.
- Baja y regeneración: `mfa/disable` y `mfa/recovery-codes` exigen la
  contraseña. Desactivar borra el secreto y los códigos. Regenerar sustituye
  los 10 códigos; los anteriores dejan de servir al instante.

## 9. Endpoints

| Método y ruta | Sesión | Respuesta |
|---|---|---|
| `POST /api/auth/register` | no | 201 `{ verificationRequired, email }`. No abre sesión. |
| `POST /api/auth/verify-email` | no | 200 `{ ok, email }`; 400 `invalid_token`. |
| `POST /api/auth/resend-verification` | no | 200. Respuesta genérica, con límite por IP y cuenta. |
| `POST /api/auth/forgot-password` | no | 200. Respuesta genérica, con límite por IP y cuenta. |
| `POST /api/auth/reset-password` | no | 200 `{ ok }`; 400 `invalid_token`. Cierra todas las sesiones. |
| `POST /api/auth/change-password` | sí | 200 `{ ok }`. Exige la contraseña actual y cierra las demás sesiones. |
| `POST /api/auth/login` | no | 200 con la cuenta, o `{ mfaRequired, challenge }`; 401 `invalid_credentials`; 403 `email_not_verified` o `account_suspended`. |
| `POST /api/auth/login/mfa` | no | 200 con la cuenta y la cookie; 401 `invalid_mfa_code`; 400 `invalid_token`. |
| `GET /api/auth/sessions` | sí | 200 `{ sessions: [{ id, current, userAgent, createdAt, lastUsedAt, expiresAt, absoluteExpiresAt }] }`. |
| `POST /api/auth/email/change` | sí | 200 `{ ok, pendingEmail }`; exige la contraseña; 409 `email_taken`; 400 `same_email`. |
| `POST /api/auth/email/confirm` | no | 200 `{ ok, email }`; 400 `invalid_token`; 409 `email_taken`. Cierra todas las sesiones. |
| `DELETE /api/auth/sessions/:id` | sí | 200 `{ ok }`; 404 `session_not_found` si no es del usuario. |
| `POST /api/auth/sessions/revoke-others` | sí | 200 `{ ok, revoked }`. Cierra todo menos la sesión actual. |
| `GET /api/auth/mfa` | sí | 200 `{ enabled, pending, recoveryCodesRemaining }`. |
| `POST /api/auth/mfa/setup` | sí | 200 `{ secret, otpauthUrl }`; exige la contraseña; 409 `mfa_already_enabled`. |
| `POST /api/auth/mfa/enable` | sí | 200 `{ enabled, recoveryCodes }`; 401 `invalid_mfa_code`. |
| `POST /api/auth/mfa/disable` | sí | 200 `{ ok }`; exige contraseña y código. |
| `POST /api/auth/mfa/recovery-codes` | sí | 200 `{ recoveryCodes }`; exige la contraseña. |

`resend-verification` y `forgot-password` responden igual exista o no la cuenta.

## 10. Correo

`MailService` elige el transporte con `MAIL_DRIVER`:

- `log` (por defecto): imprime el mensaje en el registro del servidor. Es solo
  para desarrollo; con `NODE_ENV=production` la API responde 503
  `mail_unavailable` en lugar de descartar el correo en silencio.
- `smtp`: usa `SMTP_URL` o `SMTP_HOST`/`SMTP_PORT`/`SMTP_SECURE`/`SMTP_USER`/
  `SMTP_PASS`, y `MAIL_FROM` como remitente.

Los enlaces usan `APP_URL`. Si el envío falla, la cuenta se crea igual y el
endpoint de reenvío permite reintentar. El registro del servidor anota el
fallo.

`MAIL_EXPOSE_DEV_TOKENS=true` devuelve `devToken` en las respuestas y está
ignorado con `NODE_ENV=production`. Solo lo usa la suite de pruebas.

## 11. Migraciones

El cambio vive en dos archivos con el mismo SQL:

- `apps/api/prisma/migrations/20261221000001_identity/migration.sql` (local,
  `prisma migrate deploy`).
- `migrations/20261221000001_identity.sql` (raíz, lo aplica Amplify).
- `apps/api/prisma/migrations/20261221000002_auth_tokens/migration.sql` y
  `migrations/20261221000002_auth_tokens.sql` (Fase 2, `auth_tokens`).
- `apps/api/prisma/migrations/20261221000003_sessions_mfa/migration.sql` y
  `migrations/20261221000003_sessions_mfa.sql` (Fase 3). Añade `sessions.id`,
  `user_agent`, `ip_hash`, `last_used_at` y las dos tablas de MFA. Las
  sesiones existentes reciben un `id` con `gen_random_uuid()`; no se borra
  ninguna fila.
- `apps/api/prisma/migrations/20261221000004_rbac_email_sessions/migration.sql`
  y `migrations/20261221000004_rbac_email_sessions.sql` (Fase 4). Añade
  `sessions.absolute_expires_at` (las sesiones abiertas heredan su vencimiento
  actual), `auth_tokens.context` y `user_roles`. El backfill copia
  `users.role` a `user_roles` (`admin → admin`, resto → `user`) y el
  administrador más antiguo pasa a `super_admin`. Las cuentas nuevas sin fila
  en `user_roles` se resuelven con el espejo `users.role`.

La migración es aditiva. Para revertirla hay que restaurar el respaldo: no
elimina datos, pero crear tablas y columnas sin respaldo previo no es
reversible sin pérdida de las filas nuevas.

## 12. Pruebas

`apps/api/test/auth-hardening.test.ts` verifica, sobre HTTP real:

- el alta guarda Argon2id y la cuenta queda `pending_verification` sin sesión;
- el login responde `email_not_verified` antes de verificar;
- un enlace de verificación sirve una vez y activa la cuenta;
- un enlace vencido se rechaza;
- reenviar invalida el enlace anterior;
- un hash scrypt antiguo inicia sesión y se reescribe como Argon2id;
- `forgot-password` responde igual para correo conocido y desconocido;
- el reset cambia la contraseña, cierra sesiones y no se puede reutilizar;
- el cambio de contraseña exige la actual y cierra las demás sesiones;
- se rechazan contraseñas comunes, cortas o iguales al correo;
- el login acepta el `handle` como identificador.

`apps/api/test/identity.test.ts` verifica:

- el backfill de una cuenta heredada (perfil, preferencias, privacidad, correo
  verificado y estado);
- que una segunda ejecución no duplica filas;
- que una cuenta creada después de la marca conserva el correo sin verificar;
- que el registro crea las cuatro filas normalizadas;
- que el login guarda `last_login_at`;
- que borrar la cuenta elimina sus filas por cascada.

`apps/api/test/phase3.test.ts` verifica, sobre HTTP real:

- el listado de sesiones por dispositivo, la marca de sesión actual y el
  cierre remoto;
- que otra cuenta no puede cerrar una sesión ajena (404);
- `revoke-others` conserva solo el dispositivo actual;
- el alta de MFA exige contraseña, cifra el secreto y rechaza un código
  incorrecto;
- con MFA activa, la contraseña sola devuelve `mfaRequired` y no cookie;
- el código TOTP abre una sesión, no se puede repetir y un reto no se
  reutiliza;
- un código de recuperación sirve una vez y regenerarlos invalida los viejos;
- desactivar MFA exige contraseña y código, y vuelve el login directo.

`apps/api/test/phase4.test.ts` verifica, sobre HTTP real:

- pedir un correo nuevo exige la contraseña y rechaza un correo ya usado;
- nada cambia hasta abrir el enlace, el enlace sirve una vez y cierra las
  sesiones, y la dirección anterior queda libre;
- la caducidad por inactividad se mueve con el uso pero nunca pasa el tope
  absoluto, y una sesión pasada del tope se borra;
- un jugador recibe 403 con el permiso que falta, y un admin entra al panel;
- quitar el rol corta el acceso en la siguiente petición con la misma cookie;
- solo un `super_admin` cambia roles de personal, y el cambio queda en
  `user_roles` y en la auditoría.

## 13. Fase 4: sesión absoluta, correo verificado y RBAC

### 13.1 Caducidad de sesión

Una sesión tiene dos relojes:

- inactividad (`SESSION_IDLE_TTL_MS`, 30 días por defecto): se desplaza hacia
  adelante con el uso, como máximo una escritura cada 5 minutos por sesión;
- tope absoluto (`SESSION_ABSOLUTE_TTL_MS`, 90 días por defecto): cuenta desde
  la creación y el uso no lo mueve.

El guardia borra la fila cuando vence cualquiera de los dos. El listado de
dispositivos muestra ambos vencimientos. Una cookie robada caduca como máximo
en el tope absoluto, aunque el dueño use la cuenta a diario.

### 13.2 Cambio de correo

1. `POST /api/auth/email/change` pide la contraseña y la dirección nueva. Se
   rechaza una dirección ya registrada. No se escribe nada todavía.
2. El enlace viaja **solo** a la dirección nueva (vence en 24 h, un uso). A la
   dirección anterior se envía un aviso de seguridad.
3. `POST /api/auth/email/confirm` mueve `users.email`, marca el correo como
   verificado, deja una sola fila primaria en `user_emails` y cierra todas las
   sesiones. El jugador inicia sesión otra vez.

Mientras no se confirme, la cuenta sigue con la dirección anterior.

### 13.3 Roles y permisos

`user_roles` es la fuente de verdad; `users.role` es un espejo que la interfaz
actual y las consultas del panel siguen leyendo.

| Rol | Permisos |
|---|---|
| `user` | ninguno (`learner` es el nombre heredado del espejo). |
| `admin` | `admin.access`, `users.read`, `users.manage`, `users.password`, `users.delete`, `sessions.revoke`, `audit.read`. |
| `super_admin` | todos, incluido `roles.manage`. |

`PermissionsGuard` autentica la sesión, lee los roles de la base en cada
petición y compara con lo que declara la ruta (`@RequirePermissions`). Un
cliente nunca envía rol ni permiso. Si falta uno, la respuesta es 403
`forbidden` con el permiso que falta.

Reglas del panel:

- solo `super_admin` cambia roles de personal o promueve a `admin`;
- un `admin` puede suspender, restaurar, cerrar sesiones, fijar contraseña y
  borrar cuentas de jugadores;
- nunca se puede modificar la propia cuenta ni dejar el panel sin personal
  activo;
- cada cambio escribe en `admin_audit`.

El catálogo de roles y permisos vive en `apps/api/src/auth/rbac.ts`; un permiso
no puede existir sin una comprobación que lo nombre.
