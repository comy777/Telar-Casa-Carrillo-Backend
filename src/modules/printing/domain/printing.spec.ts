import { BusinessRuleViolation } from '../../../shared/domain/errors';
import {
  changePrintQuote,
  newPrintQuote,
  nextStep,
  type PrintQuoteInput,
  printQuoteSummary,
  validatePrintQuote,
} from './printing';

const NOW = new Date('2026-12-22T15:00:00Z');

const codeOf = (fn: () => unknown): string | undefined => {
  try {
    fn();
  } catch (error) {
    if (error instanceof BusinessRuleViolation) return error.code;
    throw error;
  }
  return undefined;
};

const base: PrintQuoteInput = {
  name: '  Ana Gómez ',
  email: 'Ana@Correo.COM',
  phone: '300 000 0000',
  mode: 'LITHOPHANE',
  material: 'PLA',
  color: '#F4EFE6',
  widthMm: 120,
  heightMm: 80,
  depthMm: 3.04,
  quantity: 2,
  acceptPrivacy: true,
};

describe('validatePrintQuote', () => {
  it('normaliza nombre, correo, color y redondea el relieve a décimas', () => {
    const valid = validatePrintQuote(base);
    expect(valid).toMatchObject({
      name: 'Ana Gómez',
      email: 'ana@correo.com',
      color: '#f4efe6',
      depthMm: 3,
      invert: false,
      message: null,
    });
  });

  it('exige aceptar el tratamiento de datos', () => {
    expect(codeOf(() => validatePrintQuote({ ...base, acceptPrivacy: false }))).toBe(
      'CONSENT_REQUIRED',
    );
  });

  it.each(['#fff', 'f4efe6', '#gggggg', ''])('rechaza el color %p', (color) => {
    expect(codeOf(() => validatePrintQuote({ ...base, color }))).toBe('INVALID_COLOR');
  });

  it.each([
    { widthMm: 19 },
    { widthMm: 301 },
    { heightMm: 80.5 },
    { depthMm: 0.4 },
    { depthMm: 20.1 },
    { depthMm: Number.NaN },
    { quantity: 0 },
    { quantity: 101 },
  ])('rechaza medidas fuera de rango: %p', (change) => {
    expect(codeOf(() => validatePrintQuote({ ...base, ...change }))).toBe('INVALID_DIMENSION');
  });

  it('rechaza modos y materiales desconocidos', () => {
    expect(codeOf(() => validatePrintQuote({ ...base, mode: 'VASE' as never }))).toBe(
      'INVALID_PRINT_MODE',
    );
    expect(codeOf(() => validatePrintQuote({ ...base, material: 'WOOD' as never }))).toBe(
      'INVALID_MATERIAL',
    );
  });

  it('rechaza un correo inválido', () => {
    expect(codeOf(() => validatePrintQuote({ ...base, email: 'ana@' }))).toBe('INVALID_EMAIL');
  });
});

describe('figura 3D', () => {
  const figura: PrintQuoteInput = {
    ...base,
    mode: 'FIGURINE',
    widthMm: undefined,
    depthMm: undefined,
    heightMm: 150,
  };

  it('solo pide la altura: ancho, relieve e inversión no aplican', () => {
    expect(
      validatePrintQuote({ ...figura, widthMm: 999, depthMm: 99, invert: true }),
    ).toMatchObject({
      mode: 'FIGURINE',
      heightMm: 150,
      widthMm: null,
      depthMm: null,
      invert: false,
    });
  });

  it('la altura sigue dentro de lo que imprime el taller', () => {
    expect(codeOf(() => validatePrintQuote({ ...figura, heightMm: 400 }))).toBe(
      'INVALID_DIMENSION',
    );
  });

  it('una placa sin ancho o sin relieve no es válida', () => {
    expect(codeOf(() => validatePrintQuote({ ...base, widthMm: undefined }))).toBe(
      'INVALID_DIMENSION',
    );
    expect(codeOf(() => validatePrintQuote({ ...base, depthMm: null }))).toBe('INVALID_DIMENSION');
  });

  it('el correo anuncia el diseño y el costo, y el resumen da la altura', () => {
    const quote = newPrintQuote(
      validatePrintQuote(figura),
      { url: 'https://img.example/f.png', key: 'print-quotes/f' },
      null,
      NOW,
    );
    expect(nextStep('FIGURINE')).toBe(
      'Pronto nos contactaremos contigo para presentarte el diseño 3D y el costo.',
    );
    expect(nextStep('RELIEF')).toContain('cotización');
    expect(printQuoteSummary(quote)).toContain('Pieza: Figura 3D');
    expect(printQuoteSummary(quote)).toContain('Altura de la figura: 150 mm');
  });
});

describe('ciclo de una solicitud', () => {
  const quote = newPrintQuote(
    validatePrintQuote({ ...base, invert: true, message: 'Es para un regalo' }),
    { url: 'https://img.example/a.png', key: 'print-quotes/a' },
    '2026-11',
    NOW,
  );

  it('nace nueva, con el consentimiento y la imagen guardados', () => {
    expect(quote).toMatchObject({
      status: 'NEW',
      consentAt: NOW,
      policyVersion: '2026-11',
      imageKey: 'print-quotes/a',
      adminNotes: null,
    });
  });

  it('el panel cambia el estado y las notas, nada más', () => {
    const later = new Date('2026-12-23T10:00:00Z');
    const next = changePrintQuote(quote, { status: 'QUOTED', adminNotes: '  $80.000  ' }, later);
    expect(next).toMatchObject({ status: 'QUOTED', adminNotes: '$80.000', updatedAt: later });
    expect(next.widthMm).toBe(quote.widthMm);
    expect(codeOf(() => changePrintQuote(quote, { status: 'LOST' as never }, later))).toBe(
      'INVALID_QUOTE_STATUS',
    );
  });

  it('el resumen de los correos dice qué se pidió', () => {
    const summary = printQuoteSummary(quote);
    expect(summary).toContain('Pieza: Litofanía (tonos invertidos)');
    expect(summary).toContain('Medidas: 120 × 80 mm, relieve de 3 mm sobre una base de 0,8 mm');
    expect(summary).toContain('Imagen: https://img.example/a.png');
    expect(summary).toContain('Es para un regalo');
  });
});
