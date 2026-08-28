import { Controller, Get, HttpCode, ServiceUnavailableException } from '@nestjs/common';
import type { LivenessReport, ReadinessReport } from '@rebms/shared';
import { Public } from '../auth/decorators';
import { HealthService } from './health.service';

@Public()
@Controller('health')
export class HealthController {
  constructor(private readonly health: HealthService) {}

  /**
   * Liveness: is the process up? Deliberately touches no dependency, so a
   * database blip never causes the platform to restart a healthy container.
   */
  @Get('live')
  @HttpCode(200)
  live(): LivenessReport {
    return { status: 'ok', checkedAt: new Date().toISOString() };
  }

  /** Readiness: should this instance receive traffic? */
  @Get('ready')
  async ready(): Promise<ReadinessReport> {
    const report = await this.health.readiness();
    if (report.status === 'error') {
      throw new ServiceUnavailableException(report);
    }
    return report;
  }
}
