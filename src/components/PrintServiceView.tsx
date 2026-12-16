import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  ExternalLink,
  FileBox,
  HelpCircle,
  Link2,
  Plus,
  Upload,
  X,
} from 'lucide-react';
import { FILAMENT_TYPE_GUIDES } from '../data/defaults';
import {
  MAX_FILAMENTS_PER_ORDER,
  PAYMENT_METHODS,
  PICKUP_ROOM_LABEL,
  PLA_TYPES,
  type PaymentMethod,
  type PlaType,
  type PrintMaterialItem,
  type PrintPricingConfig,
} from '../types/fabrication';
import {
  calculatePrintQuote,
  formatCurrency,
  getPlaGramRate,
  parseMakerWorldUrl,
  validatePrintOrderInput,
} from '../utils/fabricationLogic';

interface ByoFilamentSlot {
  id: string;
  plaType: PlaType;
  colorLabel: string;
}

interface PrintServiceViewProps {
  pricing: PrintPricingConfig;
  materials: PrintMaterialItem[];
  defaultCustomerName: string;
  defaultCustomerEmail: string;
  onSubmitOrder: (payload: {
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
  }) => Promise<string>;
  onNavigateToTracker: () => void;
  onNavigateToHelp: (section?: 'makerworld' | 'filaments') => void;
}

const SAMPLE_MAKERWORLD_MODELS = [
  {
    label: 'Gridfinity Desk Tray',
    url: 'https://makerworld.com/en/models/419283-modular-gridfinity-desk-tray',
    weightGrams: 145,
    printHours: 4.2,
  },
  {
    label: 'Under-Desk Headphone Hook',
    url: 'https://makerworld.com/en/models/590112-under-desk-headphone-clamp',
    weightGrams: 68,
    printHours: 2.1,
  },
  {
    label: 'Mechanical Keycap Tray',
    url: 'https://makerworld.com/en/models/842310-parametric-keycap-display',
    weightGrams: 210,
    printHours: 5.5,
  },
];

export function PrintServiceView({
  pricing,
  materials,
  defaultCustomerName,
  defaultCustomerEmail,
  onSubmitOrder,
  onNavigateToTracker,
  onNavigateToHelp,
}: PrintServiceViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const formSectionRef = useRef<HTMLDivElement | null>(null);

  const inStockMaterials = useMemo(
    () => materials.filter((m) => m.inStock && m.spoolCount > 0),
    [materials]
  );

  const availablePlaTypes = useMemo(
    () => PLA_TYPES.filter((type) => inStockMaterials.some((m) => m.plaType === type)),
    [inStockMaterials]
  );

  const [filamentSource, setFilamentSource] = useState<'studio' | 'byo'>('studio');
  const [selectedPlaFilter, setSelectedPlaFilter] = useState<'All' | PlaType>('All');
  const [selectedMaterialIds, setSelectedMaterialIds] = useState<string[]>(() =>
    inStockMaterials[0]?.id ? [inStockMaterials[0].id] : []
  );
  const [byoFilaments, setByoFilaments] = useState<ByoFilamentSlot[]>([
    { id: 'byo-slot-1', plaType: 'PLA Basic', colorLabel: '' },
  ]);
  const [byoCustomWeightsById, setByoCustomWeightsById] = useState<Record<string, number>>({});
  const [customWeightsById, setCustomWeightsById] = useState<Record<string, number>>({});
  const [showFilamentGuide, setShowFilamentGuide] = useState<boolean>(false);

  useEffect(() => {
    setSelectedMaterialIds((prev) => {
      const validIds = prev.filter((id) => inStockMaterials.some((m) => m.id === id));
      if (validIds.length > 0) return validIds;
      return inStockMaterials[0]?.id ? [inStockMaterials[0].id] : [];
    });
  }, [inStockMaterials]);

  const [makerWorldUrl, setMakerWorldUrl] = useState<string>('');
  const [projectTitle, setProjectTitle] = useState<string>('');
  const [fileName, setFileName] = useState<string>('');
  const [fileSizeKb, setFileSizeKb] = useState<number | undefined>(undefined);

  const [weightGrams, setWeightGrams] = useState<number>(120);
  const [printHours, setPrintHours] = useState<number>(3.5);
  const [quantity, setQuantity] = useState<number>(1);
  const [rushOrder, setRushOrder] = useState<boolean>(false);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Cash');

  const [customerName, setCustomerName] = useState<string>(defaultCustomerName);
  const [customerEmail, setCustomerEmail] = useState<string>(defaultCustomerEmail);

  useEffect(() => {
    if (defaultCustomerName && !customerName) setCustomerName(defaultCustomerName);
    if (defaultCustomerEmail && !customerEmail) setCustomerEmail(defaultCustomerEmail);
  }, [defaultCustomerName, defaultCustomerEmail, customerName, customerEmail]);
  const [notes, setNotes] = useState<string>('');

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [submittedTicket, setSubmittedTicket] = useState<{
    code: string;
    paymentMethod: PaymentMethod;
    totalPrice: number;
  } | null>(null);
  const [heroImgFailed, setHeroImgFailed] = useState<boolean>(false);
  const [openHelpId, setOpenHelpId] = useState<
    'filament-weight' | 'total-weight' | 'print-time' | null
  >(null);

  useEffect(() => {
    if (!openHelpId) return;
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && target.closest('[data-makerworld-help="true"]')) return;
      setOpenHelpId(null);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpenHelpId(null);
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [openHelpId]);

  const filteredMaterials = useMemo(() => {
    if (selectedPlaFilter === 'All') return inStockMaterials;
    return inStockMaterials.filter((m) => m.plaType === selectedPlaFilter);
  }, [inStockMaterials, selectedPlaFilter]);

  const selectedMaterials = useMemo(
    () =>
      selectedMaterialIds
        .map((id) => inStockMaterials.find((m) => m.id === id))
        .filter((m): m is PrintMaterialItem => Boolean(m)),
    [selectedMaterialIds, inStockMaterials]
  );

  const effectiveWeightsById = useMemo(() => {
    const map: Record<string, number> = {};
    if (filamentSource === 'byo') {
      if (byoFilaments.length === 0) return map;
      if (byoFilaments.length === 1) {
        map[byoFilaments[0].id] = Math.max(1, Math.round(weightGrams || 1));
        return map;
      }
      const hasAllCustom = byoFilaments.every(
        (b) => Number.isFinite(byoCustomWeightsById[b.id]) && byoCustomWeightsById[b.id] >= 1
      );
      if (hasAllCustom) {
        for (const b of byoFilaments) {
          map[b.id] = Math.max(1, Math.round(byoCustomWeightsById[b.id]));
        }
        return map;
      }
      const total = Math.max(byoFilaments.length, Math.round(weightGrams || 1));
      const base = Math.floor(total / byoFilaments.length);
      let remainder = total - base * byoFilaments.length;
      for (const b of byoFilaments) {
        map[b.id] = base + (remainder > 0 ? 1 : 0);
        if (remainder > 0) remainder -= 1;
      }
      return map;
    }

    if (selectedMaterials.length === 0) return map;
    if (selectedMaterials.length === 1) {
      map[selectedMaterials[0].id] = Math.max(1, Math.round(weightGrams || 1));
      return map;
    }

    const hasAllCustom = selectedMaterials.every(
      (m) => Number.isFinite(customWeightsById[m.id]) && customWeightsById[m.id] >= 1
    );
    if (hasAllCustom) {
      for (const m of selectedMaterials) {
        map[m.id] = Math.max(1, Math.round(customWeightsById[m.id]));
      }
      return map;
    }

    const total = Math.max(selectedMaterials.length, Math.round(weightGrams || 1));
    const base = Math.floor(total / selectedMaterials.length);
    let remainder = total - base * selectedMaterials.length;
    for (const m of selectedMaterials) {
      map[m.id] = base + (remainder > 0 ? 1 : 0);
      if (remainder > 0) remainder -= 1;
    }
    return map;
  }, [
    filamentSource,
    byoFilaments,
    byoCustomWeightsById,
    selectedMaterials,
    weightGrams,
    customWeightsById,
  ]);

  const effectiveTotalGrams = useMemo(() => {
    if (filamentSource === 'byo') {
      return byoFilaments.reduce((sum, b) => sum + (effectiveWeightsById[b.id] || 0), 0);
    }
    return selectedMaterials.reduce((sum, m) => sum + (effectiveWeightsById[m.id] || 0), 0);
  }, [filamentSource, byoFilaments, selectedMaterials, effectiveWeightsById]);

  const parsedMakerWorld = useMemo(() => parseMakerWorldUrl(makerWorldUrl), [makerWorldUrl]);

  const quote = useMemo(() => {
    const isByo = filamentSource === 'byo';
    const primaryType = isByo
      ? byoFilaments[0]?.plaType || 'PLA Basic'
      : selectedMaterials[0]?.plaType || 'PLA Basic';
    const filaments = isByo
      ? byoFilaments.map((b) => ({
          plaType: b.plaType,
          weightGrams: effectiveWeightsById[b.id] || 1,
        }))
      : selectedMaterials.length > 0
        ? selectedMaterials.map((m) => ({
            plaType: m.plaType,
            weightGrams: effectiveWeightsById[m.id] || 1,
          }))
        : [{ plaType: primaryType, weightGrams: Math.max(1, weightGrams || 1) }];

    return calculatePrintQuote(
      {
        plaType: primaryType,
        weightGrams: effectiveTotalGrams || weightGrams,
        filaments,
        bringOwnFilament: isByo,
        printHours,
        quantity,
        rushOrder,
      },
      pricing
    );
  }, [
    filamentSource,
    byoFilaments,
    selectedMaterials,
    effectiveWeightsById,
    effectiveTotalGrams,
    weightGrams,
    printHours,
    quantity,
    rushOrder,
    pricing,
  ]);

  const atFilamentLimit = selectedMaterialIds.length >= MAX_FILAMENTS_PER_ORDER;

  const toggleMaterial = (id: string) => {
    const isRemoving = selectedMaterialIds.includes(id);
    if (!isRemoving && selectedMaterialIds.length >= MAX_FILAMENTS_PER_ORDER) {
      setErrors((prev) => ({
        ...prev,
        material: `Maximum ${MAX_FILAMENTS_PER_ORDER} filament colors per order. Remove one to add another.`,
      }));
      return;
    }
    setCustomWeightsById({});
    setErrors((prev) => ({ ...prev, material: '' }));
    setSelectedMaterialIds((prev) => {
      if (prev.includes(id)) {
        return prev.filter((itemId) => itemId !== id);
      }
      if (prev.length >= MAX_FILAMENTS_PER_ORDER) {
        return prev;
      }
      return [...prev, id];
    });
  };

  const handleAddByoFilament = () => {
    if (byoFilaments.length >= MAX_FILAMENTS_PER_ORDER) return;
    setByoCustomWeightsById({});
    setErrors((prev) => ({ ...prev, material: '' }));
    setByoFilaments((prev) => [
      ...prev,
      {
        id: `byo-slot-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        plaType: 'PLA Basic',
        colorLabel: '',
      },
    ]);
  };

  const handleRemoveByoFilament = (id: string) => {
    if (byoFilaments.length <= 1) return;
    setByoCustomWeightsById({});
    setErrors((prev) => ({ ...prev, material: '' }));
    setByoFilaments((prev) => prev.filter((item) => item.id !== id));
  };

  const handleUpdateByoFilament = (
    id: string,
    patch: Partial<Pick<ByoFilamentSlot, 'plaType' | 'colorLabel'>>
  ) => {
    setErrors((prev) => ({ ...prev, material: '' }));
    setByoFilaments((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  };

  const handleTotalWeightChange = (val: number) => {
    setCustomWeightsById({});
    setByoCustomWeightsById({});
    setWeightGrams(val);
  };

  const handleFilamentWeightChange = (id: string, grams: number) => {
    const safeGrams = Math.max(1, Math.floor(Number.isFinite(grams) ? grams : 1));
    const nextMap: Record<string, number> = {};
    if (filamentSource === 'byo') {
      for (const b of byoFilaments) {
        nextMap[b.id] = b.id === id ? safeGrams : effectiveWeightsById[b.id] || 1;
      }
      const nextTotal = Object.values(nextMap).reduce((sum, g) => sum + g, 0);
      setByoCustomWeightsById(nextMap);
      setWeightGrams(nextTotal);
      return;
    }

    for (const m of selectedMaterials) {
      nextMap[m.id] = m.id === id ? safeGrams : effectiveWeightsById[m.id] || 1;
    }
    const nextTotal = Object.values(nextMap).reduce((sum, g) => sum + g, 0);
    setCustomWeightsById(nextMap);
    setWeightGrams(nextTotal);
  };

  const handleMakerWorldChange = (val: string) => {
    setMakerWorldUrl(val);
    const parsed = parseMakerWorldUrl(val);
    if (parsed.isValid && !projectTitle.trim()) {
      setProjectTitle(parsed.suggestedTitle);
    }
  };

  const handleLoadSample = (sample: (typeof SAMPLE_MAKERWORLD_MODELS)[number]) => {
    const parsed = parseMakerWorldUrl(sample.url);
    setMakerWorldUrl(sample.url);
    setProjectTitle(parsed.suggestedTitle);
    setCustomWeightsById({});
    setWeightGrams(sample.weightGrams);
    setPrintHours(sample.printHours);
    setErrors({});
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    setFileSizeKb(Math.max(1, Math.round(file.size / 1024)));
    if (!projectTitle.trim()) {
      setProjectTitle(file.name.replace(/\.(3mf|stl|obj|step|stp)$/i, '').replace(/[-_]+/g, ' '));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittedTicket(null);

    const isByo = filamentSource === 'byo';
    const validation = validatePrintOrderInput({
      projectTitle,
      makerWorldUrl,
      fileName,
      materials: selectedMaterials,
      bringOwnFilament: isByo,
      byoFilaments: byoFilaments.map((b) => ({
        plaType: b.plaType,
        colorLabel: b.colorLabel,
      })),
      weightGrams: effectiveTotalGrams || weightGrams,
      printHours,
      quantity,
      customerName,
      customerEmail,
    });

    if (!validation.valid) {
      setErrors(validation.errors);
      return;
    }

    if (!isByo && selectedMaterials.length === 0) return;
    setErrors({});
    setSubmitting(true);
    try {
      let specsSummary = '';
      if (isByo) {
        const byoDetail =
          byoFilaments.length > 1
            ? ` (${byoFilaments
                .map((b) => `${b.colorLabel.trim()} ${effectiveWeightsById[b.id] || 0}g`)
                .join(' + ')})`
            : '';
        specsSummary = `BYO Filament · ${effectiveTotalGrams || weightGrams}g${byoDetail} · ${printHours}h`.slice(
          0,
          200
        );
      } else {
        const filamentDetail =
          selectedMaterials.length > 1
            ? ` (${selectedMaterials
                .map((m) => `${m.colorName} ${effectiveWeightsById[m.id] || 0}g`)
                .join(' + ')})`
            : '';
        specsSummary = `${effectiveTotalGrams || weightGrams}g${filamentDetail} · ${printHours}h`.slice(
          0,
          200
        );
      }

      const code = await onSubmitOrder({
        projectTitle: projectTitle.trim(),
        makerWorldUrl: parsedMakerWorld.isValid ? parsedMakerWorld.normalizedUrl : undefined,
        makerWorldModelId: parsedMakerWorld.isValid ? parsedMakerWorld.modelId : undefined,
        fileName: fileName.trim() || undefined,
        fileSizeKb,
        materials: isByo ? [] : selectedMaterials,
        bringOwnFilament: isByo,
        byoFilaments: isByo
          ? byoFilaments.map((b) => ({
              plaType: b.plaType,
              colorLabel: b.colorLabel.trim(),
            }))
          : undefined,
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
      setSubmittedTicket({
        code,
        paymentMethod,
        totalPrice: quote.totalPrice,
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-12">
      {/* Hero Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-6 flex flex-col justify-between bg-white border border-[#E2E2DF] rounded-xl p-8 sm:p-10">
          <div className="space-y-5">
            <p className="text-xs font-medium tracking-wide text-[#C2410C]">
              MakerWorld &amp; Custom CAD Fabrication
            </p>
            <h1 className="text-3xl sm:text-[2.75rem] font-semibold tracking-tight leading-[1.1] text-[#18181B] text-balance">
              Drop a MakerWorld link, pick your filaments, and print to spec.
            </h1>
            <p className="text-base text-[#52525B] leading-relaxed max-w-[54ch]">
              Paste any MakerWorld model URL or upload your 3MF, STL, or STEP file. Select one or
              multiple studio filament spools and review your exact quote before submitting.
            </p>
          </div>

          <div className="pt-8 mt-8 border-t border-[#EFEFED] flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3 text-xs text-[#52525B]">
              <span>256 × 256 × 256 mm build volume</span>
              <span aria-hidden="true">·</span>
              <span>
                {inStockMaterials.length} spools across {availablePlaTypes.length} filament types in stock
              </span>
            </div>
            <button
              type="button"
              onClick={() => formSectionRef.current?.scrollIntoView({ behavior: 'smooth' })}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#C2410C] rounded-lg hover:bg-[#9A3412] transition-colors whitespace-nowrap shrink-0"
            >
              <span>Configure Print Job</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="lg:col-span-6 rounded-xl overflow-hidden border border-[#E2E2DF] bg-[#EFEFED] min-h-[280px]">
          {!heroImgFailed ? (
            <img
              src="/src/assets/images/hero_fabrication_studio_1797426493649.jpg"
              alt="CoreXY 3D printer and laser-engraved walnut coasters on a sunlit fabrication studio bench"
              referrerPolicy="no-referrer"
              onError={() => setHeroImgFailed(true)}
              className="w-full h-full object-cover lg:h-full"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center bg-gradient-to-br from-[#EFEFED] to-[#E2E2DF]">
              <FileBox className="w-10 h-10 text-[#52525B] mb-3" aria-hidden="true" />
              <p className="text-sm font-medium text-[#18181B]">Layer &amp; Beam Fabrication Bench</p>
              <p className="text-xs text-[#52525B] mt-1">CoreXY 3D Printers · CO2 &amp; Diode Laser Beds</p>
            </div>
          )}
        </div>
      </section>

      {/* Main Configurator + Sticky Quote Split */}
      <section ref={formSectionRef} className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <form onSubmit={handleSubmit} noValidate className="lg:col-span-8 space-y-8">
          {/* Step 1: MakerWorld URL & Design File */}
          <div className="bg-white border border-[#E2E2DF] rounded-xl p-6 sm:p-8 space-y-6">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#EFEFED] pb-4">
              <h2 className="text-xl font-semibold text-[#18181B]">
                01. Upload Design from MakerWorld or File
              </h2>
              <span className="text-xs text-[#52525B]">Supports MakerWorld URLs · .3mf · .stl · .obj · .step</span>
            </div>

            <div className="space-y-4">
              <div>
                <label htmlFor="makerworld-url" className="block text-sm font-medium text-[#18181B] mb-1.5">
                  MakerWorld Model Link or ID
                </label>
                <div className="relative">
                  <Link2 className="w-4 h-4 text-[#71717A] absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
                  <input
                    id="makerworld-url"
                    type="text"
                    value={makerWorldUrl}
                    onChange={(e) => handleMakerWorldChange(e.target.value)}
                    placeholder="https://makerworld.com/en/models/419283-modular-tray"
                    className="w-full pl-10 pr-4 py-2.5 text-sm bg-[#F8F8F6] border border-[#D4D4D0] rounded-lg focus:outline-none focus:border-[#C2410C] focus:bg-white transition-colors"
                  />
                </div>
                {parsedMakerWorld.isValid && (
                  <div className="mt-2 flex items-center justify-between text-xs text-[#16A34A]">
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                      MakerWorld Model #{parsedMakerWorld.modelId} linked
                    </span>
                    <a
                      href={parsedMakerWorld.normalizedUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[#52525B] hover:text-[#18181B] underline"
                    >
                      <span>Open on MakerWorld</span>
                      <ExternalLink className="w-3 h-3" aria-hidden="true" />
                    </a>
                  </div>
                )}
                {errors.makerWorldUrl && (
                  <p className="mt-1.5 text-xs text-[#DC2626]">{errors.makerWorldUrl}</p>
                )}

                <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs text-[#52525B]">
                  <span>Try a MakerWorld sample:</span>
                  {SAMPLE_MAKERWORLD_MODELS.map((sample) => (
                    <button
                      key={sample.label}
                      type="button"
                      onClick={() => handleLoadSample(sample)}
                      className="px-2.5 py-1 bg-[#EFEFED] hover:bg-[#E2E2DF] text-[#18181B] rounded-md transition-colors whitespace-nowrap"
                    >
                      {sample.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <div>
                  <label htmlFor="print-project-title" className="block text-sm font-medium text-[#18181B] mb-1.5">
                    Project / Model Title
                  </label>
                  <input
                    id="print-project-title"
                    type="text"
                    value={projectTitle}
                    onChange={(e) => setProjectTitle(e.target.value)}
                    placeholder="e.g. Modular Gridfinity Desk Tray"
                    className="w-full px-3.5 py-2.5 text-sm bg-[#F8F8F6] border border-[#D4D4D0] rounded-lg focus:outline-none focus:border-[#C2410C] focus:bg-white transition-colors"
                  />
                  {errors.projectTitle && (
                    <p className="mt-1.5 text-xs text-[#DC2626]">{errors.projectTitle}</p>
                  )}
                </div>

                <div>
                  <span className="block text-sm font-medium text-[#18181B] mb-1.5">
                    3D Model File (Optional if MakerWorld URL provided)
                  </span>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".3mf,.stl,.obj,.step,.stp"
                    onChange={handleFileChange}
                    className="sr-only"
                    id="print-file-upload"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full px-3.5 py-2.5 text-sm text-left bg-[#F8F8F6] border border-dashed border-[#A1A1AA] rounded-lg hover:border-[#18181B] hover:bg-[#EFEFED] transition-colors flex items-center justify-between gap-2"
                  >
                    <span className="truncate text-[#52525B]">
                      {fileName ? `${fileName}${fileSizeKb ? ` (${fileSizeKb} KB)` : ''}` : 'Choose .3mf, .stl, or .obj file'}
                    </span>
                    <Upload className="w-4 h-4 text-[#18181B] shrink-0" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {errors.designSource && (
                <p className="text-xs text-[#DC2626]">{errors.designSource}</p>
              )}
            </div>
          </div>

          {/* Step 2: Multi-Filament Type, Bring Your Own Option & Live Studio Spool Selector */}
          <div className="bg-white border border-[#E2E2DF] rounded-xl p-6 sm:p-8 space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#EFEFED] pb-4">
              <div>
                <h2 className="text-xl font-semibold text-[#18181B]">
                  02. Select Filaments &amp; Spool Source
                </h2>
                <p className="text-xs text-[#52525B] mt-1">
                  Pick up to {MAX_FILAMENTS_PER_ORDER} studio spools or bring your own 1.75mm filament ($0 material charge)
                </p>
              </div>

              <button
                type="button"
                aria-expanded={showFilamentGuide}
                onClick={() => setShowFilamentGuide((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#18181B] bg-[#F8F8F6] border border-[#D4D4D0] rounded-lg hover:border-[#C2410C] hover:text-[#C2410C] transition-colors whitespace-nowrap shrink-0"
              >
                <HelpCircle className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{showFilamentGuide ? 'Hide Filament Guide' : 'Filament Types Guide'}</span>
              </button>
            </div>

            {showFilamentGuide && (
              <div className="bg-[#F8F8F6] border border-[#E2E2DF] rounded-lg p-4 sm:p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-[#18181B]">
                      Filament Types Explained
                    </h3>
                    <p className="text-xs text-[#52525B]">
                      Quick comparison of every supported filament type
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigateToHelp('filaments')}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#C2410C] hover:text-[#9A3412] transition-colors whitespace-nowrap"
                  >
                    <span>Open full guide in Help</span>
                    <ArrowRight className="w-3 h-3" aria-hidden="true" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {FILAMENT_TYPE_GUIDES.map((guide) => (
                    <div
                      key={guide.type}
                      className="bg-white border border-[#E2E2DF] rounded-md p-3 space-y-1"
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-xs font-semibold text-[#18181B]">{guide.type}</span>
                        <span className="text-[11px] font-mono tabular-nums text-[#71717A] shrink-0">
                          {guide.nozzleTempC}°C · {guide.heatResistance}
                        </span>
                      </div>
                      <p className="text-xs text-[#52525B] leading-snug">{guide.description}</p>
                      <p className="text-[11px] text-[#71717A]">
                        <span className="font-medium text-[#18181B]">Best for:</span> {guide.bestFor}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Studio Filaments vs Bring Your Own Filament Toggle */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex items-center gap-1 p-1 bg-[#EFEFED] rounded-lg">
                <button
                  type="button"
                  onClick={() => {
                    setFilamentSource('studio');
                    setErrors((prev) => ({ ...prev, material: '' }));
                  }}
                  className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    filamentSource === 'studio'
                      ? 'bg-white text-[#18181B] shadow-sm'
                      : 'text-[#52525B] hover:text-[#18181B]'
                  }`}
                >
                  Studio Filaments
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFilamentSource('byo');
                    setErrors((prev) => ({ ...prev, material: '' }));
                  }}
                  className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    filamentSource === 'byo'
                      ? 'bg-white text-[#18181B] shadow-sm'
                      : 'text-[#52525B] hover:text-[#18181B]'
                  }`}
                >
                  Bring Your Own Filament
                </button>
              </div>

              {filamentSource === 'studio' && (
                <div className="flex flex-wrap items-center gap-1 p-1 bg-[#EFEFED] rounded-lg">
                  <button
                    type="button"
                    onClick={() => setSelectedPlaFilter('All')}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      selectedPlaFilter === 'All'
                        ? 'bg-white text-[#18181B] shadow-sm'
                        : 'text-[#52525B] hover:text-[#18181B]'
                    }`}
                  >
                    All
                  </button>
                  {availablePlaTypes.map((type) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => setSelectedPlaFilter(type)}
                      className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                        selectedPlaFilter === type
                          ? 'bg-white text-[#18181B] shadow-sm'
                          : 'text-[#52525B] hover:text-[#18181B]'
                      }`}
                    >
                      {type}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {filamentSource === 'byo' ? (
              <div className="space-y-4">
                <div className="bg-[#FFF7ED]/70 border border-[#FDBA74] rounded-lg p-4 text-xs text-[#7C2D12] space-y-1">
                  <p className="font-semibold text-[#18181B]">
                    Bring Your Own 1.75mm Spool ($0.00/g material charge)
                  </p>
                  <p>
                    You only pay bed setup and machine print time. Bring or drop off your dry 1.75mm
                    spool(s) labeled with your order code after submitting.
                  </p>
                </div>

                <div className="bg-[#F8F8F6] border border-[#E2E2DF] rounded-lg p-4 space-y-4">
                  <div className="relative flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-semibold text-[#18181B]">
                        Your Spools ({byoFilaments.length} / {MAX_FILAMENTS_PER_ORDER})
                      </span>
                      <MakerWorldHelpTip
                        id="filament-weight"
                        isOpen={openHelpId === 'filament-weight'}
                        onToggle={() =>
                          setOpenHelpId((prev) =>
                            prev === 'filament-weight' ? null : 'filament-weight'
                          )
                        }
                        onClose={() => setOpenHelpId(null)}
                        onOpenGuide={() => {
                          setOpenHelpId(null);
                          onNavigateToHelp();
                        }}
                        label="Where to find filament weight on MakerWorld"
                        title="Find Per-Filament Weight on MakerWorld"
                        steps={[
                          'Open the model page on MakerWorld and click a Print Profile.',
                          'Check the colored PLA gram badges right under Total Weight to see each spool weight.',
                          'Enter each spool weight below when printing with multiple colors.',
                        ]}
                      />
                    </div>
                    <span className="text-xs text-[#52525B]">
                      {byoFilaments.length > 1
                        ? `Total weight across spools: ${effectiveTotalGrams}g`
                        : 'Add up to 5 spools for multi-color prints'}
                    </span>
                  </div>

                  <div className="space-y-3">
                    {byoFilaments.map((slot, index) => {
                      const slotGrams = effectiveWeightsById[slot.id] || 0;
                      const typeInfo = FILAMENT_TYPE_GUIDES.find((g) => g.type === slot.plaType);
                      return (
                        <div
                          key={slot.id}
                          className="bg-white border border-[#E2E2DF] rounded-lg p-3.5 space-y-2.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-mono tabular-nums font-semibold text-[#C2410C]">
                              Spool 0{index + 1}
                            </span>
                            {byoFilaments.length > 1 && (
                              <button
                                type="button"
                                onClick={() => handleRemoveByoFilament(slot.id)}
                                aria-label={`Remove spool 0${index + 1}`}
                                className="text-xs text-[#71717A] hover:text-[#DC2626] inline-flex items-center gap-1 transition-colors"
                              >
                                <X className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Remove</span>
                              </button>
                            )}
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                            <div className={byoFilaments.length > 1 ? 'sm:col-span-4' : 'sm:col-span-5'}>
                              <label
                                htmlFor={`byo-type-${slot.id}`}
                                className="block text-xs font-medium text-[#18181B] mb-1"
                              >
                                Filament Type
                              </label>
                              <select
                                id={`byo-type-${slot.id}`}
                                value={slot.plaType}
                                onChange={(e) =>
                                  handleUpdateByoFilament(slot.id, {
                                    plaType: e.target.value as PlaType,
                                  })
                                }
                                className="w-full px-3 py-2 text-xs sm:text-sm bg-[#F8F8F6] border border-[#D4D4D0] rounded-lg focus:outline-none focus:border-[#C2410C] focus:bg-white"
                              >
                                {PLA_TYPES.map((type) => (
                                  <option key={type} value={type}>
                                    {type}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div className={byoFilaments.length > 1 ? 'sm:col-span-5' : 'sm:col-span-7'}>
                              <label
                                htmlFor={`byo-color-${slot.id}`}
                                className="block text-xs font-medium text-[#18181B] mb-1"
                              >
                                Color / Spool Label
                              </label>
                              <input
                                id={`byo-color-${slot.id}`}
                                type="text"
                                maxLength={40}
                                value={slot.colorLabel}
                                onChange={(e) =>
                                  handleUpdateByoFilament(slot.id, { colorLabel: e.target.value })
                                }
                                placeholder="e.g. Matte Charcoal · Bambu"
                                className="w-full px-3 py-2 text-xs sm:text-sm bg-[#F8F8F6] border border-[#D4D4D0] rounded-lg focus:outline-none focus:border-[#C2410C] focus:bg-white"
                              />
                            </div>

                            {byoFilaments.length > 1 && (
                              <div className="sm:col-span-3">
                                <label
                                  htmlFor={`byo-grams-${slot.id}`}
                                  className="block text-xs font-medium text-[#18181B] mb-1"
                                >
                                  Grams
                                </label>
                                <input
                                  id={`byo-grams-${slot.id}`}
                                  type="number"
                                  min={1}
                                  max={10000}
                                  value={slotGrams}
                                  onChange={(e) =>
                                    handleFilamentWeightChange(slot.id, Number(e.target.value))
                                  }
                                  className="w-full px-3 py-2 text-xs sm:text-sm font-mono tabular-nums text-right bg-[#F8F8F6] border border-[#D4D4D0] rounded-lg focus:outline-none focus:border-[#C2410C] focus:bg-white"
                                />
                              </div>
                            )}
                          </div>

                          {typeInfo && (
                            <p className="text-[11px] text-[#52525B]">
                              <span className="font-medium text-[#18181B]">{typeInfo.tagline}:</span>{' '}
                              {typeInfo.bestFor} ({typeInfo.nozzleTempC}°C nozzle)
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {byoFilaments.length < MAX_FILAMENTS_PER_ORDER && (
                    <button
                      type="button"
                      onClick={handleAddByoFilament}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#18181B] bg-white border border-[#D4D4D0] rounded-lg hover:border-[#C2410C] hover:text-[#C2410C] transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        Add Another Filament Spool ({byoFilaments.length} / {MAX_FILAMENTS_PER_ORDER})
                      </span>
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <>
                {selectedPlaFilter !== 'All' &&
                  (() => {
                    const activeGuide = FILAMENT_TYPE_GUIDES.find(
                      (g) => g.type === selectedPlaFilter
                    );
                    if (!activeGuide) return null;
                    return (
                      <div className="bg-[#F8F8F6] border border-[#E2E2DF] rounded-lg px-4 py-3 text-xs space-y-1">
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <span className="font-semibold text-[#18181B]">
                            {activeGuide.type} · {activeGuide.tagline}
                          </span>
                          <span className="font-mono tabular-nums text-[#71717A]">
                            {activeGuide.nozzleTempC}°C nozzle · {activeGuide.strength} ·{' '}
                            {activeGuide.heatResistance}
                          </span>
                        </div>
                        <p className="text-[#52525B] leading-relaxed">
                          {activeGuide.description}{' '}
                          <span className="font-medium text-[#18181B]">Best for:</span>{' '}
                          {activeGuide.bestFor}.
                        </p>
                      </div>
                    );
                  })()}
                {filteredMaterials.length === 0 ? (
                  <div className="py-8 text-center bg-[#F8F8F6] rounded-lg border border-[#E2E2DF]">
                    <p className="text-sm font-medium text-[#18181B]">
                      No {selectedPlaFilter} spools currently in stock.
                    </p>
                    <p className="text-xs text-[#52525B] mt-1">
                      Choose another filament type, restock rolls in Inventory, or bring your own filament above.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {filteredMaterials.map((item) => {
                      const slotIdx = selectedMaterialIds.indexOf(item.id);
                      const isSelected = slotIdx !== -1;
                      const isDisabled = atFilamentLimit && !isSelected;
                      const gramRate = getPlaGramRate(item.plaType, pricing);

                      return (
                        <button
                          key={item.id}
                          type="button"
                          disabled={isDisabled}
                          onClick={() => toggleMaterial(item.id)}
                          aria-pressed={isSelected}
                          title={
                            isDisabled
                              ? `Maximum ${MAX_FILAMENTS_PER_ORDER} colors selected — remove a slot below to swap`
                              : undefined
                          }
                          className={`p-4 rounded-lg border text-left transition-all duration-150 flex items-start gap-3.5 ${
                            isSelected
                              ? 'border-[#C2410C] bg-[#FFF7ED]/50 ring-1 ring-[#C2410C]'
                              : isDisabled
                                ? 'border-[#E2E2DF] bg-[#F8F8F6] opacity-50 cursor-not-allowed'
                                : 'border-[#E2E2DF] bg-[#F8F8F6] hover:border-[#A1A1AA]'
                          }`}
                        >
                          <span
                            className="w-7 h-7 rounded-md border border-black/15 shrink-0 mt-0.5 flex items-center justify-center"
                            style={{ backgroundColor: item.colorHex }}
                            aria-hidden="true"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-baseline justify-between gap-2">
                              <span className="text-sm font-semibold text-[#18181B] truncate">
                                {item.plaType} · {item.colorName}
                              </span>
                              <span className="text-xs font-mono tabular-nums text-[#18181B] shrink-0">
                                ${gramRate.toFixed(3)}/g
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-2 mt-1">
                              <p className="text-xs text-[#52525B]">
                                {item.spoolCount} {item.spoolCount === 1 ? 'roll' : 'rolls'} in stock ·{' '}
                                {item.nozzleTempC}°C nozzle
                              </p>
                              {isSelected && (
                                <span className="text-[11px] font-mono font-semibold text-[#C2410C] shrink-0">
                                  Slot {slotIdx + 1}
                                </span>
                              )}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Selected Filaments Summary & Per-Filament Gram Split */}
                {selectedMaterials.length > 0 && (
                  <div className="bg-[#F8F8F6] border border-[#E2E2DF] rounded-lg p-4 space-y-3">
                    <div className="relative flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-semibold text-[#18181B]">
                          Selected Filaments ({selectedMaterials.length} / {MAX_FILAMENTS_PER_ORDER})
                        </span>
                        <MakerWorldHelpTip
                          id="filament-weight"
                          isOpen={openHelpId === 'filament-weight'}
                          onToggle={() =>
                            setOpenHelpId((prev) =>
                              prev === 'filament-weight' ? null : 'filament-weight'
                            )
                          }
                          onClose={() => setOpenHelpId(null)}
                          onOpenGuide={() => {
                            setOpenHelpId(null);
                            onNavigateToHelp();
                          }}
                          label="Where to find filament weight on MakerWorld"
                          title="Find Per-Filament Weight on MakerWorld"
                          steps={[
                            'Open the model page on MakerWorld and click a Print Profile.',
                            'Expand the Filament / Color list in the profile card to see the grams for each color.',
                            'Or open the .3mf file in Bambu Studio and click Slice plate to view per-filament grams.',
                          ]}
                        />
                      </div>
                      <span className="text-xs text-[#52525B]">
                        {atFilamentLimit
                          ? `Maximum ${MAX_FILAMENTS_PER_ORDER} colors selected — remove a slot to swap`
                          : selectedMaterials.length === 1
                            ? `Click another spool above to add up to ${MAX_FILAMENTS_PER_ORDER} colors`
                            : `Weight per filament (Total: ${effectiveTotalGrams}g)`}
                      </span>
                    </div>

                    <div className="divide-y divide-[#E2E2DF]">
                      {selectedMaterials.map((mat, index) => {
                        const slotGrams = effectiveWeightsById[mat.id] || 0;
                        const rate = getPlaGramRate(mat.plaType, pricing);
                        return (
                          <div
                            key={mat.id}
                            className="py-2 first:pt-0 last:pb-0 flex flex-wrap items-center justify-between gap-3"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span className="text-xs font-mono tabular-nums text-[#71717A] w-5">
                                0{index + 1}
                              </span>
                              <span
                                className="w-4 h-4 rounded border border-black/15 shrink-0"
                                style={{ backgroundColor: mat.colorHex }}
                                aria-hidden="true"
                              />
                              <span className="text-xs sm:text-sm font-medium text-[#18181B] truncate">
                                {mat.plaType} · {mat.colorName}
                              </span>
                              <span className="text-xs font-mono tabular-nums text-[#52525B]">
                                (${rate.toFixed(3)}/g)
                              </span>
                            </div>

                            <div className="flex items-center gap-2">
                              {selectedMaterials.length > 1 ? (
                                <div className="flex items-center gap-1.5">
                                  <label
                                    htmlFor={`filament-grams-${mat.id}`}
                                    className="text-xs text-[#52525B]"
                                  >
                                    Grams:
                                  </label>
                                  <input
                                    id={`filament-grams-${mat.id}`}
                                    type="number"
                                    min={1}
                                    max={10000}
                                    value={slotGrams}
                                    onChange={(e) =>
                                      handleFilamentWeightChange(mat.id, Number(e.target.value))
                                    }
                                    className="w-20 px-2 py-1 text-xs font-mono tabular-nums text-right bg-white border border-[#D4D4D0] rounded focus:outline-none focus:border-[#C2410C]"
                                  />
                                </div>
                              ) : (
                                <span className="text-xs font-mono tabular-nums text-[#52525B]">
                                  {slotGrams}g
                                </span>
                              )}

                              <button
                                type="button"
                                onClick={() => toggleMaterial(mat.id)}
                                aria-label={`Remove ${mat.plaType} ${mat.colorName}`}
                                className="p-1 text-[#71717A] hover:text-[#DC2626] transition-colors"
                              >
                                <X className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </>
            )}

            {errors.material && <p className="text-xs text-[#DC2626]">{errors.material}</p>}
          </div>

          {/* Step 3: Print Specifications & Customer Info */}
          <div className="bg-white border border-[#E2E2DF] rounded-xl p-6 sm:p-8 space-y-6">
            <h2 className="text-xl font-semibold text-[#18181B] border-b border-[#EFEFED] pb-4">
              03. Print Specifications &amp; Contact
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <div className="relative flex items-center gap-1.5 mb-1.5">
                  <label htmlFor="print-weight" className="block text-sm font-medium text-[#18181B]">
                    Total Weight (g)
                  </label>
                  <MakerWorldHelpTip
                    id="total-weight"
                    isOpen={openHelpId === 'total-weight'}
                    onToggle={() =>
                      setOpenHelpId((prev) => (prev === 'total-weight' ? null : 'total-weight'))
                    }
                    onClose={() => setOpenHelpId(null)}
                    onOpenGuide={() => {
                      setOpenHelpId(null);
                      onNavigateToHelp();
                    }}
                    label="Where to find total weight on MakerWorld"
                    title="Find Total Weight on MakerWorld"
                    steps={[
                      'Go to the MakerWorld model page and look at the Print Profile card (right side on desktop, below photos on mobile).',
                      'Look next to the filament spool / weight icon (e.g. "120 g") and type that number here.',
                    ]}
                  />
                </div>
                <input
                  id="print-weight"
                  type="number"
                  min={1}
                  max={10000}
                  value={weightGrams}
                  onChange={(e) => handleTotalWeightChange(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-[#F8F8F6] border border-[#D4D4D0] rounded-lg focus:outline-none focus:border-[#C2410C] focus:bg-white"
                />
                {errors.weightGrams && (
                  <p className="mt-1 text-xs text-[#DC2626]">{errors.weightGrams}</p>
                )}
              </div>

              <div>
                <div className="relative flex items-center gap-1.5 mb-1.5">
                  <label htmlFor="print-hours" className="block text-sm font-medium text-[#18181B]">
                    Print Time (hours)
                  </label>
                  <MakerWorldHelpTip
                    id="print-time"
                    isOpen={openHelpId === 'print-time'}
                    onToggle={() =>
                      setOpenHelpId((prev) => (prev === 'print-time' ? null : 'print-time'))
                    }
                    onClose={() => setOpenHelpId(null)}
                    onOpenGuide={() => {
                      setOpenHelpId(null);
                      onNavigateToHelp();
                    }}
                    label="Where to find print time on MakerWorld"
                    title="Find Print Time on MakerWorld"
                    steps={[
                      'Look at the Print Profile card on MakerWorld right next to the clock icon (e.g. "3h 30m").',
                      'Convert minutes to decimal hours: 15m = 0.25, 30m = 0.5, 45m = 0.75 (so 3h 30m = 3.5).',
                    ]}
                  />
                </div>
                <input
                  id="print-hours"
                  type="number"
                  step="0.1"
                  min={0.2}
                  max={200}
                  value={printHours}
                  onChange={(e) => setPrintHours(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-[#F8F8F6] border border-[#D4D4D0] rounded-lg focus:outline-none focus:border-[#C2410C] focus:bg-white"
                />
                {errors.printHours && (
                  <p className="mt-1 text-xs text-[#DC2626]">{errors.printHours}</p>
                )}
              </div>

              <div>
                <label htmlFor="print-qty" className="block text-sm font-medium text-[#18181B] mb-1.5">
                  Quantity
                </label>
                <input
                  id="print-qty"
                  type="number"
                  min={1}
                  max={1000}
                  value={quantity}
                  onChange={(e) => setQuantity(Math.max(1, Math.floor(Number(e.target.value) || 1)))}
                  className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-[#F8F8F6] border border-[#D4D4D0] rounded-lg focus:outline-none focus:border-[#C2410C] focus:bg-white"
                />
                {errors.quantity && (
                  <p className="mt-1 text-xs text-[#DC2626]">{errors.quantity}</p>
                )}
              </div>
            </div>

            <div>
              <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rushOrder}
                  onChange={(e) => setRushOrder(e.target.checked)}
                  className="w-4 h-4 accent-[#C2410C] rounded"
                />
                <span className="text-sm font-medium text-[#18181B]">
                  24h Rush Queue (×{pricing.rushMultiplier.toFixed(2)})
                </span>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[#EFEFED]">
              <div>
                <label htmlFor="print-customer-name" className="block text-sm font-medium text-[#18181B] mb-1.5">
                  Customer Name
                </label>
                <input
                  id="print-customer-name"
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Alex Rivera"
                  className="w-full px-3.5 py-2.5 text-sm bg-[#F8F8F6] border border-[#D4D4D0] rounded-lg focus:outline-none focus:border-[#C2410C] focus:bg-white"
                />
                {errors.customerName && (
                  <p className="mt-1 text-xs text-[#DC2626]">{errors.customerName}</p>
                )}
              </div>

              <div>
                <label htmlFor="print-customer-email" className="block text-sm font-medium text-[#18181B] mb-1.5">
                  Customer Email
                </label>
                <input
                  id="print-customer-email"
                  type="email"
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  placeholder="alex@example.com"
                  className="w-full px-3.5 py-2.5 text-sm bg-[#F8F8F6] border border-[#D4D4D0] rounded-lg focus:outline-none focus:border-[#C2410C] focus:bg-white"
                />
                {errors.customerEmail && (
                  <p className="mt-1 text-xs text-[#DC2626]">{errors.customerEmail}</p>
                )}
              </div>
            </div>

            <div>
              <label htmlFor="print-notes" className="block text-sm font-medium text-[#18181B] mb-1.5">
                Build Plate &amp; Finishing Notes (Optional)
              </label>
              <textarea
                id="print-notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Use Slot 1 for body, Slot 2 for text or support interface."
                className="w-full px-3.5 py-2.5 text-sm bg-[#F8F8F6] border border-[#D4D4D0] rounded-lg focus:outline-none focus:border-[#C2410C] focus:bg-white"
              />
            </div>
          </div>

          {/* Confirmation Banner or Submit */}
          {submittedTicket && (
            <div className="bg-white border-2 border-[#16A34A] rounded-xl p-6 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-1">
                  <p className="text-xs font-semibold uppercase tracking-wide text-[#16A34A]">
                    Order Submitted — No Payment Taken Online
                  </p>
                  <p className="text-lg font-semibold text-[#18181B]">
                    Ticket Number:{' '}
                    <span className="font-mono tabular-nums text-[#C2410C]">
                      {submittedTicket.code}
                    </span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onNavigateToTracker}
                  className="px-4 py-2 text-xs font-medium text-white bg-[#18181B] rounded-lg hover:bg-[#27272A] transition-colors whitespace-nowrap"
                >
                  Track Ticket {submittedTicket.code}
                </button>
              </div>
              <div className="bg-[#FFF7ED] border border-[#FDBA74] rounded-lg p-4 text-xs text-[#7C2D12] space-y-1">
                <p className="font-semibold text-[#18181B]">
                  Physical Ticket Pickup &amp; Payment: {PICKUP_ROOM_LABEL}
                </p>
                <p>
                  Go to <strong>{PICKUP_ROOM_LABEL}</strong> to pick up your physical ticket and pay{' '}
                  <strong className="font-mono tabular-nums">
                    {formatCurrency(submittedTicket.totalPrice)}
                  </strong>{' '}
                  with <strong>{submittedTicket.paymentMethod}</strong> to receive your ticket.
                </p>
              </div>
            </div>
          )}

          <div className="bg-white border border-[#E2E2DF] rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <div>
                <span className="block text-xs font-semibold text-[#18181B]">
                  Payment Type (Pay at Pickup)
                </span>
                <span className="block text-[11px] text-[#52525B]">
                  No charge at submit — pay at {PICKUP_ROOM_LABEL}
                </span>
              </div>
              <div
                role="group"
                aria-label="Payment type"
                className="inline-flex items-center gap-1 p-1 bg-[#EFEFED] rounded-lg"
              >
                {PAYMENT_METHODS.map((method) => (
                  <button
                    key={method}
                    type="button"
                    aria-pressed={paymentMethod === method}
                    onClick={() => setPaymentMethod(method)}
                    className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      paymentMethod === method
                        ? 'bg-white text-[#18181B] shadow-sm ring-1 ring-[#C2410C]'
                        : 'text-[#52525B] hover:text-[#18181B]'
                    }`}
                  >
                    {method}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full sm:w-auto px-7 py-3.5 text-sm font-semibold text-white bg-[#C2410C] rounded-lg hover:bg-[#9A3412] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
            >
              {submitting
                ? 'Submitting 3D Print Order...'
                : `Submit 3D Print Order · ${formatCurrency(quote.totalPrice)}`}
            </button>
          </div>
        </form>

        {/* Contiguous Right-Column Quote Summary */}
        <aside className="lg:col-span-4 lg:sticky lg:top-24 bg-white border border-[#E2E2DF] rounded-xl p-6 space-y-5">
          <div className="border-b border-[#EFEFED] pb-4">
            <h2 className="text-lg font-semibold text-[#18181B]">Live 3D Print Quote</h2>
            <p className="text-xs text-[#52525B] mt-1">
              Calculated from active studio filament &amp; machine rates
            </p>
          </div>

          <div className="space-y-3 text-sm">
            {filamentSource === 'byo' ? (
              <>
                <div className="flex justify-between gap-2">
                  <span className="text-[#52525B]">Filament Source</span>
                  <span className="font-medium text-[#18181B] text-right">
                    Bring Your Own (BYO)
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#52525B]">
                    Customer Spools ({byoFilaments.length} · {effectiveTotalGrams}g)
                  </span>
                  <span className="font-mono tabular-nums text-[#16A34A] font-medium">
                    $0.00
                  </span>
                </div>
                <div className="space-y-1 text-xs text-[#52525B] bg-[#F8F8F6] border border-[#E2E2DF] rounded-md p-2.5">
                  {byoFilaments.map((b, idx) => (
                    <div key={b.id} className="flex justify-between gap-2">
                      <span className="truncate">
                        0{idx + 1}. {b.plaType} · {b.colorLabel.trim() || 'Color TBD'}
                      </span>
                      <span className="font-mono tabular-nums shrink-0 text-[#18181B]">
                        {effectiveWeightsById[b.id] || 0}g
                      </span>
                    </div>
                  ))}
                </div>
              </>
            ) : selectedMaterials.length === 0 ? (
              <div className="flex justify-between gap-2">
                <span className="text-[#52525B]">Selected Filaments</span>
                <span className="font-medium text-[#DC2626] text-right">None selected</span>
              </div>
            ) : selectedMaterials.length === 1 ? (
              <>
                <div className="flex justify-between gap-2">
                  <span className="text-[#52525B]">Selected Filament</span>
                  <span className="font-medium text-[#18181B] text-right">
                    {selectedMaterials[0].plaType} · {selectedMaterials[0].colorName}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#52525B]">
                    Filament ({effectiveTotalGrams}g × ${quote.appliedGramRate.toFixed(3)})
                  </span>
                  <span className="font-mono tabular-nums text-[#18181B]">
                    {formatCurrency(quote.materialCostPerUnit * quantity)}
                  </span>
                </div>
              </>
            ) : (
              <div className="space-y-2 pb-1">
                <div className="flex justify-between gap-2">
                  <span className="text-[#52525B]">Filaments ({selectedMaterials.length})</span>
                  <span className="font-mono tabular-nums font-medium text-[#18181B]">
                    {formatCurrency(quote.materialCostPerUnit * quantity)}
                  </span>
                </div>
                <div className="space-y-1 pl-2.5 text-xs">
                  {selectedMaterials.map((mat, idx) => {
                    const line = quote.filamentCostsPerUnit[idx];
                    if (!line) return null;
                    return (
                      <div key={mat.id} className="flex justify-between gap-2 text-[#52525B]">
                        <span className="truncate">
                          {mat.plaType} · {mat.colorName} ({line.weightGrams}g × $
                          {line.gramRate.toFixed(3)})
                        </span>
                        <span className="font-mono tabular-nums shrink-0 text-[#18181B]">
                          {formatCurrency(line.cost * quantity)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex justify-between gap-2">
              <span className="text-[#52525B]">Machine Time ({printHours}h × ${pricing.hourlyRate.toFixed(2)})</span>
              <span className="font-mono tabular-nums text-[#18181B]">
                {formatCurrency(quote.machineTimeCostPerUnit * quantity)}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-[#52525B]">Bed &amp; Slicing Setup</span>
              <span className="font-mono tabular-nums text-[#18181B]">
                {formatCurrency(quote.setupFee)}
              </span>
            </div>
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
              <span>Per unit ({quantity} {quantity === 1 ? 'part' : 'parts'})</span>
              <span className="font-mono tabular-nums">{formatCurrency(quote.unitPrice)}</span>
            </div>
            {quote.totalPrice === pricing.minimumOrderTotal && (
              <p className="text-xs text-[#71717A] pt-1">
                Includes {formatCurrency(pricing.minimumOrderTotal)} minimum studio job fee.
              </p>
            )}
          </div>
        </aside>
      </section>
    </div>
  );
}

interface MakerWorldHelpTipProps {
  id: string;
  isOpen: boolean;
  onToggle: () => void;
  onClose: () => void;
  onOpenGuide: () => void;
  label: string;
  title: string;
  steps: string[];
}

function MakerWorldHelpTip({
  id,
  isOpen,
  onToggle,
  onClose,
  onOpenGuide,
  label,
  title,
  steps,
}: MakerWorldHelpTipProps) {
  return (
    <span className="inline-flex items-center" data-makerworld-help="true">
      <button
        type="button"
        onClick={onToggle}
        aria-label={label}
        aria-expanded={isOpen}
        aria-controls={`help-popover-${id}`}
        className={`w-[18px] h-[18px] rounded-full border inline-flex items-center justify-center text-[11px] font-semibold leading-none transition-colors ${
          isOpen
            ? 'border-[#C2410C] bg-[#C2410C] text-white'
            : 'border-[#71717A] text-[#52525B] hover:border-[#C2410C] hover:text-[#C2410C]'
        }`}
      >
        ?
      </button>

      {isOpen && (
        <div
          id={`help-popover-${id}`}
          role="dialog"
          aria-label={title}
          className="absolute left-0 top-full mt-2 z-30 w-72 max-w-[calc(100vw-5rem)] bg-white border border-[#D4D4D0] rounded-lg shadow-lg p-3.5 text-left space-y-2.5"
        >
          <div className="flex items-start justify-between gap-2">
            <p className="text-xs font-semibold text-[#18181B] leading-snug">{title}</p>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close help"
              className="text-[#71717A] hover:text-[#18181B] shrink-0"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
          <ol className="space-y-1.5 text-xs text-[#52525B] leading-relaxed list-decimal list-inside">
            {steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
          <div className="pt-2 border-t border-[#EFEFED]">
            <button
              type="button"
              onClick={onOpenGuide}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#C2410C] hover:text-[#9A3412] transition-colors"
            >
              <span>See image &amp; arrow guide</span>
              <ArrowRight className="w-3 h-3" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </span>
  );
}
