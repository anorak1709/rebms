import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { DevTokenRequest, type DevTokenResponse } from '@rebms/shared';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { AuthService } from './auth.service';
import { Public } from './decorators';

/**
 * Mints a token for a seeded user so the stack is usable without a Supabase
 * project.
 *
 * This controller is registered only when DEV_AUTH_ENABLED is set, so with the
 * flag off the route does not exist and returns 404 — a stronger guarantee than
 * a conditional inside the handler. The environment schema separately refuses
 * that flag when NODE_ENV is production.
 */
@Controller('auth')
export class DevAuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post('dev-token')
  @HttpCode(200)
  devToken(
    @Body(new ZodValidationPipe(DevTokenRequest)) body: DevTokenRequest,
  ): Promise<DevTokenResponse> {
    return this.authService.issueDevToken(body.email);
  }
}
