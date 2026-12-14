import type {
  ClaimResponse,
  ClaimStatus,
  CreateClaimRequest,
  CreatePromotionRequest,
  PromotionReportResponse,
  PromotionResponse,
  PromotionStatus,
} from './types.ts';

type JsonRequestInit = Omit<RequestInit, 'headers'> & {
  headers?: Record<string, string>;
};

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const promotionStatuses: readonly PromotionStatus[] = [
  'SCHEDULED',
  'ACTIVE',
  'EXPIRED',
];
const claimStatuses: readonly ClaimStatus[] = [
  'PENDING',
  'WAITING',
  'CONFIRMED',
  'FAILED',
];

const configuredApiUrl = import.meta.env.VITE_API_URL?.trim();
export const apiBaseUrl = (configuredApiUrl || 'http://localhost:3000').replace(
  /\/+$/,
  '',
);

export class ApiError extends Error {
  readonly statusCode?: number;

  constructor(message: string, statusCode?: number) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
  }
}

export async function createPromotion(
  request: CreatePromotionRequest,
): Promise<PromotionResponse> {
  return requestJson(
    '/promotions',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
    },
    parsePromotionResponse,
  );
}

export async function createClaim(
  promotionUuid: string,
  request: CreateClaimRequest,
): Promise<ClaimResponse> {
  return requestJson(
    `/promotions/${encodeURIComponent(promotionUuid)}/claims`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
    },
    parseClaimResponse,
  );
}

export async function getClaim(claimUuid: string): Promise<ClaimResponse> {
  return requestJson(
    `/claims/${encodeURIComponent(claimUuid)}`,
    { method: 'GET' },
    parseClaimResponse,
  );
}

export async function getPromotionReport(
  promotionUuid: string,
): Promise<PromotionReportResponse> {
  return requestJson(
    `/promotions/${encodeURIComponent(promotionUuid)}/report`,
    { method: 'GET' },
    parsePromotionReportResponse,
  );
}

async function requestJson<T>(
  path: string,
  init: JsonRequestInit,
  parseResponse: (payload: unknown) => T,
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${apiBaseUrl}${path}`, {
      ...init,
      headers: {
        Accept: 'application/json',
        ...init.headers,
      },
    });
  } catch (error) {
    if (error instanceof TypeError) {
      throw new ApiError(
        'No se pudo conectar con la API. Comprueba que el backend esté en ejecución.',
      );
    }

    throw error;
  }

  const responseText = await response.text();
  let payload: unknown = null;
  if (responseText.length > 0) {
    try {
      payload = JSON.parse(responseText) as unknown;
    } catch {
      if (response.ok) {
        throw new ApiError('La API devolvió una respuesta no válida.');
      }
      payload = responseText;
    }
  }

  if (!response.ok) {
    throw new ApiError(getErrorMessage(payload), response.status);
  }

  return parseResponse(payload);
}

function getErrorMessage(payload: unknown): string {
  if (typeof payload === 'string' && payload.trim().length > 0) {
    return payload;
  }

  if (!isRecord(payload)) {
    return 'La API no pudo completar la solicitud.';
  }

  const message = payload['message'];
  if (typeof message === 'string' && message.trim().length > 0) {
    return message;
  }

  if (Array.isArray(message)) {
    const messages = message.filter(
      (item): item is string =>
        typeof item === 'string' && item.trim().length > 0,
    );
    if (messages.length > 0) {
      return messages.join(' ');
    }
  }

  return 'La API no pudo completar la solicitud.';
}

function parsePromotionResponse(payload: unknown): PromotionResponse {
  if (
    !isRecord(payload) ||
    !isUuid(payload['promotion_uuid']) ||
    !isPositiveSafeInteger(payload['capacity']) ||
    !isDateString(payload['starts_at']) ||
    !isDateString(payload['ends_at']) ||
    !isDateString(payload['created_at']) ||
    !isPromotionStatus(payload['status'])
  ) {
    throw new ApiError(
      'La API devolvió los datos de promoción en un formato no válido.',
    );
  }

  return {
    promotion_uuid: payload['promotion_uuid'],
    capacity: payload['capacity'],
    starts_at: payload['starts_at'],
    ends_at: payload['ends_at'],
    created_at: payload['created_at'],
    status: payload['status'],
  };
}

function parseClaimResponse(payload: unknown): ClaimResponse {
  if (
    !isRecord(payload) ||
    !isUuid(payload['claim_uuid']) ||
    !isUuid(payload['promotion_uuid']) ||
    !isClaimStatus(payload['status']) ||
    !isDateString(payload['created_at'])
  ) {
    throw new ApiError(
      'La API devolvió los datos del reclamo en un formato no válido.',
    );
  }

  return {
    claim_uuid: payload['claim_uuid'],
    promotion_uuid: payload['promotion_uuid'],
    status: payload['status'],
    created_at: payload['created_at'],
  };
}

function parsePromotionReportResponse(
  payload: unknown,
): PromotionReportResponse {
  if (
    !isRecord(payload) ||
    !isUuid(payload['promotion_uuid']) ||
    !isNonNegativeSafeInteger(payload['confirmed']) ||
    !isNonNegativeSafeInteger(payload['pending']) ||
    !isNonNegativeSafeInteger(payload['waiting']) ||
    !isNonNegativeSafeInteger(payload['failed']) ||
    !isNonNegativeSafeInteger(payload['quarantined'])
  ) {
    throw new ApiError('La API devolvió el reporte en un formato no válido.');
  }

  return {
    promotion_uuid: payload['promotion_uuid'],
    confirmed: payload['confirmed'],
    pending: payload['pending'],
    waiting: payload['waiting'],
    failed: payload['failed'],
    quarantined: payload['quarantined'],
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isUuid(value: unknown): value is string {
  return typeof value === 'string' && uuidPattern.test(value);
}

function isDateString(value: unknown): value is string {
  return typeof value === 'string' && !Number.isNaN(Date.parse(value));
}

function isPositiveSafeInteger(value: unknown): value is number {
  return Number.isSafeInteger(value) && typeof value === 'number' && value > 0;
}

function isNonNegativeSafeInteger(value: unknown): value is number {
  return Number.isSafeInteger(value) && typeof value === 'number' && value >= 0;
}

function isPromotionStatus(value: unknown): value is PromotionStatus {
  return (
    typeof value === 'string' &&
    promotionStatuses.some((status) => status === value)
  );
}

function isClaimStatus(value: unknown): value is ClaimStatus {
  return (
    typeof value === 'string' &&
    claimStatuses.some((status) => status === value)
  );
}
