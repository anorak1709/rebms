import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Post,
  UnauthorizedException,
} from '@nestjs/common';
import { RegisterRequest, type AuthUser } from '@rebms/shared';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { AuthenticatedUser } from './authenticated-user';
import { AuthService } from './auth.service';
import { CurrentUser, Public } from './decorators';

function toAuthUser(user: AuthenticatedUser): AuthUser {
  return {
    ...user,
    emailVerifiedAt: user.emailVerifiedAt?.toISOString() ?? null,
    phoneVerifiedAt: user.phoneVerifiedAt?.toISOString() ?? null,
  };
}

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Get('me')
  me(@CurrentUser() user: AuthenticatedUser): AuthUser {
    return toAuthUser(user);
  }

  /**
   * Public only in the sense that no *application* account exists yet — the
   * caller still has to present a verified access token, which the service
   * checks itself. The global guard is skipped because it would reject a token
   * that names an identity with no user row, which is exactly this case.
   */
  @Public()
  @Post('register')
  @HttpCode(200)
  async register(
    @Headers('authorization') authorization: string | undefined,
    @Body(new ZodValidationPipe(RegisterRequest)) body: RegisterRequest,
  ): Promise<AuthUser> {
    const [scheme, token] = (authorization ?? '').split(' ');
    if (scheme?.toLowerCase() !== 'bearer' || !token) {
      throw new UnauthorizedException('Sign in before completing registration');
    }
    return toAuthUser(await this.authService.register(token, body));
  }
}
