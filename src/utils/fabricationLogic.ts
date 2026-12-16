import {
  BLUEPRINT_LIMITS,
  MAX_FILAMENTS_PER_ORDER,
  ORDER_STATUS_STEPS,
  type FabricationOrder,
  type LaserMaterialItem,
  type LaserOperationMode,
  type LaserPricingConfig,
  type LaserQuoteBreakdown,
  type LaserQuoteInput,
  type OrderStatus,
  type PaymentMethod,
  type PlaType,
  type PrintMaterialItem,
  type PrintPricingConfig,
  type PrintQuoteBreakdown,
  type PrintQuoteInput,
  type SpecialRequestStatus,
} from '../types/fabrication';

export interface MakerWorldParsed {
  isValid: boolean;
  normalizedUrl: string;
  modelId: string;
  suggestedTitle: string;
}

/**
 * Extracts MakerWorld model ID and a clean human title from a MakerWorld URL or ID.
 */
export function parseMakerWorldUrl(raw: string): MakerWorldParsed {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { isValid: false, normalizedUrl: '', modelId: '', suggestedTitle: '' };
  }

  const directMatch = trimmed.match(/^(?:MW-)?(\d{4,10})$/i);
  if (directMatch) {
    const modelId = directMatch[1];
    return {
      isValid: true,
      normalizedUrl: `https://makerworld.com/en/models/${modelId}`,
      modelId,
      suggestedTitle: `MakerWorld Model #${modelId}`,
    };
  }

  try {
    const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const parsed = new URL(withProtocol);
    const host = parsed.hostname.toLowerCase();
    if (!host.includes('makerworld.com')) {
      return { isValid: false, normalizedUrl: '', modelId: '', suggestedTitle: '' };
    }

    const pathMatch = parsed.pathname.match(/\/models\/(\d{4,10})(?:-([a-zA-Z0-9-]+))?/i);
    if (!pathMatch) {
      return { isValid: false, normalizedUrl: '', modelId: '', suggestedTitle: '' };
    }

    const modelId = pathMatch[1];
    const slug = pathMatch[2] || '';
    const suggestedTitle = slug
      ? slug
          .split('-')
          .filter(Boolean)
          .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
          .join(' ')
          .slice(0, BLUEPRINT_LIMITS.maxProjectTitle)
      : `MakerWorld Model #${modelId}`;

    return {
      isValid: true,
      normalizedUrl: parsed.toString().slice(0, BLUEPRINT_LIMITS.maxMakerWorldUrl),
      modelId: modelId.slice(0, BLUEPRINT_LIMITS.maxMakerWorldModelId),
      suggestedTitle,
    };
  } catch {
    return { isValid: false, normalizedUrl: '', modelId: '', suggestedTitle: '' };
  }
}

export function getPlaGramRate(plaType: PlaType, pricing: PrintPricingConfig): number {
  switch (plaType) {
    case 'PLA Basic':
      return pricing.plaBasicPerGram;
    case 'PETG Basic':
      return pricing.petgBasicPerGram;
    case 'ABS':
      return pricing.absPerGram;
    case 'PLA CF':
      return pricing.plaCfPerGram;
    case 'PLA Support':
      return pricing.plaSupportPerGram;
    case 'PLA Filament':
      return pricing.plaFilamentPerGram;
    case 'Matte PLA':
      return pricing.mattePlaPerGram;
    case 'Silk PLA':
      return pricing.silkPlaPerGram;
    case 'PLA+':
      return pricing.plaPlusPerGram;
    case 'Marble PLA':
      return pricing.marblePlaPerGram;
    default:
      return pricing.plaBasicPerGram;
  }
}

export function getRecommendedNozzleTemp(plaType: PlaType): number {
  switch (plaType) {
    case 'PETG Basic':
      return 245;
    case 'ABS':
      return 260;
    case 'PLA CF':
      return 230;
    default:
      return 215;
  }
}

const COLOR_HEX_MAP: Record<string, string> = {
  'solar breeze': '#7DD3FC',
  'white': '#F4F4F5',
  'yellow': '#FACC15',
  'blue': '#2563EB',
  'pink': '#F472B6',
  'black': '#18181B',
  'glow in dark': '#BEF264',
  'purple': '#9333EA',
  'red': '#DC2626',
  'green': '#16A34A',
  'orange': '#EA580C',
  'gray': '#71717A',
  'grey': '#71717A',
  'silver': '#A1A1AA',
  'gold': '#CA8A04',
  'bronze': '#A16207',
  'brown': '#78350F',
  'teal': '#0D9488',
  'cyan': '#06B6D4',
};

export function resolveColorHex(colorName: string): string {
  const key = colorName.trim().toLowerCase();
  if (COLOR_HEX_MAP[key]) return COLOR_HEX_MAP[key];
  for (const [known, hex] of Object.entries(COLOR_HEX_MAP)) {
    if (key.includes(known)) return hex;
  }
  return '#71717A';
}

function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function calculatePrintQuote(
  input: PrintQuoteInput,
  pricing: PrintPricingConfig
): PrintQuoteBreakdown {
  const qty = Math.max(1, Math.floor(input.quantity || 1));
  const hours = Math.max(0.1, input.printHours || 0);
  const infill = input.infillPct ?? 20;
  const infillFactor = infill >= 60 ? 1.12 : infill >= 35 ? 1.05 : 1.0;

  const activeFilaments =
    input.filaments && input.filaments.length > 0
      ? input.filaments
      : [{ plaType: input.plaType, weightGrams: Math.max(1, input.weightGrams || 0) }];

  const filamentCostsPerUnit = activeFilaments.map((f) => {
    const g = Math.max(1, f.weightGrams || 0);
    const gramRate = input.bringOwnFilament ? 0 : getPlaGramRate(f.plaType, pricing);
    return {
      plaType: f.plaType,
      weightGrams: g,
      gramRate,
      cost: roundCurrency(g * gramRate * infillFactor),
    };
  });

  const totalGrams = filamentCostsPerUnit.reduce((sum, f) => sum + f.weightGrams, 0);
  const materialCostPerUnit = input.bringOwnFilament
    ? 0
    : roundCurrency(
        filamentCostsPerUnit.reduce((sum, f) => sum + f.weightGrams * f.gramRate * infillFactor, 0)
      );
  const appliedGramRate = input.bringOwnFilament
    ? 0
    : totalGrams > 0
      ? Math.round((materialCostPerUnit / (totalGrams * infillFactor) + Number.EPSILON) * 1000) /
        1000
      : getPlaGramRate(input.plaType, pricing);

  const machineTimeCostPerUnit = roundCurrency(hours * pricing.hourlyRate);

  const resolutionMultiplier =
    input.layerResolution === '0.12mm Fine'
      ? pricing.fineLayerMultiplier
      : input.layerResolution === '0.28mm Draft'
        ? 0.9
        : 1.0;

  const baseUnitProduction = materialCostPerUnit + machineTimeCostPerUnit;
  const adjustedUnitProduction = baseUnitProduction * resolutionMultiplier;
  const resolutionAdjustmentPerUnit = roundCurrency(adjustedUnitProduction - baseUnitProduction);

  const subtotalBeforeSetup = adjustedUnitProduction * qty;
  const setupFee = roundCurrency(pricing.setupFee);
  let preDiscountTotal = setupFee + subtotalBeforeSetup;

  let rushFeeTotal = 0;
  if (input.rushOrder && pricing.rushMultiplier > 1) {
    const rushed = preDiscountTotal * pricing.rushMultiplier;
    rushFeeTotal = roundCurrency(rushed - preDiscountTotal);
    preDiscountTotal = rushed;
  }

  let discountPct = 0;
  if (qty >= 10) {
    discountPct = pricing.bulkDiscountTenPct;
  } else if (qty >= 5) {
    discountPct = pricing.bulkDiscountFivePct;
  }

  const discountAmount = roundCurrency((preDiscountTotal * discountPct) / 100);
  const discountedTotal = preDiscountTotal - discountAmount;
  const totalPrice = roundCurrency(Math.max(pricing.minimumOrderTotal, discountedTotal));
  const unitPrice = roundCurrency(totalPrice / qty);

  return {
    setupFee,
    materialCostPerUnit,
    machineTimeCostPerUnit,
    resolutionAdjustmentPerUnit,
    rushFeeTotal,
    discountPct,
    discountAmount,
    unitPrice,
    totalPrice,
    appliedGramRate,
    filamentCostsPerUnit,
  };
}

export function calculateLaserQuote(
  input: LaserQuoteInput,
  pricing: LaserPricingConfig,
  material: LaserMaterialItem | undefined
): LaserQuoteBreakdown {
  const qty = Math.max(1, Math.floor(input.quantity || 1));
  const width = Math.max(1, input.widthCm || 1);
  const height = Math.max(1, input.heightCm || 1);
  const areaSqCm = width * height;
  const passes = Math.max(1, Math.floor(input.passes || 1));
  const passFactor = 1 + (passes - 1) * pricing.passMultiplier;
  const dpiMultiplier = input.dpi === '600 DPI Photo' ? pricing.highDetailDpiMultiplier : 1.0;

  const doesEngrave = input.mode === 'Engrave Only' || input.mode === 'Engrave + Cut';
  const doesCut = input.mode === 'Cut Only' || input.mode === 'Engrave + Cut';

  const coverageRatio = Math.min(100, Math.max(5, input.engraveCoveragePct || 35)) / 100;
  const engraveCostPerUnit = doesEngrave
    ? roundCurrency(areaSqCm * coverageRatio * pricing.engraveRatePerSqCm * dpiMultiplier * passFactor)
    : 0;

  const cutLength = Math.max(0, input.cutPerimeterCm || (width + height) * 2);
  const cutCostPerUnit = doesCut
    ? roundCurrency(cutLength * pricing.cutRatePerLinearCm * passFactor)
    : 0;

  const sheetArea = material ? Math.max(1, material.sheetWidthCm * material.sheetHeightCm) : 1800;
  const rawShare = Math.min(1, Math.max(0.08, (areaSqCm * 1.15) / sheetArea));
  const sheetSharePct = Math.round(rawShare * 100);
  const sheetBasePrice = material ? material.pricePerSheet : 15;
  const materialCostPerUnit = roundCurrency(
    sheetBasePrice * rawShare * (1 + pricing.materialMarkupPct / 100)
  );

  const setupFee = roundCurrency(pricing.setupFee);
  let preDiscountTotal = setupFee + (engraveCostPerUnit + cutCostPerUnit + materialCostPerUnit) * qty;

  let rushFeeTotal = 0;
  if (input.rushOrder && pricing.rushMultiplier > 1) {
    const rushed = preDiscountTotal * pricing.rushMultiplier;
    rushFeeTotal = roundCurrency(rushed - preDiscountTotal);
    preDiscountTotal = rushed;
  }

  const discountPct = qty >= 10 ? pricing.bulkDiscountTenPct : 0;
  const discountAmount = roundCurrency((preDiscountTotal * discountPct) / 100);
  const discountedTotal = preDiscountTotal - discountAmount;
  const totalPrice = roundCurrency(Math.max(pricing.minimumOrderTotal, discountedTotal));
  const unitPrice = roundCurrency(totalPrice / qty);

  return {
    setupFee,
    engraveCostPerUnit,
    cutCostPerUnit,
    materialCostPerUnit,
    rushFeeTotal,
    discountPct,
    discountAmount,
    unitPrice,
    totalPrice,
    sheetSharePct,
  };
}

export interface ValidationResult {
  valid: boolean;
  errors: Record<string, string>;
}

export function validatePrintOrderInput(params: {
  projectTitle: string;
  makerWorldUrl: string;
  fileName: string;
  material?: PrintMaterialItem | undefined;
  materials?: PrintMaterialItem[];
  bringOwnFilament?: boolean;
  byoFilaments?: { plaType: PlaType; colorLabel: string }[];
  weightGrams: number;
  printHours: number;
  quantity: number;
  customerName: string;
  customerEmail: string;
}): ValidationResult {
  const errors: Record<string, string> = {};

  if (!params.projectTitle.trim()) {
    errors.projectTitle = 'Enter a project or model title.';
  } else if (params.projectTitle.trim().length > BLUEPRINT_LIMITS.maxProjectTitle) {
    errors.projectTitle = `Project title must be under ${BLUEPRINT_LIMITS.maxProjectTitle} characters.`;
  }

  const hasMakerWorld = params.makerWorldUrl.trim().length > 0;
  const hasFile = params.fileName.trim().length > 0;
  if (!hasMakerWorld && !hasFile) {
    errors.designSource = 'Paste a MakerWorld URL/ID or upload a .3mf / .stl / .obj design file.';
  } else if (hasMakerWorld && !parseMakerWorldUrl(params.makerWorldUrl).isValid) {
    errors.makerWorldUrl = 'Enter a valid MakerWorld link (e.g. https://makerworld.com/en/models/419283).';
  }

  if (params.bringOwnFilament) {
    const byoList = params.byoFilaments ?? [];
    if (byoList.length === 0) {
      errors.material = 'Add at least one filament spool you are bringing.';
    } else if (byoList.length > MAX_FILAMENTS_PER_ORDER) {
      errors.material = `You can bring up to ${MAX_FILAMENTS_PER_ORDER} filament colors maximum per order.`;
    } else if (byoList.some((f) => !f.colorLabel.trim())) {
      errors.material = 'Enter the color or spool label for each filament you are bringing.';
    }
  } else {
    const selectedMats = params.materials ?? (params.material ? [params.material] : []);
    if (
      selectedMats.length === 0 ||
      selectedMats.some((m) => !m || !m.inStock || m.spoolCount <= 0)
    ) {
      errors.material = 'Select at least one in-stock filament from studio inventory.';
    } else if (selectedMats.length > MAX_FILAMENTS_PER_ORDER) {
      errors.material = `Select up to ${MAX_FILAMENTS_PER_ORDER} filament colors maximum per order.`;
    }
  }

  if (!Number.isFinite(params.weightGrams) || params.weightGrams < 1 || params.weightGrams > 10000) {
    errors.weightGrams = 'Estimated filament weight must be between 1g and 10,000g.';
  }

  if (!Number.isFinite(params.printHours) || params.printHours < 0.2 || params.printHours > 200) {
    errors.printHours = 'Estimated print time must be between 0.2 and 200 hours.';
  }

  if (!Number.isInteger(params.quantity) || params.quantity < 1 || params.quantity > 1000) {
    errors.quantity = 'Quantity must be between 1 and 1,000 units.';
  }

  if (!params.customerName.trim()) {
    errors.customerName = 'Enter your full name.';
  }

  const email = params.customerEmail.trim();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.customerEmail = 'Enter a valid email address for order status updates.';
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

export function validateLaserOrderInput(params: {
  projectTitle: string;
  fileName: string;
  designUrl?: string;
  material: LaserMaterialItem | undefined;
  mode: LaserOperationMode;
  widthCm: number;
  heightCm: number;
  quantity: number;
  customerName: string;
  customerEmail: string;
}): ValidationResult {
  const errors: Record<string, string> = {};

  if (!params.projectTitle.trim()) {
    errors.projectTitle = 'Enter a project title for your laser job.';
  } else if (params.projectTitle.trim().length > BLUEPRINT_LIMITS.maxProjectTitle) {
    errors.projectTitle = `Project title must be under ${BLUEPRINT_LIMITS.maxProjectTitle} characters.`;
  }

  if (!params.fileName.trim()) {
    errors.designSource = 'Upload an SVG, DXF, PNG, or PDF artwork file.';
  }

  if (!params.material || !params.material.inStock) {
    errors.material = 'Select an in-stock laser material.';
  } else {
    if ((params.mode === 'Cut Only' || params.mode === 'Engrave + Cut') && !params.material.supportsCut) {
      errors.mode = `${params.material.name} supports engraving only (choose Engrave Only).`;
    }
    if ((params.mode === 'Engrave Only' || params.mode === 'Engrave + Cut') && !params.material.supportsEngrave) {
      errors.mode = `${params.material.name} does not support engraving.`;
    }
    if (params.widthCm > params.material.sheetWidthCm || params.heightCm > params.material.sheetHeightCm) {
      errors.dimensions = `Artwork exceeds ${params.material.name} sheet bed (${params.material.sheetWidthCm} × ${params.material.sheetHeightCm} cm).`;
    }
  }

  if (!Number.isFinite(params.widthCm) || params.widthCm < 1 || !Number.isFinite(params.heightCm) || params.heightCm < 1) {
    errors.dimensions = 'Width and height must be at least 1 cm.';
  }

  if (!Number.isInteger(params.quantity) || params.quantity < 1 || params.quantity > 1000) {
    errors.quantity = 'Quantity must be between 1 and 1,000 units.';
  }

  if (!params.customerName.trim()) {
    errors.customerName = 'Enter your full name.';
  }

  const email = params.customerEmail.trim();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.customerEmail = 'Enter a valid email address.';
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

const LEGACY_STATUS_MAP: Record<string, OrderStatus> = {
  'Queued': 'Not Viewed',
  'File Prep': 'Viewed',
  'In Production': 'Printing',
  'Finishing': 'Finished',
  'Ready for Pickup': 'Ready to be Picked Up',
  'Completed': 'Picked Up',
};

export function normalizeOrderStatus(raw: unknown): OrderStatus {
  if (typeof raw !== 'string') return 'Not Viewed';
  if (ORDER_STATUS_STEPS.includes(raw as OrderStatus) || raw === 'Cancelled') {
    return raw as OrderStatus;
  }
  return LEGACY_STATUS_MAP[raw] ?? 'Not Viewed';
}

export function getNextOrderStatus(current: OrderStatus): OrderStatus | null {
  if (current === 'Picked Up' || current === 'Cancelled') return null;
  const idx = ORDER_STATUS_STEPS.indexOf(current);
  if (idx === -1 || idx >= ORDER_STATUS_STEPS.length - 1) return null;
  return ORDER_STATUS_STEPS[idx + 1];
}

export function generateOrderCode(existingCodes: string[]): string {
  const used = new Set(existingCodes);
  for (let attempt = 0; attempt < 50; attempt++) {
    const num = Math.floor(1050 + Math.random() * 8900);
    const code = `LB-${num}`;
    if (!used.has(code)) return code;
  }
  return `LB-${Date.now().toString().slice(-6)}`;
}

export function isOrderActive(status: OrderStatus): boolean {
  return status !== 'Picked Up' && status !== 'Cancelled';
}

export function findActiveUserOrder(
  orders: FabricationOrder[],
  userId?: string | null
): FabricationOrder | null {
  if (!userId) return null;
  return orders.find((o) => o.ownerId === userId && isOrderActive(o.status)) ?? null;
}

export function isLowStockPrint(item: PrintMaterialItem): boolean {
  return item.spoolCount <= 1;
}

export function isLowStockLaser(item: LaserMaterialItem): boolean {
  return item.stockSheets <= item.reorderThresholdSheets;
}

export function formatCurrency(amount: number): string {
  return `$${amount.toFixed(2)}`;
}

export function sanitizeString(value: string, maxLength: number): string {
  return value.trim().slice(0, maxLength);
}

export function normalizePaymentMethod(raw: unknown): PaymentMethod {
  return raw === 'Cash App' ? 'Cash App' : 'Cash';
}

const VALID_SPECIAL_REQUEST_STATUSES: SpecialRequestStatus[] = [
  'Open',
  'Negotiating',
  'Price Agreed',
  'Completed',
  'Cancelled',
];

export function normalizeSpecialRequestStatus(raw: unknown): SpecialRequestStatus {
  if (typeof raw === 'string' && VALID_SPECIAL_REQUEST_STATUSES.includes(raw as SpecialRequestStatus)) {
    return raw as SpecialRequestStatus;
  }
  return 'Open';
}

export function generateSpecialRequestCode(existingCodes: string[]): string {
  const used = new Set(existingCodes);
  for (let attempt = 0; attempt < 50; attempt++) {
    const num = Math.floor(1050 + Math.random() * 8900);
    const code = `SR-${num}`;
    if (!used.has(code)) return code;
  }
  return `SR-${Date.now().toString().slice(-6)}`;
}

export function validateSpecialRequestInput(params: {
  title: string;
  clubName?: string;
  customerName: string;
  customerEmail: string;
  initialMessage: string;
}): ValidationResult {
  const errors: Record<string, string> = {};

  if (!params.title.trim()) {
    errors.title = 'Enter a subject or summary for your special request.';
  } else if (params.title.trim().length > BLUEPRINT_LIMITS.maxRequestTitle) {
    errors.title = `Subject must be under ${BLUEPRINT_LIMITS.maxRequestTitle} characters.`;
  }

  if (params.clubName && params.clubName.trim().length > BLUEPRINT_LIMITS.maxClubName) {
    errors.clubName = `Club or organization name must be under ${BLUEPRINT_LIMITS.maxClubName} characters.`;
  }

  if (!params.customerName.trim()) {
    errors.customerName = 'Enter your name.';
  } else if (params.customerName.trim().length > BLUEPRINT_LIMITS.maxCustomerName) {
    errors.customerName = `Name must be under ${BLUEPRINT_LIMITS.maxCustomerName} characters.`;
  }

  const email = params.customerEmail.trim();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.customerEmail = 'Enter a valid contact email.';
  }

  const msg = params.initialMessage.trim();
  if (!msg) {
    errors.initialMessage = 'Describe what you want to print or work out with the studio.';
  } else if (msg.length > BLUEPRINT_LIMITS.maxMessageBody) {
    errors.initialMessage = `Message must be under ${BLUEPRINT_LIMITS.maxMessageBody} characters.`;
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

export function validateMessageBody(body: string): string | null {
  const trimmed = body.trim();
  if (!trimmed) return 'Enter a message before sending.';
  if (trimmed.length > BLUEPRINT_LIMITS.maxMessageBody) {
    return `Message must be under ${BLUEPRINT_LIMITS.maxMessageBody} characters.`;
  }
  return null;
}
