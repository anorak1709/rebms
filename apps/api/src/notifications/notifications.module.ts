import { Module, type Provider } from '@nestjs/common';
import { NOTIFICATION_SENDERS } from './channels/channel';
import { EmailSender } from './channels/email.sender';
import { InAppSender } from './channels/in-app.sender';
import { SmsSender } from './channels/sms.sender';
import { NotificationDispatcher } from './notification.dispatcher';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';

const senderCollection: Provider = {
  provide: NOTIFICATION_SENDERS,
  useFactory: (inApp: InAppSender, email: EmailSender, sms: SmsSender) => [inApp, email, sms],
  inject: [InAppSender, EmailSender, SmsSender],
};

@Module({
  controllers: [NotificationsController],
  providers: [
    InAppSender,
    EmailSender,
    SmsSender,
    senderCollection,
    NotificationsService,
    NotificationDispatcher,
  ],
  exports: [NotificationsService, NotificationDispatcher],
})
export class NotificationsModule {}
