import { createParamDecorator, SetMetadata, type ExecutionContext } from '@nestjs/common';
import type { UserRole } from '@rebms/shared';
import type { AuthenticatedUser } from './authenticated-user';

export const IS_PUBLIC_KEY = 'rebms:isPublic';
export const ROLES_KEY = 'rebms:roles';

/**
 * Opts a route out of authentication. The guard is global and denies by
 * default, so every anonymous endpoint is visible as an explicit @Public().
 */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

/** Restricts a route to the listed roles. Implies authentication. */
export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES_KEY, roles);

export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthenticatedUser => {
    return context.switchToHttp().getRequest<{ user: AuthenticatedUser }>().user;
  },
);
