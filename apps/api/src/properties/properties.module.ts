import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { LocalitiesController } from './localities.controller';
import { PropertyDocumentsController } from './property-documents.controller';
import { PropertyDocumentsService } from './property-documents.service';
import { PropertyImagesController } from './property-images.controller';
import { PropertyImagesService } from './property-images.service';
import { ReverificationWorker } from './reverification.worker';
import { PropertiesController } from './properties.controller';
import { PropertiesService } from './properties.service';

@Module({
  imports: [AuthModule, NotificationsModule],
  controllers: [
    PropertiesController,
    PropertyDocumentsController,
    PropertyImagesController,
    LocalitiesController,
  ],
  providers: [
    PropertiesService,
    PropertyDocumentsService,
    PropertyImagesService,
    ReverificationWorker,
  ],
  exports: [PropertiesService],
})
export class PropertiesModule {}
