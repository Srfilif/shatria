import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { migrateLegacyProgress } from './legacy-progress';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);

  constructor() {
    const url = process.env.DATABASE_URL;
    if (!url) {
      throw new Error(
        'DATABASE_URL is not set. Copy apps/api/.env.example to apps/api/.env and point it at PostgreSQL.',
      );
    }
    super({ datasourceUrl: url });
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
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
