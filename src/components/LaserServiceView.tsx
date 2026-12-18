import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Brush, Layers, Plus, Scissors, Upload, X } from 'lucide-react';
import {
  LASER_BYO_MATERIAL_ID,
  MAX_ACTIVE_ORDERS_PER_USER,
  PICKUP_LOCATION_AND_HOURS,
  XTOOL_S1_MAX_HEIGHT_CM,
  XTOOL_S1_MAX_WIDTH_CM,
  type FabricationOrder,
  type LaserDpi,
  type LaserMaterialItem,
  type LaserOperationMode,
  type LaserPricingConfig,
  type PaymentMethod,
  type StainOption,
} from '../types/fabrication';
import {
  calculateLaserQuote,
  formatCurrency,
  getEffectiveLaserBedSize,
  isLaserBlankItem,
  isLaserMaterialStainEligible,
  validateLaserOrderInput,
} from '../utils/fabricationLogic';
import { OrderSubmitBar } from './OrderSubmitBar';
import { RushHelpTip } from './RushHelpTip';

interface LaserServiceViewProps {
  pricing: LaserPricingConfig;
  materials: LaserMaterialItem[];
  stainOptions: StainOption[];
  defaultCustomerName: string;
  defaultCustomerEmail: string;
  isSignedIn: boolean;
  isEmailVerified: boolean;
  isAdmin: boolean;
  activeOrders: FabricationOrder[];
  onSignIn: () => void;
  onSubmitOrder: (payload: {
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
  }) => Promise<string>;
  onNavigateToTracker: () => void;
  onNavigateToSpecialRequests: () => void;
  onNavigateToHelp?: (section?: 'vector') => void;
}

const LASER_MODES: LaserOperationMode[] = [
  'Engrave Only',
  'Cut Only',
  'Engrave + Cut',
  'Stain Only',
];

export function LaserServiceView({
  pricing,
  materials,
  stainOptions,
  defaultCustomerName,
  defaultCustomerEmail,
  isSignedIn,
  isEmailVerified,
  isAdmin,
  activeOrders,
  onSignIn,
  onSubmitOrder,
  onNavigateToTracker,
  onNavigateToSpecialRequests,
  onNavigateToHelp,
}: LaserServiceViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const inStockMaterials = useMemo(
    () => materials.filter((m) => m.inStock && m.stockSheets > 0),
    [materials]
  );

  const inStockSheets = useMemo(
    () => inStockMaterials.filter((m) => !isLaserBlankItem(m)),
    [inStockMaterials]
  );

  const inStockBlanks = useMemo(
    () => inStockMaterials.filter((m) => isLaserBlankItem(m)),
    [inStockMaterials]
  );

  const inStockStains = useMemo(
    () => stainOptions.filter((s) => s.inStock),
    [stainOptions]
  );

  const [mode, setMode] = useState<LaserOperationMode>('Engrave + Cut');
  const [selectedMaterialId, setSelectedMaterialId] = useState<string>(
    inStockMaterials[0]?.id || LASER_BYO_MATERIAL_ID
  );
  const [byoItemDescription, setByoItemDescription] = useState<string>('');
  const [bringOwnIsWood, setBringOwnIsWood] = useState<boolean>(true);
  const [stainEnabled, setStainEnabled] = useState<boolean>(false);
  const [selectedStainId, setSelectedStainId] = useState<string>(inStockStains[0]?.id || '');

  const [projectTitle, setProjectTitle] = useState<string>('');
  const [fileName, setFileName] = useState<string>('');
  const [fileSizeKb, setFileSizeKb] = useState<number | undefined>(undefined);

  const [widthCm, setWidthCm] = useState<number>(15);
  const [heightCm, setHeightCm] = useState<number>(10);
  const [engraveCoveragePct, setEngraveCoveragePct] = useState<number>(35);
  const [cutPerimeterCm, setCutPerimeterCm] = useState<number>(50);
  const [passes, setPasses] = useState<number>(1);
  const [dpi, setDpi] = useState<LaserDpi>('300 DPI Standard');
  const [quantity, setQuantity] = useState<number>(1);
  const [rushOrder, setRushOrder] = useState<boolean>(false);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Cash');

  const [customerName, setCustomerName] = useState<string>(defaultCustomerName);
  const [customerEmail, setCustomerEmail] = useState<string>(defaultCustomerEmail);

  useEffect(() => {
    if (defaultCustomerName && !customerName) setCustomerName(defaultCustomerName);
    if (defaultCustomerEmail && !customerEmail) setCustomerEmail(defaultCustomerEmail);
  }, [defaultCustomerName, defaultCustomerEmail, customerName, customerEmail]);

  useEffect(() => {
    if (inStockStains.length > 0 && !inStockStains.some((s) => s.id === selectedStainId)) {
      setSelectedStainId(inStockStains[0].id);
    }
  }, [inStockStains, selectedStainId]);

  const [notes, setNotes] = useState<string>('');

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [imgFailed, setImgFailed] = useState<boolean>(false);
  const [vectorHelpOpen, setVectorHelpOpen] = useState<boolean>(false);

  useEffect(() => {
    if (!vectorHelpOpen) return;
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && target.closest('[data-vector-help="true"]')) return;
      setVectorHelpOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setVectorHelpOpen(false);
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [vectorHelpOpen]);

  const isStainOnly = mode === 'Stain Only';
  const isByoItem = isStainOnly || selectedMaterialId === LASER_BYO_MATERIAL_ID;

  const activeMaterial = useMemo(() => {
    if (isByoItem) return undefined;
    return inStockMaterials.find((m) => m.id === selectedMaterialId) || inStockMaterials[0];
  }, [inStockMaterials, selectedMaterialId, isByoItem]);

  const stainEligible = useMemo(
    () =>
      isStainOnly ||
      isLaserMaterialStainEligible(activeMaterial, isByoItem, bringOwnIsWood),
    [isStainOnly, activeMaterial, isByoItem, bringOwnIsWood]
  );

  const applyStain = isStainOnly || (stainEligible && stainEnabled);
  const activeStain = useMemo(() => {
    if (!applyStain) return undefined;
    return inStockStains.find((s) => s.id === selectedStainId) || inStockStains[0];
  }, [applyStain, inStockStains, selectedStainId]);

  const quote = useMemo(() => {
    return calculateLaserQuote(
      {
        mode,
        widthCm,
        heightCm,
        engraveCoveragePct,
        cutPerimeterCm,
        passes,
        dpi,
        quantity,
        rushOrder,
        bringOwnItem: isByoItem,
        stainSelected: applyStain,
      },
      pricing,
      activeMaterial
    );
  }, [
    mode,
    widthCm,
    heightCm,
    engraveCoveragePct,
    cutPerimeterCm,
    passes,
    dpi,
    quantity,
    rushOrder,
    isByoItem,
    applyStain,
    pricing,
    activeMaterial,
  ]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    setFileSizeKb(Math.max(1, Math.round(file.size / 1024)));
    if (!projectTitle.trim()) {
      setProjectTitle(file.name.replace(/\.(svg|dxf|png|pdf|ai)$/i, '').replace(/[-_]+/g, ' '));
    }
  };

  const handleSelectMode = (nextMode: LaserOperationMode) => {
    setMode(nextMode);
    setErrors((prev) => ({ ...prev, designSource: '', mode: '', material: '', stain: '' }));
    if (nextMode === 'Stain Only') {
      setSelectedMaterialId(LASER_BYO_MATERIAL_ID);
      setBringOwnIsWood(true);
      setStainEnabled(true);
      setWidthCm((prev) => Math.min(prev, XTOOL_S1_MAX_WIDTH_CM));
      setHeightCm((prev) => Math.min(prev, XTOOL_S1_MAX_HEIGHT_CM));
    }
  };

  const handleSelectMaterial = (mat: LaserMaterialItem) => {
    setSelectedMaterialId(mat.id);
    setErrors((prev) => ({ ...prev, material: '', mode: '', dimensions: '', stain: '' }));
    if (mode === 'Stain Only') {
      if (mat.supportsEngrave && mat.supportsCut) setMode('Engrave + Cut');
      else if (mat.supportsEngrave) setMode('Engrave Only');
      else setMode('Cut Only');
    } else if (!mat.supportsCut && (mode === 'Cut Only' || mode === 'Engrave + Cut')) {
      setMode('Engrave Only');
    }
    if (!isLaserMaterialStainEligible(mat, false)) {
      setStainEnabled(false);
    }
    const bed = getEffectiveLaserBedSize(mat, false);
    setWidthCm((prev) => Math.min(prev, bed.widthCm));
    setHeightCm((prev) => Math.min(prev, bed.heightCm));
  };

  const handleSelectByoItem = () => {
    setSelectedMaterialId(LASER_BYO_MATERIAL_ID);
    setErrors((prev) => ({ ...prev, material: '', mode: '', dimensions: '', stain: '' }));
    setWidthCm((prev) => Math.min(prev, XTOOL_S1_MAX_WIDTH_CM));
    setHeightCm((prev) => Math.min(prev, XTOOL_S1_MAX_HEIGHT_CM));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError('');

    if (!isSignedIn) {
      setSubmitError('Please sign in with Google before submitting your order.');
      return;
    }

    if (!isAdmin && activeOrders.length >= MAX_ACTIVE_ORDERS_PER_USER) {
      setSubmitError(
        `You already have ${MAX_ACTIVE_ORDERS_PER_USER} active orders in progress (3D Print & Laser combined). Wait until one is picked up or cancelled, or submit a Special Request.`
      );
      return;
    }

    const validation = validateLaserOrderInput({
      projectTitle,
      fileName,
      material: activeMaterial,
      bringOwnItem: isByoItem,
      bringOwnIsWood,
      byoItemDescription,
      stainSelected: applyStain,
      stainOption: activeStain,
      mode,
      widthCm,
      heightCm,
      quantity,
      customerName,
      customerEmail,
    });

    if (!validation.valid) {
      setErrors(validation.errors);
      return;
    }

    if (!isByoItem && !activeMaterial) return;
    setErrors({});
    setSubmitting(true);
    try {
      const stainSuffix = applyStain && activeStain ? ` · Stain: ${activeStain.name}` : '';
      const specsSummary = isStainOnly
        ? `Stain Only (${widthCm} × ${heightCm} cm)${stainSuffix}`.slice(0, 200)
        : `${widthCm} × ${heightCm} cm · ${dpi} · ${passes} pass${passes > 1 ? 'es' : ''}${
            mode !== 'Engrave Only' ? ` · ${cutPerimeterCm}cm cut` : ''
          }${stainSuffix}`.slice(0, 200);
      await onSubmitOrder({
        projectTitle: projectTitle.trim(),
        fileName: isStainOnly ? undefined : fileName.trim() || undefined,
        fileSizeKb: isStainOnly ? undefined : fileSizeKb,
        material: activeMaterial,
        bringOwnItem: isByoItem,
        byoItemDescription: isByoItem ? byoItemDescription.trim() : undefined,
        laserMode: mode,
        stainId: applyStain && activeStain ? activeStain.id : undefined,
        stainLabel:
          applyStain && activeStain ? `${activeStain.name} (${activeStain.tone})` : undefined,
        quantity,
        rushOrder,
        paymentMethod,
        specsSummary,
        notes: notes.trim(),
        unitPrice: quote.unitPrice,
        totalPrice: quote.totalPrice,
        customerName: customerName.trim(),
        customerEmail: customerEmail.trim(),
      });
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to submit your order right now.');
    } finally {
      setSubmitting(false);
    }
  };

  const isBlankSelected = !isByoItem && isLaserBlankItem(activeMaterial);
  const effectiveBed = getEffectiveLaserBedSize(activeMaterial, isByoItem);
  const bedWidth = effectiveBed.widthCm;
  const bedHeight = effectiveBed.heightCm;
  const previewWidthPct = Math.min(100, Math.max(8, (widthCm / bedWidth) * 100));
  const previewHeightPct = Math.min(100, Math.max(8, (heightCm / bedHeight) * 100));
  const stainRate = pricing.stainPricePerItem ?? 3;

  return (
    <div className="space-y-12">
      {/* Laser Studio Hero Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-6 bg-white border border-[#E2E2DF] rounded-xl p-8 sm:p-10 flex flex-col justify-between">
          <div className="space-y-4">
            <p className="text-xs font-medium tracking-wide text-[#C2410C]">
              xTool S1 Laser Engraver &amp; Cutter Studio
            </p>
            <h1 className="text-3xl sm:text-[2.5rem] font-semibold tracking-tight leading-[1.12] text-[#18181B] text-balance">
              Precision laser engraving and sheet cutting on walnut, birch, acrylic, and slate using our xTool S1.
            </h1>
            <p className="text-base text-[#52525B] leading-relaxed max-w-[54ch]">
              Upload vector SVG, DXF, or PNG artwork, preview your piece footprint directly on the xTool S1 bed ({XTOOL_S1_MAX_WIDTH_CM} × {XTOOL_S1_MAX_HEIGHT_CM} cm max), or bring your own item at a flat per-item rate.
            </p>
          </div>
          <div className="pt-6 mt-6 border-t border-[#EFEFED] flex flex-wrap items-center gap-3 text-xs text-[#52525B]">
            <span>xTool S1 Enclosed Laser</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              Bed Max {XTOOL_S1_MAX_WIDTH_CM} × {XTOOL_S1_MAX_HEIGHT_CM} cm
            </span>
            <span aria-hidden="true">·</span>
            <span>300 / 600 DPI Raster Engraving</span>
          </div>
        </div>

        <div className="lg:col-span-6 rounded-xl overflow-hidden border border-[#E2E2DF] bg-[#EFEFED] min-h-[260px]">
          {!imgFailed ? (
            <img
              src="/src/assets/images/laser_engraving_craft_1797426494727.jpg"
              alt="Precision laser-engraved walnut plaque and matte black cast acrylic geometric bracket"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover lg:h-full"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center">
              <Scissors className="w-10 h-10 text-[#52525B] mb-2" aria-hidden="true" />
              <p className="text-sm font-medium text-[#18181B]">Laser Engraving &amp; Cutting Studio</p>
            </div>
          )}
        </div>
      </section>

      {/* Main Configurator + Live Laser Quote */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <form onSubmit={handleSubmit} noValidate className="lg:col-span-8 space-y-8">
          {/* Artwork & Mode */}
          <div className="bg-white border border-[#E2E2DF] rounded-xl p-6 sm:p-8 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#EFEFED] pb-4">
              <h2 className="text-xl font-semibold text-[#18181B]">
                01. Artwork Upload &amp; Studio Service
              </h2>
              <div className="flex flex-wrap items-center gap-1 p-1 bg-[#EFEFED] rounded-lg">
                {LASER_MODES.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => handleSelectMode(m)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      mode === m
                        ? 'bg-white text-[#18181B] shadow-sm'
                        : 'text-[#52525B] hover:text-[#18181B]'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className={isStainOnly ? 'sm:col-span-2' : ''}>
                <label htmlFor="laser-project-title" className="block text-sm font-medium text-[#18181B] mb-1.5">
                  Project Title
                </label>
                <input
                  id="laser-project-title"
                  type="text"
                  value={projectTitle}
                  onChange={(e) => setProjectTitle(e.target.value)}
                  placeholder={
                    isStainOnly
                      ? 'e.g. Stain Pre-Cut Pine Keepsake Box'
                      : 'e.g. Engraved Walnut Studio Plaque'
                  }
                  className="w-full px-3.5 py-2.5 text-sm bg-[#F8F8F6] border border-[#D4D4D0] rounded-lg focus:outline-none focus:border-[#C2410C] focus:bg-white"
                />
                {errors.projectTitle && (
                  <p className="mt-1 text-xs text-[#DC2626]">{errors.projectTitle}</p>
                )}
              </div>

              {isStainOnly ? (
                <div className="sm:col-span-2 bg-[#FFF7ED]/70 border border-[#FDBA74] rounded-lg px-4 py-3 text-xs text-[#7C2D12]">
                  <p className="font-semibold text-[#18181B]">
                    Stain-Only Wood Drop-Off — No Artwork File Required
                  </p>
                  <p className="mt-0.5">
                    Bring your already-made wooden piece to <strong>{PICKUP_LOCATION_AND_HOURS}</strong> labeled with your ticket code. Charged at a flat{' '}
                    <strong className="font-mono tabular-nums">{formatCurrency(stainRate)}</strong> per item.
                  </p>
                </div>
              ) : (
                <div>
                  <div className="relative flex items-center gap-1.5 mb-1.5">
                    <span className="text-sm font-medium text-[#18181B]">
                      Vector / Image File (.svg, .dxf, .png, .pdf)
                    </span>
                    <span className="inline-flex items-center" data-vector-help="true">
                      <button
                        type="button"
                        onClick={() => setVectorHelpOpen((prev) => !prev)}
                        aria-label="What is a Vector file?"
                        aria-expanded={vectorHelpOpen}
                        aria-controls="laser-vector-help-popover"
                        className={`w-[18px] h-[18px] rounded-full border inline-flex items-center justify-center text-[11px] font-semibold leading-none transition-colors ${
                          vectorHelpOpen
                            ? 'border-[#C2410C] bg-[#C2410C] text-white'
                            : 'border-[#71717A] text-[#52525B] hover:border-[#C2410C] hover:text-[#C2410C]'
                        }`}
                      >
                        ?
                      </button>

                      {vectorHelpOpen && (
                        <div
                          id="laser-vector-help-popover"
                          role="dialog"
                          aria-label="Vector vs Image files for laser cutting and engraving"
                          className="absolute left-0 top-full mt-2 z-30 w-80 max-w-[calc(100vw-3rem)] bg-white border border-[#D4D4D0] rounded-lg shadow-lg p-3.5 text-left space-y-2.5"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-xs font-semibold text-[#18181B] leading-snug">
                              What is a Vector file?
                            </p>
                            <button
                              type="button"
                              onClick={() => setVectorHelpOpen(false)}
                              aria-label="Close Vector help"
                              className="text-[#71717A] hover:text-[#18181B] shrink-0"
                            >
                              <X className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          </div>
                          <div className="space-y-2 text-xs text-[#52525B] leading-relaxed">
                            <p>
                              <strong className="text-[#18181B]">Vector (.svg, .dxf, .ai):</strong> Made of crisp mathematical paths instead of pixels, so lines never blur when resized. Required for <strong className="text-[#18181B]">Cut Only</strong> or <strong className="text-[#18181B]">Engrave + Cut</strong> outlines, and best for clean logos and text.
                            </p>
                            <p>
                              <strong className="text-[#18181B]">Image / Raster (.png, photo .pdf):</strong> Pixel graphics great for <strong className="text-[#18181B]">Engrave Only</strong> artwork, portraits, and studio blanks like leather, metal, or wood keychains.
                            </p>
                          </div>
                          {onNavigateToHelp && (
                            <div className="pt-2 border-t border-[#EFEFED]">
                              <button
                                type="button"
                                onClick={() => {
                                  setVectorHelpOpen(false);
                                  onNavigateToHelp('vector');
                                }}
                                className="inline-flex items-center gap-1 text-xs font-medium text-[#C2410C] hover:text-[#9A3412] transition-colors"
                              >
                                <span>See Vector &amp; File Guide in Help</span>
                                <ArrowRight className="w-3 h-3" aria-hidden="true" />
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </span>
                  </div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".svg,.dxf,.png,.pdf,.ai"
                    onChange={handleFileChange}
                    className="sr-only"
                    id="laser-file-upload"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full px-3.5 py-2.5 text-sm text-left bg-[#F8F8F6] border border-dashed border-[#A1A1AA] rounded-lg hover:border-[#18181B] hover:bg-[#EFEFED] transition-colors flex items-center justify-between gap-2"
                  >
                    <span className="truncate text-[#52525B]">
                      {fileName ? `${fileName}${fileSizeKb ? ` (${fileSizeKb} KB)` : ''}` : 'Upload SVG, DXF, PNG, or PDF'}
                    </span>
                    <Upload className="w-4 h-4 text-[#18181B] shrink-0" aria-hidden="true" />
                  </button>
                  {errors.designSource && (
                    <p className="mt-1 text-xs text-[#DC2626]">{errors.designSource}</p>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Laser Material Selector + Bring Your Own Item + Wood Stain Finishes */}
          <div className="bg-white border border-[#E2E2DF] rounded-xl p-6 sm:p-8 space-y-6">
            <div className="border-b border-[#EFEFED] pb-4 flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <h2 className="text-xl font-semibold text-[#18181B]">
                  {isStainOnly
                    ? '02. Describe Your Wood Piece & Pick a Stain'
                    : '02. Choose Sheet, Blank, or Bring Your Own Item'}
                </h2>
                <p className="text-xs text-[#52525B] mt-1">
                  {isStainOnly
                    ? `Drop off your wooden piece at ${PICKUP_LOCATION_AND_HOURS}`
                    : `Sized for our xTool S1 working area (${XTOOL_S1_MAX_WIDTH_CM} × ${XTOOL_S1_MAX_HEIGHT_CM} cm max)`}
                </p>
              </div>
              {isStainOnly && (
                <button
                  type="button"
                  onClick={() => handleSelectMode('Engrave + Cut')}
                  className="text-xs font-medium text-[#C2410C] hover:underline whitespace-nowrap"
                >
                  Need laser cutting or engraving too?
                </button>
              )}
            </div>

            {!isStainOnly && (
              <div className="space-y-6">
                {inStockSheets.length > 0 && (
                  <div className="space-y-2.5">
                    <h3 className="text-xs font-medium tracking-wide text-[#52525B]">
                      Studio Sheet Stock (Sized to Your Piece)
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {inStockSheets.map((mat) => {
                        const isSelected = !isByoItem && activeMaterial?.id === mat.id;
                        const matBed = getEffectiveLaserBedSize(mat, false);
                        return (
                          <button
                            key={mat.id}
                            type="button"
                            onClick={() => handleSelectMaterial(mat)}
                            aria-pressed={isSelected}
                            className={`p-4 rounded-lg border text-left transition-all flex items-start gap-3.5 ${
                              isSelected
                                ? 'border-[#C2410C] bg-[#FFF7ED]/50 ring-1 ring-[#C2410C]'
                                : 'border-[#E2E2DF] bg-[#F8F8F6] hover:border-[#A1A1AA]'
                            }`}
                          >
                            <span
                              className="w-7 h-7 rounded-md border border-black/15 shrink-0 mt-0.5"
                              style={{ backgroundColor: mat.swatchHex }}
                              aria-hidden="true"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-baseline justify-between gap-2">
                                <span className="text-sm font-semibold text-[#18181B] truncate">
                                  {mat.name}
                                </span>
                                <span className="text-xs font-mono tabular-nums text-[#18181B] shrink-0">
                                  ${mat.pricePerSheet}/sheet
                                </span>
                              </div>
                              <p className="text-xs text-[#52525B] mt-1">
                                {mat.colorName ? `${mat.colorName} · ` : ''}
                                {mat.thicknessMm}mm {mat.category} · {matBed.widthCm}×{matBed.heightCm}cm · {mat.stockSheets} left
                              </p>
                              <p className="text-xs text-[#71717A] mt-0.5">
                                {mat.supportsEngrave && mat.supportsCut
                                  ? 'Cut & Engrave'
                                  : mat.supportsEngrave
                                    ? 'Engrave Only'
                                    : 'Cut Only'}
                                {isLaserMaterialStainEligible(mat, false) ? ' · Stainable' : ''}
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="space-y-2.5">
                  <h3 className="text-xs font-medium tracking-wide text-[#52525B]">
                    Studio Blanks, Keychains &amp; Bring Your Own
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {inStockBlanks.map((mat) => {
                      const isSelected = !isByoItem && activeMaterial?.id === mat.id;
                      const matBed = getEffectiveLaserBedSize(mat, false);
                      return (
                        <button
                          key={mat.id}
                          type="button"
                          onClick={() => handleSelectMaterial(mat)}
                          aria-pressed={isSelected}
                          className={`p-4 rounded-lg border text-left transition-all flex items-start gap-3.5 ${
                            isSelected
                              ? 'border-[#C2410C] bg-[#FFF7ED]/50 ring-1 ring-[#C2410C]'
                              : 'border-[#E2E2DF] bg-[#F8F8F6] hover:border-[#A1A1AA]'
                          }`}
                        >
                          <span
                            className="w-7 h-7 rounded-md border border-black/15 shrink-0 mt-0.5"
                            style={{ backgroundColor: mat.swatchHex }}
                            aria-hidden="true"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-baseline justify-between gap-2">
                              <span className="text-sm font-semibold text-[#18181B] truncate">
                                {mat.name}
                              </span>
                              <span className="text-xs font-mono tabular-nums text-[#18181B] shrink-0">
                                {formatCurrency(mat.pricePerSheet)}/item
                              </span>
                            </div>
                            <p className="text-xs text-[#52525B] mt-1">
                              {mat.colorName ? `${mat.colorName} · ` : ''}
                              {mat.category} · {matBed.widthCm}×{matBed.heightCm}cm blank · {mat.stockSheets} left
                            </p>
                            <p className="text-xs text-[#71717A] mt-0.5">
                              {mat.supportsEngrave && mat.supportsCut
                                ? 'Cut & Engrave'
                                : mat.supportsEngrave
                                  ? 'Engrave Only'
                                  : 'Cut Only'}
                              {isLaserMaterialStainEligible(mat, false) ? ' · Stainable' : ''}
                            </p>
                          </div>
                        </button>
                      );
                    })}

                    {/* Bring Your Own Item Card */}
                    <button
                      type="button"
                      onClick={handleSelectByoItem}
                      aria-pressed={isByoItem}
                      className={`p-4 rounded-lg border text-left transition-all flex items-start gap-3.5 ${
                        isByoItem
                          ? 'border-[#C2410C] bg-[#FFF7ED]/60 ring-1 ring-[#C2410C]'
                          : 'border-dashed border-[#A1A1AA] bg-[#F8F8F6] hover:border-[#C2410C]'
                      }`}
                    >
                      <span
                        className="w-7 h-7 rounded-md border border-dashed border-[#C2410C] bg-[#FFF7ED] text-[#C2410C] shrink-0 mt-0.5 flex items-center justify-center"
                        aria-hidden="true"
                      >
                        <Plus className="w-4 h-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="text-sm font-semibold text-[#18181B] truncate">
                            Bring Your Own Item
                          </span>
                          <span className="text-xs font-mono tabular-nums text-[#18181B] shrink-0">
                            {formatCurrency(pricing.byoItemPrice ?? 5)}/item
                          </span>
                        </div>
                        <p className="text-xs text-[#52525B] mt-1">
                          Flat rate per item · Max {XTOOL_S1_MAX_WIDTH_CM}×{XTOOL_S1_MAX_HEIGHT_CM}cm
                        </p>
                        <div className="flex items-center justify-between gap-2 mt-0.5">
                          <p className="text-xs text-[#71717A]">Engrave or cut your own blank</p>
                          {isByoItem && (
                            <span className="text-[11px] font-mono font-semibold text-[#C2410C] shrink-0">
                              Active
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {isByoItem && (
              <div className="bg-[#FFF7ED]/70 border border-[#FDBA74] rounded-lg p-4 space-y-3">
                <div className="space-y-1 text-xs text-[#7C2D12]">
                  <p className="font-semibold text-[#18181B]">
                    {isStainOnly
                      ? `Bring Your Own Wood Item (Stain Only) — ${formatCurrency(stainRate)} per item`
                      : `Bring Your Own Item — Flat ${formatCurrency(pricing.byoItemPrice ?? 5)} per item`}
                  </p>
                  <p>
                    Drop off your item at <strong>{PICKUP_LOCATION_AND_HOURS}</strong> labeled with your ticket code after submitting.
                  </p>
                </div>
                <div>
                  <label
                    htmlFor="laser-byo-item-desc"
                    className="block text-xs font-medium text-[#18181B] mb-1"
                  >
                    {isStainOnly ? 'What wood item are you dropping off?' : 'What item are you bringing?'}
                  </label>
                  <input
                    id="laser-byo-item-desc"
                    type="text"
                    maxLength={80}
                    value={byoItemDescription}
                    onChange={(e) => {
                      setByoItemDescription(e.target.value);
                      setErrors((prev) => ({ ...prev, material: '' }));
                    }}
                    placeholder={
                      isStainOnly
                        ? 'e.g. Pre-cut pine sign, wooden jewelry box, oak coaster set'
                        : 'e.g. Wooden cutting board, Yeti tumbler, leather notebook'
                    }
                    className="w-full px-3.5 py-2 text-sm bg-white border border-[#D4D4D0] rounded-lg focus:outline-none focus:border-[#C2410C]"
                  />
                </div>
                {!isStainOnly && (
                  <label className="inline-flex items-center gap-2 cursor-pointer select-none text-xs text-[#18181B]">
                    <input
                      type="checkbox"
                      checked={bringOwnIsWood}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setBringOwnIsWood(checked);
                        if (!checked) {
                          setStainEnabled(false);
                        }
                      }}
                      className="w-4 h-4 accent-[#C2410C] rounded"
                    />
                    <span>My item is wood (eligible for wood staining add-on)</span>
                  </label>
                )}
              </div>
            )}

            {errors.material && <p className="text-xs text-[#DC2626]">{errors.material}</p>}
            {errors.mode && <p className="text-xs text-[#DC2626]">{errors.mode}</p>}

            {/* Wood Staining Add-On / Finish Swatches (Laser Wood & BYO Wood Only) */}
            {stainEligible && (
              <div className="pt-5 border-t border-[#EFEFED] space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-base font-semibold text-[#18181B] flex items-center gap-2">
                      <Brush className="w-4 h-4 text-[#C2410C]" aria-hidden="true" />
                      <span>Wood Stain &amp; Finish</span>
                    </h3>
                    <p className="text-xs text-[#52525B] mt-0.5">
                      {isStainOnly
                        ? `Choose a stain finish for your dropped-off wood item (${formatCurrency(stainRate)}/item).`
                        : `Hand-applied wood stain finish (+${formatCurrency(stainRate)} per item) for wood projects.`}
                    </p>
                  </div>

                  {!isStainOnly && (
                    <label className="inline-flex items-center gap-2.5 cursor-pointer select-none bg-[#F8F8F6] border border-[#D4D4D0] rounded-lg px-3.5 py-2 hover:border-[#C2410C] transition-colors">
                      <input
                        type="checkbox"
                        checked={stainEnabled}
                        onChange={(e) => {
                          setStainEnabled(e.target.checked);
                          setErrors((prev) => ({ ...prev, stain: '' }));
                        }}
                        className="w-4 h-4 accent-[#C2410C] rounded"
                      />
                      <span className="text-xs font-semibold text-[#18181B] whitespace-nowrap">
                        Add Wood Stain (+{formatCurrency(stainRate)}/item)
                      </span>
                    </label>
                  )}
                </div>

                {applyStain && (
                  <div className="space-y-2.5">
                    {inStockStains.length === 0 ? (
                      <p className="text-xs text-[#DC2626]">
                        No wood stain finishes are marked in stock right now. Check back soon or update Studio Inventory.
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                        {inStockStains.map((stain) => {
                          const selected = activeStain?.id === stain.id;
                          return (
                            <button
                              key={stain.id}
                              type="button"
                              onClick={() => {
                                setSelectedStainId(stain.id);
                                setErrors((prev) => ({ ...prev, stain: '' }));
                              }}
                              aria-pressed={selected}
                              className={`p-3 rounded-lg border text-left transition-all flex items-start gap-3 ${
                                selected
                                  ? 'border-[#C2410C] bg-[#FFF7ED]/60 ring-1 ring-[#C2410C]'
                                  : 'border-[#E2E2DF] bg-[#F8F8F6] hover:border-[#A1A1AA]'
                              }`}
                            >
                              <span
                                className="w-7 h-7 rounded-md border border-black/20 shrink-0 mt-0.5 shadow-inner"
                                style={{ backgroundColor: stain.swatchHex }}
                                aria-hidden="true"
                              />
                              <div className="min-w-0 flex-1">
                                <div className="flex items-baseline justify-between gap-2">
                                  <span className="text-sm font-semibold text-[#18181B] truncate">
                                    {stain.name}
                                  </span>
                                  {selected && (
                                    <span className="text-[11px] font-mono font-semibold text-[#C2410C] shrink-0">
                                      Selected
                                    </span>
                                  )}
                                </div>
                                <p className="text-xs text-[#52525B] mt-0.5">
                                  {stain.tone} tone
                                </p>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                    {activeStain?.notes && (
                      <p className="text-xs text-[#52525B]">
                        <span className="font-medium text-[#18181B]">{activeStain.name}:</span>{' '}
                        {activeStain.notes}
                      </p>
                    )}
                  </div>
                )}

                {errors.stain && <p className="text-xs text-[#DC2626]">{errors.stain}</p>}
              </div>
            )}
          </div>

          {/* Dimensions & Bed Preview */}
          <div className="bg-white border border-[#E2E2DF] rounded-xl p-6 sm:p-8 space-y-6">
            <h2 className="text-xl font-semibold text-[#18181B] border-b border-[#EFEFED] pb-4">
              {isStainOnly
                ? '03. Item Size, Quantity & Contact'
                : '03. Dimensions, Passes & Contact'}
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
              <div className="md:col-span-7 space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="laser-width" className="block text-sm font-medium text-[#18181B] mb-1.5">
                      Width (cm · max {bedWidth})
                    </label>
                    <input
                      id="laser-width"
                      type="number"
                      step="0.1"
                      min={1}
                      max={bedWidth}
                      value={widthCm}
                      onChange={(e) => setWidthCm(Number(e.target.value))}
                      className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-[#F8F8F6] border border-[#D4D4D0] rounded-lg focus:outline-none focus:border-[#C2410C] focus:bg-white"
                    />
                  </div>
                  <div>
                    <label htmlFor="laser-height" className="block text-sm font-medium text-[#18181B] mb-1.5">
                      Height (cm · max {bedHeight})
                    </label>
                    <input
                      id="laser-height"
                      type="number"
                      step="0.1"
                      min={1}
                      max={bedHeight}
                      value={heightCm}
                      onChange={(e) => setHeightCm(Number(e.target.value))}
                      className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-[#F8F8F6] border border-[#D4D4D0] rounded-lg focus:outline-none focus:border-[#C2410C] focus:bg-white"
                    />
                  </div>
                </div>

                {errors.dimensions && (
                  <p className="text-xs text-[#DC2626]">{errors.dimensions}</p>
                )}

                {!isStainOnly && (
                  <div className="grid grid-cols-2 gap-4">
                    {mode !== 'Cut Only' && (
                      <div>
                        <label htmlFor="laser-coverage" className="block text-sm font-medium text-[#18181B] mb-1.5">
                          Engrave Coverage (%)
                        </label>
                        <input
                          id="laser-coverage"
                          type="number"
                          min={5}
                          max={100}
                          value={engraveCoveragePct}
                          onChange={(e) => setEngraveCoveragePct(Number(e.target.value))}
                          className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-[#F8F8F6] border border-[#D4D4D0] rounded-lg focus:outline-none focus:border-[#C2410C] focus:bg-white"
                        />
                      </div>
                    )}

                    {mode !== 'Engrave Only' && (
                      <div>
                        <label htmlFor="laser-cut-len" className="block text-sm font-medium text-[#18181B] mb-1.5">
                          Cut Path Length (cm)
                        </label>
                        <input
                          id="laser-cut-len"
                          type="number"
                          min={1}
                          max={2000}
                          value={cutPerimeterCm}
                          onChange={(e) => setCutPerimeterCm(Number(e.target.value))}
                          className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-[#F8F8F6] border border-[#D4D4D0] rounded-lg focus:outline-none focus:border-[#C2410C] focus:bg-white"
                        />
                      </div>
                    )}
                  </div>
                )}

                <div className={`grid ${isStainOnly ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-3'} gap-4`}>
                  {!isStainOnly && (
                    <>
                      <div>
                        <label htmlFor="laser-dpi" className="block text-sm font-medium text-[#18181B] mb-1.5">
                          Resolution
                        </label>
                        <select
                          id="laser-dpi"
                          value={dpi}
                          onChange={(e) => setDpi(e.target.value as LaserDpi)}
                          className="w-full px-3 py-2.5 text-sm bg-[#F8F8F6] border border-[#D4D4D0] rounded-lg focus:outline-none focus:border-[#C2410C] focus:bg-white"
                        >
                          <option value="300 DPI Standard">300 DPI</option>
                          <option value="600 DPI Photo">600 DPI Photo</option>
                        </select>
                      </div>

                      <div>
                        <label htmlFor="laser-passes" className="block text-sm font-medium text-[#18181B] mb-1.5">
                          Passes
                        </label>
                        <input
                          id="laser-passes"
                          type="number"
                          min={1}
                          max={6}
                          value={passes}
                          onChange={(e) => setPasses(Math.max(1, Math.min(6, Number(e.target.value) || 1)))}
                          className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-[#F8F8F6] border border-[#D4D4D0] rounded-lg focus:outline-none focus:border-[#C2410C] focus:bg-white"
                        />
                      </div>
                    </>
                  )}

                  <div>
                    <label htmlFor="laser-qty" className="block text-sm font-medium text-[#18181B] mb-1.5">
                      Quantity
                    </label>
                    <input
                      id="laser-qty"
                      type="number"
                      min={1}
                      max={1000}
                      value={quantity}
                      onChange={(e) => setQuantity(Math.max(1, Math.floor(Number(e.target.value) || 1)))}
                      className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-[#F8F8F6] border border-[#D4D4D0] rounded-lg focus:outline-none focus:border-[#C2410C] focus:bg-white"
                    />
                  </div>
                </div>
              </div>

              {/* xTool S1 Bed Footprint Preview */}
              <div className="md:col-span-5 bg-[#F8F8F6] border border-[#E2E2DF] rounded-lg p-4 space-y-2.5">
                <div className="flex items-center justify-between text-xs text-[#52525B]">
                  <span className="inline-flex items-center gap-1.5 font-medium text-[#18181B]">
                    <Layers className="w-3.5 h-3.5" aria-hidden="true" />
                    xTool S1 Bed
                  </span>
                  <span className="font-mono tabular-nums">
                    {bedWidth} × {bedHeight} cm
                  </span>
                </div>
                <div
                  className="w-full bg-white border border-[#D4D4D0] rounded p-2 flex items-start justify-start relative overflow-hidden"
                  style={{ aspectRatio: `${bedWidth} / ${bedHeight}` }}
                >
                  <div
                    className="border-2 border-[#C2410C] bg-[#C2410C]/10 rounded-sm flex items-center justify-center transition-all duration-150"
                    style={{
                      width: `${previewWidthPct}%`,
                      height: `${previewHeightPct}%`,
                    }}
                  >
                    <span className="text-[11px] font-mono tabular-nums text-[#9A3412] px-1 truncate">
                      {widthCm}×{heightCm}cm
                    </span>
                  </div>
                </div>
                <p className="text-xs text-[#52525B] font-mono tabular-nums">
                  {isByoItem
                    ? `Area ${(widthCm * heightCm).toFixed(1)} cm² · Fits xTool S1 (${XTOOL_S1_MAX_WIDTH_CM}×${XTOOL_S1_MAX_HEIGHT_CM}cm)`
                    : isBlankSelected
                      ? `Design ${(widthCm * heightCm).toFixed(1)} cm² · Blank max ${bedWidth}×${bedHeight}cm`
                      : `Area ${(widthCm * heightCm).toFixed(0)} cm² · ~${quote.sheetSharePct}% of bed`}
                </p>
              </div>
            </div>

            <div className="pt-2 flex items-center gap-2">
              <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rushOrder}
                  onChange={(e) => setRushOrder(e.target.checked)}
                  className="w-4 h-4 accent-[#C2410C] rounded"
                />
                <span className="text-sm font-medium text-[#18181B]">
                  24h Rush Laser Turnaround (×{pricing.rushMultiplier.toFixed(2)})
                </span>
              </label>
              <RushHelpTip />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-[#EFEFED]">
              <div>
                <label htmlFor="laser-customer-name" className="block text-sm font-medium text-[#18181B] mb-1.5">
                  Customer Name
                </label>
                <input
                  id="laser-customer-name"
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Jordan Lee"
                  className="w-full px-3.5 py-2.5 text-sm bg-[#F8F8F6] border border-[#D4D4D0] rounded-lg focus:outline-none focus:border-[#C2410C] focus:bg-white"
                />
                {errors.customerName && (
                  <p className="mt-1 text-xs text-[#DC2626]">{errors.customerName}</p>
                )}
              </div>

              <div>
                <label htmlFor="laser-customer-email" className="block text-sm font-medium text-[#18181B] mb-1.5">
                  Customer Email
                </label>
                <input
                  id="laser-customer-email"
                  type="email"
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  placeholder="jordan@example.com"
                  className="w-full px-3.5 py-2.5 text-sm bg-[#F8F8F6] border border-[#D4D4D0] rounded-lg focus:outline-none focus:border-[#C2410C] focus:bg-white"
                />
                {errors.customerEmail && (
                  <p className="mt-1 text-xs text-[#DC2626]">{errors.customerEmail}</p>
                )}
              </div>
            </div>

            <div>
              <label htmlFor="laser-notes" className="block text-sm font-medium text-[#18181B] mb-1.5">
                Laser Alignment &amp; Masking Notes (Optional)
              </label>
              <textarea
                id="laser-notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Pre-mask walnut surface, center artwork 1cm from edges."
                className="w-full px-3.5 py-2.5 text-sm bg-[#F8F8F6] border border-[#D4D4D0] rounded-lg focus:outline-none focus:border-[#C2410C] focus:bg-white"
              />
            </div>
          </div>

          <OrderSubmitBar
            paymentMethod={paymentMethod}
            onChangePaymentMethod={setPaymentMethod}
            totalPrice={quote.totalPrice}
            submitting={submitting}
            submitLabel="Submit Laser Order"
            submittingLabel="Submitting Laser Order..."
            isSignedIn={isSignedIn}
            isEmailVerified={isEmailVerified}
            isAdmin={isAdmin}
            onSignIn={onSignIn}
            activeOrders={activeOrders}
            onNavigateToTracker={onNavigateToTracker}
            onNavigateToSpecialRequests={onNavigateToSpecialRequests}
            submitError={submitError}
          />
        </form>

        {/* Contiguous Right-Column Laser Quote */}
        <aside className="lg:col-span-4 lg:sticky lg:top-24 bg-white border border-[#E2E2DF] rounded-xl p-6 space-y-5">
          <div className="border-b border-[#EFEFED] pb-4">
            <h2 className="text-lg font-semibold text-[#18181B]">Live Laser Quote</h2>
            <p className="text-xs text-[#52525B] mt-1">
              {isStainOnly
                ? 'Flat per-item staining rate for BYO wood drop-off'
                : isByoItem
                  ? 'Flat per-item rate for Bring Your Own Item'
                  : isBlankSelected
                    ? 'Flat per-item studio blank + laser engraving/cutting rate'
                    : 'Calculated from active laser engraving & cutting rates'}
            </p>
          </div>

          <div className="space-y-3 text-sm">
            <div className="flex justify-between gap-2">
              <span className="text-[#52525B]">Material</span>
              <span className="font-medium text-[#18181B] text-right">
                {isStainOnly
                  ? `Stain-Only: ${byoItemDescription.trim() || 'Your Wood Piece'}`
                  : isByoItem
                    ? `BYO: ${byoItemDescription.trim() || 'Your Own Item'}`
                    : activeMaterial
                      ? activeMaterial.colorName
                        ? `${activeMaterial.name} · ${activeMaterial.colorName}`
                        : activeMaterial.name
                      : 'None'}
              </span>
            </div>
            {isStainOnly ? (
              <div className="flex justify-between gap-2">
                <span className="text-[#52525B]">
                  Wood Stain ({activeStain?.name || 'Select Finish'} · {quantity} × {formatCurrency(quote.stainCostPerUnit)})
                </span>
                <span className="font-mono tabular-nums text-[#18181B]">
                  {formatCurrency(quote.stainCostPerUnit * quantity)}
                </span>
              </div>
            ) : isByoItem ? (
              <>
                <div className="flex justify-between gap-2">
                  <span className="text-[#52525B]">
                    BYO Flat Rate ({quantity} × {formatCurrency(pricing.byoItemPrice ?? 5)})
                  </span>
                  <span className="font-mono tabular-nums text-[#18181B]">
                    {formatCurrency(quote.materialCostPerUnit * quantity)}
                  </span>
                </div>
                {quote.stainCostPerUnit > 0 && (
                  <div className="flex justify-between gap-2">
                    <span className="text-[#52525B]">
                      Wood Stain ({activeStain?.name || 'Finish'} · {quantity} × {formatCurrency(quote.stainCostPerUnit)})
                    </span>
                    <span className="font-mono tabular-nums text-[#18181B]">
                      {formatCurrency(quote.stainCostPerUnit * quantity)}
                    </span>
                  </div>
                )}
              </>
            ) : (
              <>
                <div className="flex justify-between gap-2">
                  <span className="text-[#52525B]">
                    {quote.isBlankItem || isBlankSelected
                      ? `Studio Blank (${quantity} × ${formatCurrency(quote.materialCostPerUnit)})`
                      : `Stock Allocation (~${quote.sheetSharePct}%/unit)`}
                  </span>
                  <span className="font-mono tabular-nums text-[#18181B]">
                    {formatCurrency(quote.materialCostPerUnit * quantity)}
                  </span>
                </div>
                {quote.engraveCostPerUnit > 0 && (
                  <div className="flex justify-between gap-2">
                    <span className="text-[#52525B]">Engraving ({engraveCoveragePct}% · {dpi.split(' ')[0]})</span>
                    <span className="font-mono tabular-nums text-[#18181B]">
                      {formatCurrency(quote.engraveCostPerUnit * quantity)}
                    </span>
                  </div>
                )}
                {quote.cutCostPerUnit > 0 && (
                  <div className="flex justify-between gap-2">
                    <span className="text-[#52525B]">Vector Cut ({cutPerimeterCm} cm)</span>
                    <span className="font-mono tabular-nums text-[#18181B]">
                      {formatCurrency(quote.cutCostPerUnit * quantity)}
                    </span>
                  </div>
                )}
                {quote.stainCostPerUnit > 0 && (
                  <div className="flex justify-between gap-2">
                    <span className="text-[#52525B]">
                      Wood Stain ({activeStain?.name || 'Finish'} · {quantity} × {formatCurrency(quote.stainCostPerUnit)})
                    </span>
                    <span className="font-mono tabular-nums text-[#18181B]">
                      {formatCurrency(quote.stainCostPerUnit * quantity)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between gap-2">
                  <span className="text-[#52525B]">Alignment &amp; Focus Setup</span>
                  <span className="font-mono tabular-nums text-[#18181B]">
                    {formatCurrency(quote.setupFee)}
                  </span>
                </div>
              </>
            )}
            {quote.rushFeeTotal > 0 && (
              <div className="flex justify-between gap-2 text-[#C2410C]">
                <span>24h Rush Priority</span>
                <span className="font-mono tabular-nums">+{formatCurrency(quote.rushFeeTotal)}</span>
              </div>
            )}
            {quote.discountAmount > 0 && (
              <div className="flex justify-between gap-2 text-[#16A34A]">
                <span>Bulk Discount ({quote.discountPct}%)</span>
                <span className="font-mono tabular-nums">-{formatCurrency(quote.discountAmount)}</span>
              </div>
            )}
          </div>

          <div className="pt-4 border-t border-[#E2E2DF] space-y-1.5">
            <div className="flex items-baseline justify-between">
              <span className="text-sm font-medium text-[#52525B]">Estimated Total</span>
              <span className="text-2xl font-semibold font-mono tabular-nums text-[#18181B]">
                {formatCurrency(quote.totalPrice)}
              </span>
            </div>
            <div className="flex items-baseline justify-between text-xs text-[#52525B]">
              <span>Per unit ({quantity} {quantity === 1 ? 'piece' : 'pieces'})</span>
              <span className="font-mono tabular-nums">{formatCurrency(quote.unitPrice)}</span>
            </div>
            {!isByoItem && quote.totalPrice === pricing.minimumOrderTotal && (
              <p className="text-xs text-[#71717A] pt-1">
                Includes {formatCurrency(pricing.minimumOrderTotal)} minimum laser job fee.
              </p>
            )}
          </div>
        </aside>
      </section>
    </div>
  );
}
