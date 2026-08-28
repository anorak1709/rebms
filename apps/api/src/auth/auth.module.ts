import { Module, type Provider } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AbilityFactory } from '../authz/ability.factory';
import { env } from '../config/env';
import { AuthController } from './auth.controller';
import { AuthGuard } from './auth.guard';
import { AuthService } from './auth.service';
import { DevAuthController } from './dev-auth.controller';
import { LocalTokenVerifier } from './local-verifier';
import { RolesGuard } from './roles.guard';
import { SupabaseTokenVerifier } from './supabase-verifier';
import { TokenVerifier } from './token';

const verifierProvider: Provider = {
  provide: TokenVerifier,
  useClass: env.AUTH_MODE === 'supabase' ? SupabaseTokenVerifier : LocalTokenVerifier,
};

@Module({
  controllers: env.DEV_AUTH_ENABLED ? [AuthController, DevAuthController] : [AuthController],
  providers: [
    verifierProvider,
    AuthService,
    AbilityFactory,
    // Order matters: authenticate first, then check the role.
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
  exports: [AuthService, AbilityFactory],
})
export class AuthModule {}
