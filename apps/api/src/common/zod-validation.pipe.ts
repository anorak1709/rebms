import { BadRequestException, Injectable, type PipeTransform } from '@nestjs/common';
import type { z, ZodTypeAny } from 'zod';

/**
 * The zod counterpart to Nest's class-validator pipe. Applied per-parameter
 * rather than globally, so the schema that validates a request body is the same
 * object the client imports from @rebms/shared.
 *
 * Generic over the schema rather than its output: `ZodSchema<T>` fixes the
 * schema's *input* type to `unknown`, which any schema carrying a `.transform()`
 * or `.default()` fails to satisfy.
 */
@Injectable()
export class ZodValidationPipe<S extends ZodTypeAny> implements PipeTransform<unknown, z.infer<S>> {
  constructor(private readonly schema: S) {}

  transform(value: unknown): z.infer<S> {
    const result = this.schema.safeParse(value);
    if (!result.success) {
      throw new BadRequestException({
        message: 'Request failed validation',
        issues: result.error.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message,
        })),
      });
    }
    return result.data as z.infer<S>;
  }
}
