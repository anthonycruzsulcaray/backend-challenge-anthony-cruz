import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { ConfirmationRequest } from '../../domain/claim/entity/confirmation-request.entity.ts';
import { ConfirmationStatus } from '../../domain/claim/entity/confirmation-status.entity.ts';
import type { ConfirmationProvider } from '../../domain/claim/repository/confirmation-provider.ts';

@Injectable()
export class HttpConfirmationProvider implements ConfirmationProvider {
  constructor(private readonly configService: ConfigService) {}

  async confirm(input: ConfirmationRequest): Promise<ConfirmationStatus> {
    const url = new URL(
      '/v1/confirmations',
      this.configService.getOrThrow<string>('confirmationProvider.url'),
    );
    const timeoutMs = this.configService.getOrThrow<number>(
      'confirmationProvider.timeoutMs',
    );
    const requestBody = JSON.stringify({
      claim_ref: input.claimUuid,
      user_id: input.userUuid,
      promo_id: input.promotionUuid,
    });
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: requestBody,
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (![200, 409, 422].includes(response.status)) {
      throw new Error(
        `Estado HTTP inesperado del proveedor de confirmaciones: ${response.status}`,
      );
    }

    const body: unknown = await response.json();
    if (
      typeof body !== 'object' ||
      body === null ||
      !('claim_ref' in body) ||
      body.claim_ref !== input.claimUuid ||
      !('status' in body) ||
      (body.status !== ConfirmationStatus.CONFIRMED &&
        body.status !== ConfirmationStatus.REJECTED) ||
      (response.status === 422 && body.status !== ConfirmationStatus.REJECTED)
    ) {
      throw new Error('La respuesta del proveedor de confirmaciones no es válida.');
    }

    return body.status;
  }
}
