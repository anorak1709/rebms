import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Redirect,
} from '@nestjs/common';
import {
  RegisterImageRequest,
  RequestImageUploadRequest,
  type PropertyImage,
  type UploadTicket,
} from '@rebms/shared';
import type { AuthenticatedUser } from '../auth/authenticated-user';
import { CurrentUser, Public } from '../auth/decorators';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { PropertyImagesService } from './property-images.service';

@Controller('properties/:propertyId/images')
export class PropertyImagesController {
  constructor(private readonly images: PropertyImagesService) {}

  /**
   * The cover shot a listing card loads. Public because an <img> tag has no
   * way to present a token — and answers only for listings that are already
   * publicly searchable.
   */
  @Public()
  @Get(':imageId/raw')
  @Redirect()
  async raw(
    @Param('propertyId', ParseUUIDPipe) propertyId: string,
    @Param('imageId', ParseUUIDPipe) imageId: string,
  ): Promise<{ url: string; statusCode: number }> {
    return { url: await this.images.publicImageUrl(propertyId, imageId), statusCode: 302 };
  }

  @Get()
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Param('propertyId', ParseUUIDPipe) propertyId: string,
  ): Promise<PropertyImage[]> {
    return this.images.list(user, propertyId);
  }

  /** Step 1: a short-lived URL to PUT the photograph straight to the bucket. */
  @Post('upload-url')
  requestUploadUrl(
    @CurrentUser() user: AuthenticatedUser,
    @Param('propertyId', ParseUUIDPipe) propertyId: string,
    @Body(new ZodValidationPipe(RequestImageUploadRequest)) body: RequestImageUploadRequest,
  ): Promise<UploadTicket> {
    return this.images.requestUploadUrl(user, propertyId, body);
  }

  /** Step 2: record it, once the API has read back what landed in the bucket. */
  @Post()
  register(
    @CurrentUser() user: AuthenticatedUser,
    @Param('propertyId', ParseUUIDPipe) propertyId: string,
    @Body(new ZodValidationPipe(RegisterImageRequest)) body: RegisterImageRequest,
  ): Promise<PropertyImage> {
    return this.images.register(user, propertyId, body);
  }

  @Post(':imageId/primary')
  setPrimary(
    @CurrentUser() user: AuthenticatedUser,
    @Param('propertyId', ParseUUIDPipe) propertyId: string,
    @Param('imageId', ParseUUIDPipe) imageId: string,
  ): Promise<PropertyImage[]> {
    return this.images.setPrimary(user, propertyId, imageId);
  }

  @Delete(':imageId')
  @HttpCode(204)
  remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('propertyId', ParseUUIDPipe) propertyId: string,
    @Param('imageId', ParseUUIDPipe) imageId: string,
  ): Promise<void> {
    return this.images.remove(user, propertyId, imageId);
  }
}
