import { randomUUID } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { randomUUID } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';

const target = process.argv[2];
if (!target) {
  throw new Error('Indica la URL local del entorno aislado de pruebas.');
}
const url = new URL(target);
if (!['http:', 'https:'].includes(url.protocol) || !['localhost', '127.0.0.1'].includes(url.hostname)) {
  throw new Error('La prueba solo admite una URL HTTP local.');
}
const baseUrl = url.origin;
const requestsPerSecond = 300;
const durationSeconds = 120;
const totalRequests = requestsPerSecond * durationSeconds;
const maxInFlight = 300;
const now = Date.now();
const promotionResponse = await fetch(`${baseUrl}/promotions`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({
    capacity: 500,
    starts_at: new Date(now - 60_000).toISOString(),
    ends_at: new Date(now + 3_600_000).toISOString(),
  }),
});
if (!promotionResponse.ok) {
  throw new Error(`No se pudo crear la promoción: HTTP ${promotionResponse.status}.`);
}
const { promotion_uuid } = await promotionResponse.json();
const start = performance.now();
const pending = [];
const latencies = [];
const errors = [];
let sent = 0;
let completed = 0;
let inFlight = 0;
let maxObservedInFlight = 0;
let stoppedReason;

for (let index = 0; index < totalRequests; index++) {
  const scheduledAt = start + (index * 1000) / requestsPerSecond;
  const delay = scheduledAt - performance.now();
  if (delay > 0) await sleep(delay);
  if (performance.now() - scheduledAt > 1000) {
    stoppedReason = 'El generador de carga se retrasó más de un segundo.';
    break;
  }
  if (inFlight >= maxInFlight) {
    stoppedReason = 'Se alcanzó el límite de solicitudes simultáneas.';
    break;
  }
  const requestStart = performance.now();
  inFlight++;
  sent++;
  maxObservedInFlight = Math.max(maxObservedInFlight, inFlight);
  pending.push(
    fetch(`${baseUrl}/promotions/${promotion_uuid}/claims`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ user_uuid: randomUUID() }),
      signal: AbortSignal.timeout(15_000),
    })
      .then(async (response) => {
        await response.text();
        if (response.status !== 201) {
          errors.push(`HTTP ${response.status}`);
        } else {
          completed++;
        }
      })
      .catch((error) => errors.push(String(error)))
      .finally(() => {
        latencies.push(performance.now() - requestStart);
        inFlight--;
      }),
  );
}

const sendingMilliseconds = performance.now() - start;
await Promise.all(pending);
latencies.sort((first, second) => first - second);
const percentile = (fraction) =>
  latencies.length ? latencies[Math.min(Math.floor(latencies.length * fraction), latencies.length - 1)] : null;
const result = {
  solicitadas: totalRequests,
  enviadas: sent,
  completadas: completed,
  errores: errors.length,
  primerError: errors[0] ?? null,
  motivoDeDetencion: stoppedReason ?? null,
  segundosDeEnvio: sendingMilliseconds / 1000,
  solicitudesPorSegundo: sent / (sendingMilliseconds / 1000),
  latenciaP95Ms: percentile(0.95),
  latenciaP99Ms: percentile(0.99),
  latenciaMaximaMs: percentile(1),
  solicitudesDeUnSegundoOMas: latencies.filter((latency) => latency >= 1000).length,
  maximoSimultaneas: maxObservedInFlight,
};
console.log(JSON.stringify(result, null, 2));
if (
  stoppedReason ||
  errors.length > 0 ||
  completed !== totalRequests ||
  sendingMilliseconds > durationSeconds * 1000 ||
  result.solicitudesDeUnSegundoOMas > 0
) {
  process.exitCode = 1;
}
