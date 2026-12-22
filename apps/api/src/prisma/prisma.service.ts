import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { prismaOptions } from './database-connection';
import { backfillIdentityRecords } from './identity-backfill';
import { migrateLegacyProgress } from './legacy-progress';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);

  constructor() {
    super(prismaOptions());
  }

  async onModuleInit(): Promise<void> {
    await this.$connect();
    try {
      const migrated = await migrateLegacyProgress(this);
      if (migrated > 0) this.logger.log(`Migrated ${migrated} legacy lesson completion(s).`);
    } catch (error) {
      this.logger.warn(
        `Legacy progress migration skipped: ${error instanceof Error ? error.message : String(error)}`,
      );
    }

    try {
      const identity = await backfillIdentityRecords(this);
      const created =
        identity.profiles + identity.preferences + identity.privacy + identity.emails;
      if (created > 0 || identity.legacyApplied) {
        this.logger.log(
          `Identity backfill: ${created} row(s) created, legacy decisions ${identity.legacyApplied ? 'applied' : 'already present'}.`,
        );
      }
    } catch (error) {
      this.logger.warn(
        `Identity backfill skipped: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
