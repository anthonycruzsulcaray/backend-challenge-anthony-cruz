import type { ConfirmationRequest } from '../entity/confirmation-request.entity.ts';

export interface ConfirmationProvider {
  confirm(input: ConfirmationRequest): Promise<'CONFIRMED' | 'REJECTED'>;
}
