import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { ErrorBoundary } from './components/ErrorBoundary';
import { HelpGuideView } from './components/HelpGuideView';
import { InventoryManagerView } from './components/InventoryManagerView';
import { LaserServiceView } from './components/LaserServiceView';
import { OrderTrackerView, type SubmittedTicketNotice } from './components/OrderTrackerView';
import { PricingManagerView } from './components/PricingManagerView';
import { PrintServiceView } from './components/PrintServiceView';
import { SpecialRequestsView } from './components/SpecialRequestsView';
import { TicketSubmissionModal } from './components/TicketSubmissionModal';
import { TopBar } from './components/TopBar';
import {
  DEFAULT_LASER_MATERIALS,
  DEFAULT_LASER_PRICING,
  DEFAULT_PRINT_MATERIALS,
  DEFAULT_PRINT_PRICING,
  DEFAULT_STAIN_OPTIONS,
  STARTER_LASER_BLANK_ITEMS,
} from './data/defaults';
import {
  auth,
  createOrderInFirestore,
  createSpecialRequestInFirestore,
  deleteLaserMaterialInFirestore,
  deleteOrderInFirestore,
  deletePrintMaterialInFirestore,
  deleteStainOptionInFirestore,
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
  subscribeToOrders,
  subscribeToSpecialRequestMessages,
  subscribeToSpecialRequests,
  updateOrderStatusInFirestore,
  updateSpecialRequestInFirestore,
  upsertLaserMaterialInFirestore,
  upsertPrintMaterialInFirestore,
  upsertStainOptionInFirestore,
} from './firebase/client';
import {
  LASER_BYO_MATERIAL_ID,
  MAX_ACTIVE_ORDERS_PER_USER,
  type AppTab,
  type FabricationOrder,
  type LaserMaterialItem,
  type LaserOperationMode,
  type LaserPricingConfig,
  type OrderStatus,
  type PaymentMethod,
  type PlaType,
  type PrintMaterialItem,
  type PrintPricingConfig,
  type SpecialRequest,
  type SpecialRequestStatus,
  type SpecialRequestType,
  type StainOption,
  type ThreadMessage,
} from './types/fabrication';
import {
  canUserCreateRegularOrder,
  generateOrderCode,
  generateSpecialRequestCode,
  getActiveUserOrders,
} from './utils/fabricationLogic';

const STORAGE_KEYS = {
  printPricing: 'lb_print_pricing_v2',
  laserPricing: 'lb_laser_pricing_v2',
  printMaterials: 'lb_print_materials_v2',
  laserMaterials: 'lb_laser_materials_v2',
  stainOptions: 'lb_stain_options_v1',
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

const STARTER_BLANKS_SEEDED_KEY = 'lb_starter_blanks_seeded_v1';

function StudioApp() {
  const [activeTab, setActiveTab] = useState<AppTab>('print');
  const [helpFocusSection, setHelpFocusSection] = useState<'top' | 'filaments' | 'vector'>('top');
  const [selectedTrackerOrderId, setSelectedTrackerOrderId] = useState<string>('');
  const [recentSubmittedTicket, setRecentSubmittedTicket] = useState<SubmittedTicketNotice | null>(
    null
  );

  const handleSelectTab = useCallback(
    (tab: AppTab, helpFocus: 'top' | 'filaments' | 'vector' = 'top') => {
      setHelpFocusSection(helpFocus);
      setActiveTab(tab);
      if (tab !== 'help' || helpFocus === 'top') {
        window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
      }
    },
    []
  );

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
  const [stainOptions, setStainOptions] = useState<StainOption[]>(() =>
    readStorage(STORAGE_KEYS.stainOptions, DEFAULT_STAIN_OPTIONS)
  );
  const [orders, setOrders] = useState<FabricationOrder[]>([]);
  const [ordersLoading, setOrdersLoading] = useState<boolean>(false);
  const [specialRequests, setSpecialRequests] = useState<SpecialRequest[]>([]);
  const [specialRequestsLoading, setSpecialRequestsLoading] = useState<boolean>(false);

  const admin = useMemo(() => isUserAdmin(user), [user]);
  const isVerifiedAccount = useMemo(
    () =>
      Boolean(
        user?.emailVerified || user?.providerData?.some((p) => p.providerId === 'google.com')
      ),
    [user]
  );
  const activeUserOrders = useMemo(
    () => getActiveUserOrders(orders, user?.uid),
    [orders, user?.uid]
  );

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
          const hasBlanks = catalog.laserMaterials.some((m) => m.itemKind === 'blank');
          const mergedLaser =
            !hasBlanks && !readStorage(STARTER_BLANKS_SEEDED_KEY, false)
              ? [...catalog.laserMaterials, ...STARTER_LASER_BLANK_ITEMS]
              : catalog.laserMaterials;
          setLaserMaterials(mergedLaser);
          writeStorage(STORAGE_KEYS.laserMaterials, mergedLaser);
        }
        if (catalog.stainOptions.length > 0) {
          setStainOptions(catalog.stainOptions);
          writeStorage(STORAGE_KEYS.stainOptions, catalog.stainOptions);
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

  // Subscribe to live orders from Firestore whenever auth resolves with a signed-in user
  useEffect(() => {
    if (!authReady) return;
    if (!user) {
      setOrders([]);
      setOrdersLoading(false);
      return;
    }

    let cancelled = false;
    setOrdersLoading(true);

    if (admin) {
      void (async () => {
        try {
          const catalog = await fetchPublicCatalog();
          if (catalog.printMaterials.length === 0 || !catalog.printPricing) {
            await seedCatalogToFirestore({
              uid: user.uid,
              printPricing: DEFAULT_PRINT_PRICING,
              laserPricing: DEFAULT_LASER_PRICING,
              printMaterials: DEFAULT_PRINT_MATERIALS,
              laserMaterials: DEFAULT_LASER_MATERIALS,
              stainOptions: DEFAULT_STAIN_OPTIONS,
            });
            if (!cancelled) {
              setPrintPricing(DEFAULT_PRINT_PRICING);
              setLaserPricing(DEFAULT_LASER_PRICING);
              setPrintMaterials(DEFAULT_PRINT_MATERIALS);
              setLaserMaterials(DEFAULT_LASER_MATERIALS);
              setStainOptions(DEFAULT_STAIN_OPTIONS);
              writeStorage(STORAGE_KEYS.printPricing, DEFAULT_PRINT_PRICING);
              writeStorage(STORAGE_KEYS.laserPricing, DEFAULT_LASER_PRICING);
              writeStorage(STORAGE_KEYS.printMaterials, DEFAULT_PRINT_MATERIALS);
              writeStorage(STORAGE_KEYS.laserMaterials, DEFAULT_LASER_MATERIALS);
              writeStorage(STORAGE_KEYS.stainOptions, DEFAULT_STAIN_OPTIONS);
              writeStorage(STARTER_BLANKS_SEEDED_KEY, true);
            }
          } else {
            if (catalog.stainOptions.length === 0) {
              await Promise.all(DEFAULT_STAIN_OPTIONS.map((s) => upsertStainOptionInFirestore(s)));
              if (!cancelled) {
                setStainOptions(DEFAULT_STAIN_OPTIONS);
                writeStorage(STORAGE_KEYS.stainOptions, DEFAULT_STAIN_OPTIONS);
              }
            }
            if (
              !catalog.laserMaterials.some((m) => m.itemKind === 'blank') &&
              !readStorage(STARTER_BLANKS_SEEDED_KEY, false)
            ) {
              await Promise.all(
                STARTER_LASER_BLANK_ITEMS.map((item) => upsertLaserMaterialInFirestore(item))
              );
              writeStorage(STARTER_BLANKS_SEEDED_KEY, true);
              if (!cancelled) {
                const nextLaser = [...catalog.laserMaterials, ...STARTER_LASER_BLANK_ITEMS];
                setLaserMaterials(nextLaser);
                writeStorage(STORAGE_KEYS.laserMaterials, nextLaser);
              }
            }
          }
        } catch (err) {
          console.error('Admin catalog seed check error:', err);
        }
      })();
    }

    const unsubscribe = subscribeToOrders(
      user,
      admin,
      (remoteOrders) => {
        if (!cancelled) {
          setOrders(remoteOrders);
          setOrdersLoading(false);
        }
      },
      () => {
        if (!cancelled) setOrdersLoading(false);
      }
    );

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [authReady, user, admin]);

  // Subscribe to private special requests whenever a user is signed in
  useEffect(() => {
    if (!authReady) return;
    if (!user) {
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
      writeStorage(STARTER_BLANKS_SEEDED_KEY, true);
      setLaserMaterials((prev) => {
        const next = prev.filter((m) => m.id !== id);
        writeStorage(STORAGE_KEYS.laserMaterials, next);
        return next;
      });
    },
    [user, admin]
  );

  const handleUpsertStainOption = useCallback(
    async (item: StainOption) => {
      if (!user || !admin) return;
      await upsertStainOptionInFirestore(item);
      setStainOptions((prev) => {
        const exists = prev.some((s) => s.id === item.id);
        const next = exists ? prev.map((s) => (s.id === item.id ? item : s)) : [...prev, item];
        next.sort((a, b) => a.name.localeCompare(b.name));
        writeStorage(STORAGE_KEYS.stainOptions, next);
        return next;
      });
    },
    [user, admin]
  );

  const handleDeleteStainOption = useCallback(
    async (id: string) => {
      if (!user || !admin) return;
      await deleteStainOptionInFirestore(id);
      setStainOptions((prev) => {
        const next = prev.filter((s) => s.id !== id);
        writeStorage(STORAGE_KEYS.stainOptions, next);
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
      if (!user) {
        throw new Error('Please sign in with Google before submitting an order.');
      }
      if (!canUserCreateRegularOrder(orders, user.uid, admin)) {
        throw new Error(
          `You can only have ${MAX_ACTIVE_ORDERS_PER_USER} active orders at once across 3D Printing and Laser. Wait until one is picked up or cancelled, or send a Special Request.`
        );
      }

      const orderCode = generateOrderCode(
        orders.map((o) => o.orderCode),
        '3d-print'
      );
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
        ownerId: user.uid,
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

      await createOrderInFirestore(newOrder, user.uid);

      setOrders((prev) => (prev.some((o) => o.id === newOrder.id) ? prev : [newOrder, ...prev]));
      setSelectedTrackerOrderId(newOrder.id);
      setRecentSubmittedTicket({
        orderId: newOrder.id,
        orderCode,
        paymentMethod: payload.paymentMethod,
        totalPrice: payload.totalPrice,
        serviceType: '3d-print',
        projectTitle: payload.projectTitle,
      });
      handleSelectTab('tracker');
      return orderCode;
    },
    [admin, handleSelectTab, orders, user]
  );

  const handleSubmitLaserOrder = useCallback(
    async (payload: {
      projectTitle: string;
      makerWorldUrl?: string;
      makerWorldModelId?: string;
      fileName?: string;
      fileSizeKb?: number;
      material?: LaserMaterialItem;
      bringOwnItem?: boolean;
      byoItemDescription?: string;
      laserMode: LaserOperationMode;
      stainId?: string;
      stainLabel?: string;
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
      if (!user) {
        throw new Error('Please sign in with Google before submitting an order.');
      }
      if (!canUserCreateRegularOrder(orders, user.uid, admin)) {
        throw new Error(
          `You can only have ${MAX_ACTIVE_ORDERS_PER_USER} active orders at once across 3D Printing and Laser. Wait until one is picked up or cancelled, or send a Special Request.`
        );
      }

      const orderCode = generateOrderCode(
        orders.map((o) => o.orderCode),
        'laser'
      );
      const now = new Date().toISOString();
      const isByoLaser = Boolean(payload.bringOwnItem || payload.laserMode === 'Stain Only');
      const materialId = isByoLaser
        ? LASER_BYO_MATERIAL_ID
        : payload.material?.id || LASER_BYO_MATERIAL_ID;
      const materialLabel = isByoLaser
        ? `${payload.laserMode === 'Stain Only' ? 'Stain-Only Wood' : 'BYO Item'}: ${(
            payload.byoItemDescription || 'Customer Wood Item'
          ).trim()}`.slice(0, 100)
        : payload.material
          ? `${payload.material.name}${
              payload.material.colorName ? ` — ${payload.material.colorName}` : ''
            } (${payload.material.thicknessMm}mm)`.slice(0, 100)
          : 'Laser Material';

      const newOrder: FabricationOrder = {
        id: `ord-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        orderCode,
        ownerId: user.uid,
        serviceType: 'laser',
        status: 'Not Viewed',
        customerName: payload.customerName,
        customerEmail: payload.customerEmail,
        projectTitle: payload.projectTitle,
        makerWorldUrl: payload.makerWorldUrl,
        makerWorldModelId: payload.makerWorldModelId,
        fileName: payload.fileName,
        fileSizeKb: payload.fileSizeKb,
        materialId,
        materialLabel,
        laserMode: payload.laserMode,
        stainId: payload.stainId,
        stainLabel: payload.stainLabel,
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

      await createOrderInFirestore(newOrder, user.uid);

      setOrders((prev) => (prev.some((o) => o.id === newOrder.id) ? prev : [newOrder, ...prev]));
      setSelectedTrackerOrderId(newOrder.id);
      setRecentSubmittedTicket({
        orderId: newOrder.id,
        orderCode,
        paymentMethod: payload.paymentMethod,
        totalPrice: payload.totalPrice,
        serviceType: 'laser',
        projectTitle: payload.projectTitle,
      });
      handleSelectTab('tracker');
      return orderCode;
    },
    [admin, handleSelectTab, orders, user]
  );

  const handleUpdateOrderStatus = useCallback(
    async (orderId: string, status: OrderStatus) => {
      const target = orders.find((o) => o.id === orderId);
      if (!target) return;
      // Only the verified studio owner can change fabrication stages;
      // non-owners may only cancel their own order before printing starts ('Not Viewed' or 'Viewed').
      if (!admin) {
        if ((target.status !== 'Not Viewed' && target.status !== 'Viewed') || status !== 'Cancelled') {
          return;
        }
      }

      if (!user) return;
      await updateOrderStatusInFirestore(orderId, status);
      const now = new Date().toISOString();
      setOrders((prev) =>
        prev.map((o) => (o.id === orderId ? { ...o, status, updatedAt: now } : o))
      );
    },
    [admin, orders, user]
  );

  const handleDeleteOrder = useCallback(
    async (orderId: string) => {
      if (!user) return;
      await deleteOrderInFirestore(orderId);
      setOrders((prev) => prev.filter((o) => o.id !== orderId));
      if (selectedTrackerOrderId === orderId) {
        setSelectedTrackerOrderId('');
      }
    },
    [selectedTrackerOrderId, user]
  );

  const handleSubscribeOrderMessages = useCallback(
    (orderId: string, onMessages: (msgs: ThreadMessage[]) => void) => {
      return subscribeToOrderMessages(orderId, onMessages);
    },
    []
  );

  const handleSendOrderMessage = useCallback(
    async (orderId: string, body: string) => {
      if (!user) return;
      await sendOrderMessageInFirestore({
        orderId,
        senderId: user.uid,
        senderName: admin ? 'Layer & Laser Studio' : user.displayName || user.email || 'Client',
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
      if (!user) {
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
        senderName: admin ? 'Layer & Laser Studio' : user.displayName || user.email || 'Client',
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
            isSignedIn={Boolean(user)}
            isEmailVerified={isVerifiedAccount}
            isAdmin={admin}
            activeOrders={activeUserOrders}
            onSignIn={handleSignIn}
            onSubmitOrder={handleSubmitPrintOrder}
            onNavigateToTracker={() => handleSelectTab('tracker')}
            onNavigateToSpecialRequests={() => handleSelectTab('special-requests')}
            onNavigateToHelp={(section) =>
              handleSelectTab('help', section === 'filaments' ? 'filaments' : 'top')
            }
          />
        )}

        {activeTab === 'laser' && (
          <LaserServiceView
            pricing={laserPricing}
            materials={laserMaterials}
            stainOptions={stainOptions}
            defaultCustomerName={user?.displayName || ''}
            defaultCustomerEmail={user?.email || ''}
            isSignedIn={Boolean(user)}
            isEmailVerified={isVerifiedAccount}
            isAdmin={admin}
            activeOrders={activeUserOrders}
            onSignIn={handleSignIn}
            onSubmitOrder={handleSubmitLaserOrder}
            onNavigateToTracker={() => handleSelectTab('tracker')}
            onNavigateToSpecialRequests={() => handleSelectTab('special-requests')}
            onNavigateToHelp={(section) =>
              handleSelectTab('help', section === 'vector' ? 'vector' : 'top')
            }
          />
        )}

        {activeTab === 'special-requests' && (
          <SpecialRequestsView
            requests={specialRequests}
            loading={specialRequestsLoading}
            isSignedIn={Boolean(user)}
            isEmailVerified={isVerifiedAccount}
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
            isEmailVerified={isVerifiedAccount}
            canManageOrders={admin}
            selectedOrderId={selectedTrackerOrderId}
            onSelectOrderId={setSelectedTrackerOrderId}
            recentSubmittedTicket={recentSubmittedTicket}
            onDismissRecentTicket={() => setRecentSubmittedTicket(null)}
            onSignIn={handleSignIn}
            onUpdateStatus={handleUpdateOrderStatus}
            onDeleteOrder={handleDeleteOrder}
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
            stainOptions={stainOptions}
            isAdmin={admin}
            isSignedIn={Boolean(user)}
            onSignIn={handleSignIn}
            onUpsertPrintMaterial={handleUpsertPrintMaterial}
            onDeletePrintMaterial={handleDeletePrintMaterial}
            onUpsertLaserMaterial={handleUpsertLaserMaterial}
            onDeleteLaserMaterial={handleDeleteLaserMaterial}
            onUpsertStainOption={handleUpsertStainOption}
            onDeleteStainOption={handleDeleteStainOption}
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
          <span>Layer &amp; Laser Studio</span>
          <span>3D Printing · Laser Engraving &amp; Cutting · Custom Studio Quoting</span>
        </div>
      </footer>

      {recentSubmittedTicket && (
        <TicketSubmissionModal
          ticket={recentSubmittedTicket}
          onClose={() => setRecentSubmittedTicket(null)}
          onTrackOrder={(orderId) => {
            setSelectedTrackerOrderId(orderId);
            handleSelectTab('tracker');
            setRecentSubmittedTicket(null);
          }}
        />
      )}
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
