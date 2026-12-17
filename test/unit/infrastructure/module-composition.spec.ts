import { Test } from '@nestjs/testing';
import { describe, expect, it, vi } from 'vitest';
import { ConfigService } from '@nestjs/config';
import { CreateClaimUseCase } from '../../../src/application/use-cases/claim/create-claim.use-case.ts';
import { GetClaimUseCase } from '../../../src/application/use-cases/claim/get-claim.use-case.ts';
import { ProcessClaimWorkUseCase } from '../../../src/application/use-cases/claim/process-claim-work.use-case.ts';
import { CreatePromotionUseCase } from '../../../src/application/use-cases/promotion/create-promotion.use-case.ts';
import { GetPromotionReportUseCase } from '../../../src/application/use-cases/promotion/get-promotion-report.use-case.ts';
import { AppModule } from '../../../src/infrastructure/app.module.ts';
import { PostgresConfig } from '../../../src/infrastructure/persistence/postgres/connection/postgres-connection.ts';
import { ClaimWorker } from '../../../src/infrastructure/provider/claim-worker.ts';

describe('Composición de módulos', () => {
  it('resuelve los casos de uso agrupados sin abrir conexiones ni iniciar el trabajador', async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PostgresConfig)
      .useValue({ conn: vi.fn(() => ({})) })
      .overrideProvider(ClaimWorker)
      .useValue({})
      .compile();

    try {
      expect(module.get(CreateClaimUseCase)).toBeInstanceOf(CreateClaimUseCase);
      expect(module.get(GetClaimUseCase)).toBeInstanceOf(GetClaimUseCase);
      expect(module.get(ProcessClaimWorkUseCase)).toBeInstanceOf(
        ProcessClaimWorkUseCase,
      );
      expect(module.get(CreatePromotionUseCase)).toBeInstanceOf(
        CreatePromotionUseCase,
      );
      expect(module.get(GetPromotionReportUseCase)).toBeInstanceOf(
        GetPromotionReportUseCase,
      );
    } finally {
      await module.close();
    }
  }, 20000);

  it('rechaza una duración de cuarentena no positiva al componer el caso de uso', async () => {
    const config = {
      getOrThrow: vi.fn((key: string) => {
        if (key === 'quarantineSeconds') {
          return 0;
        }
        if (key === 'confirmationProvider') {
          return { url: 'http://provider:9000', timeoutMs: 100 };
        }
        return {};
      }),
    };

    await expect(
      Test.createTestingModule({ imports: [AppModule] })
        .overrideProvider(ConfigService)
        .useValue(config)
        .overrideProvider(PostgresConfig)
        .useValue({ conn: vi.fn(() => ({})) })
        .overrideProvider(ClaimWorker)
        .useValue({})
        .compile(),
    ).rejects.toThrow('QUARANTINE_SECONDS debe ser un entero positivo.');
  }, 20000);
});
