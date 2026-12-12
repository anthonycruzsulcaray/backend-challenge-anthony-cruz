import { BadRequestException } from '@nestjs/common';
import type { CreatePromotionInput } from '../../../application/use-cases/create-promotion.use-case.js';

const isoDateTimePattern =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;

export function parseCreatePromotionRequest(
  body: unknown,
): CreatePromotionInput {
  if (!isRecord(body)) {
    throw new BadRequestException('Request body must be a JSON object.');
  }

  const capacity = body.capacity;
  if (
    typeof capacity !== 'number' ||
    !Number.isSafeInteger(capacity) ||
    capacity <= 0
  ) {
    throw new BadRequestException('capacity must be a positive integer.');
  }

  return {
    capacity,
    startsAt: parseDate(body.startsAt, 'startsAt'),
    endsAt: parseDate(body.endsAt, 'endsAt'),
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseDate(value: unknown, fieldName: string): Date {
  if (typeof value !== 'string' || !isoDateTimePattern.test(value)) {
    throw new BadRequestException(
      `${fieldName} must be an ISO 8601 date-time with a timezone.`,
    );
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new BadRequestException(`${fieldName} must be a valid date-time.`);
  }

  return date;
}
