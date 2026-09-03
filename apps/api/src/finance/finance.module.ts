import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { InvoicesController, ReportsController } from './finance.controller';
import { InvoicesService } from './invoices.service';
import { ReportsService } from './reports.service';

@Module({
  imports: [NotificationsModule],
  controllers: [InvoicesController, ReportsController],
  providers: [InvoicesService, ReportsService],
})
export class FinanceModule {}
