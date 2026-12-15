export const ConfirmationStatus = {
  CONFIRMED: 'CONFIRMED',
  REJECTED: 'REJECTED',
} as const;

export type ConfirmationStatus =
  (typeof ConfirmationStatus)[keyof typeof ConfirmationStatus];
