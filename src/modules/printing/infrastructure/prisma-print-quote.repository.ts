import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaClientProvider } from '../../../shared/infrastructure/prisma/prisma-client.provider';
import type { PrintQuoteQuery, PrintQuoteRepository } from '../application/printing.services';
import type { PrintQuoteProps } from '../domain/printing';

@Injectable()
export class PrismaPrintQuoteRepository implements PrintQuoteRepository {
  constructor(private readonly db: PrismaClientProvider) {}

  /** Lo que pidió el cliente no cambia: después de crearla solo se actualiza el seguimiento. */
  async save({ id, ...q }: PrintQuoteProps): Promise<void> {
    await this.db.client.printQuoteRequest.upsert({
      where: { id },
      create: { id, ...q },
      update: { status: q.status, adminNotes: q.adminNotes, updatedAt: q.updatedAt },
    });
  }

  find(id: string): Promise<PrintQuoteProps | null> {
    return this.db.client.printQuoteRequest.findUnique({ where: { id } });
  }

  async list(q: PrintQuoteQuery) {
    const where: Prisma.PrintQuoteRequestWhereInput = {
      ...(q.status ? { status: q.status } : {}),
      ...(q.mode ? { mode: q.mode } : {}),
    };
    const [items, total] = await Promise.all([
      this.db.client.printQuoteRequest.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
      }),
      this.db.client.printQuoteRequest.count({ where }),
    ]);
    return { items, total };
  }
}
