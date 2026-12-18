import {
  DEFAULT_PRINT_PRICING,
  FILAMENT_RATE_KEY_BY_TYPE,
  FILAMENT_TYPE_GUIDES,
} from '../data/defaults';
import {
  BLUEPRINT_LIMITS,
  MAX_ACTIVE_ORDERS_PER_USER,
  MAX_FILAMENTS_PER_ORDER,
  ORDER_STATUS_STEPS,
  STAIN_ELIGIBLE_WOOD_CATEGORIES,
  XTOOL_S1_MAX_HEIGHT_CM,
  XTOOL_S1_MAX_WIDTH_CM,
  type FabricationOrder,
  type LaserCategory,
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
  type StainOption,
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
  const key = FILAMENT_RATE_KEY_BY_TYPE[plaType];
  if (key) {
    const val = pricing[key];
    if (typeof val === 'number' && Number.isFinite(val)) {
      return val;
    }
    return DEFAULT_PRINT_PRICING[key];
  }
  return pricing.plaBasicPerGram;
}

export function getRecommendedNozzleTemp(plaType: PlaType): number {
  const guide = FILAMENT_TYPE_GUIDES.find((g) => g.type === plaType);
  return guide ? guide.nozzleTempC : 215;
}

const COLOR_HEX_MAP: Record<string, string> = {
  'solar breeze': '#7DD3FC',
  'white': '#F4F4F5',
  'yellow': '#FACC15',
  'blue': '#2563EB',
  'navy': '#1E3A8A',
  'pink': '#F472B6',
  'black': '#18181B',
  'matte black': '#18181B',
  'charcoal': '#27272A',
  'glow in dark': '#BEF264',
  'purple': '#9333EA',
  'red': '#DC2626',
  'burgundy': '#7F1D1D',
  'green': '#16A34A',
  'forest green': '#14532D',
  'orange': '#EA580C',
  'gray': '#71717A',
  'grey': '#71717A',
  'silver': '#A1A1AA',
  'gold': '#CA8A04',
  'rose gold': '#E0A99B',
  'bronze': '#A16207',
  'saddle brown': '#8B4513',
  'walnut': '#5C4033',
  'birch': '#DFC9A6',
  'tan': '#D2B48C',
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

export function getEffectiveLaserBedSize(
  material?: LaserMaterialItem,
  bringOwnItem?: boolean
): { widthCm: number; heightCm: number } {
  if (bringOwnItem || !material) {
    return {
      widthCm: XTOOL_S1_MAX_WIDTH_CM,
      heightCm: XTOOL_S1_MAX_HEIGHT_CM,
    };
  }
  return {
    widthCm: Math.min(XTOOL_S1_MAX_WIDTH_CM, Math.max(1, material.sheetWidthCm)),
    heightCm: Math.min(XTOOL_S1_MAX_HEIGHT_CM, Math.max(1, material.sheetHeightCm)),
  };
}

const ENGRAVE_ONLY_LASER_CATEGORIES = new Set<LaserCategory>([
  'Anodized Metal',
  'Coated Metal',
  'Stainless Steel',
  'Brass & Copper',
  'Bare Aluminum',
  'Slate',
  'Ceramic',
  'Coated Glass',
  'Silicone & Rubber',
]);

export function getDefaultLaserCategoryCapabilities(category: LaserCategory): {
  supportsCut: boolean;
  supportsEngrave: boolean;
} {
  if (ENGRAVE_ONLY_LASER_CATEGORIES.has(category)) {
    return { supportsCut: false, supportsEngrave: true };
  }
  return { supportsCut: true, supportsEngrave: true };
}

export function isLaserBlankItem(material?: LaserMaterialItem): boolean {
  return material?.itemKind === 'blank';
}

export function isLaserMaterialStainEligible(
  material?: LaserMaterialItem,
  bringOwnItem?: boolean,
  bringOwnIsWood?: boolean,
  mode?: LaserOperationMode
): boolean {
  if (mode === 'Stain Only') return true;
  if (bringOwnItem) return Boolean(bringOwnIsWood);
  if (!material) return false;
  return STAIN_ELIGIBLE_WOOD_CATEGORIES.includes(material.category);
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
  const xtoolArea = XTOOL_S1_MAX_WIDTH_CM * XTOOL_S1_MAX_HEIGHT_CM;
  const byoSharePct = Math.min(100, Math.max(1, Math.round((areaSqCm / xtoolArea) * 100)));

  const stainUnitFee = input.stainSelected || input.mode === 'Stain Only'
    ? roundCurrency(Math.max(0, pricing.stainPricePerItem ?? 3))
    : 0;

  // Stain Only Drop-Off: flat per-item stain fee only (plus rush if checked)
  if (input.mode === 'Stain Only') {
    let preTotal = roundCurrency(stainUnitFee * qty);
    let rushFeeTotal = 0;
    if (input.rushOrder && pricing.rushMultiplier > 1) {
      const rushed = preTotal * pricing.rushMultiplier;
      rushFeeTotal = roundCurrency(rushed - preTotal);
      preTotal = rushed;
    }
    const totalPrice = roundCurrency(preTotal);
    const unitPrice = roundCurrency(totalPrice / qty);
    return {
      setupFee: 0,
      engraveCostPerUnit: 0,
      cutCostPerUnit: 0,
      materialCostPerUnit: 0,
      stainCostPerUnit: stainUnitFee,
      rushFeeTotal,
      discountPct: 0,
      discountAmount: 0,
      unitPrice,
      totalPrice,
      sheetSharePct: byoSharePct,
    };
  }

  if (input.bringOwnItem) {
    const byoFlatRate = roundCurrency(Math.max(0, pricing.byoItemPrice ?? 5));
    const baseTotal = roundCurrency((byoFlatRate + stainUnitFee) * qty);
    let preTotal = baseTotal;
    let rushFeeTotal = 0;
    if (input.rushOrder && pricing.rushMultiplier > 1) {
      const rushed = preTotal * pricing.rushMultiplier;
      rushFeeTotal = roundCurrency(rushed - preTotal);
      preTotal = rushed;
    }
    const totalPrice = roundCurrency(preTotal);
    const unitPrice = roundCurrency(totalPrice / qty);

    return {
      setupFee: 0,
      engraveCostPerUnit: 0,
      cutCostPerUnit: 0,
      materialCostPerUnit: byoFlatRate,
      stainCostPerUnit: stainUnitFee,
      rushFeeTotal,
      discountPct: 0,
      discountAmount: 0,
      unitPrice,
      totalPrice,
      sheetSharePct: byoSharePct,
    };
  }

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

  const isBlank = isLaserBlankItem(material);
  const effectiveBed = getEffectiveLaserBedSize(material, false);
  const sheetArea = Math.max(1, effectiveBed.widthCm * effectiveBed.heightCm);
  const rawShare = isBlank ? 1 : Math.min(1, Math.max(0.08, (areaSqCm * 1.15) / sheetArea));
  const sheetSharePct = Math.round(rawShare * 100);
  const sheetBasePrice = material ? material.pricePerSheet : 15;
  const materialCostPerUnit = isBlank
    ? roundCurrency(Math.max(0, sheetBasePrice))
    : roundCurrency(sheetBasePrice * rawShare * (1 + pricing.materialMarkupPct / 100));

  const setupFee = roundCurrency(pricing.setupFee);
  let preDiscountTotal =
    setupFee + (engraveCostPerUnit + cutCostPerUnit + materialCostPerUnit + stainUnitFee) * qty;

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
    stainCostPerUnit: stainUnitFee,
    rushFeeTotal,
    discountPct,
    discountAmount,
    unitPrice,
    totalPrice,
    sheetSharePct,
    isBlankItem: isBlank,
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
    errors.makerWorldUrl = 'Enter a valid MakerWorld link (e.g. https://makerworld.com/en/models/1006433-rugged-tray-toppers-gridfinity-trays).';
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
  bringOwnItem?: boolean;
  bringOwnIsWood?: boolean;
  byoItemDescription?: string;
  stainSelected?: boolean;
  stainOption?: StainOption | undefined;
  mode: LaserOperationMode;
  widthCm: number;
  heightCm: number;
  quantity: number;
  customerName: string;
  customerEmail: string;
}): ValidationResult {
  const errors: Record<string, string> = {};
  const isStainOnly = params.mode === 'Stain Only';

  if (!params.projectTitle.trim()) {
    errors.projectTitle = isStainOnly
      ? 'Enter a project title for the wood item you are dropping off.'
      : 'Enter a project title for your laser job.';
  } else if (params.projectTitle.trim().length > BLUEPRINT_LIMITS.maxProjectTitle) {
    errors.projectTitle = `Project title must be under ${BLUEPRINT_LIMITS.maxProjectTitle} characters.`;
  }

  if (!isStainOnly && !params.fileName.trim()) {
    errors.designSource = 'Upload an SVG, DXF, PNG, or PDF artwork file.';
  }

  if (params.bringOwnItem || isStainOnly) {
    const desc = (params.byoItemDescription || '').trim();
    if (!desc) {
      errors.material = isStainOnly
        ? 'Describe the wood item you are dropping off for staining (e.g. pine jewelry box, oak plaque).'
        : 'Describe the item you are bringing (e.g. wooden cutting board, tumbler, leather patch).';
    } else if (desc.length > 80) {
      errors.material = 'Item description must be under 80 characters.';
    }
    if (params.widthCm > XTOOL_S1_MAX_WIDTH_CM || params.heightCm > XTOOL_S1_MAX_HEIGHT_CM) {
      errors.dimensions = isStainOnly
        ? `Item footprint exceeds the studio shelf/bed guide (${XTOOL_S1_MAX_WIDTH_CM} × ${XTOOL_S1_MAX_HEIGHT_CM} cm).`
        : `Artwork exceeds the xTool S1 working area (${XTOOL_S1_MAX_WIDTH_CM} × ${XTOOL_S1_MAX_HEIGHT_CM} cm).`;
    }
  } else if (!params.material || !params.material.inStock) {
    errors.material = 'Select an in-stock laser material or choose Bring Your Own Item.';
  } else {
    if ((params.mode === 'Cut Only' || params.mode === 'Engrave + Cut') && !params.material.supportsCut) {
      errors.mode = `${params.material.name} supports engraving only (choose Engrave Only).`;
    }
    if ((params.mode === 'Engrave Only' || params.mode === 'Engrave + Cut') && !params.material.supportsEngrave) {
      errors.mode = `${params.material.name} does not support engraving.`;
    }
    const bed = getEffectiveLaserBedSize(params.material, false);
    if (params.widthCm > bed.widthCm || params.heightCm > bed.heightCm) {
      errors.dimensions = `Artwork exceeds ${params.material.name} xTool S1 bed (${bed.widthCm} × ${bed.heightCm} cm).`;
    }
  }

  if (isStainOnly || params.stainSelected) {
    const eligible = isLaserMaterialStainEligible(
      params.material,
      params.bringOwnItem,
      params.bringOwnIsWood,
      params.mode
    );
    if (!eligible) {
      errors.stain =
        'Wood staining is only available on wood sheets (Hardwood, Plywood, MDF, Softwood, Bamboo) or BYO Wood items.';
    } else if (!params.stainOption || !params.stainOption.inStock) {
      errors.stain = 'Select an in-stock wood stain finish swatch.';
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

export function generateOrderCode(
  existingCodes: string[],
  serviceType: '3d-print' | 'laser' = '3d-print'
): string {
  const prefix = serviceType === 'laser' ? 'LB-LZ' : 'LB-3D';
  const used = new Set(existingCodes);
  for (let attempt = 0; attempt < 50; attempt++) {
    const num = Math.floor(1050 + Math.random() * 8900);
    const code = `${prefix}-${num}`;
    if (!used.has(code)) return code;
  }
  return `${prefix}-${Date.now().toString().slice(-6)}`;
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

export function getActiveUserOrders(
  orders: FabricationOrder[],
  userId?: string | null
): FabricationOrder[] {
  if (!userId) return [];
  return orders.filter((o) => o.ownerId === userId && isOrderActive(o.status));
}

export function canUserCreateRegularOrder(
  orders: FabricationOrder[],
  userId?: string | null,
  isAdmin?: boolean
): boolean {
  if (isAdmin) return true;
  if (!userId) return false;
  return getActiveUserOrders(orders, userId).length < MAX_ACTIVE_ORDERS_PER_USER;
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

function escapeCsvCell(raw: string | number | boolean | undefined | null): string {
  if (raw === undefined || raw === null) return '';
  let str = String(raw);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildOrdersCsv(orders: FabricationOrder[]): string {
  const headers = [
    'Order Code',
    'Created At',
    'Updated At',
    'Status',
    'Service',
    'Customer Name',
    'Customer Email',
    'Project Title',
    'Material',
    'Mode / Filament Type',
    'Wood Stain',
    'Specs',
    'Quantity',
    '24h Rush',
    'Payment Method',
    'Unit Price ($)',
    'Total Price ($)',
    'MakerWorld URL',
    'File Name',
    'Notes',
  ];

  const rows = orders.map((order) =>
    [
      order.orderCode,
      order.createdAt,
      order.updatedAt,
      order.status,
      order.serviceType === '3d-print' ? '3D Print' : 'Laser',
      order.customerName,
      order.customerEmail,
      order.projectTitle,
      order.materialLabel,
      order.laserMode || order.plaType || '',
      order.stainLabel || '',
      order.specsSummary,
      order.quantity,
      order.rushOrder ? 'Yes' : 'No',
      order.paymentMethod || 'Cash',
      order.unitPrice.toFixed(2),
      order.totalPrice.toFixed(2),
      order.makerWorldUrl || '',
      order.fileName || '',
      order.notes || '',
    ]
      .map(escapeCsvCell)
      .join(',')
  );

  return [headers.map(escapeCsvCell).join(','), ...rows].join('\r\n');
}
