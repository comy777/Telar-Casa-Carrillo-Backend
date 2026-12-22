import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { PaginationQuery } from '../../../shared/presentation/pagination.dto';
import { ToBoolean } from '../../catalog/presentation/validators';
import { QUOTE_STATUSES, type QuoteStatus } from '../../venue/domain/venue';
import {
  isPlate,
  PRINT_BASE_MM,
  PRINT_LIMITS,
  PRINT_MATERIALS,
  PRINT_MODES,
  type PrintMaterial,
  type PrintMode,
  type PrintQuoteProps,
} from '../domain/printing';

const { sideMm, depthMm, quantity } = PRINT_LIMITS;

/**
 * Campos del formulario multipart. Todo llega como texto: números y booleanos se
 * convierten antes de validar. Las reglas de negocio se aplican en el dominio.
 */
export class PrintQuoteFieldsDto {
  @ApiProperty({ maxLength: 120 })
  @IsString()
  @MaxLength(120)
  name!: string;

  @ApiProperty({ example: 'ana@correo.com', maxLength: 200 })
  @IsEmail()
  @MaxLength(200)
  email!: string;

  @ApiProperty({ maxLength: 30 })
  @IsString()
  @MaxLength(30)
  phone!: string;

  @ApiProperty({ enum: PRINT_MODES, enumName: 'PrintMode' })
  @IsIn(PRINT_MODES)
  mode!: PrintMode;

  @ApiProperty({ enum: PRINT_MATERIALS, enumName: 'PrintMaterial' })
  @IsIn(PRINT_MATERIALS)
  material!: PrintMaterial;

  @ApiProperty({ example: '#f4efe6', pattern: '^#[0-9a-fA-F]{6}$' })
  @IsString()
  @Matches(/^#[0-9a-fA-F]{6}$/, { message: 'color debe tener la forma #rrggbb' })
  color!: string;

  @ApiPropertyOptional({
    type: Number,
    minimum: sideMm.min,
    maximum: sideMm.max,
    description: 'Ancho en mm. Obligatorio en las placas; en FIGURINE se ignora',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(sideMm.min)
  @Max(sideMm.max)
  widthMm?: number;

  @ApiProperty({
    type: Number,
    minimum: sideMm.min,
    maximum: sideMm.max,
    description: 'Alto de la placa o altura de la figura, en mm',
  })
  @Type(() => Number)
  @IsInt()
  @Min(sideMm.min)
  @Max(sideMm.max)
  heightMm!: number;

  @ApiPropertyOptional({
    type: Number,
    minimum: depthMm.min,
    maximum: depthMm.max,
    description:
      'Altura máxima del relieve sobre la base, en mm (un decimal). Obligatoria en las placas; en FIGURINE se ignora',
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 1 })
  @Min(depthMm.min)
  @Max(depthMm.max)
  depthMm?: number;

  @ApiPropertyOptional({ default: false, description: 'Los tonos claros quedan arriba' })
  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  invert?: boolean;

  @ApiProperty({ type: Number, minimum: quantity.min, maximum: quantity.max })
  @Type(() => Number)
  @IsInt()
  @Min(quantity.min)
  @Max(quantity.max)
  quantity!: number;

  @ApiPropertyOptional({ type: String, maxLength: 2000 })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  message?: string;

  @ApiProperty({
    description:
      'Debe ser true: aceptación del tratamiento de datos (Ley 1581). Si no, CONSENT_REQUIRED',
  })
  @ToBoolean()
  @IsBoolean()
  acceptPrivacy!: boolean;
}

/** Cuántos campos de texto acompañan a la imagen (límite de multer). */
export const PRINT_QUOTE_FIELD_COUNT = 13;

/** Solo para la documentación OpenAPI: el formulario completo. */
export class CreatePrintQuoteDto extends PrintQuoteFieldsDto {
  @ApiProperty({
    type: 'string',
    format: 'binary',
    description: 'Imagen de la pieza: JPEG, PNG o WebP, máx. 5 MB',
  })
  file!: unknown;
}

export class PrintQuoteQueryDto extends PaginationQuery {
  @ApiPropertyOptional({ enum: QUOTE_STATUSES, enumName: 'QuoteStatus' })
  @IsOptional()
  @IsIn(QUOTE_STATUSES)
  status?: QuoteStatus;

  @ApiPropertyOptional({ enum: PRINT_MODES, enumName: 'PrintMode' })
  @IsOptional()
  @IsIn(PRINT_MODES)
  mode?: PrintMode;
}

export class UpdatePrintQuoteDto {
  @ApiPropertyOptional({ enum: QUOTE_STATUSES, enumName: 'QuoteStatus' })
  @IsOptional()
  @IsIn(QUOTE_STATUSES)
  status?: QuoteStatus;

  @ApiPropertyOptional({ nullable: true, type: String, maxLength: 2000 })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  adminNotes?: string | null;
}

export class PrintQuoteResponse {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
  @ApiProperty() email!: string;
  @ApiProperty() phone!: string;
  @ApiProperty({ enum: PRINT_MODES, enumName: 'PrintMode' }) mode!: PrintMode;
  @ApiProperty({ enum: PRINT_MATERIALS, enumName: 'PrintMaterial' }) material!: PrintMaterial;
  @ApiProperty({ example: '#f4efe6' }) color!: string;
  @ApiProperty({ nullable: true, type: Number, description: 'Solo placas' })
  widthMm!: number | null;
  @ApiProperty() heightMm!: number;
  @ApiProperty({ nullable: true, type: Number, description: 'Solo placas' })
  depthMm!: number | null;
  @ApiProperty({
    nullable: true,
    type: Number,
    description: 'Solo placas: grosor de la base bajo el relieve, en mm',
  })
  baseMm!: number | null;
  @ApiProperty() invert!: boolean;
  @ApiProperty() quantity!: number;
  @ApiProperty({ nullable: true, type: String }) message!: string | null;
  @ApiProperty() imageUrl!: string;
  @ApiProperty({ enum: QUOTE_STATUSES, enumName: 'QuoteStatus' }) status!: QuoteStatus;
  @ApiProperty({ nullable: true, type: String }) adminNotes!: string | null;
  @ApiProperty({ type: String, format: 'date-time' }) createdAt!: Date;
  @ApiProperty({ type: String, format: 'date-time' }) updatedAt!: Date;
}

export class PrintQuotePage {
  @ApiProperty({ type: [PrintQuoteResponse] }) items!: PrintQuoteResponse[];
  @ApiProperty() total!: number;
  @ApiProperty() page!: number;
  @ApiProperty() pageSize!: number;
}

export const toPrintQuoteResponse = (q: PrintQuoteProps): PrintQuoteResponse => ({
  id: q.id,
  name: q.name,
  email: q.email,
  phone: q.phone,
  mode: q.mode,
  material: q.material,
  color: q.color,
  widthMm: q.widthMm,
  heightMm: q.heightMm,
  depthMm: q.depthMm,
  baseMm: isPlate(q.mode) ? PRINT_BASE_MM[q.mode] : null,
  invert: q.invert,
  quantity: q.quantity,
  message: q.message,
  imageUrl: q.imageUrl,
  status: q.status,
  adminNotes: q.adminNotes,
  createdAt: q.createdAt,
  updatedAt: q.updatedAt,
});
