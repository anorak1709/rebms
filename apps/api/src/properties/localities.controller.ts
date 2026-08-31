import { Controller, Get } from '@nestjs/common';
import type { Locality } from '@rebms/shared';
import { PrismaService } from '../prisma/prisma.service';

/** Master data. Read-only for now; administration of it lands with FR-13. */
@Controller('localities')
export class LocalitiesController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async list(): Promise<Locality[]> {
    return this.prisma.client.locality.findMany({ orderBy: [{ city: 'asc' }, { name: 'asc' }] });
  }
}
