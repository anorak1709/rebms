import { Body, Controller, Get, Header, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import {
  GenerateAgreementRequest,
  PlaceOfferRequest,
  RecordDealRequest,
  RespondToOfferRequest,
  type Deal,
  type Offer,
} from '@rebms/shared';
import type { AuthenticatedUser } from '../auth/authenticated-user';
import { CurrentUser } from '../auth/decorators';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { DealsService } from './deals.service';
import { OffersService } from './offers.service';

@Controller('offers')
export class OffersController {
  constructor(private readonly offers: OffersService) {}

  @Get()
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query('propertyId') propertyId?: string,
  ): Promise<Offer[]> {
    return this.offers.list(user, propertyId);
  }

  @Post()
  place(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(PlaceOfferRequest)) body: PlaceOfferRequest,
  ): Promise<Offer> {
    return this.offers.place(user, body);
  }

  /** Accept, reject, counter or withdraw — one door, one state machine. */
  @Post(':id/respond')
  respond(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(RespondToOfferRequest)) body: RespondToOfferRequest,
  ): Promise<Offer> {
    return this.offers.respond(user, id, body);
  }
}

@Controller('deals')
export class DealsController {
  constructor(private readonly deals: DealsService) {}

  @Get()
  list(@CurrentUser() user: AuthenticatedUser): Promise<Deal[]> {
    return this.deals.list(user);
  }

  @Post()
  record(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(RecordDealRequest)) body: RecordDealRequest,
  ): Promise<Deal> {
    return this.deals.record(user, body);
  }

  @Post(':id/agreement')
  generate(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(GenerateAgreementRequest)) body: GenerateAgreementRequest,
  ): Promise<Deal> {
    return this.deals.generateAgreement(user, id, body);
  }

  /**
   * The rendered agreement, as a standalone HTML document.
   *
   * ponytail: the browser's own print-to-PDF is the PDF generator. A headless
   * Chrome or a layout-by-hand PDF library buys nothing here that Ctrl+P does
   * not, and both are a dependency plus a rendering pipeline to keep working.
   * Swap in puppeteer if a server-side PDF ever has to be emailed unattended.
   */
  @Get(':id/agreement')
  @Header('content-type', 'text/html; charset=utf-8')
  agreement(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<string> {
    return this.deals.agreementHtml(user, id);
  }

  @Post(':id/acknowledge')
  acknowledge(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<Deal> {
    return this.deals.acknowledge(user, id);
  }

  @Post(':id/complete')
  complete(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<Deal> {
    return this.deals.complete(user, id);
  }
}
