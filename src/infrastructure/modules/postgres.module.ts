import { Module } from '@nestjs/common';
import { PROMOTION_REPOSITORY } from '../../domain/promotion/repository/promotion.repository.ts';
import { PROMOTION_REPORT_REPOSITORY } from '../../domain/promotion/repository/promotion-report.repository.ts';
import { PostgresConfig } from '../persistence/postgres/connection/postgres-connection.ts';
import { PostgresPromotionRepository } from '../repository/postgres-promotion.repository.ts';
import { PostgresPromotionQuery } from '../persistence/postgres/query/postgres-promotion.query.ts';
import { PostgresClaimQuery } from '../persistence/postgres/query/postgres-claim.query.ts';
import { PostgresClaimWorkQuery } from '../persistence/postgres/query/postgres-claim-work.query.ts';
import { PostgresTransactionQuery } from '../persistence/postgres/query/postgres-transaction.query.ts';
import { CLAIM_REPOSITORY } from '../../domain/claim/repository/claim.repository.ts';
import { CLAIM_WORK_REPOSITORY } from '../../domain/claim/repository/claim-work.repository.ts';
import { PostgresClaimRepository } from '../repository/postgres-claim.repository.ts';
import { PostgresClaimWorkRepository } from '../repository/postgres-claim-work.repository.ts';

@Module({
  providers: [
    PostgresConfig,
    PostgresPromotionQuery,
    PostgresClaimQuery,
    PostgresClaimWorkQuery,
    PostgresTransactionQuery,
    PostgresPromotionRepository,
    PostgresClaimRepository,
    PostgresClaimWorkRepository,
    {
      provide: PROMOTION_REPOSITORY,
      useExisting: PostgresPromotionRepository,
    },
    {
      provide: PROMOTION_REPORT_REPOSITORY,
      useExisting: PostgresPromotionRepository,
    },
    { provide: CLAIM_REPOSITORY, useExisting: PostgresClaimRepository },
    {
      provide: CLAIM_WORK_REPOSITORY,
      useExisting: PostgresClaimWorkRepository,
    },
  ],
  exports: [
    PROMOTION_REPOSITORY,
    PROMOTION_REPORT_REPOSITORY,
    CLAIM_REPOSITORY,
    CLAIM_WORK_REPOSITORY,
    PostgresConfig,
  ],
})
export class PostgresModule {}
