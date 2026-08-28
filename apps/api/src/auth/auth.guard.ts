import {
  Injectable,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { requestContext } from '@rebms/db';
import { AuthService } from './auth.service';
import type { AuthenticatedUser } from './authenticated-user';
import { IS_PUBLIC_KEY } from './decorators';

/**
 * Registered globally, so routes are authenticated unless they carry @Public().
 * Denying by default means a forgotten decorator produces a 401, not a leak.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly authService: AuthService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<{
      headers: Record<string, string | undefined>;
      user?: AuthenticatedUser;
    }>();

    const header = request.headers.authorization;
    const token = header?.startsWith('Bearer ') ? header.slice('Bearer '.length).trim() : null;
    if (!token) {
      throw new UnauthorizedException('Missing bearer token');
    }

    const user = await this.authService.authenticate(token);
    request.user = user;

    // From here on, every audited write records who made it.
    requestContext.setActor(user.id);
    return true;
  }
}
