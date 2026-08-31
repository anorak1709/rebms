import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import {
  CreatePropertyRequest,
  PropertyListQuery,
  TransitionPropertyRequest,
  UpdatePropertyRequest,
  type PropertyDetail,
  type PropertyPage,
} from '@rebms/shared';
import type { AuthenticatedUser } from '../auth/authenticated-user';
import { CurrentUser } from '../auth/decorators';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { PropertiesService } from './properties.service';

@Controller('properties')
export class PropertiesController {
  constructor(private readonly properties: PropertiesService) {}

  /** Scoped to what the caller may see; see AbilityFactory. */
  @Get()
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodValidationPipe(PropertyListQuery)) query: PropertyListQuery,
  ): Promise<PropertyPage> {
    return this.properties.list(user, query);
  }

  @Post()
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(CreatePropertyRequest)) body: CreatePropertyRequest,
  ): Promise<PropertyDetail> {
    return this.properties.create(user, body);
  }

  @Get(':id')
  findOne(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<PropertyDetail> {
    return this.properties.findOne(user, id);
  }

  @Patch(':id')
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(UpdatePropertyRequest)) body: UpdatePropertyRequest,
  ): Promise<PropertyDetail> {
    return this.properties.update(user, id, body);
  }

  /**
   * The only route that changes status — including FR-03 verification and
   * rejection. Keeping them here rather than as /verify and /reject endpoints
   * means one state machine and one history writer, not three.
   */
  @Post(':id/transition')
  transition(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(TransitionPropertyRequest)) body: TransitionPropertyRequest,
  ): Promise<PropertyDetail> {
    return this.properties.transition(user, id, body);
  }
}
