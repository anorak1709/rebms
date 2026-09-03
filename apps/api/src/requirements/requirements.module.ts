import { Module } from '@nestjs/common';
import { BrokersModule } from '../brokers/brokers.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { RequirementsController } from './requirements.controller';
import { RequirementsService } from './requirements.service';

@Module({
  imports: [BrokersModule, NotificationsModule],
  controllers: [RequirementsController],
  providers: [RequirementsService],
  exports: [RequirementsService],
})
export class RequirementsModule {}
