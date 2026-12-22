import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import {
  ApiAcceptedResponse,
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import { actorOf } from '../../../shared/presentation/actor';
import {
  type AuthenticatedUser,
  CurrentUser,
  Public,
  RequirePermissions,
} from '../../../shared/presentation/auth.decorators';
import { AcceptsImage, UploadedImage } from '../../catalog/presentation/image-upload';
import { ReceivedResponse } from '../../content/presentation/content.dto';
import { PERMISSIONS } from '../../identity/domain/permissions';
import { PrintQuoteDesk } from '../application/printing.services';
import {
  CreatePrintQuoteDto,
  PRINT_QUOTE_FIELD_COUNT,
  PrintQuoteFieldsDto,
  PrintQuotePage,
  PrintQuoteQueryDto,
  PrintQuoteResponse,
  toPrintQuoteResponse,
  UpdatePrintQuoteDto,
} from './printing.dto';

/** Formularios públicos que envían correos y suben archivos: límite estricto por IP. */
const STRICT = { default: { limit: 5, ttl: 60_000 } };

/** Solo copia las claves presentes en el cuerpo (PATCH parcial). */
function present<T extends object>(dto: T): Partial<T> {
  return Object.fromEntries(Object.entries(dto).filter(([, v]) => v !== undefined)) as Partial<T>;
}

@ApiTags('impresión 3D')
@Public()
@Controller('printing')
export class PublicPrintingController {
  constructor(private readonly quotes: PrintQuoteDesk) {}

  @Post('quotes')
  @HttpCode(202)
  @Throttle(STRICT)
  @AcceptsImage(CreatePrintQuoteDto, { fields: PRINT_QUOTE_FIELD_COUNT })
  @ApiOperation({
    summary: 'Solicitud de cotización de una impresión 3D hecha a partir de una imagen',
    description:
      'multipart/form-data con la imagen en `file`. Avisa a la tienda y envía una confirmación a quien la pide. Errores 422 con code: CONSENT_REQUIRED, INVALID_EMAIL, INVALID_FIELD, INVALID_COLOR, INVALID_DIMENSION, INVALID_PRINT_MODE, INVALID_MATERIAL, IMAGE_EMPTY, IMAGE_TOO_LARGE, UNSUPPORTED_IMAGE_TYPE. 413 si la imagen supera 5 MB.',
  })
  @ApiAcceptedResponse({ type: ReceivedResponse })
  async requestQuote(
    @UploadedImage() file: Express.Multer.File,
    @Body() body: PrintQuoteFieldsDto,
  ): Promise<ReceivedResponse> {
    await this.quotes.request(body, file.buffer);
    return { ok: true };
  }
}

@ApiTags('admin: impresión 3D')
@ApiBearerAuth()
@Controller('admin/print-quotes')
export class AdminPrintQuotesController {
  constructor(private readonly quotes: PrintQuoteDesk) {}

  @Get()
  @RequirePermissions(PERMISSIONS.QUOTES_READ)
  @ApiOperation({ summary: 'Solicitudes de impresión 3D, más recientes primero' })
  @ApiOkResponse({ type: PrintQuotePage })
  async list(@Query() query: PrintQuoteQueryDto): Promise<PrintQuotePage> {
    const { items, total } = await this.quotes.list({
      ...(query.status ? { status: query.status } : {}),
      ...(query.mode ? { mode: query.mode } : {}),
      page: query.page,
      pageSize: query.pageSize,
    });
    return {
      items: items.map(toPrintQuoteResponse),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  @Get(':id')
  @RequirePermissions(PERMISSIONS.QUOTES_READ)
  @ApiOkResponse({ type: PrintQuoteResponse })
  async get(@Param('id', ParseUUIDPipe) id: string): Promise<PrintQuoteResponse> {
    return toPrintQuoteResponse(await this.quotes.get(id));
  }

  @Patch(':id')
  @RequirePermissions(PERMISSIONS.QUOTES_MANAGE)
  @ApiOperation({ summary: 'Cambia el estado o las notas internas' })
  @ApiOkResponse({ type: PrintQuoteResponse })
  async update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdatePrintQuoteDto,
    @Req() request: Request,
  ): Promise<PrintQuoteResponse> {
    return toPrintQuoteResponse(
      await this.quotes.update(actorOf(user, request), id, present(body)),
    );
  }
}
