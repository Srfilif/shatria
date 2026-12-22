-- Fase 4: correo verificado, caducidad absoluta de sesión y RBAC.
--
-- Aditiva: no elimina ni renombra columnas. `users.role` se conserva como
-- espejo de `user_roles`; las guardias siguen leyéndolo.

-- 1. Caducidad absoluta de la sesión. Las sesiones abiertas heredan su
--    vencimiento actual, así que nadie gana tiempo de sesión con esta fase.
ALTER TABLE "sessions" ADD COLUMN "absolute_expires_at" TIMESTAMPTZ(3);
UPDATE "sessions" SET "absolute_expires_at" = "expires_at" WHERE "absolute_expires_at" IS NULL;
ALTER TABLE "sessions" ALTER COLUMN "absolute_expires_at" SET NOT NULL;

-- 2. Carga corta del token. `email_change` guarda aquí la dirección pedida.
ALTER TABLE "auth_tokens" ADD COLUMN "context" TEXT;

-- 3. Roles por cuenta. El nombre heredado `learner` se normaliza a `user`;
--    `users.role` mantiene el valor antiguo para la interfaz actual.
CREATE TABLE "user_roles" (
    "user_id" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "assigned_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "assigned_by_id" TEXT,

    CONSTRAINT "user_roles_pkey" PRIMARY KEY ("user_id", "role")
);

CREATE INDEX "user_roles_role_idx" ON "user_roles"("role");

ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 4. Backfill idempotente desde el espejo.
INSERT INTO "user_roles" ("user_id", "role")
SELECT "id", CASE WHEN "role" = 'admin' THEN 'admin' ELSE 'user' END FROM "users"
ON CONFLICT DO NOTHING;

-- 5. Decisión aprobada: el administrador más antiguo pasa a `super_admin`,
--    el único rol que puede cambiar roles de personal.
WITH oldest AS (
    SELECT "user_id"
    FROM "user_roles"
    WHERE "role" = 'admin'
    ORDER BY "assigned_at", "user_id"
    LIMIT 1
)
UPDATE "user_roles"
SET "role" = 'super_admin'
WHERE "role" = 'admin' AND "user_id" IN (SELECT "user_id" FROM oldest);

UPDATE "users"
SET "role" = 'super_admin'
WHERE "role" = 'admin'
  AND "id" IN (SELECT "user_id" FROM "user_roles" WHERE "role" = 'super_admin');
