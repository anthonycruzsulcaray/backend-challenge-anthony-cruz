export class InvalidPromotionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidPromotionError';
  }
}
