import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { BrokersController } from './brokers.controller';
import { BrokersService } from './brokers.service';

@Module({
  imports: [NotificationsModule],
  controllers: [BrokersController],
  providers: [BrokersService],
  exports: [BrokersService],
})
export class BrokersModule {}
