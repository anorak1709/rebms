import { Controller, Get } from '@nestjs/common';
import type { AuthUser } from '@rebms/shared';
import type { AuthenticatedUser } from './authenticated-user';
import { CurrentUser } from './decorators';

@Controller('auth')
export class AuthController {
  @Get('me')
  me(@CurrentUser() user: AuthenticatedUser): AuthUser {
    return {
      ...user,
      emailVerifiedAt: user.emailVerifiedAt?.toISOString() ?? null,
      phoneVerifiedAt: user.phoneVerifiedAt?.toISOString() ?? null,
    };
  }
}
