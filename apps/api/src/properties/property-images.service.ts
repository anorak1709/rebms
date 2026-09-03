import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import {
  ALLOWED_IMAGE_MIME_TYPES,
  MAX_IMAGE_BYTES,
  MAX_IMAGES_PER_PROPERTY,
  type PropertyImage,
  type RegisterImageRequest,
  type RequestImageUploadRequest,
  type UploadTicket,
} from '@rebms/shared';
import type { AuthenticatedUser } from '../auth/authenticated-user';
import { PUBLIC_PROPERTY_STATUSES } from '../authz/ability.factory';
import { env } from '../config/env';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { PropertiesService } from './properties.service';

/**
 * FR-02 photographs, on the same three-step upload as documents: the file goes
 * straight from the browser to the bucket, and the API records it only after
 * reading back what actually landed there.
 *
 * They differ from documents in who may look: a document is evidence for the
 * administrator verifying the listing, while a photograph is for anyone who can
 * see the listing at all.
 */
@Injectable()
export class PropertyImagesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly properties: PropertiesService,
  ) {}

  async requestUploadUrl(
    user: AuthenticatedUser,
    propertyId: string,
    input: RequestImageUploadRequest,
  ): Promise<UploadTicket> {
    await this.properties.assertCanAttach(user, propertyId);
    await this.assertRoomForAnother(propertyId);

    const storageKey = this.storage.buildKey(`properties/${propertyId}/images`, input.originalName);
    return {
      storageKey,
      uploadUrl: await this.storage.presignUpload(storageKey, input.mimeType),
      expiresInSeconds: env.S3_URL_TTL_SECONDS,
      maxBytes: MAX_IMAGE_BYTES,
    };
  }

  async register(
    user: AuthenticatedUser,
    propertyId: string,
    input: RegisterImageRequest,
  ): Promise<PropertyImage> {
    await this.properties.assertCanAttach(user, propertyId);
    await this.assertRoomForAnother(propertyId);

    // The key must be one this API issued for this property, or a caller could
    // attach an object belonging to someone else's listing.
    if (!input.storageKey.startsWith(`properties/${propertyId}/images/`)) {
      throw new BadRequestException('storageKey does not belong to this property');
    }

    const stat = await this.storage.stat(input.storageKey);
    if (!stat) throw new BadRequestException('No uploaded object found at that key');

    // Size and type are read from the bucket, never taken from the request.
    if (stat.sizeBytes > MAX_IMAGE_BYTES) {
      await this.storage.remove(input.storageKey);
      throw new BadRequestException(
        `That image is ${(stat.sizeBytes / 1024 / 1024).toFixed(1)} MB; the limit is ${
          MAX_IMAGE_BYTES / 1024 / 1024
        } MB`,
      );
    }
    if (!(ALLOWED_IMAGE_MIME_TYPES as readonly string[]).includes(stat.mimeType)) {
      await this.storage.remove(input.storageKey);
      throw new BadRequestException(`${stat.mimeType} is not an image this gallery accepts`);
    }

    const existing = await this.prisma.client.propertyImage.count({ where: { propertyId } });
    const image = await this.prisma.client.propertyImage.create({
      data: {
        propertyId,
        storageKey: input.storageKey,
        caption: input.caption,
        sortOrder: existing,
        // The first photograph is the cover until someone says otherwise.
        isPrimary: existing === 0,
      },
    });

    return this.toDto(image);
  }

  async list(user: AuthenticatedUser, propertyId: string): Promise<PropertyImage[]> {
    await this.properties.assertCanRead(user, propertyId);
    const images = await this.prisma.client.propertyImage.findMany({
      where: { propertyId },
      orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }],
    });
    return Promise.all(images.map((image) => this.toDto(image)));
  }

  /** The cover shot, which is what a search result and a card show. */
  async setPrimary(
    user: AuthenticatedUser,
    propertyId: string,
    imageId: string,
  ): Promise<PropertyImage[]> {
    await this.properties.assertCanAttach(user, propertyId);
    const image = await this.prisma.client.propertyImage.findFirst({
      where: { id: imageId, propertyId },
    });
    if (!image) throw new NotFoundException(`No image ${imageId}`);

    // One cover, always: demote in the same transaction that promotes.
    await this.prisma.client.$transaction([
      this.prisma.client.propertyImage.updateMany({
        where: { propertyId },
        data: { isPrimary: false },
      }),
      this.prisma.client.propertyImage.update({
        where: { id: imageId },
        data: { isPrimary: true },
      }),
    ]);

    return this.list(user, propertyId);
  }

  async remove(user: AuthenticatedUser, propertyId: string, imageId: string): Promise<void> {
    await this.properties.assertCanAttach(user, propertyId);
    const image = await this.prisma.client.propertyImage.findFirst({
      where: { id: imageId, propertyId },
    });
    if (!image) throw new NotFoundException(`No image ${imageId}`);

    await this.prisma.client.propertyImage.delete({ where: { id: imageId } });
    // The object goes too — an orphaned file in a bucket is a bill nobody reads.
    await this.storage.remove(image.storageKey);

    // Deleting the cover leaves the listing without one, so promote the next.
    if (image.isPrimary) {
      const next = await this.prisma.client.propertyImage.findFirst({
        where: { propertyId },
        orderBy: { sortOrder: 'asc' },
      });
      if (next) {
        await this.prisma.client.propertyImage.update({
          where: { id: next.id },
          data: { isPrimary: true },
        });
      }
    }
  }

  /**
   * The address a card and a search result point at, resolved without a token.
   *
   * An <img> cannot carry an Authorization header, so this one route is public
   * — and therefore only answers for listings the public may already see. A
   * photograph of a draft is not reachable here at any URL; the owner's own
   * gallery gets a signed link through `list` instead.
   */
  async publicImageUrl(propertyId: string, imageId: string): Promise<string> {
    const image = await this.prisma.client.propertyImage.findFirst({
      where: {
        id: imageId,
        propertyId,
        property: { status: { in: [...PUBLIC_PROPERTY_STATUSES] } },
      },
      select: { storageKey: true },
    });
    if (!image) throw new NotFoundException('No such image');
    return this.storage.presignDownload(image.storageKey);
  }

  private async assertRoomForAnother(propertyId: string): Promise<void> {
    const count = await this.prisma.client.propertyImage.count({ where: { propertyId } });
    if (count >= MAX_IMAGES_PER_PROPERTY) {
      throw new BadRequestException(
        `A listing carries at most ${MAX_IMAGES_PER_PROPERTY} photographs`,
      );
    }
  }

  private async toDto(image: {
    id: string;
    storageKey: string;
    caption: string | null;
    isPrimary: boolean;
    sortOrder: number;
    createdAt: Date;
  }): Promise<PropertyImage> {
    return {
      id: image.id,
      url: await this.storage.presignDownload(image.storageKey),
      caption: image.caption,
      isPrimary: image.isPrimary,
      sortOrder: image.sortOrder,
      createdAt: image.createdAt.toISOString(),
    };
  }
}
