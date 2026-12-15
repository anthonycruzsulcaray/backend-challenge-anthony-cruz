import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CreateClaimUseCase } from '../../application/use-cases/claim/create-claim.use-case.ts';
import { GetClaimUseCase } from '../../application/use-cases/claim/get-claim.use-case.ts';
import { ProcessClaimWorkUseCase } from '../../application/use-cases/claim/process-claim-work.use-case.ts';
import {
  CLAIM_REPOSITORY,
  type ClaimRepository,
} from '../../domain/claim/repository/claim.repository.ts';
import {
  CLAIM_WORK_REPOSITORY,
  type ClaimWorkRepository,
} from '../../domain/claim/repository/claim-work.repository.ts';
import { ClaimStatusController } from '../http/controllers/claim-status.controller.ts';
import { ClaimWorker } from '../provider/claim-worker.ts';
import { HttpConfirmationProvider } from '../provider/http-confirmation.provider.ts';
import { PostgresModule } from './postgres.module.ts';

@Module({
  imports: [PostgresModule],
  controllers: [ClaimStatusController],
  providers: [
    HttpConfirmationProvider,
    ClaimWorker,
    {
      provide: CreateClaimUseCase,
      inject: [CLAIM_REPOSITORY],
      useFactory: (repository: ClaimRepository) =>
        new CreateClaimUseCase(repository),
    },
    {
      provide: GetClaimUseCase,
      inject: [CLAIM_REPOSITORY],
      useFactory: (repository: ClaimRepository) =>
        new GetClaimUseCase(repository),
    },
    {
      provide: ProcessClaimWorkUseCase,
      inject: [CLAIM_WORK_REPOSITORY, HttpConfirmationProvider, ConfigService],
      useFactory: (
        repository: ClaimWorkRepository,
        provider: HttpConfirmationProvider,
        config: ConfigService,
      ) => {
        const quarantineSeconds =
          config.getOrThrow<number>('quarantineSeconds');
        if (
          !Number.isSafeInteger(quarantineSeconds) ||
          quarantineSeconds <= 0
        ) {
          throw new Error('QUARANTINE_SECONDS debe ser un entero positivo.');
        }
        return new ProcessClaimWorkUseCase(
          repository,
          provider,
          quarantineSeconds,
        );
      },
    },
  ],
  exports: [CreateClaimUseCase],
})
export class ClaimsModule {}
