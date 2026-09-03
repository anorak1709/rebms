import { Body, Controller, Get, Header, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import {
  DisputeInvoiceRequest,
  MarkInvoicePaidRequest,
  RaiseInvoiceRequest,
  ReportRange,
  type BrokerPerformanceRow,
  type Invoice,
  type LocalityPerformanceRow,
  type PipelineSummary,
} from '@rebms/shared';
import type { AuthenticatedUser } from '../auth/authenticated-user';
import { CurrentUser, Roles } from '../auth/decorators';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { InvoicesService } from './invoices.service';
import { toCsv } from '../domain/csv';
import { ReportsService } from './reports.service';

@Controller('invoices')
export class InvoicesController {
  constructor(private readonly invoices: InvoicesService) {}

  /** An admin sees every invoice; a broker sees only their own. */
  @Get()
  list(@CurrentUser() user: AuthenticatedUser): Promise<Invoice[]> {
    return this.invoices.list(user);
  }

  @Post()
  @Roles('ADMIN')
  raise(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(RaiseInvoiceRequest)) body: RaiseInvoiceRequest,
  ): Promise<Invoice> {
    return this.invoices.raise(user, body);
  }

  @Post(':id/paid')
  @Roles('ADMIN')
  markPaid(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(MarkInvoicePaidRequest)) body: MarkInvoicePaidRequest,
  ): Promise<Invoice> {
    return this.invoices.markPaid(user, id, body);
  }

  /** A broker disputes their own; an admin can dispute any. */
  @Post(':id/dispute')
  dispute(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(DisputeInvoiceRequest)) body: DisputeInvoiceRequest,
  ): Promise<Invoice> {
    return this.invoices.dispute(user, id, body);
  }
}

/** FR-13. Management reporting is an administrative view throughout. */
@Controller('reports')
@Roles('ADMIN')
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get('summary')
  summary(@Query(new ZodValidationPipe(ReportRange)) range: ReportRange): Promise<PipelineSummary> {
    return this.reports.summary(range);
  }

  @Get('brokers')
  brokers(
    @Query(new ZodValidationPipe(ReportRange)) range: ReportRange,
  ): Promise<BrokerPerformanceRow[]> {
    return this.reports.byBroker(range);
  }

  @Get('localities')
  localities(
    @Query(new ZodValidationPipe(ReportRange)) range: ReportRange,
  ): Promise<LocalityPerformanceRow[]> {
    return this.reports.byLocality(range);
  }

  /** Opens directly in Excel; PDF is the browser's print dialogue on the page. */
  @Get('brokers.csv')
  @Header('content-type', 'text/csv; charset=utf-8')
  @Header('content-disposition', 'attachment; filename="broker-performance.csv"')
  async brokersCsv(@Query(new ZodValidationPipe(ReportRange)) range: ReportRange): Promise<string> {
    return toCsv(await this.reports.byBroker(range));
  }

  @Get('localities.csv')
  @Header('content-type', 'text/csv; charset=utf-8')
  @Header('content-disposition', 'attachment; filename="locality-performance.csv"')
  async localitiesCsv(
    @Query(new ZodValidationPipe(ReportRange)) range: ReportRange,
  ): Promise<string> {
    return toCsv(await this.reports.byLocality(range));
  }
}
