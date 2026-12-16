export type ServiceType = '3d-print' | 'laser';

export type PaymentMethod = 'Cash' | 'Cash App';

export const PAYMENT_METHODS: PaymentMethod[] = ['Cash', 'Cash App'];

export const PICKUP_ROOM_LABEL = "Walsh's Room 245";

export type OrderStatus =
  | 'Not Viewed'
  | 'Viewed'
  | 'Printing'
  | 'Finished'
  | 'Ready to be Picked Up'
  | 'Picked Up'
  | 'Cancelled';

export type MessageSenderRole = 'client' | 'studio';

export interface ThreadMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderRole: MessageSenderRole;
  body: string;
  createdAt: string;
}

export type SpecialRequestType = 'self-print' | 'club-event' | 'custom';

export type SpecialRequestStatus =
  | 'Open'
  | 'Negotiating'
  | 'Price Agreed'
  | 'Completed'
  | 'Cancelled';

export interface SpecialRequest {
  id: string;
  requestCode: string;
  ownerId: string;
  requestType: SpecialRequestType;
  status: SpecialRequestStatus;
  customerName: string;
  customerEmail: string;
  clubName?: string;
  title: string;
  paymentMethod: PaymentMethod;
  quotedPrice?: number;
  createdAt: string;
  updatedAt: string;
}

export type PlaType =
  | 'PLA Basic'
  | 'PETG Basic'
  | 'ABS'
  | 'PLA CF'
  | 'PLA Support'
  | 'PLA Filament'
  | 'Matte PLA'
  | 'Silk PLA'
  | 'PLA+'
  | 'Marble PLA';

export type LaserCategory =
  | 'Hardwood'
  | 'Plywood'
  | 'Cast Acrylic'
  | 'Anodized Metal'
  | 'Slate'
  | 'Leather';

export type LaserOperationMode = 'Engrave Only' | 'Cut Only' | 'Engrave + Cut';

export type LayerResolution = '0.12mm Fine' | '0.20mm Standard' | '0.28mm Draft';

export type LaserDpi = '300 DPI Standard' | '600 DPI Photo';

export type AppTab =
  | 'print'
  | 'laser'
  | 'special-requests'
  | 'tracker'
  | 'pricing'
  | 'inventory'
  | 'help';

export const PLA_TYPES: PlaType[] = [
  'PLA Basic',
  'PETG Basic',
  'ABS',
  'PLA CF',
  'PLA Support',
  'PLA Filament',
  'Matte PLA',
  'Silk PLA',
  'PLA+',
  'Marble PLA',
];

export const LASER_CATEGORIES: LaserCategory[] = [
  'Hardwood',
  'Plywood',
  'Cast Acrylic',
  'Anodized Metal',
  'Slate',
  'Leather',
];

export const ORDER_STATUS_STEPS: OrderStatus[] = [
  'Not Viewed',
  'Viewed',
  'Printing',
  'Finished',
  'Ready to be Picked Up',
  'Picked Up',
];

/**
 * Synchronized validation limits matching firebase-blueprint.json & firestore.rules.
 */
export const MAX_FILAMENTS_PER_ORDER = 5;

export const BLUEPRINT_LIMITS = {
  maxIdLength: 128,
  maxMaterialName: 80,
  maxColorName: 40,
  maxBrand: 60,
  maxCustomerName: 80,
  maxCustomerEmail: 120,
  maxClubName: 80,
  maxProjectTitle: 120,
  maxRequestTitle: 120,
  maxMessageBody: 1000,
  maxMakerWorldUrl: 300,
  maxMakerWorldModelId: 40,
  maxFileName: 140,
  maxMaterialId: 64,
  maxMaterialLabel: 100,
  maxSpecsSummary: 200,
  maxNotes: 500,
  orderCodePattern: /^LB-[0-9]{4,8}$/,
  specialRequestCodePattern: /^SR-[0-9]{4,8}$/,
  hexPattern: /^#[0-9A-Fa-f]{6}$/,
  idPattern: /^[a-zA-Z0-9_-]+$/,
} as const;

export interface PrintPricingConfig {
  setupFee: number;
  hourlyRate: number;
  plaBasicPerGram: number;
  petgBasicPerGram: number;
  absPerGram: number;
  plaCfPerGram: number;
  plaSupportPerGram: number;
  plaFilamentPerGram: number;
  mattePlaPerGram: number;
  silkPlaPerGram: number;
  plaPlusPerGram: number;
  marblePlaPerGram: number;
  fineLayerMultiplier: number;
  rushMultiplier: number;
  bulkDiscountFivePct: number;
  bulkDiscountTenPct: number;
  minimumOrderTotal: number;
  updatedBy?: string;
  updatedAt?: string;
}

export interface LaserPricingConfig {
  setupFee: number;
  engraveRatePerSqCm: number;
  cutRatePerLinearCm: number;
  passMultiplier: number;
  highDetailDpiMultiplier: number;
  materialMarkupPct: number;
  rushMultiplier: number;
  bulkDiscountTenPct: number;
  minimumOrderTotal: number;
  updatedBy?: string;
  updatedAt?: string;
}

export interface PrintMaterialItem {
  id: string;
  name: string;
  plaType: PlaType;
  colorName: string;
  colorHex: string;
  brand: string;
  nozzleTempC: number;
  stockGrams: number;
  spoolCount: number;
  reorderThresholdGrams: number;
  inStock: boolean;
  updatedAt: string;
}

export interface LaserMaterialItem {
  id: string;
  name: string;
  category: LaserCategory;
  thicknessMm: number;
  sheetWidthCm: number;
  sheetHeightCm: number;
  pricePerSheet: number;
  supportsCut: boolean;
  supportsEngrave: boolean;
  stockSheets: number;
  reorderThresholdSheets: number;
  swatchHex: string;
  inStock: boolean;
  updatedAt: string;
}

export interface FabricationOrder {
  id: string;
  orderCode: string;
  ownerId: string;
  serviceType: ServiceType;
  status: OrderStatus;
  customerName: string;
  customerEmail: string;
  projectTitle: string;
  makerWorldUrl?: string;
  makerWorldModelId?: string;
  fileName?: string;
  fileSizeKb?: number;
  materialId: string;
  materialLabel: string;
  plaType?: string;
  laserMode?: string;
  quantity: number;
  rushOrder: boolean;
  paymentMethod: PaymentMethod;
  specsSummary: string;
  notes?: string;
  unitPrice: number;
  totalPrice: number;
  createdAt: string;
  updatedAt: string;
}

export interface PrintQuoteFilamentInput {
  plaType: PlaType;
  weightGrams: number;
}

export interface PrintQuoteInput {
  plaType: PlaType;
  weightGrams: number;
  filaments?: PrintQuoteFilamentInput[];
  bringOwnFilament?: boolean;
  printHours: number;
  layerResolution?: LayerResolution;
  infillPct?: number;
  quantity: number;
  rushOrder: boolean;
}

export interface FilamentTypeGuide {
  type: PlaType;
  tagline: string;
  description: string;
  bestFor: string;
  strength: string;
  heatResistance: string;
  finish: string;
  nozzleTempC: number;
}

export interface PrintQuoteBreakdown {
  setupFee: number;
  materialCostPerUnit: number;
  machineTimeCostPerUnit: number;
  resolutionAdjustmentPerUnit: number;
  rushFeeTotal: number;
  discountPct: number;
  discountAmount: number;
  unitPrice: number;
  totalPrice: number;
  appliedGramRate: number;
  filamentCostsPerUnit: {
    plaType: PlaType;
    weightGrams: number;
    gramRate: number;
    cost: number;
  }[];
}

export interface LaserQuoteInput {
  mode: LaserOperationMode;
  widthCm: number;
  heightCm: number;
  engraveCoveragePct: number;
  cutPerimeterCm: number;
  passes: number;
  dpi: LaserDpi;
  quantity: number;
  rushOrder: boolean;
}

export interface LaserQuoteBreakdown {
  setupFee: number;
  engraveCostPerUnit: number;
  cutCostPerUnit: number;
  materialCostPerUnit: number;
  rushFeeTotal: number;
  discountPct: number;
  discountAmount: number;
  unitPrice: number;
  totalPrice: number;
  sheetSharePct: number;
}
