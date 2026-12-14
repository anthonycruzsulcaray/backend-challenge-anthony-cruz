import {
  apiBaseUrl,
  createClaim,
  createPromotion,
  getClaim,
  getPromotionReport,
} from './api/client.ts';
import type {
  ClaimResponse,
  ClaimStatus,
  PromotionReportResponse,
  PromotionResponse,
  PromotionStatus,
} from './api/types.ts';
import './style.css';

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const promotionStatusLabels: Record<PromotionStatus, string> = {
  SCHEDULED: 'Programada',
  ACTIVE: 'Activa',
  EXPIRED: 'Vencida',
};

const claimStatusLabels: Record<ClaimStatus, string> = {
  PENDING: 'Pendiente',
  WAITING: 'En espera',
  CONFIRMED: 'Confirmado',
  FAILED: 'Fallido',
};

const promotionForm = getRequiredElement<HTMLFormElement>(
  '#create-promotion-form',
);
const claimForm = getRequiredElement<HTMLFormElement>('#create-claim-form');
const claimLookupForm =
  getRequiredElement<HTMLFormElement>('#claim-lookup-form');
const reportLookupForm = getRequiredElement<HTMLFormElement>(
  '#report-lookup-form',
);

const apiBaseElement = getRequiredElement<HTMLElement>('#api-base-url');
apiBaseElement.textContent = apiBaseUrl;

const docsLink = getRequiredElement<HTMLAnchorElement>('#api-docs-link');
docsLink.href = `${apiBaseUrl}/docs`;

const promotionStartInput = getRequiredInput(promotionForm, 'starts_at');
const promotionEndInput = getRequiredInput(promotionForm, 'ends_at');

setDefaultPromotionDates();
promotionStartInput.addEventListener('change', () => {
  promotionEndInput.min = promotionStartInput.value;
});

registerForm(
  promotionForm,
  async () => {
    const capacity = Number(readRequiredValue(promotionForm, 'capacity'));
    if (!Number.isSafeInteger(capacity) || capacity < 1) {
      throw new Error('La capacidad debe ser un número entero mayor que cero.');
    }

    const startsAt = parseLocalDateTime(
      readRequiredValue(promotionForm, 'starts_at'),
      'La fecha de inicio no es válida.',
    );
    const endsAt = parseLocalDateTime(
      readRequiredValue(promotionForm, 'ends_at'),
      'La fecha de cierre no es válida.',
    );
    if (startsAt.getTime() <= Date.now()) {
      throw new Error('La fecha de inicio debe estar en el futuro.');
    }
    if (endsAt.getTime() <= startsAt.getTime()) {
      throw new Error('La fecha de cierre debe ser posterior al inicio.');
    }

    return createPromotion({
      capacity,
      starts_at: startsAt.toISOString(),
      ends_at: endsAt.toISOString(),
    });
  },
  (promotion) => {
    getRequiredInput(claimForm, 'promotion_uuid').value =
      promotion.promotion_uuid;
    getRequiredInput(reportLookupForm, 'promotion_uuid').value =
      promotion.promotion_uuid;
    renderPromotion(promotion);
  },
  '#promotion-feedback',
  '#promotion-result',
  'La promoción se creó correctamente.',
);

registerForm(
  claimForm,
  () => {
    const promotionUuid = readUuid(claimForm, 'promotion_uuid');
    const userUuid = readUuid(claimForm, 'user_uuid');
    return createClaim(promotionUuid, { user_uuid: userUuid });
  },
  (claim) => {
    getRequiredInput(claimLookupForm, 'claim_uuid').value = claim.claim_uuid;
    renderClaim(claim, '#claim-result');
  },
  '#claim-feedback',
  '#claim-result',
  'El reclamo se registró correctamente.',
);

registerForm(
  claimLookupForm,
  () => getClaim(readUuid(claimLookupForm, 'claim_uuid')),
  (claim) => renderClaim(claim, '#claim-lookup-result'),
  '#claim-lookup-feedback',
  '#claim-lookup-result',
  'Se consultó el estado del reclamo.',
);

registerForm(
  reportLookupForm,
  () => getPromotionReport(readUuid(reportLookupForm, 'promotion_uuid')),
  renderPromotionReport,
  '#report-feedback',
  '#report-result',
  'Se actualizó el reporte de la promoción.',
);

function registerForm<T>(
  form: HTMLFormElement,
  submit: () => Promise<T>,
  render: (result: T) => void,
  feedbackSelector: string,
  resultSelector: string,
  successMessage: string,
): void {
  const feedback = getRequiredElement<HTMLElement>(feedbackSelector);
  const resultElement = getRequiredElement<HTMLElement>(resultSelector);
  const submitButton = getRequiredElement<HTMLButtonElement>(
    'button[type="submit"]',
    form,
  );

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    submitButton.disabled = true;
    setFeedback(feedback, 'Procesando solicitud…');

    void Promise.resolve()
      .then(submit)
      .then((result) => {
        render(result);
        setFeedback(feedback, successMessage, 'success');
      })
      .catch((error: unknown) => {
        if (!(error instanceof Error)) {
          console.error('Error inesperado en la interfaz.', error);
        }
        resultElement.replaceChildren();
        setFeedback(
          feedback,
          error instanceof Error
            ? error.message
            : 'Ocurrió un error inesperado. Inténtalo de nuevo.',
          'error',
        );
      })
      .finally(() => {
        submitButton.disabled = false;
      });
  });
}

function renderPromotion(promotion: PromotionResponse): void {
  showResult(
    '#promotion-result',
    'Promoción creada',
    [
      { label: 'Identificador', value: promotion.promotion_uuid, isCode: true },
      { label: 'Capacidad', value: String(promotion.capacity) },
      { label: 'Inicio', value: formatDate(promotion.starts_at) },
      { label: 'Cierre', value: formatDate(promotion.ends_at) },
    ],
    promotionStatusLabels[promotion.status],
    promotion.status.toLowerCase(),
  );
}

function renderClaim(claim: ClaimResponse, resultSelector: string): void {
  showResult(
    resultSelector,
    'Detalle del reclamo',
    [
      { label: 'Identificador', value: claim.claim_uuid, isCode: true },
      { label: 'Promoción', value: claim.promotion_uuid, isCode: true },
      { label: 'Creado', value: formatDate(claim.created_at) },
    ],
    claimStatusLabels[claim.status],
    claim.status.toLowerCase(),
  );
}

function renderPromotionReport(report: PromotionReportResponse): void {
  showResult('#report-result', 'Reporte de promoción', [
    { label: 'Promoción', value: report.promotion_uuid, isCode: true },
    { label: 'Confirmados', value: String(report.confirmed) },
    { label: 'Pendientes', value: String(report.pending) },
    { label: 'En espera', value: String(report.waiting) },
    { label: 'Fallidos', value: String(report.failed) },
    { label: 'En cuarentena', value: String(report.quarantined) },
  ]);
}

function showResult(
  selector: string,
  title: string,
  rows: Array<{ label: string; value: string; isCode?: boolean }>,
  statusLabel?: string,
  statusClass?: string,
): void {
  const card = document.createElement('article');
  card.className = 'result-card';

  const header = document.createElement('div');
  header.className = 'result-header';

  const heading = document.createElement('h4');
  heading.className = 'result-title';
  heading.textContent = title;
  header.append(heading);

  if (statusLabel && statusClass) {
    const badge = document.createElement('span');
    badge.className = `status-badge is-${statusClass}`;
    badge.textContent = statusLabel;
    header.append(badge);
  }

  const list = document.createElement('dl');
  list.className = 'result-list';

  for (const row of rows) {
    const wrapper = document.createElement('div');
    wrapper.className = 'result-row';

    const label = document.createElement('dt');
    label.textContent = row.label;

    const value = document.createElement('dd');
    if (row.isCode) {
      const code = document.createElement('code');
      code.textContent = row.value;
      value.append(code);
    } else {
      value.textContent = row.value;
    }

    wrapper.append(label, value);
    list.append(wrapper);
  }

  card.append(header, list);
  getRequiredElement<HTMLElement>(selector).replaceChildren(card);
}

function getRequiredInput(
  form: HTMLFormElement,
  name: string,
): HTMLInputElement {
  const input = form.elements.namedItem(name);
  if (!(input instanceof HTMLInputElement)) {
    throw new Error(`No se encontró el campo de formulario "${name}".`);
  }
  return input;
}

function readRequiredValue(form: HTMLFormElement, name: string): string {
  const value = getRequiredInput(form, name).value.trim();
  if (value.length === 0) {
    throw new Error('Completa todos los campos requeridos.');
  }
  return value;
}

function readUuid(form: HTMLFormElement, name: string): string {
  const value = readRequiredValue(form, name);
  if (!uuidPattern.test(value)) {
    throw new Error('Introduce un UUID válido.');
  }
  return value;
}

function parseLocalDateTime(value: string, errorMessage: string): Date {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new Error(errorMessage);
  }
  return date;
}

function setDefaultPromotionDates(): void {
  const now = new Date();
  const startsAt = new Date(now.getTime() + 60 * 60 * 1000);
  const endsAt = new Date(startsAt.getTime() + 24 * 60 * 60 * 1000);

  promotionStartInput.value = toLocalDateTimeValue(startsAt);
  promotionStartInput.min = toLocalDateTimeValue(now);
  promotionEndInput.value = toLocalDateTimeValue(endsAt);
  promotionEndInput.min = promotionStartInput.value;
}

function toLocalDateTimeValue(date: Date): string {
  const localDate = new Date(
    date.getTime() - date.getTimezoneOffset() * 60_000,
  );
  return localDate.toISOString().slice(0, 16);
}

function formatDate(value: string): string {
  return new Intl.DateTimeFormat('es', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value));
}

function setFeedback(
  element: HTMLElement,
  message: string,
  state?: 'error' | 'success',
): void {
  element.textContent = message;
  element.className = state ? `feedback is-${state}` : 'feedback';
}

function getRequiredElement<T extends HTMLElement>(
  selector: string,
  parent: ParentNode = document,
): T {
  const element = parent.querySelector<T>(selector);
  if (!element) {
    throw new Error(`No se encontró el elemento requerido "${selector}".`);
  }
  return element;
}
