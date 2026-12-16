import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { ADMIN_EMAIL, DEFAULT_PRINT_PRICING } from '../data/defaults';
import {
  BLUEPRINT_LIMITS,
  type FabricationOrder,
  type LaserMaterialItem,
  type LaserPricingConfig,
  type MessageSenderRole,
  type OrderStatus,
  type PrintMaterialItem,
  type PrintPricingConfig,
  type SpecialRequest,
  type SpecialRequestStatus,
  type ThreadMessage,
} from '../types/fabrication';
import {
  normalizeOrderStatus,
  normalizePaymentMethod,
  normalizeSpecialRequestStatus,
  sanitizeString,
} from '../utils/fabricationLogic';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();

export function isUserAdmin(user: User | null): boolean {
  if (!user || !user.emailVerified) return false;
  return user.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase();
}

export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutAccount(): Promise<void> {
  await signOut(auth);
}

function timestampToIso(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

export async function fetchPublicCatalog(): Promise<{
  printPricing: PrintPricingConfig | null;
  laserPricing: LaserPricingConfig | null;
  printMaterials: PrintMaterialItem[];
  laserMaterials: LaserMaterialItem[];
}> {
  let printPricing: PrintPricingConfig | null = null;
  let laserPricing: LaserPricingConfig | null = null;
  const printMaterials: PrintMaterialItem[] = [];
  const laserMaterials: LaserMaterialItem[] = [];

  try {
    const ppSnap = await getDoc(doc(db, 'settings', 'printPricing'));
    if (ppSnap.exists()) {
      const data = ppSnap.data();
      printPricing = {
        setupFee: Number(data.setupFee ?? DEFAULT_PRINT_PRICING.setupFee),
        hourlyRate: Number(data.hourlyRate ?? DEFAULT_PRINT_PRICING.hourlyRate),
        plaBasicPerGram: Number(
          data.plaBasicPerGram ?? data.standardPlaPerGram ?? DEFAULT_PRINT_PRICING.plaBasicPerGram
        ),
        petgBasicPerGram: Number(data.petgBasicPerGram ?? DEFAULT_PRINT_PRICING.petgBasicPerGram),
        absPerGram: Number(data.absPerGram ?? DEFAULT_PRINT_PRICING.absPerGram),
        plaCfPerGram: Number(
          data.plaCfPerGram ?? data.carbonPlaPerGram ?? DEFAULT_PRINT_PRICING.plaCfPerGram
        ),
        plaSupportPerGram: Number(data.plaSupportPerGram ?? DEFAULT_PRINT_PRICING.plaSupportPerGram),
        plaFilamentPerGram: Number(
          data.plaFilamentPerGram ?? DEFAULT_PRINT_PRICING.plaFilamentPerGram
        ),
        mattePlaPerGram: Number(data.mattePlaPerGram ?? DEFAULT_PRINT_PRICING.mattePlaPerGram),
        silkPlaPerGram: Number(data.silkPlaPerGram ?? DEFAULT_PRINT_PRICING.silkPlaPerGram),
        plaPlusPerGram: Number(data.plaPlusPerGram ?? DEFAULT_PRINT_PRICING.plaPlusPerGram),
        marblePlaPerGram: Number(data.marblePlaPerGram ?? DEFAULT_PRINT_PRICING.marblePlaPerGram),
        fineLayerMultiplier: Number(
          data.fineLayerMultiplier ?? DEFAULT_PRINT_PRICING.fineLayerMultiplier
        ),
        rushMultiplier: Number(data.rushMultiplier ?? DEFAULT_PRINT_PRICING.rushMultiplier),
        bulkDiscountFivePct: Number(
          data.bulkDiscountFivePct ?? DEFAULT_PRINT_PRICING.bulkDiscountFivePct
        ),
        bulkDiscountTenPct: Number(
          data.bulkDiscountTenPct ?? DEFAULT_PRINT_PRICING.bulkDiscountTenPct
        ),
        minimumOrderTotal: Number(
          data.minimumOrderTotal ?? DEFAULT_PRINT_PRICING.minimumOrderTotal
        ),
        updatedBy: String(data.updatedBy || ''),
        updatedAt: timestampToIso(data.updatedAt),
      };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, 'settings/printPricing');
  }

  try {
    const lpSnap = await getDoc(doc(db, 'settings', 'laserPricing'));
    if (lpSnap.exists()) {
      const data = lpSnap.data();
      laserPricing = {
        setupFee: Number(data.setupFee),
        engraveRatePerSqCm: Number(data.engraveRatePerSqCm),
        cutRatePerLinearCm: Number(data.cutRatePerLinearCm),
        passMultiplier: Number(data.passMultiplier),
        highDetailDpiMultiplier: Number(data.highDetailDpiMultiplier),
        materialMarkupPct: Number(data.materialMarkupPct),
        rushMultiplier: Number(data.rushMultiplier),
        bulkDiscountTenPct: Number(data.bulkDiscountTenPct),
        minimumOrderTotal: Number(data.minimumOrderTotal),
        updatedBy: String(data.updatedBy || ''),
        updatedAt: timestampToIso(data.updatedAt),
      };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, 'settings/laserPricing');
  }

  try {
    const pmSnap = await getDocs(query(collection(db, 'printMaterials'), limit(100)));
    pmSnap.forEach((docSnap) => {
      const d = docSnap.data();
      printMaterials.push({
        id: docSnap.id,
        name: String(d.name),
        plaType: d.plaType,
        colorName: String(d.colorName),
        colorHex: String(d.colorHex),
        brand: String(d.brand),
        nozzleTempC: Number(d.nozzleTempC),
        stockGrams: Number(d.stockGrams),
        spoolCount: Number(d.spoolCount),
        reorderThresholdGrams: Number(d.reorderThresholdGrams),
        inStock: Boolean(d.inStock),
        updatedAt: timestampToIso(d.updatedAt),
      });
    });
    printMaterials.sort((a, b) => a.id.localeCompare(b.id));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'printMaterials');
  }

  try {
    const lmSnap = await getDocs(query(collection(db, 'laserMaterials'), limit(100)));
    lmSnap.forEach((docSnap) => {
      const d = docSnap.data();
      laserMaterials.push({
        id: docSnap.id,
        name: String(d.name),
        category: d.category,
        thicknessMm: Number(d.thicknessMm),
        sheetWidthCm: Number(d.sheetWidthCm),
        sheetHeightCm: Number(d.sheetHeightCm),
        pricePerSheet: Number(d.pricePerSheet),
        supportsCut: Boolean(d.supportsCut),
        supportsEngrave: Boolean(d.supportsEngrave),
        stockSheets: Number(d.stockSheets),
        reorderThresholdSheets: Number(d.reorderThresholdSheets),
        swatchHex: String(d.swatchHex),
        inStock: Boolean(d.inStock),
        updatedAt: timestampToIso(d.updatedAt),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'laserMaterials');
  }

  return { printPricing, laserPricing, printMaterials, laserMaterials };
}

export async function savePrintPricingToFirestore(
  pricing: PrintPricingConfig,
  uid: string
): Promise<void> {
  const path = 'settings/printPricing';
  try {
    await setDoc(doc(db, 'settings', 'printPricing'), {
      setupFee: Number(pricing.setupFee),
      hourlyRate: Number(pricing.hourlyRate),
      plaBasicPerGram: Number(pricing.plaBasicPerGram),
      petgBasicPerGram: Number(pricing.petgBasicPerGram),
      absPerGram: Number(pricing.absPerGram),
      plaCfPerGram: Number(pricing.plaCfPerGram),
      plaSupportPerGram: Number(pricing.plaSupportPerGram),
      plaFilamentPerGram: Number(pricing.plaFilamentPerGram),
      mattePlaPerGram: Number(pricing.mattePlaPerGram),
      silkPlaPerGram: Number(pricing.silkPlaPerGram),
      plaPlusPerGram: Number(pricing.plaPlusPerGram),
      marblePlaPerGram: Number(pricing.marblePlaPerGram),
      fineLayerMultiplier: Number(pricing.fineLayerMultiplier),
      rushMultiplier: Number(pricing.rushMultiplier),
      bulkDiscountFivePct: Number(pricing.bulkDiscountFivePct),
      bulkDiscountTenPct: Number(pricing.bulkDiscountTenPct),
      minimumOrderTotal: Number(pricing.minimumOrderTotal),
      updatedBy: sanitizeString(uid, BLUEPRINT_LIMITS.maxIdLength),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveLaserPricingToFirestore(
  pricing: LaserPricingConfig,
  uid: string
): Promise<void> {
  const path = 'settings/laserPricing';
  try {
    await setDoc(doc(db, 'settings', 'laserPricing'), {
      setupFee: Number(pricing.setupFee),
      engraveRatePerSqCm: Number(pricing.engraveRatePerSqCm),
      cutRatePerLinearCm: Number(pricing.cutRatePerLinearCm),
      passMultiplier: Number(pricing.passMultiplier),
      highDetailDpiMultiplier: Number(pricing.highDetailDpiMultiplier),
      materialMarkupPct: Number(pricing.materialMarkupPct),
      rushMultiplier: Number(pricing.rushMultiplier),
      bulkDiscountTenPct: Number(pricing.bulkDiscountTenPct),
      minimumOrderTotal: Number(pricing.minimumOrderTotal),
      updatedBy: sanitizeString(uid, BLUEPRINT_LIMITS.maxIdLength),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function upsertPrintMaterialInFirestore(item: PrintMaterialItem): Promise<void> {
  const path = `printMaterials/${item.id}`;
  try {
    await setDoc(doc(db, 'printMaterials', item.id), {
      name: sanitizeString(item.name, BLUEPRINT_LIMITS.maxMaterialName),
      plaType: item.plaType,
      colorName: sanitizeString(item.colorName, BLUEPRINT_LIMITS.maxColorName),
      colorHex: BLUEPRINT_LIMITS.hexPattern.test(item.colorHex) ? item.colorHex : '#71717A',
      brand: sanitizeString(item.brand || 'Studio Stock', BLUEPRINT_LIMITS.maxBrand),
      nozzleTempC: Number(item.nozzleTempC || 215),
      stockGrams: Math.max(0, Number(item.stockGrams)),
      spoolCount: Math.max(0, Number(item.spoolCount)),
      reorderThresholdGrams: Math.max(0, Number(item.reorderThresholdGrams)),
      inStock: Boolean(item.inStock),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deletePrintMaterialInFirestore(id: string): Promise<void> {
  const path = `printMaterials/${id}`;
  try {
    await deleteDoc(doc(db, 'printMaterials', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function upsertLaserMaterialInFirestore(item: LaserMaterialItem): Promise<void> {
  const path = `laserMaterials/${item.id}`;
  try {
    await setDoc(doc(db, 'laserMaterials', item.id), {
      name: sanitizeString(item.name, BLUEPRINT_LIMITS.maxMaterialName),
      category: item.category,
      thicknessMm: Math.max(0.1, Number(item.thicknessMm)),
      sheetWidthCm: Math.max(1, Number(item.sheetWidthCm)),
      sheetHeightCm: Math.max(1, Number(item.sheetHeightCm)),
      pricePerSheet: Math.max(0, Number(item.pricePerSheet)),
      supportsCut: Boolean(item.supportsCut),
      supportsEngrave: Boolean(item.supportsEngrave),
      stockSheets: Math.max(0, Number(item.stockSheets)),
      reorderThresholdSheets: Math.max(0, Number(item.reorderThresholdSheets)),
      swatchHex: BLUEPRINT_LIMITS.hexPattern.test(item.swatchHex) ? item.swatchHex : '#5C4033',
      inStock: Boolean(item.inStock),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteLaserMaterialInFirestore(id: string): Promise<void> {
  const path = `laserMaterials/${id}`;
  try {
    await deleteDoc(doc(db, 'laserMaterials', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function seedCatalogToFirestore(params: {
  uid: string;
  printPricing: PrintPricingConfig;
  laserPricing: LaserPricingConfig;
  printMaterials: PrintMaterialItem[];
  laserMaterials: LaserMaterialItem[];
}): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'settings', 'printPricing'), {
      setupFee: Number(params.printPricing.setupFee),
      hourlyRate: Number(params.printPricing.hourlyRate),
      plaBasicPerGram: Number(params.printPricing.plaBasicPerGram),
      petgBasicPerGram: Number(params.printPricing.petgBasicPerGram),
      absPerGram: Number(params.printPricing.absPerGram),
      plaCfPerGram: Number(params.printPricing.plaCfPerGram),
      plaSupportPerGram: Number(params.printPricing.plaSupportPerGram),
      plaFilamentPerGram: Number(params.printPricing.plaFilamentPerGram),
      mattePlaPerGram: Number(params.printPricing.mattePlaPerGram),
      silkPlaPerGram: Number(params.printPricing.silkPlaPerGram),
      plaPlusPerGram: Number(params.printPricing.plaPlusPerGram),
      marblePlaPerGram: Number(params.printPricing.marblePlaPerGram),
      fineLayerMultiplier: Number(params.printPricing.fineLayerMultiplier),
      rushMultiplier: Number(params.printPricing.rushMultiplier),
      bulkDiscountFivePct: Number(params.printPricing.bulkDiscountFivePct),
      bulkDiscountTenPct: Number(params.printPricing.bulkDiscountTenPct),
      minimumOrderTotal: Number(params.printPricing.minimumOrderTotal),
      updatedBy: sanitizeString(params.uid, BLUEPRINT_LIMITS.maxIdLength),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'settings', 'laserPricing'), {
      setupFee: Number(params.laserPricing.setupFee),
      engraveRatePerSqCm: Number(params.laserPricing.engraveRatePerSqCm),
      cutRatePerLinearCm: Number(params.laserPricing.cutRatePerLinearCm),
      passMultiplier: Number(params.laserPricing.passMultiplier),
      highDetailDpiMultiplier: Number(params.laserPricing.highDetailDpiMultiplier),
      materialMarkupPct: Number(params.laserPricing.materialMarkupPct),
      rushMultiplier: Number(params.laserPricing.rushMultiplier),
      bulkDiscountTenPct: Number(params.laserPricing.bulkDiscountTenPct),
      minimumOrderTotal: Number(params.laserPricing.minimumOrderTotal),
      updatedBy: sanitizeString(params.uid, BLUEPRINT_LIMITS.maxIdLength),
      updatedAt: serverTimestamp(),
    });
    for (const item of params.printMaterials.slice(0, 20)) {
      batch.set(doc(db, 'printMaterials', item.id), {
        name: sanitizeString(item.name, BLUEPRINT_LIMITS.maxMaterialName),
        plaType: item.plaType,
        colorName: sanitizeString(item.colorName, BLUEPRINT_LIMITS.maxColorName),
        colorHex: item.colorHex,
        brand: sanitizeString(item.brand, BLUEPRINT_LIMITS.maxBrand),
        nozzleTempC: item.nozzleTempC,
        stockGrams: item.stockGrams,
        spoolCount: item.spoolCount,
        reorderThresholdGrams: item.reorderThresholdGrams,
        inStock: item.inStock,
        updatedAt: serverTimestamp(),
      });
    }
    for (const item of params.laserMaterials.slice(0, 20)) {
      batch.set(doc(db, 'laserMaterials', item.id), {
        name: sanitizeString(item.name, BLUEPRINT_LIMITS.maxMaterialName),
        category: item.category,
        thicknessMm: item.thicknessMm,
        sheetWidthCm: item.sheetWidthCm,
        sheetHeightCm: item.sheetHeightCm,
        pricePerSheet: item.pricePerSheet,
        supportsCut: item.supportsCut,
        supportsEngrave: item.supportsEngrave,
        stockSheets: item.stockSheets,
        reorderThresholdSheets: item.reorderThresholdSheets,
        swatchHex: item.swatchHex,
        inStock: item.inStock,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'settings/catalog-seed');
  }
}

function mapDocToFabricationOrder(id: string, d: Record<string, unknown>): FabricationOrder {
  return {
    id,
    orderCode: String(d.orderCode),
    ownerId: String(d.ownerId),
    serviceType: d.serviceType === 'laser' ? 'laser' : '3d-print',
    status: normalizeOrderStatus(d.status),
    customerName: String(d.customerName),
    customerEmail: String(d.customerEmail),
    projectTitle: String(d.projectTitle),
    makerWorldUrl: d.makerWorldUrl ? String(d.makerWorldUrl) : undefined,
    makerWorldModelId: d.makerWorldModelId ? String(d.makerWorldModelId) : undefined,
    fileName: d.fileName ? String(d.fileName) : undefined,
    fileSizeKb: typeof d.fileSizeKb === 'number' ? d.fileSizeKb : undefined,
    materialId: String(d.materialId),
    materialLabel: String(d.materialLabel),
    plaType: d.plaType ? String(d.plaType) : undefined,
    laserMode: d.laserMode ? String(d.laserMode) : undefined,
    quantity: Number(d.quantity),
    rushOrder: Boolean(d.rushOrder),
    paymentMethod: normalizePaymentMethod(d.paymentMethod),
    specsSummary: String(d.specsSummary),
    notes: d.notes ? String(d.notes) : undefined,
    unitPrice: Number(d.unitPrice),
    totalPrice: Number(d.totalPrice),
    createdAt: timestampToIso(d.createdAt),
    updatedAt: timestampToIso(d.updatedAt),
  };
}

export async function fetchOrdersForUser(
  user: User,
  admin: boolean
): Promise<FabricationOrder[]> {
  const path = 'orders';
  try {
    const q = admin
      ? query(collection(db, path), orderBy('createdAt', 'desc'), limit(100))
      : query(collection(db, path), where('ownerId', '==', user.uid), limit(50));
    const snap = await getDocs(q);
    const list: FabricationOrder[] = [];
    snap.forEach((docSnap) => {
      list.push(mapDocToFabricationOrder(docSnap.id, docSnap.data() as Record<string, unknown>));
    });
    list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return list;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function subscribeToOrders(
  user: User,
  admin: boolean,
  onOrders: (orders: FabricationOrder[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = 'orders';
  const q = admin
    ? query(collection(db, path), orderBy('createdAt', 'desc'), limit(100))
    : query(collection(db, path), where('ownerId', '==', user.uid), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const list: FabricationOrder[] = [];
      snap.forEach((docSnap) => {
        list.push(mapDocToFabricationOrder(docSnap.id, docSnap.data() as Record<string, unknown>));
      });
      list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      onOrders(list);
    },
    (error) => {
      console.error(`Firestore listener error on ${path}:`, error);
      onError?.(error);
    }
  );
}

export async function createOrderInFirestore(
  order: FabricationOrder,
  uid: string
): Promise<void> {
  const path = `orders/${order.id}`;
  try {
    const payload: Record<string, unknown> = {
      orderCode: order.orderCode,
      ownerId: sanitizeString(uid, BLUEPRINT_LIMITS.maxIdLength),
      serviceType: order.serviceType,
      status: 'Not Viewed',
      customerName: sanitizeString(order.customerName, BLUEPRINT_LIMITS.maxCustomerName),
      customerEmail: sanitizeString(order.customerEmail, BLUEPRINT_LIMITS.maxCustomerEmail),
      projectTitle: sanitizeString(order.projectTitle, BLUEPRINT_LIMITS.maxProjectTitle),
      materialId: sanitizeString(order.materialId, BLUEPRINT_LIMITS.maxMaterialId),
      materialLabel: sanitizeString(order.materialLabel, BLUEPRINT_LIMITS.maxMaterialLabel),
      quantity: Math.max(1, Math.min(1000, Math.round(order.quantity))),
      rushOrder: Boolean(order.rushOrder),
      paymentMethod: normalizePaymentMethod(order.paymentMethod),
      specsSummary: sanitizeString(order.specsSummary, BLUEPRINT_LIMITS.maxSpecsSummary),
      unitPrice: Number(order.unitPrice),
      totalPrice: Number(order.totalPrice),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    if (order.makerWorldUrl) {
      payload.makerWorldUrl = sanitizeString(order.makerWorldUrl, BLUEPRINT_LIMITS.maxMakerWorldUrl);
    }
    if (order.makerWorldModelId) {
      payload.makerWorldModelId = sanitizeString(
        order.makerWorldModelId,
        BLUEPRINT_LIMITS.maxMakerWorldModelId
      );
    }
    if (order.fileName) {
      payload.fileName = sanitizeString(order.fileName, BLUEPRINT_LIMITS.maxFileName);
    }
    if (typeof order.fileSizeKb === 'number') {
      payload.fileSizeKb = Math.max(0, Math.round(order.fileSizeKb));
    }
    if (order.plaType) {
      payload.plaType = sanitizeString(order.plaType, 40);
    }
    if (order.laserMode) {
      payload.laserMode = sanitizeString(order.laserMode, 40);
    }
    if (order.notes) {
      payload.notes = sanitizeString(order.notes, BLUEPRINT_LIMITS.maxNotes);
    }

    await setDoc(doc(db, 'orders', order.id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateOrderStatusInFirestore(
  orderId: string,
  status: OrderStatus
): Promise<void> {
  const path = `orders/${orderId}`;
  try {
    await updateDoc(doc(db, 'orders', orderId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

function mapDocToThreadMessage(id: string, d: Record<string, unknown>): ThreadMessage {
  return {
    id,
    senderId: String(d.senderId || ''),
    senderName: String(d.senderName || 'User'),
    senderRole: d.senderRole === 'studio' ? 'studio' : 'client',
    body: String(d.body || ''),
    createdAt: timestampToIso(d.createdAt),
  };
}

export function subscribeToOrderMessages(
  orderId: string,
  onMessages: (messages: ThreadMessage[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = `orders/${orderId}/messages`;
  const q = query(collection(db, 'orders', orderId, 'messages'), orderBy('createdAt', 'asc'), limit(200));
  return onSnapshot(
    q,
    (snap) => {
      const msgs: ThreadMessage[] = [];
      snap.forEach((docSnap) => {
        msgs.push(mapDocToThreadMessage(docSnap.id, docSnap.data() as Record<string, unknown>));
      });
      onMessages(msgs);
    },
    (error) => {
      console.error(`Firestore listener error on ${path}:`, error);
      onError?.(error);
    }
  );
}

export async function sendOrderMessageInFirestore(params: {
  orderId: string;
  senderId: string;
  senderName: string;
  senderRole: MessageSenderRole;
  body: string;
}): Promise<ThreadMessage> {
  const msgId = `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const path = `orders/${params.orderId}/messages/${msgId}`;
  const cleanName = sanitizeString(params.senderName || 'Client', BLUEPRINT_LIMITS.maxCustomerName);
  const cleanBody = sanitizeString(params.body, BLUEPRINT_LIMITS.maxMessageBody);
  try {
    await setDoc(doc(db, 'orders', params.orderId, 'messages', msgId), {
      senderId: sanitizeString(params.senderId, BLUEPRINT_LIMITS.maxIdLength),
      senderName: cleanName,
      senderRole: params.senderRole,
      body: cleanBody,
      createdAt: serverTimestamp(),
    });
    return {
      id: msgId,
      senderId: params.senderId,
      senderName: cleanName,
      senderRole: params.senderRole,
      body: cleanBody,
      createdAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribeToSpecialRequests(
  user: User,
  admin: boolean,
  onRequests: (requests: SpecialRequest[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = 'specialRequests';
  const q = admin
    ? query(collection(db, path), orderBy('updatedAt', 'desc'), limit(100))
    : query(collection(db, path), where('ownerId', '==', user.uid), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const list: SpecialRequest[] = [];
      snap.forEach((docSnap) => {
        const d = docSnap.data();
        list.push({
          id: docSnap.id,
          requestCode: String(d.requestCode),
          ownerId: String(d.ownerId),
          requestType:
            d.requestType === 'club-event' || d.requestType === 'custom'
              ? d.requestType
              : 'self-print',
          status: normalizeSpecialRequestStatus(d.status),
          customerName: String(d.customerName),
          customerEmail: String(d.customerEmail),
          clubName: d.clubName ? String(d.clubName) : undefined,
          title: String(d.title),
          paymentMethod: normalizePaymentMethod(d.paymentMethod),
          quotedPrice: typeof d.quotedPrice === 'number' ? d.quotedPrice : undefined,
          createdAt: timestampToIso(d.createdAt),
          updatedAt: timestampToIso(d.updatedAt),
        });
      });
      list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      onRequests(list);
    },
    (error) => {
      console.error(`Firestore listener error on ${path}:`, error);
      onError?.(error);
    }
  );
}

export async function createSpecialRequestInFirestore(
  req: SpecialRequest,
  initialMessage: string,
  uid: string
): Promise<void> {
  const path = `specialRequests/${req.id}`;
  const cleanUid = sanitizeString(uid, BLUEPRINT_LIMITS.maxIdLength);
  const cleanCustomerName = sanitizeString(req.customerName, BLUEPRINT_LIMITS.maxCustomerName);
  try {
    const payload: Record<string, unknown> = {
      requestCode: req.requestCode,
      ownerId: cleanUid,
      requestType: req.requestType,
      status: 'Open',
      customerName: cleanCustomerName,
      customerEmail: sanitizeString(req.customerEmail, BLUEPRINT_LIMITS.maxCustomerEmail),
      title: sanitizeString(req.title, BLUEPRINT_LIMITS.maxRequestTitle),
      paymentMethod: normalizePaymentMethod(req.paymentMethod),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (req.clubName?.trim()) {
      payload.clubName = sanitizeString(req.clubName, BLUEPRINT_LIMITS.maxClubName);
    }

    await setDoc(doc(db, 'specialRequests', req.id), payload);

    const msgId = `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    await setDoc(doc(db, 'specialRequests', req.id, 'messages', msgId), {
      senderId: cleanUid,
      senderName: cleanCustomerName,
      senderRole: 'client',
      body: sanitizeString(initialMessage, BLUEPRINT_LIMITS.maxMessageBody),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateSpecialRequestInFirestore(
  requestId: string,
  patch: {
    status?: SpecialRequestStatus;
    quotedPrice?: number;
  }
): Promise<void> {
  const path = `specialRequests/${requestId}`;
  try {
    const updatePayload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (patch.status !== undefined) {
      updatePayload.status = patch.status;
    }
    if (patch.quotedPrice !== undefined) {
      updatePayload.quotedPrice = Math.max(0, Math.round(patch.quotedPrice * 100) / 100);
    }
    await updateDoc(doc(db, 'specialRequests', requestId), updatePayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeToSpecialRequestMessages(
  requestId: string,
  onMessages: (messages: ThreadMessage[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = `specialRequests/${requestId}/messages`;
  const q = query(
    collection(db, 'specialRequests', requestId, 'messages'),
    orderBy('createdAt', 'asc'),
    limit(200)
  );
  return onSnapshot(
    q,
    (snap) => {
      const msgs: ThreadMessage[] = [];
      snap.forEach((docSnap) => {
        msgs.push(mapDocToThreadMessage(docSnap.id, docSnap.data() as Record<string, unknown>));
      });
      onMessages(msgs);
    },
    (error) => {
      console.error(`Firestore listener error on ${path}:`, error);
      onError?.(error);
    }
  );
}

export async function sendSpecialRequestMessageInFirestore(params: {
  requestId: string;
  senderId: string;
  senderName: string;
  senderRole: MessageSenderRole;
  body: string;
}): Promise<ThreadMessage> {
  const msgId = `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const path = `specialRequests/${params.requestId}/messages/${msgId}`;
  const cleanName = sanitizeString(params.senderName || 'Client', BLUEPRINT_LIMITS.maxCustomerName);
  const cleanBody = sanitizeString(params.body, BLUEPRINT_LIMITS.maxMessageBody);
  try {
    await setDoc(doc(db, 'specialRequests', params.requestId, 'messages', msgId), {
      senderId: sanitizeString(params.senderId, BLUEPRINT_LIMITS.maxIdLength),
      senderName: cleanName,
      senderRole: params.senderRole,
      body: cleanBody,
      createdAt: serverTimestamp(),
    });
    return {
      id: msgId,
      senderId: params.senderId,
      senderName: cleanName,
      senderRole: params.senderRole,
      body: cleanBody,
      createdAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}
