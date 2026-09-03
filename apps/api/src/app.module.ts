import { Module, type MiddlewareConsumer, type NestModule } from '@nestjs/common';
import { AuthModule } from './auth/auth.module';
import { BrokersModule } from './brokers/brokers.module';
import { RequestContextMiddleware } from './common/request-context.middleware';
import { DealsModule } from './deals/deals.module';
import { FinanceModule } from './finance/finance.module';
import { HealthModule } from './health/health.module';
import { MatchingModule } from './matching/matching.module';
import { JobsModule } from './jobs/jobs.module';
import { NotificationsModule } from './notifications/notifications.module';
import { PrismaModule } from './prisma/prisma.module';
import { PropertiesModule } from './properties/properties.module';
import { RequirementsModule } from './requirements/requirements.module';
import { SearchModule } from './search/search.module';
import { StorageModule } from './storage/storage.module';
import { UsersModule } from './users/users.module';
import { VisitsModule } from './visits/visits.module';

@Module({
  imports: [
    PrismaModule,
    JobsModule,
    StorageModule,
    SearchModule,
    AuthModule,
    HealthModule,
    UsersModule,
    NotificationsModule,
    PropertiesModule,
    BrokersModule,
    RequirementsModule,
    MatchingModule,
    VisitsModule,
    DealsModule,
    FinanceModule,
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    // Must cover every route: the audit extension reads the actor from this
    // scope, and guards run after middleware.
    consumer.apply(RequestContextMiddleware).forRoutes('*');
  }
}
