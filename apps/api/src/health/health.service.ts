import { Injectable, Logger } from '@nestjs/common';
import type { DependencyCheck, ReadinessReport } from '@rebms/shared';
import { env } from '../config/env';
import { PrismaService } from '../prisma/prisma.service';

const VERSION = process.env.npm_package_version ?? '0.0.0';

@Injectable()
export class HealthService {
  private readonly logger = new Logger(HealthService.name);

  constructor(private readonly prisma: PrismaService) {}

  async readiness(): Promise<ReadinessReport> {
    const [postgres, meilisearch] = await Promise.all([
      this.timed('postgres', () => this.checkPostgres()),
      this.timed('meilisearch', () => this.checkMeilisearch()),
    ]);

    return {
      // Postgres is the source of truth, so losing it means not ready.
      // Meilisearch is a derived index the API can fall back from, so losing
      // it degrades search rather than taking the service down.
      status:
        postgres.status === 'down' ? 'error' : meilisearch.status === 'down' ? 'degraded' : 'ok',
      uptimeSeconds: Math.round(process.uptime()),
      version: VERSION,
      checkedAt: new Date().toISOString(),
      dependencies: { postgres, meilisearch },
    };
  }

  private async checkPostgres(): Promise<void> {
    await this.prisma.client.$queryRaw`SELECT 1`;
  }

  private async checkMeilisearch(): Promise<void> {
    const response = await fetch(`${env.MEILI_HOST}/health`, {
      headers: { Authorization: `Bearer ${env.MEILI_MASTER_KEY}` },
      signal: AbortSignal.timeout(2000),
    });
    if (!response.ok) {
      throw new Error(`Meilisearch returned ${response.status}`);
    }
  }

  private async timed(name: string, probe: () => Promise<void>): Promise<DependencyCheck> {
    const startedAt = performance.now();
    try {
      await probe();
      return { status: 'up', latencyMs: Math.round(performance.now() - startedAt) };
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      this.logger.warn(`Dependency ${name} is unreachable: ${detail}`);
      return { status: 'down', latencyMs: Math.round(performance.now() - startedAt), detail };
    }
  }
}
