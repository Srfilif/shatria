-- Admin phase 1: suspend accounts and record staff actions.
-- Amplify applies this file on deploy. Prisma never runs migrate here.

-- Suspend an account: it cannot sign in and its open sessions stop working.
ALTER TABLE "users" ADD COLUMN "disabled_at" TIMESTAMPTZ(3);

-- CreateTable
CREATE TABLE "admin_audit" (
    "id" SERIAL NOT NULL,
    "actor_id" TEXT NOT NULL,
    "actor_email" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "target_id" TEXT,
    "target_email" TEXT,
    "detail" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "admin_audit_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "admin_audit_created_at_idx" ON "admin_audit"("created_at");

-- The API is the only reader and writer: RLS on, no policies and no
-- grants for anon/authenticated, so the Data API exposes nothing.
ALTER TABLE "admin_audit" ENABLE ROW LEVEL SECURITY;
