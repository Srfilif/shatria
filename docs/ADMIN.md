# Panel de administración

Este documento describe el diseño del panel de administración de Shatria y
qué parte está construida.

## Principio

El servidor decide. El cliente solo muestra. El rol nunca viaja en una cookie
ni en el almacenamiento local: se lee de la base de datos en cada petición.

`PermissionsGuard` protege todas las rutas `/api/admin/*` desde la Fase 4:

- Sin sesión: `401`.
- Sesión sin el permiso de la ruta: `403` con el permiso que falta.
- Sesión de una cuenta suspendida: la sesión no es válida (`401`).

La ruta declara el permiso con `@RequirePermissions`; todas heredan
`admin.access`. La tabla de roles y permisos está en `docs/IDENTITY.md` §13.3
(catálogo en `apps/api/src/auth/rbac.ts`).

Tras la migración de la Fase 4, solo `super_admin` puede cambiar roles de
personal; se promueve al administrador más antiguo a ese rol.

## Reglas de seguridad

1. Un admin no puede cambiar su propio rol ni suspenderse.
2. Un admin no puede quitar el rol, suspender ni borrar al último admin activo.
3. Borrar una cuenta borra sus datos en cascada, pero la auditoría se conserva.
4. Cambiar una contraseña o suspender una cuenta cierra todas sus sesiones.
5. Toda acción de administración se escribe en `admin_audit`.

## Fases

### Fase 1 — Cuentas y auditoría (construida)

- `GET /admin/overview`: totales de usuarios, admins, sesiones, partidas y
  actividad reciente.
- `GET /admin/users?q=&role=&limit=&offset=`: lista de cuentas con su progreso.
- `PATCH /admin/users/:id`: cambia el rol y/o suspende la cuenta.
- `POST /admin/users/:id/password`: fija una contraseña nueva.
- `POST /admin/users/:id/signout`: cierra todas las sesiones.
- `DELETE /admin/users/:id`: borra la cuenta y sus datos.
- `GET /admin/audit`: últimas acciones de administración.

### Fase 2 — Contenido compartido (pendiente)

Hoy las lecciones del panel viven en el navegador del admin. La fase 2 las
mueve al servidor para que todos los estudiantes las vean:

- Tablas `lessons` y `lesson_versions`.
- `GET /api/lessons` público con solo lo publicado.
- `POST/PATCH/DELETE /api/admin/lessons` con validación en el servidor.
- La Academia lee del servidor y mezcla el contenido propio con el integrado.
- El editor actual se conecta a esas rutas.

### Fase 3 — Moderación (pendiente)

- Revisar y ocultar perfiles públicos.
- Cerrar salas y anular partidas marcadas.
- Ver y borrar mensajes reportados.

## Nota

La migración nueva vive en `migrations/` (la aplica Amplify al desplegar) y en
`apps/api/prisma/migrations/` (para desarrollo local con Prisma).
