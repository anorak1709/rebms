import { Injectable, type NestMiddleware } from '@nestjs/common';
import { requestContext } from '@rebms/db';
import { randomUUID } from 'node:crypto';

/**
 * Opens the AsyncLocalStorage scope for the request.
 *
 * This runs as middleware rather than an interceptor because guards execute
 * before interceptors, and the auth guard needs a live store to record the
 * actor into.
 */
@Injectable()
export class RequestContextMiddleware implements NestMiddleware {
  use(
    req: { headers: Record<string, string | string[] | undefined> },
    _res: unknown,
    next: () => void,
  ): void {
    const header = req.headers['x-request-id'];
    const requestId = (Array.isArray(header) ? header[0] : header) ?? randomUUID();
    requestContext.run({ requestId }, next);
  }
}
