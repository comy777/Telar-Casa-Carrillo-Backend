import { BusinessRuleViolation } from '../../../shared/domain/errors';
import { normalizeEmail, optionalText, text } from '../../content/domain/content';
import { QUOTE_STATUSES, type QuoteStatus } from '../../venue/domain/venue';

/**
 * Impresión 3D a partir de una imagen: quien la pide sube la imagen, elige cómo convertirla
 * en pieza (litofanía, relieve o silueta), el material y las medidas, y la familia cotiza.
 * Reglas puras: sin Nest, sin Prisma.
 */

/** LITHOPHANE: placa translúcida que revela la imagen a contraluz. RELIEF: los tonos se vuelven
 * alturas. SILHOUETTE: solo la forma, a dos alturas. */
export const PRINT_MODES = ['LITHOPHANE', 'RELIEF', 'SILHOUETTE'] as const;
export type PrintMode = (typeof PRINT_MODES)[number];

export const PRINT_MATERIALS = ['PLA', 'PETG', 'RESIN'] as const;
export type PrintMaterial = (typeof PRINT_MATERIALS)[number];

export const PRINT_MODE_LABELS: Record<PrintMode, string> = {
  LITHOPHANE: 'Litofanía',
  RELIEF: 'Relieve',
  SILHOUETTE: 'Silueta',
};

export const PRINT_MATERIAL_LABELS: Record<PrintMaterial, string> = {
  PLA: 'PLA',
  PETG: 'PETG',
  RESIN: 'Resina',
};

/**
 * Grosor de la base sobre la que va el relieve, en mm. La litofanía necesita una lámina mínima
 * para que la luz pase sin que se rompa; el relieve y la silueta, una placa firme. La vista 3D
 * de la tienda usa los mismos valores (apps/storefront/src/features/impresion-3d/relieve.ts).
 */
export const PRINT_BASE_MM: Record<PrintMode, number> = {
  LITHOPHANE: 0.8,
  RELIEF: 2,
  SILHOUETTE: 1.5,
};

/** Límites físicos de la impresora del taller, en milímetros. */
export const PRINT_LIMITS = {
  sideMm: { min: 20, max: 300 },
  depthMm: { min: 0.5, max: 20 },
  quantity: { min: 1, max: 100 },
} as const;

export interface PrintQuoteProps {
  id: string;
  name: string;
  email: string;
  phone: string;
  mode: PrintMode;
  material: PrintMaterial;
  /** "#rrggbb". */
  color: string;
  widthMm: number;
  heightMm: number;
  /** Altura máxima del relieve sobre la base, con un decimal. */
  depthMm: number;
  /** Si los tonos claros (en vez de los oscuros) quedan arriba. */
  invert: boolean;
  quantity: number;
  message: string | null;
  imageUrl: string;
  imageKey: string;
  consentAt: Date;
  policyVersion: string | null;
  status: QuoteStatus;
  adminNotes: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface PrintQuoteInput {
  name: string;
  email: string;
  phone: string;
  mode: PrintMode;
  material: PrintMaterial;
  color: string;
  widthMm: number;
  heightMm: number;
  depthMm: number;
  invert?: boolean | null;
  quantity: number;
  message?: string | null;
  acceptPrivacy: boolean;
}

/** Datos ya validados: falta la imagen, que se sube después de validar el resto. */
export type ValidPrintQuote = Pick<
  PrintQuoteProps,
  | 'name'
  | 'email'
  | 'phone'
  | 'mode'
  | 'material'
  | 'color'
  | 'widthMm'
  | 'heightMm'
  | 'depthMm'
  | 'invert'
  | 'quantity'
  | 'message'
>;

const HEX_COLOR = /^#[0-9a-f]{6}$/;

function oneOf<T extends string>(value: T, allowed: readonly T[], code: string, label: string): T {
  if (!allowed.includes(value)) throw new BusinessRuleViolation(`${label} no válido`, code);
  return value;
}

function whole(value: number, min: number, max: number, field: string, label: string): number {
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new BusinessRuleViolation(
      `${label} debe ser un entero entre ${min} y ${max}`,
      'INVALID_DIMENSION',
      { field },
    );
  }
  return value;
}

/** Medida con un decimal (lo que resuelve la impresora). */
function tenths(value: number, min: number, max: number, field: string, label: string): number {
  if (!Number.isFinite(value) || value < min || value > max) {
    throw new BusinessRuleViolation(
      `${label} debe estar entre ${min} y ${max} mm`,
      'INVALID_DIMENSION',
      { field },
    );
  }
  return Math.round(value * 10) / 10;
}

/**
 * Valida una solicitud de impresión 3D:
 * - consentimiento obligatorio (Ley 1581), correo válido y teléfono;
 * - modo y material conocidos, color "#rrggbb";
 * - medidas dentro de lo que imprime el taller y cantidad razonable.
 */
export function validatePrintQuote(input: PrintQuoteInput): ValidPrintQuote {
  if (!input.acceptPrivacy) {
    throw new BusinessRuleViolation('Debes aceptar el tratamiento de datos', 'CONSENT_REQUIRED');
  }
  const color = input.color?.trim().toLowerCase() ?? '';
  if (!HEX_COLOR.test(color)) {
    throw new BusinessRuleViolation('El color debe tener la forma #rrggbb', 'INVALID_COLOR', {
      field: 'color',
    });
  }
  const { sideMm, depthMm, quantity } = PRINT_LIMITS;
  return {
    name: text(input.name, 'nombre', 120),
    email: normalizeEmail(input.email),
    phone: text(input.phone ?? '', 'teléfono', 30),
    mode: oneOf(input.mode, PRINT_MODES, 'INVALID_PRINT_MODE', 'Tipo de pieza'),
    material: oneOf(input.material, PRINT_MATERIALS, 'INVALID_MATERIAL', 'Material'),
    color,
    widthMm: whole(input.widthMm, sideMm.min, sideMm.max, 'widthMm', 'El ancho'),
    heightMm: whole(input.heightMm, sideMm.min, sideMm.max, 'heightMm', 'El alto'),
    depthMm: tenths(input.depthMm, depthMm.min, depthMm.max, 'depthMm', 'El relieve'),
    invert: input.invert ?? false,
    quantity: whole(input.quantity, quantity.min, quantity.max, 'quantity', 'La cantidad'),
    message: optionalText(input.message, 'mensaje', 2000),
  };
}

export function newPrintQuote(
  valid: ValidPrintQuote,
  image: { url: string; key: string },
  policyVersion: string | null,
  now: Date,
): PrintQuoteProps {
  return {
    id: crypto.randomUUID(),
    ...valid,
    imageUrl: image.url,
    imageKey: image.key,
    consentAt: now,
    policyVersion,
    status: 'NEW',
    adminNotes: null,
    createdAt: now,
    updatedAt: now,
  };
}

export interface PrintQuoteChanges {
  status?: QuoteStatus;
  adminNotes?: string | null;
}

export function changePrintQuote(
  quote: PrintQuoteProps,
  changes: PrintQuoteChanges,
  now: Date,
): PrintQuoteProps {
  if (changes.status !== undefined && !QUOTE_STATUSES.includes(changes.status)) {
    throw new BusinessRuleViolation('Estado no válido', 'INVALID_QUOTE_STATUS');
  }
  return {
    ...quote,
    status: changes.status ?? quote.status,
    adminNotes:
      changes.adminNotes === undefined
        ? quote.adminNotes
        : optionalText(changes.adminNotes, 'notas', 2000),
    updatedAt: now,
  };
}

/** "120 × 80 mm, relieve de 3 mm": la medida tal como se le dice a quien la pide. */
const millimeters = (value: number) => value.toLocaleString('es-CO', { maximumFractionDigits: 1 });

/** Resumen en texto para los correos (a la tienda y a quien pide la cotización). */
export function printQuoteSummary(quote: PrintQuoteProps): string {
  const lines = [
    `Pieza: ${PRINT_MODE_LABELS[quote.mode]}${quote.invert ? ' (tonos invertidos)' : ''}`,
    `Material: ${PRINT_MATERIAL_LABELS[quote.material]}, color ${quote.color}`,
    `Medidas: ${quote.widthMm} × ${quote.heightMm} mm, relieve de ${millimeters(quote.depthMm)} mm sobre una base de ${millimeters(PRINT_BASE_MM[quote.mode])} mm`,
    `Cantidad: ${quote.quantity}`,
    `Imagen: ${quote.imageUrl}`,
    '',
    `Nombre: ${quote.name}`,
    `Correo: ${quote.email}`,
    `Teléfono: ${quote.phone}`,
  ];
  if (quote.message) lines.push('', 'Mensaje:', quote.message);
  return lines.join('\n');
}
