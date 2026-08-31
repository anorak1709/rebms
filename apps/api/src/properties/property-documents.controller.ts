import { Body, Controller, Get, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import {
  RegisterDocumentRequest,
  RequestUploadUrlRequest,
  type PropertyDocumentSummary,
  type SignedUrlResponse,
  type UploadTicket,
} from '@rebms/shared';
import type { AuthenticatedUser } from '../auth/authenticated-user';
import { CurrentUser } from '../auth/decorators';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { PropertyDocumentsService } from './property-documents.service';

@Controller('properties/:propertyId/documents')
export class PropertyDocumentsController {
  constructor(private readonly documents: PropertyDocumentsService) {}

  @Get()
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Param('propertyId', ParseUUIDPipe) propertyId: string,
  ): Promise<PropertyDocumentSummary[]> {
    return this.documents.list(user, propertyId);
  }

  /** Step 1: get a short-lived URL to PUT the file straight to the bucket. */
  @Post('upload-url')
  requestUploadUrl(
    @CurrentUser() user: AuthenticatedUser,
    @Param('propertyId', ParseUUIDPipe) propertyId: string,
    @Body(new ZodValidationPipe(RequestUploadUrlRequest)) body: RequestUploadUrlRequest,
  ): Promise<UploadTicket> {
    return this.documents.requestUploadUrl(user, propertyId, body);
  }

  /** Step 2: record it, after the API has verified the object in the bucket. */
  @Post()
  register(
    @CurrentUser() user: AuthenticatedUser,
    @Param('propertyId', ParseUUIDPipe) propertyId: string,
    @Body(new ZodValidationPipe(RegisterDocumentRequest)) body: RegisterDocumentRequest,
  ): Promise<PropertyDocumentSummary> {
    return this.documents.register(user, propertyId, body);
  }

  @Get(':documentId/url')
  downloadUrl(
    @CurrentUser() user: AuthenticatedUser,
    @Param('propertyId', ParseUUIDPipe) propertyId: string,
    @Param('documentId', ParseUUIDPipe) documentId: string,
  ): Promise<SignedUrlResponse> {
    return this.documents.downloadUrl(user, propertyId, documentId);
  }
}
