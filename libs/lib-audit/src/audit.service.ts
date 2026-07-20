import { Injectable, Logger } from '@nestjs/common';

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  emit(event: string, payload: Record<string, unknown>): void {
    this.logger.log(`AUDIT ${event} ${JSON.stringify(payload)}`);
  }
}
