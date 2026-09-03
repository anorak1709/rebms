import { Body, Controller, Get, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import {
  ProposeVisitRequest,
  RescheduleVisitRequest,
  TransitionVisitRequest,
  type SiteVisit,
} from '@rebms/shared';
import type { AuthenticatedUser } from '../auth/authenticated-user';
import { CurrentUser } from '../auth/decorators';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { VisitsService } from './visits.service';

@Controller('visits')
export class VisitsController {
  constructor(private readonly visits: VisitsService) {}

  @Get()
  list(@CurrentUser() user: AuthenticatedUser): Promise<SiteVisit[]> {
    return this.visits.list(user);
  }

  @Post()
  propose(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(ProposeVisitRequest)) body: ProposeVisitRequest,
  ): Promise<SiteVisit> {
    return this.visits.propose(user, body);
  }

  @Post(':id/transition')
  transition(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(TransitionVisitRequest)) body: TransitionVisitRequest,
  ): Promise<SiteVisit> {
    return this.visits.transition(user, id, body);
  }

  @Post(':id/reschedule')
  reschedule(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(RescheduleVisitRequest)) body: RescheduleVisitRequest,
  ): Promise<SiteVisit> {
    return this.visits.reschedule(user, id, body);
  }
}
