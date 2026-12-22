import { BusinessRuleViolation } from '../../../shared/domain/errors';
import { normalizeEmail, optionalText, text } from '../../content/domain/content';
import { QUOTE_STATUSES, type QuoteStatus } from '../../venue/domain/venue';

/**
 * Impresión 3D a partir de una imagen: quien la pide sube la imagen, elige cómo convertirla
 * en pieza (litofanía, relieve, silueta o figura), el material y las medidas, y la familia cotiza.
 * Reglas puras: sin Nest, sin Prisma.
 */

/**
 * Placas que salen directo de la imagen (la tienda las muestra en 3D al instante).
 * LITHOPHANE: placa translúcida que revela la imagen a contraluz. RELIEF: los tonos se vuelven
 * alturas. SILHOUETTE: solo la forma, a dos alturas.
 */
export const PLATE_MODES = ['LITHOPHANE', 'RELIEF', 'SILHOUETTE'] as const;
export type PlateMode = (typeof PLATE_MODES)[number];

/** FIGURINE: figura de bulto a partir de la imagen. La diseña la familia y la presenta con el costo. */
export const PRINT_MODES = [...PLATE_MODES, 'FIGURINE'] as const;
export type PrintMode = (typeof PRINT_MODES)[number];

export const isPlate = (mode: PrintMode): mode is PlateMode =>
  (PLATE_MODES as readonly PrintMode[]).includes(mode);

export const PRINT_MATERIALS = ['PLA', 'PETG', 'RESIN'] as const;
export type PrintMaterial = (typeof PRINT_MATERIALS)[number];

export const PRINT_MODE_LABELS: Record<PrintMode, string> = {
  LITHOPHANE: 'Litofanía',
  RELIEF: 'Relieve',
  SILHOUETTE: 'Silueta',
  FIGURINE: 'Figura 3D',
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
export const PRINT_BASE_MM: Record<PlateMode, number> = {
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
  /** Solo placas. */
  widthMm: number | null;
  /** Alto de la placa o altura de la figura. */
  heightMm: number;
  /** Solo placas: altura máxima del relieve sobre la base, con un decimal. */
  depthMm: number | null;
  /** Solo placas: si los tonos claros (en vez de los oscuros) quedan arriba. */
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
  widthMm?: number | null;
  heightMm: number;
  depthMm?: number | null;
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

function whole(
  value: number | null | undefined,
  min: number,
  max: number,
  field: string,
  label: string,
): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) {
    throw new BusinessRuleViolation(
      `${label} debe ser un entero entre ${min} y ${max}`,
      'INVALID_DIMENSION',
      { field },
    );
  }
  return value;
}

/** Medida con un decimal (lo que resuelve la impresora). */
function tenths(
  value: number | null | undefined,
  min: number,
  max: number,
  field: string,
  label: string,
): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) {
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
 * - medidas dentro de lo que imprime el taller y cantidad razonable;
 * - una placa exige ancho, alto y relieve; una figura, solo su altura (el resto lo define el
 *   diseño, así que se ignora).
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
  const mode = oneOf(input.mode, PRINT_MODES, 'INVALID_PRINT_MODE', 'Tipo de pieza');
  const plate = isPlate(mode);
  return {
    name: text(input.name, 'nombre', 120),
    email: normalizeEmail(input.email),
    phone: text(input.phone ?? '', 'teléfono', 30),
    mode,
    material: oneOf(input.material, PRINT_MATERIALS, 'INVALID_MATERIAL', 'Material'),
    color,
    widthMm: plate ? whole(input.widthMm, sideMm.min, sideMm.max, 'widthMm', 'El ancho') : null,
    heightMm: whole(input.heightMm, sideMm.min, sideMm.max, 'heightMm', 'El alto'),
    depthMm: plate
      ? tenths(input.depthMm, depthMm.min, depthMm.max, 'depthMm', 'El relieve')
      : null,
    invert: plate ? (input.invert ?? false) : false,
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

function measures(quote: PrintQuoteProps): string {
  if (!isPlate(quote.mode) || quote.widthMm === null || quote.depthMm === null) {
    return `Altura de la figura: ${quote.heightMm} mm`;
  }
  return `Medidas: ${quote.widthMm} × ${quote.heightMm} mm, relieve de ${millimeters(quote.depthMm)} mm sobre una base de ${millimeters(PRINT_BASE_MM[quote.mode])} mm`;
}

/** Qué sigue, en el correo de confirmación: la figura se diseña antes de poder cotizarla. */
export function nextStep(mode: PrintMode): string {
  return isPlate(mode)
    ? 'La familia revisará el archivo y te contactará por correo o teléfono con la cotización.'
    : 'Pronto nos contactaremos contigo para presentarte el diseño 3D y el costo.';
}

/** Resumen en texto para los correos (a la tienda y a quien pide la cotización). */
export function printQuoteSummary(quote: PrintQuoteProps): string {
  const lines = [
    `Pieza: ${PRINT_MODE_LABELS[quote.mode]}${quote.invert ? ' (tonos invertidos)' : ''}`,
    `Material: ${PRINT_MATERIAL_LABELS[quote.material]}, color ${quote.color}`,
    measures(quote),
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
