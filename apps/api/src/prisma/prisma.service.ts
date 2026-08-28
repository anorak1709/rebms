import { Injectable, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { prisma, type ExtendedPrismaClient } from '@rebms/db';

@Injectable()
export class PrismaService implements OnModuleInit, OnModuleDestroy {
  // The annotation is required, not decorative: with pnpm's isolated
  // node_modules, TypeScript cannot name the inferred Prisma type without
  // emitting a path into the virtual store (TS2742).
  readonly client: ExtendedPrismaClient = prisma;

  async onModuleInit(): Promise<void> {
    await this.client.$connect();
  }

  async onModuleDestroy(): Promise<void> {
    await this.client.$disconnect();
  }
}
