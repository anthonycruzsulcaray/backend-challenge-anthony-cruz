import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ProcessClaimWorkUseCase } from '../../application/use-cases/claim/process-claim-work.use-case.ts';

@Injectable()
export class ClaimWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ClaimWorker.name);
  private stopping = false;
  private workers: Promise<void>[] = [];

  constructor(private readonly processClaimWork: ProcessClaimWorkUseCase) {}

  onModuleInit(): void {
    this.workers = Array.from({ length: 8 }, () => this.run());
  }

  async onModuleDestroy(): Promise<void> {
    this.stopping = true;
    await Promise.all(this.workers);
  }

  private async run(): Promise<void> {
    while (!this.stopping) {
      try {
        const didWork = await this.processClaimWork.execute();
        if (didWork) {
          continue;
        }
      } catch (error) {
        this.logger.error(
          'Error al procesar el reclamo.',
          error instanceof Error ? error.stack : String(error),
        );
      }
      await new Promise<void>((resolve) => setTimeout(resolve, 1000));
    }
  }
}
