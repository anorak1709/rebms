import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { RequirementsModule } from '../requirements/requirements.module';
import { MatchingController } from './matching.controller';
import { MatchingService } from './matching.service';
import { MatchingWorker } from './matching.worker';

@Module({
  imports: [NotificationsModule, RequirementsModule],
  controllers: [MatchingController],
  providers: [MatchingService, MatchingWorker],
  exports: [MatchingService, MatchingWorker],
})
export class MatchingModule {}
