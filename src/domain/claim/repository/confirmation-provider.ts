import type { ConfirmationRequest } from '../entity/confirmation-request.entity.ts';
import type { ConfirmationStatus } from '../entity/confirmation-status.entity.ts';

export interface ConfirmationProvider {
  confirm(input: ConfirmationRequest): Promise<ConfirmationStatus>;
}
