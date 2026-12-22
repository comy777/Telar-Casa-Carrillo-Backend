import { Inject, Injectable, Logger } from '@nestjs/common';
import type { Actor } from '../../../shared/application/actor';
import { AUDIT_TRAIL, type AuditTrail } from '../../../shared/application/audit-trail';
import { CLOCK, type Clock } from '../../../shared/application/clock';
import { EMAIL_SENDER, type EmailSender } from '../../../shared/application/email-sender';
import { IMAGE_STORAGE, type ImageStorage } from '../../../shared/application/image-storage';
import { NotFoundError } from '../../../shared/domain/errors';
import { withUploadedImage } from '../../catalog/application/media';
import type { QuoteStatus } from '../../venue/domain/venue';
import {
  changePrintQuote,
  newPrintQuote,
  PRINT_MODE_LABELS,
  type PrintMode,
  type PrintQuoteChanges,
  type PrintQuoteInput,
  type PrintQuoteProps,
  printQuoteSummary,
  validatePrintQuote,
} from '../domain/printing';

/* ---------- Puertos ---------- */

export interface PrintQuoteQuery {
  status?: QuoteStatus;
  mode?: PrintMode;
  page: number;
  pageSize: number;
}

export interface PrintQuoteRepository {
  save(q: PrintQuoteProps): Promise<void>;
  find(id: string): Promise<PrintQuoteProps | null>;
  /** Más recientes primero. */
  list(query: PrintQuoteQuery): Promise<{ items: PrintQuoteProps[]; total: number }>;
}
export const PRINT_QUOTE_REPOSITORY = Symbol('PrintQuoteRepository');

export interface PrintingConfig {
  privacyPolicyVersion: string;
  adminAlertEmails: string[];
}
export const PRINTING_CONFIG = Symbol('PrintingConfig');

/** Carpeta del almacenamiento de imágenes para las solicitudes. */
const IMAGE_FOLDER = 'print-quotes';

/* ---------- Casos de uso ---------- */

@Injectable()
export class PrintQuoteDesk {
  private readonly logger = new Logger(PrintQuoteDesk.name);

  constructor(
    @Inject(PRINT_QUOTE_REPOSITORY) private readonly quotes: PrintQuoteRepository,
    @Inject(IMAGE_STORAGE) private readonly storage: ImageStorage,
    @Inject(EMAIL_SENDER) private readonly email: EmailSender,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(PRINTING_CONFIG) private readonly config: PrintingConfig,
    @Inject(AUDIT_TRAIL) private readonly audit: AuditTrail,
  ) {}

  /**
   * Valida los datos antes de tocar el almacenamiento (un formulario inválido no deja
   * archivos), sube la imagen y guarda la solicitud; si guardar falla, la imagen se borra.
   * Después avisa a la tienda y confirma a quien la envió: si un correo falla solo se
   * registra, porque la solicitud ya quedó en el panel.
   */
  async request(input: PrintQuoteInput, image: Buffer): Promise<PrintQuoteProps> {
    const valid = validatePrintQuote(input);
    const quote = await withUploadedImage(this.storage, image, IMAGE_FOLDER, async (stored) => {
      const created = newPrintQuote(
        valid,
        stored,
        this.config.privacyPolicyVersion,
        this.clock.now(),
      );
      await this.quotes.save(created);
      return created;
    });

    const summary = printQuoteSummary(quote);
    const label = PRINT_MODE_LABELS[quote.mode].toLowerCase();
    for (const to of this.config.adminAlertEmails) {
      await this.sendQuietly(
        {
          to,
          subject: `Nueva solicitud de impresión 3D: ${label} (${quote.name})`,
          text: `Llegó una solicitud de impresión 3D desde la tienda.\n\n${summary}`,
        },
        'No se pudo avisar de la solicitud de impresión 3D',
      );
    }
    await this.sendQuietly(
      {
        to: quote.email,
        subject: 'Recibimos tu solicitud de impresión 3D',
        text: [
          `Hola, ${quote.name}.`,
          '',
          'Recibimos tu imagen y los detalles de la pieza que quieres imprimir en Telar Casa Carrillo. La familia revisará el archivo y te contactará por correo o teléfono con la cotización.',
          '',
          'Esto fue lo que nos enviaste:',
          '',
          summary,
        ].join('\n'),
      },
      'No se pudo enviar la confirmación de la solicitud de impresión 3D',
    );
    return quote;
  }

  list(query: PrintQuoteQuery) {
    return this.quotes.list(query);
  }

  async get(id: string): Promise<PrintQuoteProps> {
    const q = await this.quotes.find(id);
    if (!q) throw new NotFoundError('Solicitud de impresión 3D', id);
    return q;
  }

  async update(actor: Actor, id: string, changes: PrintQuoteChanges): Promise<PrintQuoteProps> {
    const next = changePrintQuote(await this.get(id), changes, this.clock.now());
    await this.quotes.save(next);
    await this.audit.record({
      actorId: actor.id,
      action: 'print_quote.updated',
      resource: 'PrintQuoteRequest',
      resourceId: id,
      metadata: {
        fields: Object.keys(changes),
        ...(changes.status !== undefined ? { status: changes.status } : {}),
      },
      ipAddress: actor.context.ipAddress,
    });
    return next;
  }

  private async sendQuietly(
    message: { to: string; subject: string; text: string },
    warning: string,
  ): Promise<void> {
    try {
      await this.email.send(message);
    } catch (error) {
      this.logger.warn({ err: error }, warning);
    }
  }
}
