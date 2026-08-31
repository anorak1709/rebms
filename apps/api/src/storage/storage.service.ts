import {
  CreateBucketCommand,
  HeadObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  PutObjectCommand,
  S3Client,
  DeleteObjectCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { env } from '../config/env';

/**
 * Object storage behind presigned URLs.
 *
 * Bytes never pass through the API: the client uploads straight to the bucket
 * and downloads straight from it, using a short-lived signed URL this service
 * mints. That keeps large files off the Node event loop and means an ownership
 * document is never cached by a proxy in front of the API.
 */
@Injectable()
export class StorageService implements OnModuleInit {
  private readonly logger = new Logger(StorageService.name);

  private static config(endpoint: string) {
    return {
      endpoint,
      region: env.S3_REGION,
      forcePathStyle: env.S3_FORCE_PATH_STYLE,
      credentials: {
        accessKeyId: env.S3_ACCESS_KEY_ID,
        secretAccessKey: env.S3_SECRET_ACCESS_KEY,
      },
    };
  }

  /** Used for the API's own calls: HeadObject, CreateBucket, DeleteObject. */
  private readonly client = new S3Client(StorageService.config(env.S3_ENDPOINT));

  /**
   * Used only to sign URLs handed to a browser. Separate because the hostname
   * is part of the SigV4 signature: signing with the internal endpoint produces
   * a URL the browser cannot resolve, and rewriting the host afterwards
   * invalidates the signature.
   */
  private readonly signer = new S3Client(
    StorageService.config(env.S3_PUBLIC_ENDPOINT ?? env.S3_ENDPOINT),
  );

  async onModuleInit(): Promise<void> {
    if (!env.S3_AUTO_CREATE_BUCKET) return;
    try {
      await this.client.send(new HeadBucketCommand({ Bucket: env.S3_BUCKET }));
    } catch {
      await this.client.send(new CreateBucketCommand({ Bucket: env.S3_BUCKET }));
      this.logger.log(`Created bucket "${env.S3_BUCKET}"`);
    }
  }

  /**
   * Keys are server-generated. A client-supplied key is a path-traversal and
   * overwrite vector, and the original filename is kept in the database where
   * it belongs rather than in the object key.
   */
  buildKey(prefix: string, originalName: string): string {
    const extension = originalName.includes('.')
      ? `.${originalName
          .split('.')
          .pop()
          ?.toLowerCase()
          .replace(/[^a-z0-9]/g, '')}`
      : '';
    return `${prefix}/${randomUUID()}${extension}`;
  }

  presignUpload(key: string, contentType: string): Promise<string> {
    return getSignedUrl(
      this.signer,
      new PutObjectCommand({ Bucket: env.S3_BUCKET, Key: key, ContentType: contentType }),
      { expiresIn: env.S3_URL_TTL_SECONDS },
    );
  }

  presignDownload(key: string, downloadName?: string): Promise<string> {
    return getSignedUrl(
      this.signer,
      new GetObjectCommand({
        Bucket: env.S3_BUCKET,
        Key: key,
        ...(downloadName
          ? {
              ResponseContentDisposition: `attachment; filename="${downloadName.replace(/"/g, '')}"`,
            }
          : {}),
      }),
      { expiresIn: env.S3_URL_TTL_SECONDS },
    );
  }

  /**
   * The bucket's own view of an object.
   *
   * Size and content type are read back from here rather than believed from the
   * request body: the client uploads directly, so anything it tells the API
   * about what it uploaded is a claim, not a fact.
   */
  async stat(key: string): Promise<{ sizeBytes: number; mimeType: string } | null> {
    try {
      const head = await this.client.send(
        new HeadObjectCommand({ Bucket: env.S3_BUCKET, Key: key }),
      );
      return {
        sizeBytes: head.ContentLength ?? 0,
        mimeType: head.ContentType ?? 'application/octet-stream',
      };
    } catch {
      return null;
    }
  }

  async remove(key: string): Promise<void> {
    await this.client.send(new DeleteObjectCommand({ Bucket: env.S3_BUCKET, Key: key }));
  }
}
