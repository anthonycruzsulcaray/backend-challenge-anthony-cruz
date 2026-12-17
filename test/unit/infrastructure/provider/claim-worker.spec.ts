import { Logger } from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ClaimWorker } from '../../../../src/infrastructure/provider/claim-worker.ts';
import { ProcessClaimWorkUseCase } from '../../../../src/application/use-cases/claim/process-claim-work.use-case.ts';

describe('Trabajador de reclamos', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('inicia los trabajadores y espera a que terminen durante el apagado', async () => {
    vi.useFakeTimers();
    const execute = vi.fn().mockResolvedValue(false);
    const worker = new ClaimWorker({ execute } as never);

    worker.onModuleInit();
    expect(execute).toHaveBeenCalledTimes(8);

    const shutdown = worker.onModuleDestroy();
    await vi.advanceTimersByTimeAsync(1000);
    await shutdown;

    expect(execute).toHaveBeenCalledTimes(8);
  });

  it('vuelve a consultar inmediatamente si procesó trabajo', async () => {
    vi.useFakeTimers();
    const execute = vi
      .fn<ProcessClaimWorkUseCase['execute']>()
      .mockResolvedValue(false)
      .mockResolvedValueOnce(true);
    const worker = new ClaimWorker({ execute } as never);

    worker.onModuleInit();
    await vi.advanceTimersByTimeAsync(0);
    expect(execute).toHaveBeenCalledTimes(9);

    const shutdown = worker.onModuleDestroy();
    await vi.advanceTimersByTimeAsync(1000);
    await shutdown;
  });

  it('registra errores del procesador y sigue ejecutándose hasta el apagado', async () => {
    vi.useFakeTimers();
    const error = new Error('Error del proveedor');
    const execute = vi.fn().mockRejectedValue(error);
    const logError = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => {});
    const worker = new ClaimWorker({ execute } as never);

    worker.onModuleInit();
    await vi.advanceTimersByTimeAsync(0);
    expect(logError).toHaveBeenCalledTimes(8);
    expect(logError).toHaveBeenCalledWith(
      'Error al procesar el reclamo.',
      error.stack,
    );

    const shutdown = worker.onModuleDestroy();
    await vi.advanceTimersByTimeAsync(1000);
    await shutdown;
    expect(execute).toHaveBeenCalledTimes(8);
  });

  it('convierte a texto los errores que no son instancias de Error', async () => {
    vi.useFakeTimers();
    const execute = vi.fn().mockRejectedValue('Proveedor no disponible');
    const logError = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => {});
    const worker = new ClaimWorker({ execute } as never);

    worker.onModuleInit();
    await vi.advanceTimersByTimeAsync(0);

    expect(logError).toHaveBeenCalledWith(
      'Error al procesar el reclamo.',
      'Proveedor no disponible',
    );

    const shutdown = worker.onModuleDestroy();
    await vi.advanceTimersByTimeAsync(1000);
    await shutdown;
  });
});
