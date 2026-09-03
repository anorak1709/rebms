import {
  Body,
  ConflictException,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { Prisma } from '@rebms/db';
import { SaveLocalityRequest, type Locality } from '@rebms/shared';
import { Roles } from '../auth/decorators';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { PrismaService } from '../prisma/prisma.service';

/**
 * Master data. Everyone reads it — a listing form needs it — but only an
 * administrator writes it, and every write lands in the audit trail.
 */
@Controller('localities')
export class LocalitiesController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async list(): Promise<Locality[]> {
    return this.prisma.client.locality.findMany({ orderBy: [{ city: 'asc' }, { name: 'asc' }] });
  }

  @Post()
  @Roles('ADMIN')
  async create(
    @Body(new ZodValidationPipe(SaveLocalityRequest)) body: SaveLocalityRequest,
  ): Promise<Locality> {
    return this.guardDuplicate(body, () => this.prisma.client.locality.create({ data: body }));
  }

  /**
   * Renaming rather than deleting: a locality with listings against it cannot
   * go away without taking their address with it, and a typo is the case this
   * actually exists for.
   */
  @Patch(':id')
  @Roles('ADMIN')
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(SaveLocalityRequest)) body: SaveLocalityRequest,
  ): Promise<Locality> {
    return this.guardDuplicate(body, () =>
      this.prisma.client.locality.update({ where: { id }, data: body }),
    );
  }

  /** The unique index on (city, name) is the real check; this names it. */
  private async guardDuplicate(
    body: SaveLocalityRequest,
    write: () => Promise<Locality>,
  ): Promise<Locality> {
    try {
      return await write();
    } catch (caught) {
      if (caught instanceof Prisma.PrismaClientKnownRequestError && caught.code === 'P2002') {
        throw new ConflictException(`${body.name} already exists in ${body.city}`);
      }
      throw caught;
    }
  }
}
