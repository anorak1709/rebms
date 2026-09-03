import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import {
  AssignRequirementRequest,
  CreateRequirementRequest,
  RequirementListQuery,
  type RequirementDetail,
  type RequirementPage,
} from '@rebms/shared';
import type { AuthenticatedUser } from '../auth/authenticated-user';
import { CurrentUser, Roles } from '../auth/decorators';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { RequirementsService } from './requirements.service';

@Controller('requirements')
export class RequirementsController {
  constructor(private readonly requirements: RequirementsService) {}

  /** Scoped by role: a client sees their own, a broker sees their leads. */
  @Get()
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodValidationPipe(RequirementListQuery)) query: RequirementListQuery,
  ): Promise<RequirementPage> {
    return this.requirements.list(user, query);
  }

  @Get(':id')
  findOne(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<RequirementDetail> {
    return this.requirements.findOne(user, id);
  }

  /** Recording a requirement runs the routing rule immediately. */
  @Post()
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(CreateRequirementRequest)) body: CreateRequirementRequest,
  ): Promise<RequirementDetail> {
    return this.requirements.create(user, body);
  }

  @Post(':id/assign')
  @Roles('ADMIN')
  assign(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(AssignRequirementRequest)) body: AssignRequirementRequest,
  ): Promise<RequirementDetail> {
    return this.requirements.assign(user, id, body);
  }

  /** Re-runs routing for a lead nobody could take when it was recorded. */
  @Post(':id/reroute')
  @Roles('ADMIN')
  reroute(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<RequirementDetail> {
    return this.requirements.autoAssign(user, id);
  }
}
