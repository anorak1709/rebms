import 'reflect-metadata';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import type { IncomingMessage } from 'node:http';
import { AppModule } from './app.module';
import { AllExceptionsFilter } from './common/exception.filter';
import { env } from './config/env';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    new FastifyAdapter({
      trustProxy: true,
      /**
       * Structured request logs in production, quiet in development where Nest
       * already narrates. Each line carries the request id below, so a log
       * aggregator can stitch a request to the error it produced.
       */
      logger: env.NODE_ENV === 'production' && {
        level: env.LOG_LEVEL,
        redact: ['req.headers.authorization', 'req.headers.cookie'],
      },
      // 1 MB is Fastify's default and is right here: every upload goes straight
      // to object storage through a presigned URL, so no request body carries a
      // file. A larger cap would only widen what a single request can cost.
      bodyLimit: 1_048_576,
      genReqId: (request: IncomingMessage) =>
        (request.headers['x-request-id'] as string | undefined) ?? crypto.randomUUID(),
    }),
  );

  app.setGlobalPrefix('api');
  app.useGlobalFilters(new AllExceptionsFilter());

  /**
   * Security headers. The API serves JSON, never HTML, so the content policy
   * can be as narrow as it goes — nothing is allowed to load, because nothing
   * should ever be rendering these responses.
   */
  await app.register(helmet, {
    contentSecurityPolicy: {
      directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"], baseUri: ["'none'"] },
    },
    // The API is not the origin the browser loads documents from, and the SPA
    // needs to read responses cross-origin in development.
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    hsts: env.NODE_ENV === 'production' ? { maxAge: 15_552_000, includeSubDomains: true } : false,
  });

  /**
   * Rate limiting, keyed on the caller rather than the connection: behind a
   * load balancer every request shares one socket address, so an IP-only key
   * would throttle all authenticated users together.
   */
  await app.register(rateLimit, {
    global: true,
    // Sign-in and registration are the endpoints worth guessing against, so
    // they get a much smaller budget than the rest of the API.
    max: (request: { url: string }) =>
      request.url.startsWith('/api/auth/') ? env.RATE_LIMIT_AUTH_MAX : env.RATE_LIMIT_MAX,
    timeWindow: '1 minute',
    keyGenerator: (request: { headers: { authorization?: string }; ip: string; url: string }) => {
      const auth = request.headers.authorization;
      // The token, not the user id — resolving the user would mean verifying a
      // signature before the limiter has decided whether to do any work at all.
      const caller = auth ? `t:${auth.slice(-24)}` : `ip:${request.ip}`;
      // Sign-in counts against its own budget. Sharing one counter across two
      // different limits means a burst of anonymous requests — a page of
      // listing photographs, say — spends the allowance for signing in.
      return request.url.startsWith('/api/auth/') ? `auth:${caller}` : `api:${caller}`;
    },
  });

  app.enableCors({
    origin: env.CORS_ORIGIN.split(',').map((origin) => origin.trim()),
    credentials: true,
  });
  app.enableShutdownHooks();

  await app.listen(env.PORT, '0.0.0.0');
  Logger.log(`REBMS API listening on :${env.PORT} (${env.NODE_ENV})`, 'Bootstrap');
}

void bootstrap();
