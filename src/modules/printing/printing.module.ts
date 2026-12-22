import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../shared/config/env.schema';
import {
  PRINT_QUOTE_REPOSITORY,
  PRINTING_CONFIG,
  PrintQuoteDesk,
  type PrintingConfig,
} from './application/printing.services';
import { PrismaPrintQuoteRepository } from './infrastructure/prisma-print-quote.repository';
import {
  AdminPrintQuotesController,
  PublicPrintingController,
} from './presentation/printing.controllers';

/** Impresión 3D: solicitudes de cotización hechas desde una imagen y su seguimiento en el panel. */
@Module({
  controllers: [PublicPrintingController, AdminPrintQuotesController],
  providers: [
    { provide: PRINT_QUOTE_REPOSITORY, useClass: PrismaPrintQuoteRepository },
    {
      provide: PRINTING_CONFIG,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): PrintingConfig => ({
        privacyPolicyVersion: config.get('PRIVACY_POLICY_VERSION', { infer: true }),
        adminAlertEmails: config.get('ADMIN_ALERT_EMAILS', { infer: true }),
      }),
    },
    PrintQuoteDesk,
  ],
})
export class PrintingModule {}
