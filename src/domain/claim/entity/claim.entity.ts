export type ClaimStatus = 'WAITING' | 'PENDING' | 'CONFIRMED' | 'FAILED';

export interface ClaimProperties {
  uuid: string;
  promotionUuid: string;
  userUuid: string;
  status: ClaimStatus;
  createdAt: Date;
}

export class Claim {
  private constructor(
    readonly uuid: string,
    readonly promotionUuid: string,
    readonly userUuid: string,
    readonly status: ClaimStatus,
    readonly createdAt: Date,
  ) {}

  static create(properties: ClaimProperties): Claim {
    return new Claim(
      properties.uuid,
      properties.promotionUuid,
      properties.userUuid,
      properties.status,
      new Date(properties.createdAt),
    );
  }
}
