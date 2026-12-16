import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { ErrorBoundary } from './components/ErrorBoundary';
import { HelpGuideView } from './components/HelpGuideView';
import { InventoryManagerView } from './components/InventoryManagerView';
import { LaserServiceView } from './components/LaserServiceView';
import { OrderTrackerView } from './components/OrderTrackerView';
import { PricingManagerView } from './components/PricingManagerView';
import { PrintServiceView } from './components/PrintServiceView';
import { SpecialRequestsView } from './components/SpecialRequestsView';
import { TopBar } from './components/TopBar';
import {
  DEFAULT_LASER_MATERIALS,
  DEFAULT_LASER_PRICING,
  DEFAULT_PRINT_MATERIALS,
  DEFAULT_PRINT_PRICING,
} from './data/defaults';
import {
  auth,
  createOrderInFirestore,
  createSpecialRequestInFirestore,
  deleteLaserMaterialInFirestore,
  deletePrintMaterialInFirestore,
  fetchOrdersForUser,
  fetchPublicCatalog,
  isUserAdmin,
  saveLaserPricingToFirestore,
  savePrintPricingToFirestore,
  seedCatalogToFirestore,
  sendOrderMessageInFirestore,
  sendSpecialRequestMessageInFirestore,
  signInWithGoogle,
  signOutAccount,
  subscribeToOrderMessages,
  subscribeToSpecialRequestMessages,
  subscribeToSpecialRequests,
  updateOrderStatusInFirestore,
  updateSpecialRequestInFirestore,
  upsertLaserMaterialInFirestore,
  upsertPrintMaterialInFirestore,
} from './firebase/client';
import type {
  AppTab,
  FabricationOrder,
  LaserMaterialItem,
  LaserOperationMode,
  LaserPricingConfig,
  OrderStatus,
  PaymentMethod,
  PlaType,
  PrintMaterialItem,
  PrintPricingConfig,
  SpecialRequest,
  SpecialRequestStatus,
  SpecialRequestType,
  ThreadMessage,
} from './types/fabrication';
import {
  generateOrderCode,
  generateSpecialRequestCode,
  normalizeOrderStatus,
  normalizePaymentMethod,
} from './utils/fabricationLogic';

const STORAGE_KEYS = {
  printPricing: 'lb_print_pricing_v2',
  laserPricing: 'lb_laser_pricing_v2',
  printMaterials: 'lb_print_materials_v2',
  laserMaterials: 'lb_laser_materials_v2',
  localOrders: 'lb_local_orders_v3',
} as const;

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeStorage<T>(key: string, value: T): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota issues in restricted browsers
  }
}

function readLocalOrders(): FabricationOrder[] {
  try {
    window.localStorage.removeItem('lb_local_orders_v2');
  } catch {
    // Ignore storage cleanup errors
  }
  const stored = readStorage<FabricationOrder[]>(STORAGE_KEYS.localOrders, []);
  if (!Array.isArray(stored)) return [];
  return stored
    .filter((item) => item && typeof item.id === 'string' && !item.id.startsWith('demo-order-'))
    .map((item) => ({
      ...item,
      status: normalizeOrderStatus(item.status),
      paymentMethod: normalizePaymentMethod(item.paymentMethod),
    }));
}

function StudioApp() {
  const [activeTab, setActiveTab] = useState<AppTab>('print');
  const [helpFocusSection, setHelpFocusSection] = useState<'top' | 'filaments'>('top');

  const handleSelectTab = useCallback((tab: AppTab, helpFocus: 'top' | 'filaments' = 'top') => {
    setHelpFocusSection(helpFocus);
    setActiveTab(tab);
    if (tab !== 'help' || helpFocus === 'top') {
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    }
  }, []);

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [authLoading, setAuthLoading] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string>('');

  const [printPricing, setPrintPricing] = useState<PrintPricingConfig>(() => ({
    ...DEFAULT_PRINT_PRICING,
    ...readStorage(STORAGE_KEYS.printPricing, DEFAULT_PRINT_PRICING),
  }));
  const [laserPricing, setLaserPricing] = useState<LaserPricingConfig>(() => ({
    ...DEFAULT_LASER_PRICING,
    ...readStorage(STORAGE_KEYS.laserPricing, DEFAULT_LASER_PRICING),
  }));
  const [printMaterials, setPrintMaterials] = useState<PrintMaterialItem[]>(() =>
    readStorage(STORAGE_KEYS.printMaterials, DEFAULT_PRINT_MATERIALS)
  );
  const [laserMaterials, setLaserMaterials] = useState<LaserMaterialItem[]>(() =>
    readStorage(STORAGE_KEYS.laserMaterials, DEFAULT_LASER_MATERIALS)
  );
  const [orders, setOrders] = useState<FabricationOrder[]>(() => readLocalOrders());
  const [ordersLoading, setOrdersLoading] = useState<boolean>(false);
  const [specialRequests, setSpecialRequests] = useState<SpecialRequest[]>([]);
  const [specialRequestsLoading, setSpecialRequestsLoading] = useState<boolean>(false);

  const admin = useMemo(() => isUserAdmin(user), [user]);

  // Subscribe to Firebase Auth readiness
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  // Load public catalog (pricing & material inventory) from Firestore on startup
  useEffect(() => {
    let cancelled = false;
    async function loadCatalog() {
      try {
        const catalog = await fetchPublicCatalog();
        if (cancelled) return;
        if (catalog.printPricing) {
          setPrintPricing(catalog.printPricing);
          writeStorage(STORAGE_KEYS.printPricing, catalog.printPricing);
        }
        if (catalog.laserPricing) {
          setLaserPricing(catalog.laserPricing);
          writeStorage(STORAGE_KEYS.laserPricing, catalog.laserPricing);
        }
        if (catalog.printMaterials.length > 0) {
          setPrintMaterials(catalog.printMaterials);
          writeStorage(STORAGE_KEYS.printMaterials, catalog.printMaterials);
        }
        if (catalog.laserMaterials.length > 0) {
          setLaserMaterials(catalog.laserMaterials);
          writeStorage(STORAGE_KEYS.laserMaterials, catalog.laserMaterials);
        }
      } catch (err) {
        console.error('Catalog sync fallback to local defaults:', err);
      }
    }
    void loadCatalog();
    return () => {
      cancelled = true;
    };
  }, []);

  // Load orders from Firestore whenever auth resolves with a verified user
  useEffect(() => {
    if (!authReady) return;
    if (!user) {
      setOrders(readLocalOrders());
      return;
    }

    let cancelled = false;
    async function loadUserOrders() {
      if (!user) return;
      setOrdersLoading(true);
      try {
        // If studio admin signs in and Firestore catalog is empty, seed initial spreadsheet & pricing once
        if (admin) {
          const catalog = await fetchPublicCatalog();
          if (catalog.printMaterials.length === 0 || !catalog.printPricing) {
            await seedCatalogToFirestore({
              uid: user.uid,
              printPricing: DEFAULT_PRINT_PRICING,
              laserPricing: DEFAULT_LASER_PRICING,
              printMaterials: DEFAULT_PRINT_MATERIALS,
              laserMaterials: DEFAULT_LASER_MATERIALS,
            });
            if (!cancelled) {
              setPrintPricing(DEFAULT_PRINT_PRICING);
              setLaserPricing(DEFAULT_LASER_PRICING);
              setPrintMaterials(DEFAULT_PRINT_MATERIALS);
              setLaserMaterials(DEFAULT_LASER_MATERIALS);
              writeStorage(STORAGE_KEYS.printPricing, DEFAULT_PRINT_PRICING);
              writeStorage(STORAGE_KEYS.laserPricing, DEFAULT_LASER_PRICING);
              writeStorage(STORAGE_KEYS.printMaterials, DEFAULT_PRINT_MATERIALS);
              writeStorage(STORAGE_KEYS.laserMaterials, DEFAULT_LASER_MATERIALS);
            }
          }
        }
        const remoteOrders = await fetchOrdersForUser(user, admin);
        if (!cancelled) {
          setOrders(remoteOrders);
        }
      } finally {
        if (!cancelled) setOrdersLoading(false);
      }
    }
    void loadUserOrders();
    return () => {
      cancelled = true;
    };
  }, [authReady, user, admin]);

  // Subscribe to private special requests whenever a verified user is signed in
  useEffect(() => {
    if (!authReady) return;
    if (!user || !user.emailVerified) {
      setSpecialRequests([]);
      setSpecialRequestsLoading(false);
      return;
    }

    setSpecialRequestsLoading(true);
    const unsubscribe = subscribeToSpecialRequests(
      user,
      admin,
      (nextRequests) => {
        setSpecialRequests(nextRequests);
        setSpecialRequestsLoading(false);
      },
      () => {
        setSpecialRequestsLoading(false);
      }
    );
    return unsubscribe;
  }, [authReady, user, admin]);

  const handleSignIn = useCallback(async () => {
    setAuthError('');
    setAuthLoading(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to sign in right now.');
    } finally {
      setAuthLoading(false);
    }
  }, []);

  const handleSignOut = useCallback(async () => {
    setAuthLoading(true);
    try {
      await signOutAccount();
    } finally {
      setAuthLoading(false);
    }
  }, []);

  const handleSavePrintPricing = useCallback(
    async (next: PrintPricingConfig) => {
      if (!user || !admin) return;
      await savePrintPricingToFirestore(next, user.uid);
      setPrintPricing(next);
      writeStorage(STORAGE_KEYS.printPricing, next);
    },
    [user, admin]
  );

  const handleSaveLaserPricing = useCallback(
    async (next: LaserPricingConfig) => {
      if (!user || !admin) return;
      await saveLaserPricingToFirestore(next, user.uid);
      setLaserPricing(next);
      writeStorage(STORAGE_KEYS.laserPricing, next);
    },
    [user, admin]
  );

  const handleUpsertPrintMaterial = useCallback(
    async (item: PrintMaterialItem) => {
      if (!user || !admin) return;
      await upsertPrintMaterialInFirestore(item);
      setPrintMaterials((prev) => {
        const exists = prev.some((m) => m.id === item.id);
        const next = exists ? prev.map((m) => (m.id === item.id ? item : m)) : [...prev, item];
        writeStorage(STORAGE_KEYS.printMaterials, next);
        return next;
      });
    },
    [user, admin]
  );

  const handleDeletePrintMaterial = useCallback(
    async (id: string) => {
      if (!user || !admin) return;
      await deletePrintMaterialInFirestore(id);
      setPrintMaterials((prev) => {
        const next = prev.filter((m) => m.id !== id);
        writeStorage(STORAGE_KEYS.printMaterials, next);
        return next;
      });
    },
    [user, admin]
  );

  const handleUpsertLaserMaterial = useCallback(
    async (item: LaserMaterialItem) => {
      if (!user || !admin) return;
      await upsertLaserMaterialInFirestore(item);
      setLaserMaterials((prev) => {
        const exists = prev.some((m) => m.id === item.id);
        const next = exists ? prev.map((m) => (m.id === item.id ? item : m)) : [...prev, item];
        writeStorage(STORAGE_KEYS.laserMaterials, next);
        return next;
      });
    },
    [user, admin]
  );

  const handleDeleteLaserMaterial = useCallback(
    async (id: string) => {
      if (!user || !admin) return;
      await deleteLaserMaterialInFirestore(id);
      setLaserMaterials((prev) => {
        const next = prev.filter((m) => m.id !== id);
        writeStorage(STORAGE_KEYS.laserMaterials, next);
        return next;
      });
    },
    [user, admin]
  );

  const handleSubmitPrintOrder = useCallback(
    async (payload: {
      projectTitle: string;
      makerWorldUrl?: string;
      makerWorldModelId?: string;
      fileName?: string;
      fileSizeKb?: number;
      materials: PrintMaterialItem[];
      bringOwnFilament?: boolean;
      byoFilaments?: { plaType: PlaType; colorLabel: string }[];
      quantity: number;
      rushOrder: boolean;
      paymentMethod: PaymentMethod;
      specsSummary: string;
      notes: string;
      unitPrice: number;
      totalPrice: number;
      customerName: string;
      customerEmail: string;
    }): Promise<string> => {
      const orderCode = generateOrderCode(orders.map((o) => o.orderCode));
      const now = new Date().toISOString();
      const primaryMaterial = payload.materials[0];

      const isByo = Boolean(payload.bringOwnFilament && payload.byoFilaments?.length);
      const formattedLabel = isByo
        ? `BYO: ${(payload.byoFilaments || [])
            .map((f) => `${f.plaType} (${f.colorLabel.trim()})`)
            .join(' + ')}`.slice(0, 100)
        : payload.materials
            .map((m) => `${m.plaType} (${m.colorName})`)
            .join(' + ')
            .slice(0, 100);
      const formattedPlaType = isByo
        ? Array.from(new Set((payload.byoFilaments || []).map((f) => f.plaType)))
            .join(', ')
            .slice(0, 40)
        : Array.from(new Set(payload.materials.map((m) => m.plaType)))
            .join(', ')
            .slice(0, 40);

      const newOrder: FabricationOrder = {
        id: `ord-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        orderCode,
        ownerId: user?.uid || 'local-guest',
        serviceType: '3d-print',
        status: 'Not Viewed',
        customerName: payload.customerName,
        customerEmail: payload.customerEmail,
        projectTitle: payload.projectTitle,
        makerWorldUrl: payload.makerWorldUrl,
        makerWorldModelId: payload.makerWorldModelId,
        fileName: payload.fileName,
        fileSizeKb: payload.fileSizeKb,
        materialId: isByo ? 'byo-filament' : primaryMaterial?.id || 'custom-multi',
        materialLabel: formattedLabel || (isByo ? 'BYO Filament' : 'Multi-Filament'),
        plaType: formattedPlaType || undefined,
        quantity: payload.quantity,
        rushOrder: payload.rushOrder,
        paymentMethod: payload.paymentMethod,
        specsSummary: payload.specsSummary,
        notes: payload.notes || undefined,
        unitPrice: payload.unitPrice,
        totalPrice: payload.totalPrice,
        createdAt: now,
        updatedAt: now,
      };

      if (user && user.emailVerified) {
        await createOrderInFirestore(newOrder, user.uid);
      }

      setOrders((prev) => {
        const next = [newOrder, ...prev];
        if (!user) writeStorage(STORAGE_KEYS.localOrders, next);
        return next;
      });
      return orderCode;
    },
    [orders, user]
  );

  const handleSubmitLaserOrder = useCallback(
    async (payload: {
      projectTitle: string;
      makerWorldUrl?: string;
      makerWorldModelId?: string;
      fileName?: string;
      fileSizeKb?: number;
      material: LaserMaterialItem;
      laserMode: LaserOperationMode;
      quantity: number;
      rushOrder: boolean;
      paymentMethod: PaymentMethod;
      specsSummary: string;
      notes: string;
      unitPrice: number;
      totalPrice: number;
      customerName: string;
      customerEmail: string;
    }): Promise<string> => {
      const orderCode = generateOrderCode(orders.map((o) => o.orderCode));
      const now = new Date().toISOString();
      const newOrder: FabricationOrder = {
        id: `ord-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        orderCode,
        ownerId: user?.uid || 'local-guest',
        serviceType: 'laser',
        status: 'Not Viewed',
        customerName: payload.customerName,
        customerEmail: payload.customerEmail,
        projectTitle: payload.projectTitle,
        makerWorldUrl: payload.makerWorldUrl,
        makerWorldModelId: payload.makerWorldModelId,
        fileName: payload.fileName,
        fileSizeKb: payload.fileSizeKb,
        materialId: payload.material.id,
        materialLabel: `${payload.material.name} (${payload.material.thicknessMm}mm)`,
        laserMode: payload.laserMode,
        quantity: payload.quantity,
        rushOrder: payload.rushOrder,
        paymentMethod: payload.paymentMethod,
        specsSummary: payload.specsSummary,
        notes: payload.notes || undefined,
        unitPrice: payload.unitPrice,
        totalPrice: payload.totalPrice,
        createdAt: now,
        updatedAt: now,
      };

      if (user && user.emailVerified) {
        await createOrderInFirestore(newOrder, user.uid);
      }

      setOrders((prev) => {
        const next = [newOrder, ...prev];
        if (!user) writeStorage(STORAGE_KEYS.localOrders, next);
        return next;
      });
      return orderCode;
    },
    [orders, user]
  );

  const handleUpdateOrderStatus = useCallback(
    async (orderId: string, status: OrderStatus) => {
      const target = orders.find((o) => o.id === orderId);
      if (!target) return;
      // Only the verified studio owner can change fabrication stages;
      // non-owners may only cancel their own order while it is still 'Not Viewed'.
      if (!admin) {
        if (target.status !== 'Not Viewed' || status !== 'Cancelled') {
          return;
        }
      }

      if (user && user.emailVerified) {
        await updateOrderStatusInFirestore(orderId, status);
      }
      const now = new Date().toISOString();
      setOrders((prev) => {
        const next = prev.map((o) => (o.id === orderId ? { ...o, status, updatedAt: now } : o));
        if (!user) writeStorage(STORAGE_KEYS.localOrders, next);
        return next;
      });
    },
    [admin, orders, user]
  );

  const handleSubscribeOrderMessages = useCallback(
    (orderId: string, onMessages: (msgs: ThreadMessage[]) => void) => {
      return subscribeToOrderMessages(orderId, onMessages);
    },
    []
  );

  const handleSendOrderMessage = useCallback(
    async (orderId: string, body: string) => {
      if (!user || !user.emailVerified) return;
      await sendOrderMessageInFirestore({
        orderId,
        senderId: user.uid,
        senderName: admin ? 'Layer & Beam Studio' : user.displayName || user.email || 'Client',
        senderRole: admin ? 'studio' : 'client',
        body,
      });
    },
    [admin, user]
  );

  const handleCreateSpecialRequest = useCallback(
    async (payload: {
      requestType: SpecialRequestType;
      clubName?: string;
      title: string;
      customerName: string;
      customerEmail: string;
      paymentMethod: PaymentMethod;
      initialMessage: string;
    }): Promise<string> => {
      if (!user || !user.emailVerified) {
        throw new Error('Please sign in to send a private special request.');
      }
      const requestCode = generateSpecialRequestCode(specialRequests.map((r) => r.requestCode));
      const now = new Date().toISOString();
      const newReq: SpecialRequest = {
        id: `sr-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        requestCode,
        ownerId: user.uid,
        requestType: payload.requestType,
        status: 'Open',
        customerName: payload.customerName,
        customerEmail: payload.customerEmail,
        clubName: payload.clubName,
        title: payload.title,
        paymentMethod: payload.paymentMethod,
        createdAt: now,
        updatedAt: now,
      };
      await createSpecialRequestInFirestore(newReq, payload.initialMessage, user.uid);
      return requestCode;
    },
    [specialRequests, user]
  );

  const handleUpdateSpecialRequest = useCallback(
    async (
      requestId: string,
      patch: { status?: SpecialRequestStatus; quotedPrice?: number }
    ) => {
      if (!user || !user.emailVerified) return;
      await updateSpecialRequestInFirestore(requestId, patch);
    },
    [user]
  );

  const handleSubscribeSpecialRequestMessages = useCallback(
    (requestId: string, onMessages: (msgs: ThreadMessage[]) => void) => {
      return subscribeToSpecialRequestMessages(requestId, onMessages);
    },
    []
  );

  const handleSendSpecialRequestMessage = useCallback(
    async (requestId: string, body: string) => {
      if (!user || !user.emailVerified) return;
      await sendSpecialRequestMessageInFirestore({
        requestId,
        senderId: user.uid,
        senderName: admin ? 'Layer & Beam Studio' : user.displayName || user.email || 'Client',
        senderRole: admin ? 'studio' : 'client',
        body,
      });
    },
    [admin, user]
  );

  return (
    <div className="min-h-screen flex flex-col bg-[#F8F8F6] text-[#18181B]">
      <TopBar
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        user={user}
        authLoading={authLoading}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
      />

      {authError && (
        <div className="max-w-[1280px] w-full mx-auto px-4 sm:px-8 pt-4">
          <p className="text-xs text-[#DC2626] bg-white border border-[#FECACA] rounded-lg px-4 py-2.5">
            {authError}
          </p>
        </div>
      )}

      <main className="flex-1 max-w-[1280px] w-full mx-auto px-4 sm:px-8 py-8 sm:py-10">
        {activeTab === 'print' && (
          <PrintServiceView
            pricing={printPricing}
            materials={printMaterials}
            defaultCustomerName={user?.displayName || ''}
            defaultCustomerEmail={user?.email || ''}
            onSubmitOrder={handleSubmitPrintOrder}
            onNavigateToTracker={() => handleSelectTab('tracker')}
            onNavigateToHelp={(section) =>
              handleSelectTab('help', section === 'filaments' ? 'filaments' : 'top')
            }
          />
        )}

        {activeTab === 'laser' && (
          <LaserServiceView
            pricing={laserPricing}
            materials={laserMaterials}
            defaultCustomerName={user?.displayName || ''}
            defaultCustomerEmail={user?.email || ''}
            onSubmitOrder={handleSubmitLaserOrder}
            onNavigateToTracker={() => handleSelectTab('tracker')}
          />
        )}

        {activeTab === 'special-requests' && (
          <SpecialRequestsView
            requests={specialRequests}
            loading={specialRequestsLoading}
            isSignedIn={Boolean(user)}
            isEmailVerified={Boolean(user?.emailVerified)}
            isAdmin={admin}
            defaultCustomerName={user?.displayName || ''}
            defaultCustomerEmail={user?.email || ''}
            onSignIn={handleSignIn}
            onCreateRequest={handleCreateSpecialRequest}
            onUpdateRequest={handleUpdateSpecialRequest}
            subscribeMessages={handleSubscribeSpecialRequestMessages}
            onSendMessage={handleSendSpecialRequestMessage}
          />
        )}

        {activeTab === 'tracker' && (
          <OrderTrackerView
            orders={orders}
            loading={ordersLoading}
            isAdmin={admin}
            isSignedIn={Boolean(user)}
            isEmailVerified={Boolean(user?.emailVerified)}
            canManageOrders={admin}
            onSignIn={handleSignIn}
            onUpdateStatus={handleUpdateOrderStatus}
            subscribeMessages={handleSubscribeOrderMessages}
            onSendMessage={handleSendOrderMessage}
            onNavigateToPrint={() => handleSelectTab('print')}
            onNavigateToLaser={() => handleSelectTab('laser')}
          />
        )}

        {activeTab === 'pricing' && (
          <PricingManagerView
            printPricing={printPricing}
            laserPricing={laserPricing}
            onSavePrintPricing={handleSavePrintPricing}
            onSaveLaserPricing={handleSaveLaserPricing}
            isAdmin={admin}
            isSignedIn={Boolean(user)}
            onSignIn={handleSignIn}
          />
        )}

        {activeTab === 'inventory' && (
          <InventoryManagerView
            printMaterials={printMaterials}
            laserMaterials={laserMaterials}
            isAdmin={admin}
            isSignedIn={Boolean(user)}
            onSignIn={handleSignIn}
            onUpsertPrintMaterial={handleUpsertPrintMaterial}
            onDeletePrintMaterial={handleDeletePrintMaterial}
            onUpsertLaserMaterial={handleUpsertLaserMaterial}
            onDeleteLaserMaterial={handleDeleteLaserMaterial}
          />
        )}

        {activeTab === 'help' && (
          <HelpGuideView
            focusSection={helpFocusSection}
            onNavigateToPrint={() => handleSelectTab('print')}
          />
        )}
      </main>

      <footer className="border-t border-[#E2E2DF] bg-[#F8F8F6] mt-12">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-8 py-6 flex flex-wrap items-center justify-between gap-4 text-xs text-[#52525B]">
          <span>Layer &amp; Beam Fabrication Studio</span>
          <span>3D Printing · Laser Engraving &amp; Cutting · Custom Studio Quoting</span>
        </div>
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <StudioApp />
    </ErrorBoundary>
  );
}
