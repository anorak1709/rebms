import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { DealsController, OffersController } from './deals.controller';
import { DealsService } from './deals.service';
import { OffersService } from './offers.service';

@Module({
  imports: [NotificationsModule],
  controllers: [OffersController, DealsController],
  providers: [OffersService, DealsService],
})
export class DealsModule {}
