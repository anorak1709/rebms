import { Body, Controller, Get, Param, ParseUUIDPipe, Patch } from '@nestjs/common';
import { UpdateUserStatusRequest, type AuditEntry, type AuthUser } from '@rebms/shared';
import { Roles } from '../auth/decorators';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { UsersService } from './users.service';

@Controller('users')
@Roles('ADMIN')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  list(): Promise<AuthUser[]> {
    return this.users.list();
  }

  @Patch(':id/status')
  setStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(UpdateUserStatusRequest)) body: UpdateUserStatusRequest,
  ): Promise<AuthUser> {
    return this.users.setActive(id, body.isActive);
  }

  /** FR-14 made visible: every recorded change to one user. */
  @Get(':id/audit')
  audit(@Param('id', ParseUUIDPipe) id: string): Promise<AuditEntry[]> {
    return this.users.auditTrailFor(id);
  }
}
