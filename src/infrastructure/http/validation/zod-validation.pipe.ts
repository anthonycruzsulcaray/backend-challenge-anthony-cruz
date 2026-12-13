import { BadRequestException, type PipeTransform } from '@nestjs/common';
import { config, locales, type ZodType } from 'zod';

config(locales.es());

export class ZodValidationPipe<T> implements PipeTransform<unknown, T> {
  constructor(private readonly schema: ZodType<T>) {}

  transform(value: unknown): T {
    const result = this.schema.safeParse(value);
    if (!result.success) {
      throw new BadRequestException(
        result.error.issues.map((issue) => {
          const field = issue.path.join('.');
          return field ? `${field}: ${issue.message}` : issue.message;
        }),
      );
    }

    return result.data;
  }
}
