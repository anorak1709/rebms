import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import {
  ALLOWED_DOCUMENT_MIME_TYPES,
  MAX_DOCUMENT_BYTES,
  type PropertyDocumentSummary,
  type RegisterDocumentRequest,
  type RequestUploadUrlRequest,
  type SignedUrlResponse,
  type UploadTicket,
} from '@rebms/shared';
import { env } from '../config/env';
import type { AuthenticatedUser } from '../auth/authenticated-user';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { toDocumentSummary } from './properties.mapper';
import { PropertiesService } from './properties.service';

@Injectable()
export class PropertyDocumentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly properties: PropertiesService,
  ) {}

  async requestUploadUrl(
    user: AuthenticatedUser,
    propertyId: string,
    input: RequestUploadUrlRequest,
  ): Promise<UploadTicket> {
    // Reuses the listing's own write check, so document permissions cannot
    // drift away from listing permissions.
    await this.properties.assertCanAttach(user, propertyId);

    const storageKey = this.storage.buildKey(
      `properties/${propertyId}/documents`,
      input.originalName,
    );
    return {
      storageKey,
      uploadUrl: await this.storage.presignUpload(storageKey, input.mimeType),
      expiresInSeconds: env.S3_URL_TTL_SECONDS,
      maxBytes: MAX_DOCUMENT_BYTES,
    };
  }

  async register(
    user: AuthenticatedUser,
    propertyId: string,
    input: RegisterDocumentRequest,
  ): Promise<PropertyDocumentSummary> {
    await this.properties.assertCanAttach(user, propertyId);

    // The key must be one this API issued for this property. Without this a
    // caller could register an object belonging to somebody else's listing.
    if (!input.storageKey.startsWith(`properties/${propertyId}/documents/`)) {
      throw new BadRequestException('storageKey does not belong to this property');
    }

    const stat = await this.storage.stat(input.storageKey);
    if (!stat) {
      throw new BadRequestException('No uploaded object found at that key');
    }

    // Size and type come from the bucket, not from the request body.
    if (stat.sizeBytes > MAX_DOCUMENT_BYTES) {
      await this.storage.remove(input.storageKey);
      throw new BadRequestException(
        `The uploaded file is ${stat.sizeBytes} bytes; the limit is ${MAX_DOCUMENT_BYTES}`,
      );
    }
    if (!(ALLOWED_DOCUMENT_MIME_TYPES as readonly string[]).includes(stat.mimeType)) {
      await this.storage.remove(input.storageKey);
      throw new BadRequestException(`Unsupported file type ${stat.mimeType}`);
    }

    const document = await this.prisma.client.propertyDocument.create({
      data: {
        propertyId,
        type: input.type,
        storageKey: input.storageKey,
        originalName: input.originalName,
        mimeType: stat.mimeType,
        sizeBytes: stat.sizeBytes,
        uploadedById: user.id,
      },
    });

    return toDocumentSummary(document);
  }

  async list(user: AuthenticatedUser, propertyId: string): Promise<PropertyDocumentSummary[]> {
    await this.properties.assertCanAccessPrivateDetail(user, propertyId);
    const documents = await this.prisma.client.propertyDocument.findMany({
      where: { propertyId },
      orderBy: { createdAt: 'asc' },
    });
    return documents.map(toDocumentSummary);
  }

  /** FR-03: the administrator opens the ownership document from here. */
  async downloadUrl(
    user: AuthenticatedUser,
    propertyId: string,
    documentId: string,
  ): Promise<SignedUrlResponse> {
    await this.properties.assertCanAccessPrivateDetail(user, propertyId);

    const document = await this.prisma.client.propertyDocument.findFirst({
      where: { id: documentId, propertyId },
    });
    if (!document) throw new NotFoundException(`No document ${documentId}`);

    return {
      url: await this.storage.presignDownload(document.storageKey, document.originalName),
      expiresInSeconds: env.S3_URL_TTL_SECONDS,
    };
  }
}
