import { InvalidPromotionError } from '../errors/invalid-promotion.error.ts';

export type PromotionStatus = 'SCHEDULED' | 'ACTIVE' | 'EXPIRED';

export interface PromotionProperties {
  id: string;
  capacity: number;
  startsAt: Date;
  endsAt: Date;
  createdAt: Date;
}

export class Promotion {
  private constructor(
    readonly id: string,
    readonly capacity: number,
    readonly startsAt: Date,
    readonly endsAt: Date,
    readonly createdAt: Date,
  ) {}

  static create(properties: PromotionProperties): Promotion {
    if (properties.id.trim().length === 0) {
      throw new InvalidPromotionError('Promotion id is required.');
    }

    if (
      !Number.isSafeInteger(properties.capacity) ||
      properties.capacity <= 0
    ) {
      throw new InvalidPromotionError(
        'Promotion capacity must be a positive integer.',
      );
    }

    const dates = [
      properties.startsAt,
      properties.endsAt,
      properties.createdAt,
    ];
    if (dates.some((date) => Number.isNaN(date.getTime()))) {
      throw new InvalidPromotionError('Promotion dates must be valid.');
    }

    if (properties.startsAt >= properties.endsAt) {
      throw new InvalidPromotionError(
        'Promotion end date must be after its start date.',
      );
    }

    if (properties.endsAt <= properties.createdAt) {
      throw new InvalidPromotionError(
        'Promotion end date must be in the future.',
      );
    }

    return new Promotion(
      properties.id,
      properties.capacity,
      new Date(properties.startsAt),
      new Date(properties.endsAt),
      new Date(properties.createdAt),
    );
  }

  getStatus(at: Date): PromotionStatus {
    if (at < this.startsAt) {
      return 'SCHEDULED';
    }

    if (at < this.endsAt) {
      return 'ACTIVE';
    }

    return 'EXPIRED';
  }
}
