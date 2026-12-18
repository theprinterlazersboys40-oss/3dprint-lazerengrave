import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ADMIN_EMAILS,
  BEGINNER_FAQ_ITEMS,
  DEFAULT_LASER_MATERIALS,
  DEFAULT_LASER_PRICING,
  DEFAULT_PRINT_MATERIALS,
  DEFAULT_PRINT_PRICING,
  DEFAULT_STAIN_OPTIONS,
  FILAMENT_RATE_KEY_BY_TYPE,
  FILAMENT_TYPE_GUIDES,
  LASER_BLANK_PRESETS,
  STARTER_LASER_BLANK_ITEMS,
} from '../data/defaults';
import {
  LASER_CATEGORIES,
  MAX_ACTIVE_ORDERS_PER_USER,
  PLA_TYPES,
  STAIN_ELIGIBLE_WOOD_CATEGORIES,
  XTOOL_S1_MAX_HEIGHT_CM,
  XTOOL_S1_MAX_WIDTH_CM,
} from '../types/fabrication';
import {
  buildOrdersCsv,
  calculateLaserQuote,
  calculatePrintQuote,
  canUserCreateRegularOrder,
  findActiveUserOrder,
  generateOrderCode,
  generateSpecialRequestCode,
  getActiveUserOrders,
  getDefaultLaserCategoryCapabilities,
  getEffectiveLaserBedSize,
  getNextOrderStatus,
  getPlaGramRate,
  getRecommendedNozzleTemp,
  isLaserBlankItem,
  isLaserMaterialStainEligible,
  isLowStockLaser,
  isLowStockPrint,
  isOrderActive,
  normalizeOrderStatus,
  normalizePaymentMethod,
  normalizeSpecialRequestStatus,
  parseMakerWorldUrl,
  resolveColorHex,
  validateLaserOrderInput,
  validateMessageBody,
  validatePrintOrderInput,
  validateSpecialRequestInput,
} from './fabricationLogic';

test('parseMakerWorldUrl parses full MakerWorld URLs and model IDs', () => {
  const full = parseMakerWorldUrl('https://makerworld.com/en/models/419283-modular-gridfinity-tray');
  assert.equal(full.isValid, true);
  assert.equal(full.modelId, '419283');
  assert.equal(full.suggestedTitle, 'Modular Gridfinity Tray');

  const direct = parseMakerWorldUrl('782104');
  assert.equal(direct.isValid, true);
  assert.equal(direct.modelId, '782104');
  assert.equal(direct.normalizedUrl, 'https://makerworld.com/en/models/782104');

  const invalid = parseMakerWorldUrl('https://example.com/not-makerworld');
  assert.equal(invalid.isValid, false);
});

test('calculatePrintQuote supports all spreadsheet filament types (PLA Basic, PETG Basic, ABS, PLA CF, PLA Support)', () => {
  assert.equal(getPlaGramRate('PLA Basic', DEFAULT_PRINT_PRICING), 0.06);
  assert.equal(getPlaGramRate('PETG Basic', DEFAULT_PRINT_PRICING), 0.07);
  assert.equal(getPlaGramRate('ABS', DEFAULT_PRINT_PRICING), 0.075);
  assert.equal(getPlaGramRate('PLA CF', DEFAULT_PRINT_PRICING), 0.14);
  assert.equal(getPlaGramRate('PLA Support', DEFAULT_PRINT_PRICING), 0.11);

  const petgQuote = calculatePrintQuote(
    {
      plaType: 'PETG Basic',
      weightGrams: 100,
      printHours: 4,
      quantity: 1,
      rushOrder: false,
    },
    DEFAULT_PRINT_PRICING
  );
  // Material: 100 * 0.07 = 7.00; Machine: 4 * 3.25 = 13.00; Setup: 4.50 -> Total = 24.50
  assert.equal(petgQuote.materialCostPerUnit, 7);
  assert.equal(petgQuote.machineTimeCostPerUnit, 13);
  assert.equal(petgQuote.totalPrice, 24.5);

  const cfRush = calculatePrintQuote(
    {
      plaType: 'PLA CF',
      weightGrams: 100,
      printHours: 2,
      quantity: 1,
      rushOrder: true,
    },
    DEFAULT_PRINT_PRICING
  );
  assert.equal(cfRush.appliedGramRate, DEFAULT_PRINT_PRICING.plaCfPerGram);
  // (14.00 + 6.50 + 4.50) * 1.35 = 33.75
  assert.equal(cfRush.totalPrice, 33.75);

  const multiFilament = calculatePrintQuote(
    {
      plaType: 'PLA Basic',
      weightGrams: 120,
      filaments: [
        { plaType: 'PLA Basic', weightGrams: 60 },
        { plaType: 'PLA CF', weightGrams: 60 },
      ],
      printHours: 2,
      quantity: 1,
      rushOrder: false,
    },
    DEFAULT_PRINT_PRICING
  );
  // Material: 60 * 0.06 + 60 * 0.14 = 3.60 + 8.40 = 12.00; Machine: 6.50; Setup: 4.50 -> 23.00
  assert.equal(multiFilament.materialCostPerUnit, 12);
  assert.equal(multiFilament.filamentCostsPerUnit.length, 2);
  assert.equal(multiFilament.totalPrice, 23);

  const byoQuote = calculatePrintQuote(
    {
      plaType: 'PETG Basic',
      weightGrams: 120,
      bringOwnFilament: true,
      filaments: [{ plaType: 'PETG Basic', weightGrams: 120 }],
      printHours: 4,
      quantity: 1,
      rushOrder: false,
    },
    DEFAULT_PRINT_PRICING
  );
  // BYO filament waives material cost: 0 + (4 * 3.25 = 13.00) + 4.50 = 17.50
  assert.equal(byoQuote.materialCostPerUnit, 0);
  assert.equal(byoQuote.appliedGramRate, 0);
  assert.equal(byoQuote.totalPrice, 17.5);
});

test('calculateLaserQuote handles engraving, cutting, DPI multiplier, and minimum total', () => {
  const walnut = DEFAULT_LASER_MATERIALS[0];
  const quote = calculateLaserQuote(
    {
      mode: 'Engrave + Cut',
      widthCm: 15,
      heightCm: 10,
      engraveCoveragePct: 40,
      cutPerimeterCm: 50,
      passes: 1,
      dpi: '300 DPI Standard',
      quantity: 2,
      rushOrder: false,
    },
    DEFAULT_LASER_PRICING,
    walnut
  );

  assert.equal(quote.setupFee, DEFAULT_LASER_PRICING.setupFee);
  assert.ok(quote.engraveCostPerUnit > 0);
  assert.ok(quote.cutCostPerUnit > 0);
  assert.ok(quote.materialCostPerUnit > 0);

  const minQuote = calculateLaserQuote(
    {
      mode: 'Engrave Only',
      widthCm: 2,
      heightCm: 2,
      engraveCoveragePct: 10,
      cutPerimeterCm: 0,
      passes: 1,
      dpi: '300 DPI Standard',
      quantity: 1,
      rushOrder: false,
    },
    DEFAULT_LASER_PRICING,
    walnut
  );
  assert.equal(minQuote.totalPrice, DEFAULT_LASER_PRICING.minimumOrderTotal);

  const byoLaser = calculateLaserQuote(
    {
      mode: 'Engrave Only',
      widthCm: 20,
      heightCm: 15,
      engraveCoveragePct: 50,
      cutPerimeterCm: 0,
      passes: 2,
      dpi: '600 DPI Photo',
      quantity: 3,
      rushOrder: false,
      bringOwnItem: true,
    },
    { ...DEFAULT_LASER_PRICING, byoItemPrice: 6.5 },
    undefined
  );
  // Flat per-item rate only: 3 * 6.50 = 19.50
  assert.equal(byoLaser.unitPrice, 6.5);
  assert.equal(byoLaser.totalPrice, 19.5);
  assert.equal(byoLaser.setupFee, 0);

  const byoLaserRush = calculateLaserQuote(
    {
      mode: 'Engrave Only',
      widthCm: 10,
      heightCm: 10,
      engraveCoveragePct: 35,
      cutPerimeterCm: 0,
      passes: 1,
      dpi: '300 DPI Standard',
      quantity: 2,
      rushOrder: true,
      bringOwnItem: true,
    },
    { ...DEFAULT_LASER_PRICING, byoItemPrice: 5 },
    undefined
  );
  // 2 * 5.00 = 10.00 * 1.35 = 13.50
  assert.equal(byoLaserRush.totalPrice, 13.5);
});

test('xTool S1 bed limits clamp sheets to 49.8 x 31.9 cm and validate BYO laser items', () => {
  for (const mat of DEFAULT_LASER_MATERIALS) {
    assert.ok(mat.sheetWidthCm <= XTOOL_S1_MAX_WIDTH_CM, `${mat.name} exceeds xTool S1 width`);
    assert.ok(mat.sheetHeightCm <= XTOOL_S1_MAX_HEIGHT_CM, `${mat.name} exceeds xTool S1 height`);
  }

  const clamped = getEffectiveLaserBedSize({
    ...DEFAULT_LASER_MATERIALS[0],
    sheetWidthCm: 60,
    sheetHeightCm: 40,
  });
  assert.equal(clamped.widthCm, XTOOL_S1_MAX_WIDTH_CM);
  assert.equal(clamped.heightCm, XTOOL_S1_MAX_HEIGHT_CM);

  const validByoLaser = validateLaserOrderInput({
    projectTitle: 'Custom Tumbler Logo',
    fileName: 'logo.svg',
    material: undefined,
    bringOwnItem: true,
    byoItemDescription: 'Stainless tumbler',
    mode: 'Engrave Only',
    widthCm: 49.8,
    heightCm: 31.9,
    quantity: 1,
    customerName: 'Sam',
    customerEmail: 'sam@example.com',
  });
  assert.equal(validByoLaser.valid, true);

  const oversizedByoLaser = validateLaserOrderInput({
    projectTitle: 'Oversized Board',
    fileName: 'board.svg',
    material: undefined,
    bringOwnItem: true,
    byoItemDescription: 'Large board',
    mode: 'Engrave Only',
    widthCm: 52,
    heightCm: 30,
    quantity: 1,
    customerName: 'Sam',
    customerEmail: 'sam@example.com',
  });
  assert.equal(oversizedByoLaser.valid, false);
  assert.ok(oversizedByoLaser.errors.dimensions);

  const missingDescByo = validateLaserOrderInput({
    projectTitle: 'Mystery Item',
    fileName: 'design.svg',
    material: undefined,
    bringOwnItem: true,
    byoItemDescription: '   ',
    mode: 'Engrave Only',
    widthCm: 10,
    heightCm: 10,
    quantity: 1,
    customerName: 'Sam',
    customerEmail: 'sam@example.com',
  });
  assert.equal(missingDescByo.valid, false);
  assert.ok(missingDescByo.errors.material);
});

test('validation rejects out-of-stock 0-roll filament and missing laser file', () => {
  const outOfStockPurple = DEFAULT_PRINT_MATERIALS.find((m) => m.colorName === 'purple');
  const badPrint = validatePrintOrderInput({
    projectTitle: 'Organizer',
    makerWorldUrl: '419283',
    fileName: '',
    material: outOfStockPurple,
    weightGrams: 100,
    printHours: 2,
    quantity: 1,
    customerName: 'Sam',
    customerEmail: 'sam@example.com',
  });
  assert.equal(badPrint.valid, false);
  assert.ok(badPrint.errors.material);

  const inStockList = DEFAULT_PRINT_MATERIALS.filter((m) => m.inStock && m.spoolCount > 0);
  const fiveOk = validatePrintOrderInput({
    projectTitle: 'Multi Color Print',
    makerWorldUrl: '419283',
    fileName: '',
    materials: inStockList.slice(0, 5),
    weightGrams: 150,
    printHours: 3,
    quantity: 1,
    customerName: 'Sam',
    customerEmail: 'sam@example.com',
  });
  assert.equal(fiveOk.valid, true);

  const sixRejected = validatePrintOrderInput({
    projectTitle: 'Too Many Colors',
    makerWorldUrl: '419283',
    fileName: '',
    materials: inStockList.slice(0, 6),
    weightGrams: 150,
    printHours: 3,
    quantity: 1,
    customerName: 'Sam',
    customerEmail: 'sam@example.com',
  });
  assert.equal(sixRejected.valid, false);
  assert.ok(sixRejected.errors.material);

  const slate = DEFAULT_LASER_MATERIALS.find((m) => m.category === 'Slate');
  const badLaser = validateLaserOrderInput({
    projectTitle: 'Slate Coaster',
    fileName: '',
    material: slate,
    mode: 'Cut Only',
    widthCm: 50,
    heightCm: 10,
    quantity: 1,
    customerName: 'Sam',
    customerEmail: 'sam@example.com',
  });
  assert.equal(badLaser.valid, false);
  assert.ok(badLaser.errors.designSource);
  assert.ok(badLaser.errors.mode);
  assert.ok(badLaser.errors.dimensions);
});

test('spreadsheet seed data, color hex resolver, status progression, and low-stock checks work', () => {
  assert.equal(DEFAULT_PRINT_MATERIALS.length, 12);
  assert.equal(DEFAULT_PRINT_MATERIALS[0].plaType, 'PLA Basic');
  assert.equal(DEFAULT_PRINT_MATERIALS[0].colorName, 'solar breeze');
  assert.equal(DEFAULT_PRINT_MATERIALS[0].spoolCount, 1);

  assert.equal(resolveColorHex('solar breeze'), '#7DD3FC');
  assert.equal(resolveColorHex('glow in dark'), '#BEF264');

  assert.equal(getNextOrderStatus('Not Viewed'), 'Viewed');
  assert.equal(getNextOrderStatus('Viewed'), 'Printing');
  assert.equal(getNextOrderStatus('Printing'), 'Finished');
  assert.equal(getNextOrderStatus('Finished'), 'Ready to be Picked Up');
  assert.equal(getNextOrderStatus('Ready to be Picked Up'), 'Picked Up');
  assert.equal(getNextOrderStatus('Picked Up'), null);
  assert.equal(getNextOrderStatus('Cancelled'), null);
  assert.equal(normalizeOrderStatus('Queued'), 'Not Viewed');
  assert.equal(normalizeOrderStatus('Ready for Pickup'), 'Ready to be Picked Up');
  assert.equal(normalizeOrderStatus('Completed'), 'Picked Up');
  assert.equal(normalizeOrderStatus('Printed'), 'Not Viewed');

  const printCode = generateOrderCode(['LB-3D-1042'], '3d-print');
  assert.match(printCode, /^LB-3D-[0-9]{4,8}$/);
  assert.notEqual(printCode, 'LB-3D-1042');

  const laserCode = generateOrderCode(['LB-LZ-2042'], 'laser');
  assert.match(laserCode, /^LB-LZ-[0-9]{4,8}$/);
  assert.notEqual(laserCode, 'LB-LZ-2042');

  const cf = DEFAULT_PRINT_MATERIALS.find((m) => m.plaType === 'PLA CF')!;
  assert.equal(isLowStockPrint(cf), true);

  const frosted = DEFAULT_LASER_MATERIALS.find((m) => m.id === 'laser-acrylic-frosted')!;
  assert.equal(isLowStockLaser(frosted), true);

  // Every PLA_TYPE has a corresponding explanation in FILAMENT_TYPE_GUIDES
  for (const t of PLA_TYPES) {
    const guide = FILAMENT_TYPE_GUIDES.find((g) => g.type === t);
    assert.ok(guide, `Missing guide for ${t}`);
    assert.ok(guide.description.length > 20);
  }

  // BYO filament validation accepts valid spool label and rejects blank label
  const validByo = validatePrintOrderInput({
    projectTitle: 'BYO Print',
    makerWorldUrl: '419283',
    fileName: '',
    bringOwnFilament: true,
    byoFilaments: [{ plaType: 'PETG Basic', colorLabel: 'Translucent Smoke' }],
    weightGrams: 100,
    printHours: 2,
    quantity: 1,
    customerName: 'Sam',
    customerEmail: 'sam@example.com',
  });
  assert.equal(validByo.valid, true);

  const blankByo = validatePrintOrderInput({
    projectTitle: 'BYO Print',
    makerWorldUrl: '419283',
    fileName: '',
    bringOwnFilament: true,
    byoFilaments: [{ plaType: 'PETG Basic', colorLabel: '   ' }],
    weightGrams: 100,
    printHours: 2,
    quantity: 1,
    customerName: 'Sam',
    customerEmail: 'sam@example.com',
  });
  assert.equal(blankByo.valid, false);
  assert.ok(blankByo.errors.material);
});

test('payment method normalization, special request codes, and message validation work', () => {
  assert.equal(normalizePaymentMethod('Cash App'), 'Cash App');
  assert.equal(normalizePaymentMethod('Cash'), 'Cash');
  assert.equal(normalizePaymentMethod(undefined), 'Cash');

  assert.equal(normalizeSpecialRequestStatus('Negotiating'), 'Negotiating');
  assert.equal(normalizeSpecialRequestStatus('Price Agreed'), 'Price Agreed');
  assert.equal(normalizeSpecialRequestStatus('Unknown'), 'Open');

  const srCode = generateSpecialRequestCode(['SR-1200']);
  assert.match(srCode, /^SR-[0-9]{4,8}$/);
  assert.notEqual(srCode, 'SR-1200');

  const validSr = validateSpecialRequestInput({
    title: 'Robotics Club Self-Print Session',
    clubName: 'Robotics Club',
    customerName: 'Jordan',
    customerEmail: 'jordan@school.edu',
    initialMessage: 'We would like 4 club members to print brackets on Friday.',
  });
  assert.equal(validSr.valid, true);

  const invalidSr = validateSpecialRequestInput({
    title: '',
    customerName: 'Jordan',
    customerEmail: 'not-an-email',
    initialMessage: '   ',
  });
  assert.equal(invalidSr.valid, false);
  assert.ok(invalidSr.errors.title);
  assert.ok(invalidSr.errors.customerEmail);
  assert.ok(invalidSr.errors.initialMessage);

  assert.equal(validateMessageBody('Hello studio'), null);
  assert.ok(validateMessageBody('   '));

  assert.equal(isOrderActive('Not Viewed'), true);
  assert.equal(isOrderActive('Ready to be Picked Up'), true);
  assert.equal(isOrderActive('Picked Up'), false);
  assert.equal(isOrderActive('Cancelled'), false);

  const sampleOrders = [
    {
      id: 'ord-1',
      orderCode: 'LB-1001',
      ownerId: 'user-a',
      serviceType: '3d-print' as const,
      status: 'Picked Up' as const,
      customerName: 'Alex',
      customerEmail: 'alex@example.com',
      projectTitle: 'Done Part',
      materialId: 'm1',
      materialLabel: 'PLA Basic',
      quantity: 1,
      rushOrder: false,
      paymentMethod: 'Cash' as const,
      specsSummary: '100g · 2h',
      unitPrice: 12,
      totalPrice: 12,
      createdAt: '2026-12-16T00:00:00Z',
      updatedAt: '2026-12-16T00:00:00Z',
    },
    {
      id: 'ord-2',
      orderCode: 'LB-1002',
      ownerId: 'user-a',
      serviceType: '3d-print' as const,
      status: 'Printing' as const,
      customerName: 'Alex',
      customerEmail: 'alex@example.com',
      projectTitle: 'Active Part',
      materialId: 'm1',
      materialLabel: 'PLA Basic',
      quantity: 1,
      rushOrder: false,
      paymentMethod: 'Cash App' as const,
      specsSummary: '100g · 2h',
      unitPrice: 12,
      totalPrice: 12,
      createdAt: '2026-12-16T01:00:00Z',
      updatedAt: '2026-12-16T01:00:00Z',
    },
  ];
  assert.equal(findActiveUserOrder(sampleOrders, 'user-a')?.id, 'ord-2');
  assert.equal(findActiveUserOrder(sampleOrders, 'user-b'), null);
});

test('wood staining eligibility, pricing, and Stain Only drop-off validation work', () => {
  const walnut = DEFAULT_LASER_MATERIALS.find((m) => m.category === 'Hardwood')!;
  const birch = DEFAULT_LASER_MATERIALS.find((m) => m.category === 'Plywood')!;
  const acrylic = DEFAULT_LASER_MATERIALS.find((m) => m.category === 'Cast Acrylic')!;
  const slate = DEFAULT_LASER_MATERIALS.find((m) => m.category === 'Slate')!;
  const goldenOak = DEFAULT_STAIN_OPTIONS.find((s) => s.id === 'stain-golden-oak')!;

  // Eligibility rules
  assert.equal(isLaserMaterialStainEligible(walnut, false, false, 'Engrave + Cut'), true);
  assert.equal(isLaserMaterialStainEligible(birch, false, false, 'Cut Only'), true);
  assert.equal(isLaserMaterialStainEligible(acrylic, false, false, 'Engrave + Cut'), false);
  assert.equal(isLaserMaterialStainEligible(slate, false, false, 'Engrave Only'), false);
  assert.equal(isLaserMaterialStainEligible(undefined, true, true, 'Engrave Only'), true);
  assert.equal(isLaserMaterialStainEligible(undefined, true, false, 'Engrave Only'), false);
  assert.equal(isLaserMaterialStainEligible(undefined, false, false, 'Stain Only'), true);

  // Stain Only quote: flat stain fee * qty, zero setup/engrave/cut, honors rushMultiplier
  const stainOnlyQuote = calculateLaserQuote(
    {
      mode: 'Stain Only',
      widthCm: 20,
      heightCm: 15,
      engraveCoveragePct: 0,
      cutPerimeterCm: 0,
      passes: 1,
      dpi: '300 DPI Standard',
      quantity: 3,
      rushOrder: false,
      stainSelected: true,
    },
    { ...DEFAULT_LASER_PRICING, stainPricePerItem: 4.0 },
    undefined
  );
  assert.equal(stainOnlyQuote.setupFee, 0);
  assert.equal(stainOnlyQuote.stainCostPerUnit, 4.0);
  assert.equal(stainOnlyQuote.unitPrice, 4.0);
  assert.equal(stainOnlyQuote.totalPrice, 12.0);

  const stainOnlyRush = calculateLaserQuote(
    {
      mode: 'Stain Only',
      widthCm: 20,
      heightCm: 15,
      engraveCoveragePct: 0,
      cutPerimeterCm: 0,
      passes: 1,
      dpi: '300 DPI Standard',
      quantity: 2,
      rushOrder: true,
      stainSelected: true,
    },
    { ...DEFAULT_LASER_PRICING, stainPricePerItem: 4.0 },
    undefined
  );
  // 2 * 4.00 * 1.35 = 10.80
  assert.equal(stainOnlyRush.totalPrice, 10.8);

  // BYO Wood + Engrave + Stain combines byoItemPrice + stainPricePerItem
  const byoWoodStain = calculateLaserQuote(
    {
      mode: 'Engrave Only',
      widthCm: 15,
      heightCm: 10,
      engraveCoveragePct: 40,
      cutPerimeterCm: 0,
      passes: 1,
      dpi: '300 DPI Standard',
      quantity: 2,
      rushOrder: false,
      bringOwnItem: true,
      stainSelected: true,
    },
    { ...DEFAULT_LASER_PRICING, byoItemPrice: 5.0, stainPricePerItem: 3.0 },
    undefined
  );
  assert.equal(byoWoodStain.stainCostPerUnit, 3.0);
  assert.equal(byoWoodStain.unitPrice, 8.0);
  assert.equal(byoWoodStain.totalPrice, 16.0);

  // Studio Hardwood + Stain adds stainPricePerItem on top of normal laser unit price
  const walnutNoStain = calculateLaserQuote(
    {
      mode: 'Engrave + Cut',
      widthCm: 15,
      heightCm: 10,
      engraveCoveragePct: 35,
      cutPerimeterCm: 50,
      passes: 1,
      dpi: '300 DPI Standard',
      quantity: 1,
      rushOrder: false,
      stainSelected: false,
    },
    DEFAULT_LASER_PRICING,
    walnut
  );
  const walnutWithStain = calculateLaserQuote(
    {
      mode: 'Engrave + Cut',
      widthCm: 15,
      heightCm: 10,
      engraveCoveragePct: 35,
      cutPerimeterCm: 50,
      passes: 1,
      dpi: '300 DPI Standard',
      quantity: 1,
      rushOrder: false,
      stainSelected: true,
    },
    DEFAULT_LASER_PRICING,
    walnut
  );
  assert.equal(walnutWithStain.stainCostPerUnit, DEFAULT_LASER_PRICING.stainPricePerItem);
  assert.equal(
    Number((walnutWithStain.totalPrice - walnutNoStain.totalPrice).toFixed(2)),
    DEFAULT_LASER_PRICING.stainPricePerItem
  );

  // Validation: Stain Only succeeds without a vector file upload when BYO description + stain swatch exist
  const validStainOnly = validateLaserOrderInput({
    projectTitle: 'Pine Keepsake Box',
    fileName: '',
    material: undefined,
    bringOwnItem: true,
    bringOwnIsWood: true,
    byoItemDescription: 'Pre-built pine box 20x12cm',
    mode: 'Stain Only',
    widthCm: 20,
    heightCm: 12,
    quantity: 1,
    customerName: 'Sam',
    customerEmail: 'sam@example.com',
    stainSelected: true,
    stainOption: goldenOak,
  });
  assert.equal(validStainOnly.valid, true);

  // Validation: Stain Only requires a stain swatch and item description
  const missingStainSwatch = validateLaserOrderInput({
    projectTitle: 'Pine Keepsake Box',
    fileName: '',
    material: undefined,
    bringOwnItem: true,
    bringOwnIsWood: true,
    byoItemDescription: '',
    mode: 'Stain Only',
    widthCm: 20,
    heightCm: 12,
    quantity: 1,
    customerName: 'Sam',
    customerEmail: 'sam@example.com',
    stainSelected: true,
    stainOption: undefined,
  });
  assert.equal(missingStainSwatch.valid, false);
  assert.ok(missingStainSwatch.errors.material);
  assert.ok(missingStainSwatch.errors.stain);

  // Validation: Rejects stain on non-wood studio sheet
  const nonWoodStain = validateLaserOrderInput({
    projectTitle: 'Slate Coaster',
    fileName: 'coaster.svg',
    material: slate,
    mode: 'Engrave Only',
    widthCm: 10,
    heightCm: 10,
    quantity: 1,
    customerName: 'Sam',
    customerEmail: 'sam@example.com',
    stainSelected: true,
    stainOption: goldenOak,
  });
  assert.equal(nonWoodStain.valid, false);
  assert.ok(nonWoodStain.errors.stain);
});

test('authorized studio accounts list includes all configured studio emails', () => {
  const expected = [
    'theprinterlazersboys40@gmail.com',
    'jayshawncof@sics.org',
    'swalsh@sics.org',
    'oscardil@sics.org',
    'camrich@sics.org',
  ];
  for (const email of expected) {
    assert.ok(ADMIN_EMAILS.includes(email), `Missing studio admin email: ${email}`);
  }
});

test('xTool S1 categories include Diode + 2W IR types, smart capability defaults, and all 5 wood stain categories', () => {
  assert.equal(LASER_CATEGORIES.length, 21);
  for (const expectedCat of [
    'MDF',
    'Softwood',
    'Bamboo',
    'Opaque Plastics',
    'Silicone & Rubber',
    'Coated Metal',
    'Stainless Steel',
    'Brass & Copper',
    'Bare Aluminum',
    'Ceramic',
    'Coated Glass',
    'Faux Leather',
    'Fabric & Felt',
    'Cork',
    'Paper & Cardstock',
  ]) {
    assert.ok(LASER_CATEGORIES.includes(expectedCat as (typeof LASER_CATEGORIES)[number]), `Missing ${expectedCat}`);
  }

  // All 5 wood categories qualify for wood staining
  for (const woodCat of STAIN_ELIGIBLE_WOOD_CATEGORIES) {
    const sampleWood = {
      ...DEFAULT_LASER_MATERIALS[0],
      id: `test-${woodCat}`,
      name: `Test ${woodCat}`,
      category: woodCat,
    };
    assert.equal(isLaserMaterialStainEligible(sampleWood, false, false, 'Engrave + Cut'), true);
  }

  // Non-wood xTool S1 categories (e.g. Stainless Steel, Ceramic, Cork) are not stain-eligible
  const stainless = {
    ...DEFAULT_LASER_MATERIALS[0],
    id: 'test-ss',
    name: 'Stainless Steel Tumbler',
    category: 'Stainless Steel' as const,
  };
  assert.equal(isLaserMaterialStainEligible(stainless, false, false, 'Engrave Only'), false);

  // Smart Cut/Engrave defaults
  assert.deepEqual(getDefaultLaserCategoryCapabilities('Stainless Steel'), {
    supportsCut: false,
    supportsEngrave: true,
  });
  assert.deepEqual(getDefaultLaserCategoryCapabilities('Coated Glass'), {
    supportsCut: false,
    supportsEngrave: true,
  });
  assert.deepEqual(getDefaultLaserCategoryCapabilities('MDF'), {
    supportsCut: true,
    supportsEngrave: true,
  });
  assert.deepEqual(getDefaultLaserCategoryCapabilities('Faux Leather'), {
    supportsCut: true,
    supportsEngrave: true,
  });
});

test('buildOrdersCsv formats orders, escapes quotes/commas, and blocks CSV formula injection', () => {
  const csv = buildOrdersCsv([
    {
      id: 'ord-csv-1',
      orderCode: 'LB-LZ-2042',
      ownerId: 'uid-1',
      serviceType: 'laser',
      status: 'Ready to be Picked Up',
      customerName: 'Alex, Jr.',
      customerEmail: 'alex@example.com',
      projectTitle: '=SUM(A1:A2) "Walnut" Sign',
      materialId: 'laser-walnut',
      materialLabel: 'Walnut Hardwood (3.2 mm)',
      laserMode: 'Engrave + Cut',
      stainId: 'stain-golden-oak',
      stainLabel: 'Golden Oak (Light)',
      quantity: 2,
      rushOrder: true,
      paymentMethod: 'Cash App',
      specsSummary: '20 x 10 cm · Stain: Golden Oak',
      notes: 'Line 1\nLine 2',
      unitPrice: 14.5,
      totalPrice: 29,
      fileName: 'sign.svg',
      createdAt: '2026-12-17T10:00:00Z',
      updatedAt: '2026-12-17T10:05:00Z',
    },
  ]);

  const lines = csv.split('\r\n');
  assert.ok(lines[0].startsWith('Order Code,Created At,Updated At,Status,Service,'));
  assert.ok(csv.includes('LB-LZ-2042'));
  assert.ok(csv.includes('"Alex, Jr."'));
  // Formula-injection leading '=' neutralized with apostrophe and quotes doubled
  assert.ok(csv.includes('"\'=SUM(A1:A2) ""Walnut"" Sign"'));
  assert.ok(csv.includes('Golden Oak (Light)'));
  assert.ok(csv.includes('"Line 1\nLine 2"'));
  assert.ok(csv.includes('14.50,29.00'));
});

test('2-order combined limit across 3D Print & Laser caps customers while exempting admins', () => {
  assert.equal(MAX_ACTIVE_ORDERS_PER_USER, 2);

  const makeOrder = (
    id: string,
    ownerId: string,
    serviceType: '3d-print' | 'laser',
    status: 'Not Viewed' | 'Printing' | 'Ready to be Picked Up' | 'Picked Up' | 'Cancelled'
  ) => ({
    id,
    orderCode: serviceType === 'laser' ? 'LB-LZ-2001' : 'LB-3D-1001',
    ownerId,
    serviceType,
    status,
    customerName: 'Sam',
    customerEmail: 'sam@sics.org',
    projectTitle: 'Test Job',
    materialId: 'm1',
    materialLabel: 'PLA Basic',
    quantity: 1,
    rushOrder: false,
    paymentMethod: 'Cash' as const,
    specsSummary: '100g · 2h',
    unitPrice: 12,
    totalPrice: 12,
    createdAt: '2026-12-17T00:00:00Z',
    updatedAt: '2026-12-17T00:00:00Z',
  });

  // 0 active (only Picked Up & Cancelled) -> allowed
  const terminalOnly = [
    makeOrder('o1', 'u1', '3d-print', 'Picked Up'),
    makeOrder('o2', 'u1', 'laser', 'Cancelled'),
  ];
  assert.equal(getActiveUserOrders(terminalOnly, 'u1').length, 0);
  assert.equal(canUserCreateRegularOrder(terminalOnly, 'u1', false), true);

  // 1 active 3D print -> still allowed
  const oneActive = [...terminalOnly, makeOrder('o3', 'u1', '3d-print', 'Not Viewed')];
  assert.equal(getActiveUserOrders(oneActive, 'u1').length, 1);
  assert.equal(canUserCreateRegularOrder(oneActive, 'u1', false), true);

  // 1 active 3D print + 1 active Laser = 2 combined -> blocked for customers, allowed for admins
  const twoCombined = [...oneActive, makeOrder('o4', 'u1', 'laser', 'Ready to be Picked Up')];
  assert.equal(getActiveUserOrders(twoCombined, 'u1').length, 2);
  assert.equal(canUserCreateRegularOrder(twoCombined, 'u1', false), false);
  assert.equal(canUserCreateRegularOrder(twoCombined, 'u1', true), true);

  // Another user is unaffected
  assert.equal(canUserCreateRegularOrder(twoCombined, 'u2', false), true);
  // Signed-out user cannot create regular orders
  assert.equal(canUserCreateRegularOrder(twoCombined, null, false), false);
});

test('full Bambu Lab filament lineup (43 types) has guides, nozzle temps, rates, and Beginner FAQ items', () => {
  assert.equal(PLA_TYPES.length, 43);
  for (const filament of PLA_TYPES) {
    const rateKey = FILAMENT_RATE_KEY_BY_TYPE[filament];
    assert.ok(rateKey, `Missing rate key for ${filament}`);
    assert.ok(getPlaGramRate(filament, DEFAULT_PRINT_PRICING) > 0, `Missing default rate for ${filament}`);
    assert.ok(getRecommendedNozzleTemp(filament) >= 200, `Missing nozzle temp for ${filament}`);
  }

  // Spot-check new Bambu Lab filaments in quotes
  const tpuQuote = calculatePrintQuote(
    { plaType: 'TPU 95A HF', weightGrams: 100, printHours: 2, quantity: 1, rushOrder: false },
    DEFAULT_PRINT_PRICING
  );
  // 100 * 0.12 = 12.00 + (2 * 3.25 = 6.50) + 4.50 = 23.00
  assert.equal(tpuQuote.materialCostPerUnit, 12);
  assert.equal(tpuQuote.totalPrice, 23);

  const pahtQuote = calculatePrintQuote(
    { plaType: 'PAHT-CF', weightGrams: 100, printHours: 2, quantity: 1, rushOrder: false },
    DEFAULT_PRINT_PRICING
  );
  // 100 * 0.24 = 24.00 + 6.50 + 4.50 = 35.00
  assert.equal(pahtQuote.materialCostPerUnit, 24);
  assert.equal(pahtQuote.totalPrice, 35);

  const pvaQuote = calculatePrintQuote(
    { plaType: 'PVA', weightGrams: 50, printHours: 1, quantity: 1, rushOrder: false },
    DEFAULT_PRINT_PRICING
  );
  // 50 * 0.18 = 9.00 + 3.25 + 4.50 = 16.75
  assert.equal(pvaQuote.materialCostPerUnit, 9);
  assert.equal(pvaQuote.totalPrice, 16.75);

  // Beginner FAQ covers all 4 beginner categories
  assert.ok(BEGINNER_FAQ_ITEMS.length >= 8);
  const categories = new Set(BEGINNER_FAQ_ITEMS.map((item) => item.category));
  assert.deepEqual(
    ['basics', 'makerworld', 'materials', 'orders'].every((c) =>
      categories.has(c as (typeof BEGINNER_FAQ_ITEMS)[number]['category'])
    ),
    true
  );
});

test('studio blanks (leather, metal, wood keychains) use flat per-item pricing and custom color resolution', () => {
  assert.equal(STARTER_LASER_BLANK_ITEMS.length, 3);
  assert.equal(LASER_BLANK_PRESETS.length, 3);

  const leatherKeychain = DEFAULT_LASER_MATERIALS.find(
    (m) => m.id === 'laser-blank-leather-keychain'
  )!;
  const metalKeychain = DEFAULT_LASER_MATERIALS.find(
    (m) => m.id === 'laser-blank-metal-keychain'
  )!;
  const woodKeychain = DEFAULT_LASER_MATERIALS.find(
    (m) => m.id === 'laser-blank-wood-keychain'
  )!;
  const walnutSheet = DEFAULT_LASER_MATERIALS[0];

  assert.equal(isLaserBlankItem(leatherKeychain), true);
  assert.equal(isLaserBlankItem(metalKeychain), true);
  assert.equal(isLaserBlankItem(woodKeychain), true);
  assert.equal(isLaserBlankItem(walnutSheet), false);

  // Wood Keychain Blank (Hardwood) is stain-eligible; Leather & Anodized Metal are not
  assert.equal(isLaserMaterialStainEligible(woodKeychain, false), true);
  assert.equal(isLaserMaterialStainEligible(leatherKeychain, false), false);
  assert.equal(isLaserMaterialStainEligible(metalKeychain, false), false);

  // Flat per-item blank pricing regardless of design footprint on the blank
  const smallDesignQuote = calculateLaserQuote(
    {
      mode: 'Engrave Only',
      widthCm: 2,
      heightCm: 2,
      engraveCoveragePct: 35,
      cutPerimeterCm: 0,
      passes: 1,
      dpi: '300 DPI Standard',
      quantity: 12,
      rushOrder: false,
      stainSelected: false,
    },
    DEFAULT_LASER_PRICING,
    metalKeychain
  );
  assert.equal(smallDesignQuote.isBlankItem, true);
  assert.equal(smallDesignQuote.materialCostPerUnit, metalKeychain.pricePerSheet);
  assert.equal(smallDesignQuote.sheetSharePct, 100);
  assert.equal(smallDesignQuote.discountPct, DEFAULT_LASER_PRICING.bulkDiscountTenPct);

  // Wood keychain blank with stain applies stainCostPerUnit
  const woodWithStain = calculateLaserQuote(
    {
      mode: 'Engrave Only',
      widthCm: 4,
      heightCm: 2.5,
      engraveCoveragePct: 40,
      cutPerimeterCm: 0,
      passes: 1,
      dpi: '300 DPI Standard',
      quantity: 2,
      rushOrder: false,
      stainSelected: true,
    },
    DEFAULT_LASER_PRICING,
    woodKeychain
  );
  assert.equal(woodWithStain.isBlankItem, true);
  assert.equal(woodWithStain.materialCostPerUnit, woodKeychain.pricePerSheet);
  assert.equal(woodWithStain.stainCostPerUnit, DEFAULT_LASER_PRICING.stainPricePerItem);

  // New blank color tones resolve automatically
  assert.equal(resolveColorHex('saddle brown'), '#8B4513');
  assert.equal(resolveColorHex('matte black'), '#18181B');
  assert.equal(resolveColorHex('walnut'), '#5C4033');
  assert.equal(resolveColorHex('rose gold'), '#E0A99B');
});
