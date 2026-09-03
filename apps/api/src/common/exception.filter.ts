import {
  Catch,
  HttpException,
  Logger,
  type ArgumentsHost,
  type ExceptionFilter,
} from '@nestjs/common';

interface ErrorBody {
  statusCode: number;
  error: string;
  message: string | string[];
  /** Quotable by the person who hit it, greppable by whoever reads the logs. */
  requestId: string;
}

/**
 * One place where a failure becomes both a log line and a response.
 *
 * The two carry the same request id, which is the whole point: a user reporting
 * "it said something went wrong" hands over an id that finds the exact stack
 * trace. Unexpected errors are logged with their stack and answered with a
 * generic message — an internal error message is a description of internals.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('Http');

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const request = http.getRequest<{
      id?: string;
      url?: string;
      method?: string;
      user?: { id: string };
    }>();
    const reply = http.getResponse<{
      status(code: number): { send(body: ErrorBody): void };
    }>();

    const requestId = request.id ?? 'unknown';
    const isHttp = exception instanceof HttpException;
    const status = isHttp ? exception.getStatus() : 500;

    const payload = isHttp ? exception.getResponse() : null;
    const message =
      typeof payload === 'string'
        ? payload
        : ((payload as { message?: string | string[] } | null)?.message ??
          'Something went wrong on our side');

    const where = `${request.method ?? '?'} ${request.url ?? '?'}`;
    const who = request.user?.id ? ` user=${request.user.id}` : '';

    if (status >= 500) {
      // Only a genuine server fault gets a stack; a 400 is the caller being
      // told no, and logging a stack for each one buries the real failures.
      this.logger.error(
        `${status} ${where} id=${requestId}${who}`,
        exception instanceof Error ? exception.stack : String(exception),
      );
    } else {
      this.logger.warn(`${status} ${where} id=${requestId}${who} — ${JSON.stringify(message)}`);
    }

    reply.status(status).send({
      statusCode: status,
      error: isHttp ? exception.name.replace(/Exception$/, '') : 'InternalServerError',
      message: status >= 500 ? 'Something went wrong on our side' : message,
      requestId,
    });
  }
}
