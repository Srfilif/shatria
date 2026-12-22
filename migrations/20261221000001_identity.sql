-- Fase 1: modelo de identidad normalizado (aditivo).
-- Amplify aplica este archivo al desplegar. Es el mismo SQL que
-- apps/api/prisma/migrations/20261221000001_identity/migration.sql.
--
-- Nada se borra en esta migración. Las columnas antiguas de `users` siguen
-- siendo la fuente de lectura; las tablas nuevas y el doble registro preparan
-- la siguiente fase.

-- ---------------------------------------------------------------------------
-- 1. Estado y fechas de la cuenta
-- ---------------------------------------------------------------------------

ALTER TABLE "users" ADD COLUMN "status" TEXT NOT NULL DEFAULT 'active';
ALTER TABLE "users" ADD COLUMN "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT now();
ALTER TABLE "users" ADD COLUMN "last_login_at" TIMESTAMPTZ(3);
ALTER TABLE "users" ADD COLUMN "email_verified_at" TIMESTAMPTZ(3);
ALTER TABLE "users" ADD COLUMN "password_changed_at" TIMESTAMPTZ(3);
ALTER TABLE "users" ADD COLUMN "deleted_at" TIMESTAMPTZ(3);

CREATE INDEX "users_status_idx" ON "users"("status");

-- ---------------------------------------------------------------------------
-- 2. Backfill de cuentas existentes (decisión aprobada: ya están verificadas)
-- ---------------------------------------------------------------------------

UPDATE "users" SET "status" = 'suspended' WHERE "disabled_at" IS NOT NULL;
UPDATE "users" SET "updated_at" = "created_at" WHERE "updated_at" > "created_at";
UPDATE "users" SET "email_verified_at" = "created_at" WHERE "email_verified_at" IS NULL;

-- ---------------------------------------------------------------------------
-- 3. Tablas de identidad
-- ---------------------------------------------------------------------------

CREATE TABLE "user_profiles" (
    "user_id" TEXT NOT NULL,
    "display_name" TEXT NOT NULL,
    "handle" TEXT,
    "bio" TEXT,
    "avatar" TEXT NOT NULL DEFAULT '♟',
    "created_at" TIMESTAMPTZ(3) NOT NULL,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "user_profiles_pkey" PRIMARY KEY ("user_id")
);

CREATE UNIQUE INDEX "user_profiles_handle_key" ON "user_profiles"("handle");

CREATE TABLE "user_preferences" (
    "user_id" TEXT NOT NULL,
    "locale" TEXT NOT NULL DEFAULT 'en',
    "theme" TEXT NOT NULL DEFAULT 'system',
    "daily_goal_xp" INTEGER NOT NULL DEFAULT 50,
    "email_notifications" BOOLEAN NOT NULL DEFAULT true,
    "product_notifications" BOOLEAN NOT NULL DEFAULT true,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "user_preferences_pkey" PRIMARY KEY ("user_id")
);

CREATE TABLE "user_privacy_settings" (
    "user_id" TEXT NOT NULL,
    "profile_visibility" TEXT NOT NULL DEFAULT 'private',
    "stats_visibility" TEXT NOT NULL DEFAULT 'private',
    "activity_visibility" TEXT NOT NULL DEFAULT 'private',
    "friends_visibility" TEXT NOT NULL DEFAULT 'private',
    "allow_friend_requests" BOOLEAN NOT NULL DEFAULT true,
    "allow_challenges" BOOLEAN NOT NULL DEFAULT true,
    "allow_messages" BOOLEAN NOT NULL DEFAULT false,
    "leaderboard_opt_in" BOOLEAN NOT NULL DEFAULT false,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "user_privacy_settings_pkey" PRIMARY KEY ("user_id")
);

CREATE TABLE "user_emails" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "verified_at" TIMESTAMPTZ(3),
    "is_primary" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "user_emails_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "user_emails_email_key" ON "user_emails"("email");
CREATE INDEX "user_emails_user_id_idx" ON "user_emails"("user_id");

CREATE TABLE "user_consents" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "policy" TEXT NOT NULL,
    "version" TEXT NOT NULL,
    "accepted_at" TIMESTAMPTZ(3) NOT NULL,
    "ip_hash" TEXT,

    CONSTRAINT "user_consents_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "user_consents_user_id_policy_version_key"
    ON "user_consents"("user_id", "policy", "version");
CREATE INDEX "user_consents_user_id_idx" ON "user_consents"("user_id");

CREATE TABLE "user_deletion_requests" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "reason" TEXT,
    "requested_at" TIMESTAMPTZ(3) NOT NULL,
    "scheduled_at" TIMESTAMPTZ(3),
    "processed_at" TIMESTAMPTZ(3),
    "cancelled_at" TIMESTAMPTZ(3),

    CONSTRAINT "user_deletion_requests_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "user_deletion_requests_user_id_key" ON "user_deletion_requests"("user_id");
CREATE INDEX "user_deletion_requests_status_scheduled_at_idx"
    ON "user_deletion_requests"("status", "scheduled_at");

CREATE TABLE "data_migrations" (
    "id" TEXT NOT NULL,
    "applied_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "data_migrations_pkey" PRIMARY KEY ("id")
);

-- ---------------------------------------------------------------------------
-- 4. Claves foráneas
-- ---------------------------------------------------------------------------

ALTER TABLE "user_profiles" ADD CONSTRAINT "user_profiles_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "user_preferences" ADD CONSTRAINT "user_preferences_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "user_privacy_settings" ADD CONSTRAINT "user_privacy_settings_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "user_emails" ADD CONSTRAINT "user_emails_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "user_consents" ADD CONSTRAINT "user_consents_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "user_deletion_requests" ADD CONSTRAINT "user_deletion_requests_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------
-- 5. Marca del backfill (el arranque de la API no lo repite)
-- ---------------------------------------------------------------------------

INSERT INTO "data_migrations" ("id", "applied_at")
VALUES ('identity_legacy_v1', now())
ON CONFLICT ("id") DO NOTHING;

-- ---------------------------------------------------------------------------
-- 6. RLS: la API es el único lector y escritor (Amplify Data API no expone nada)
-- ---------------------------------------------------------------------------

ALTER TABLE "user_profiles" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "user_preferences" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "user_privacy_settings" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "user_emails" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "user_consents" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "user_deletion_requests" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "data_migrations" ENABLE ROW LEVEL SECURITY;
