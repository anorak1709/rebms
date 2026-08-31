import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { LocalitiesController } from './localities.controller';
import { PropertyDocumentsController } from './property-documents.controller';
import { PropertyDocumentsService } from './property-documents.service';
import { PropertiesController } from './properties.controller';
import { PropertiesService } from './properties.service';

@Module({
  imports: [AuthModule, NotificationsModule],
  controllers: [PropertiesController, PropertyDocumentsController, LocalitiesController],
  providers: [PropertiesService, PropertyDocumentsService],
  exports: [PropertiesService],
})
export class PropertiesModule {}
