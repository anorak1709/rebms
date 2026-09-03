import { Controller, Get, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import type { RequirementMatch } from '@rebms/shared';
import type { AuthenticatedUser } from '../auth/authenticated-user';
import { CurrentUser } from '../auth/decorators';
import { RequirementsService } from '../requirements/requirements.service';
import { MatchingService } from './matching.service';

@Controller('requirements/:id/matches')
export class MatchingController {
  constructor(
    private readonly matching: MatchingService,
    private readonly requirements: RequirementsService,
  ) {}

  @Get()
  async list(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<RequirementMatch[]> {
    // Reuses the requirement's own scoping, so matches are visible to exactly
    // the people who may see the requirement.
    await this.requirements.findOne(user, id);
    return this.matching.listFor(id);
  }

  @Post('refresh')
  async refresh(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<RequirementMatch[]> {
    await this.requirements.findOne(user, id);
    await this.matching.refresh(id);
    return this.matching.listFor(id);
  }
}
