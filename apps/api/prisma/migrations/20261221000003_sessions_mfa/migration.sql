-- Fase 3: sesiones por dispositivo y segundo factor TOTP.
--
-- Aditiva: no elimina ni renombra columnas. Las sesiones existentes reciben un
-- identificador público (`id`) y quedan sin metadatos de dispositivo hasta que
-- el jugador vuelva a iniciar sesión.

-- 1. Identificador público de la sesión y metadatos del dispositivo.
ALTER TABLE "sessions" ADD COLUMN "id" TEXT;
UPDATE "sessions" SET "id" = gen_random_uuid()::text WHERE "id" IS NULL;
ALTER TABLE "sessions" ALTER COLUMN "id" SET NOT NULL;
CREATE UNIQUE INDEX "sessions_id_key" ON "sessions"("id");

ALTER TABLE "sessions" ADD COLUMN "user_agent" TEXT;
ALTER TABLE "sessions" ADD COLUMN "ip_hash" TEXT;
ALTER TABLE "sessions" ADD COLUMN "last_used_at" TIMESTAMPTZ(3);

-- 2. Segundo factor. `secret` guarda el secreto base32 cifrado (AES-256-GCM),
--    nunca en claro. `enabled_at` queda nulo hasta confirmar el primer código.
CREATE TABLE "mfa_credentials" (
    "user_id" TEXT NOT NULL,
    "secret" TEXT NOT NULL,
    "enabled_at" TIMESTAMPTZ(3),
    "last_used_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "mfa_credentials_pkey" PRIMARY KEY ("user_id")
);

ALTER TABLE "mfa_credentials" ADD CONSTRAINT "mfa_credentials_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 3. Códigos de recuperación: solo el hash SHA-256, un uso por código.
CREATE TABLE "mfa_recovery_codes" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "code_hash" TEXT NOT NULL,
    "used_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "mfa_recovery_codes_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "mfa_recovery_codes_code_hash_key" ON "mfa_recovery_codes"("code_hash");
CREATE INDEX "mfa_recovery_codes_user_id_idx" ON "mfa_recovery_codes"("user_id");

ALTER TABLE "mfa_recovery_codes" ADD CONSTRAINT "mfa_recovery_codes_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "mfa_credentials" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "mfa_recovery_codes" ENABLE ROW LEVEL SECURITY;
