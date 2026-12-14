import { InvalidPromotionError } from '../errors/invalid-promotion.error.ts';

export type PromotionStatus = 'SCHEDULED' | 'ACTIVE' | 'EXPIRED';

export interface PromotionProperties {
  uuid: string;
  capacity: number;
  startsAt: Date;
  endsAt: Date;
  createdAt: Date;
}

export class Promotion {
  private constructor(
    readonly uuid: string,
    readonly capacity: number,
    readonly startsAt: Date,
    readonly endsAt: Date,
    readonly createdAt: Date,
  ) {}

  static create(properties: PromotionProperties): Promotion {
    if (properties.uuid.trim().length === 0) {
      throw new InvalidPromotionError(
        'El identificador de la promoción es obligatorio.',
      );
    }

    if (
      !Number.isSafeInteger(properties.capacity) ||
      properties.capacity <= 0
    ) {
      throw new InvalidPromotionError(
        'La capacidad de la promoción debe ser un entero positivo.',
      );
    }

    const dates = [
      properties.startsAt,
      properties.endsAt,
      properties.createdAt,
    ];
    if (dates.some((date) => Number.isNaN(date.getTime()))) {
      throw new InvalidPromotionError(
        'Las fechas de la promoción deben ser válidas.',
      );
    }

    if (properties.startsAt >= properties.endsAt) {
      throw new InvalidPromotionError(
        'La fecha de fin de la promoción debe ser posterior a la de inicio.',
      );
    }

    if (properties.endsAt <= properties.createdAt) {
      throw new InvalidPromotionError(
        'La fecha de fin de la promoción debe ser futura.',
      );
    }

    return new Promotion(
      properties.uuid,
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
