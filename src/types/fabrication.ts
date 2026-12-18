export type ServiceType = '3d-print' | 'laser';

export type PaymentMethod = 'Cash' | 'Cash App';

export const PAYMENT_METHODS: PaymentMethod[] = ['Cash', 'Cash App'];

export const PICKUP_ROOM_LABEL = "Walsh's Room 245";
export const PICKUP_HOURS_LABEL = 'in the morning or at lunch';
export const PICKUP_LOCATION_AND_HOURS = "Walsh's Room 245 in the morning or at lunch";

export const XTOOL_S1_MAX_WIDTH_CM = 49.8;
export const XTOOL_S1_MAX_HEIGHT_CM = 31.9;
export const LASER_BYO_MATERIAL_ID = 'laser-byo-item';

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

export type FilamentFamilyId = 'pla' | 'petg' | 'abs-asa' | 'tpu' | 'engineering' | 'support';

export type PlaType =
  // PLA Standard & Decorative
  | 'PLA Basic'
  | 'PLA Filament'
  | 'Matte PLA'
  | 'Silk PLA'
  | 'PLA+'
  | 'Marble PLA'
  | 'PLA Lite'
  | 'PLA Metal'
  | 'PLA Sparkle'
  | 'PLA Galaxy'
  | 'PLA Wood'
  | 'PLA Translucent'
  | 'PLA Glow'
  | 'PLA Aero'
  | 'PLA Pure'
  | 'PLA CF'
  // PETG
  | 'PETG Basic'
  | 'PETG HF'
  | 'PETG Matte'
  | 'PETG Translucent'
  | 'PETG-CF'
  // ABS & ASA
  | 'ABS'
  | 'ABS-GF'
  | 'ASA'
  | 'ASA-CF'
  | 'ASA Aero'
  // TPU (Flexible)
  | 'TPU 95A HF'
  | 'TPU 90A'
  | 'TPU 85A'
  | 'TPU 75A'
  | 'TPU for AMS'
  // PA / Nylon, PET, PC & High-Temp Engineering
  | 'PAHT-CF'
  | 'PA6-CF'
  | 'PA6-GF'
  | 'PPA-CF'
  | 'PET-CF'
  | 'PC'
  | 'PC FR'
  | 'PPS-CF'
  // Support Filaments
  | 'PLA Support'
  | 'Support for PLA/PETG'
  | 'Support for ABS'
  | 'PVA';

export type LaserCategory =
  | 'Hardwood'
  | 'Plywood'
  | 'MDF'
  | 'Softwood'
  | 'Bamboo'
  | 'Cast Acrylic'
  | 'Opaque Plastics'
  | 'Silicone & Rubber'
  | 'Anodized Metal'
  | 'Coated Metal'
  | 'Stainless Steel'
  | 'Brass & Copper'
  | 'Bare Aluminum'
  | 'Slate'
  | 'Ceramic'
  | 'Coated Glass'
  | 'Leather'
  | 'Faux Leather'
  | 'Fabric & Felt'
  | 'Cork'
  | 'Paper & Cardstock';

export type LaserItemKind = 'sheet' | 'blank';

export type LaserOperationMode = 'Engrave Only' | 'Cut Only' | 'Engrave + Cut' | 'Stain Only';

export type StainTone = 'Clear' | 'Light' | 'Medium' | 'Dark';

export const STAIN_TONES: StainTone[] = ['Clear', 'Light', 'Medium', 'Dark'];

export interface StainOption {
  id: string;
  name: string;
  tone: StainTone;
  swatchHex: string;
  notes?: string;
  inStock: boolean;
  updatedAt: string;
}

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

export const FILAMENT_GROUPS: {
  id: FilamentFamilyId;
  label: string;
  types: PlaType[];
}[] = [
  {
    id: 'pla',
    label: 'Bambu PLA Family',
    types: [
      'PLA Basic',
      'Matte PLA',
      'Silk PLA',
      'PLA+',
      'Marble PLA',
      'PLA Filament',
      'PLA Lite',
      'PLA Metal',
      'PLA Sparkle',
      'PLA Galaxy',
      'PLA Wood',
      'PLA Translucent',
      'PLA Glow',
      'PLA Aero',
      'PLA Pure',
      'PLA CF',
    ],
  },
  {
    id: 'petg',
    label: 'Bambu PETG Family',
    types: ['PETG Basic', 'PETG HF', 'PETG Matte', 'PETG Translucent', 'PETG-CF'],
  },
  {
    id: 'abs-asa',
    label: 'Bambu ABS & ASA',
    types: ['ABS', 'ABS-GF', 'ASA', 'ASA-CF', 'ASA Aero'],
  },
  {
    id: 'tpu',
    label: 'Bambu TPU (Flexible)',
    types: ['TPU 95A HF', 'TPU 90A', 'TPU 85A', 'TPU 75A', 'TPU for AMS'],
  },
  {
    id: 'engineering',
    label: 'Bambu Engineering (PA, PET, PC, PPS)',
    types: ['PAHT-CF', 'PA6-CF', 'PA6-GF', 'PPA-CF', 'PET-CF', 'PC', 'PC FR', 'PPS-CF'],
  },
  {
    id: 'support',
    label: 'Bambu Support Filaments',
    types: ['PLA Support', 'Support for PLA/PETG', 'Support for ABS', 'PVA'],
  },
];

export const PLA_TYPES: PlaType[] = FILAMENT_GROUPS.flatMap((group) => group.types);

export const STAIN_ELIGIBLE_WOOD_CATEGORIES: LaserCategory[] = [
  'Hardwood',
  'Plywood',
  'MDF',
  'Softwood',
  'Bamboo',
];

export const LASER_CATEGORY_GROUPS: { label: string; categories: LaserCategory[] }[] = [
  {
    label: 'Wood & Engineered Wood (Diode · Stainable)',
    categories: ['Hardwood', 'Plywood', 'MDF', 'Softwood', 'Bamboo'],
  },
  {
    label: 'Acrylic, Plastics & Rubber (Diode / 2W IR)',
    categories: ['Cast Acrylic', 'Opaque Plastics', 'Silicone & Rubber'],
  },
  {
    label: 'Metals (Diode Coated / 2W IR Bare)',
    categories: ['Anodized Metal', 'Coated Metal', 'Stainless Steel', 'Brass & Copper', 'Bare Aluminum'],
  },
  {
    label: 'Stone, Ceramic & Glass',
    categories: ['Slate', 'Ceramic', 'Coated Glass'],
  },
  {
    label: 'Leather, Fabric, Cork & Paper (Diode)',
    categories: ['Leather', 'Faux Leather', 'Fabric & Felt', 'Cork', 'Paper & Cardstock'],
  },
];

export const LASER_CATEGORIES: LaserCategory[] = LASER_CATEGORY_GROUPS.flatMap(
  (group) => group.categories
);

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
export const MAX_ACTIVE_ORDERS_PER_USER = 2;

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
  maxStainId: 64,
  maxStainName: 60,
  maxStainLabel: 80,
  maxStainNotes: 120,
  maxSpecsSummary: 200,
  maxNotes: 500,
  orderCodePattern: /^(?:LB-(?:3D|LZ)-[0-9]{4,8}|LB-[0-9]{4,8})$/,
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
  plaLitePerGram: number;
  plaMetalPerGram: number;
  plaSparklePerGram: number;
  plaGalaxyPerGram: number;
  plaWoodPerGram: number;
  plaTranslucentPerGram: number;
  plaGlowPerGram: number;
  plaAeroPerGram: number;
  plaPurePerGram: number;
  petgHfPerGram: number;
  petgMattePerGram: number;
  petgTranslucentPerGram: number;
  petgCfPerGram: number;
  absGfPerGram: number;
  asaPerGram: number;
  asaCfPerGram: number;
  asaAeroPerGram: number;
  tpu95aHfPerGram: number;
  tpu90aPerGram: number;
  tpu85aPerGram: number;
  tpu75aPerGram: number;
  tpuForAmsPerGram: number;
  pahtCfPerGram: number;
  pa6CfPerGram: number;
  pa6GfPerGram: number;
  ppaCfPerGram: number;
  petCfPerGram: number;
  pcPerGram: number;
  pcFrPerGram: number;
  ppsCfPerGram: number;
  supportPlaPetgPerGram: number;
  supportAbsPerGram: number;
  pvaPerGram: number;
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
  byoItemPrice: number;
  stainPricePerItem: number;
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
  itemKind?: LaserItemKind;
  colorName?: string;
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
  stainId?: string;
  stainLabel?: string;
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
  family: FilamentFamilyId;
  tagline: string;
  description: string;
  bestFor: string;
  strength: string;
  heatResistance: string;
  finish: string;
  nozzleTempC: number;
}

export type BeginnerFaqCategory = 'basics' | 'makerworld' | 'materials' | 'orders';

export interface BeginnerFaqItem {
  id: string;
  category: BeginnerFaqCategory;
  question: string;
  answer: string;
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
  bringOwnItem?: boolean;
  stainSelected?: boolean;
}

export interface LaserQuoteBreakdown {
  setupFee: number;
  engraveCostPerUnit: number;
  cutCostPerUnit: number;
  materialCostPerUnit: number;
  stainCostPerUnit: number;
  rushFeeTotal: number;
  discountPct: number;
  discountAmount: number;
  unitPrice: number;
  totalPrice: number;
  sheetSharePct: number;
  isBlankItem?: boolean;
}
