import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_LASER_MATERIALS,
  DEFAULT_LASER_PRICING,
  DEFAULT_PRINT_MATERIALS,
  DEFAULT_PRINT_PRICING,
  FILAMENT_TYPE_GUIDES,
} from '../data/defaults';
import { PLA_TYPES } from '../types/fabrication';
import {
  calculateLaserQuote,
  calculatePrintQuote,
  findActiveUserOrder,
  generateOrderCode,
  generateSpecialRequestCode,
  getNextOrderStatus,
  getPlaGramRate,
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

  const code = generateOrderCode(['LB-1042']);
  assert.match(code, /^LB-[0-9]{4,8}$/);
  assert.notEqual(code, 'LB-1042');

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
