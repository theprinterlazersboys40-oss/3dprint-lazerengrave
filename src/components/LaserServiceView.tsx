import { useEffect, useMemo, useRef, useState } from 'react';
import { Layers, Scissors, Upload } from 'lucide-react';
import {
  PAYMENT_METHODS,
  PICKUP_ROOM_LABEL,
  type LaserDpi,
  type LaserMaterialItem,
  type LaserOperationMode,
  type LaserPricingConfig,
  type PaymentMethod,
} from '../types/fabrication';
import {
  calculateLaserQuote,
  formatCurrency,
  validateLaserOrderInput,
} from '../utils/fabricationLogic';

interface LaserServiceViewProps {
  pricing: LaserPricingConfig;
  materials: LaserMaterialItem[];
  defaultCustomerName: string;
  defaultCustomerEmail: string;
  onSubmitOrder: (payload: {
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
  }) => Promise<string>;
  onNavigateToTracker: () => void;
}

const LASER_MODES: LaserOperationMode[] = ['Engrave Only', 'Cut Only', 'Engrave + Cut'];

export function LaserServiceView({
  pricing,
  materials,
  defaultCustomerName,
  defaultCustomerEmail,
  onSubmitOrder,
  onNavigateToTracker,
}: LaserServiceViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const inStockMaterials = useMemo(
    () => materials.filter((m) => m.inStock && m.stockSheets > 0),
    [materials]
  );

  const [mode, setMode] = useState<LaserOperationMode>('Engrave + Cut');
  const [selectedMaterialId, setSelectedMaterialId] = useState<string>(
    inStockMaterials[0]?.id || ''
  );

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
  const [notes, setNotes] = useState<string>('');

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [submittedTicket, setSubmittedTicket] = useState<{
    code: string;
    paymentMethod: PaymentMethod;
    totalPrice: number;
  } | null>(null);
  const [imgFailed, setImgFailed] = useState<boolean>(false);

  const activeMaterial = useMemo(() => {
    return inStockMaterials.find((m) => m.id === selectedMaterialId) || inStockMaterials[0];
  }, [inStockMaterials, selectedMaterialId]);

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

  const handleSelectMaterial = (mat: LaserMaterialItem) => {
    setSelectedMaterialId(mat.id);
    if (!mat.supportsCut && (mode === 'Cut Only' || mode === 'Engrave + Cut')) {
      setMode('Engrave Only');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittedTicket(null);

    const validation = validateLaserOrderInput({
      projectTitle,
      fileName,
      material: activeMaterial,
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

    if (!activeMaterial) return;
    setErrors({});
    setSubmitting(true);
    try {
      const specsSummary = `${widthCm} × ${heightCm} cm · ${dpi} · ${passes} pass${passes > 1 ? 'es' : ''}${
        mode !== 'Engrave Only' ? ` · ${cutPerimeterCm}cm cut` : ''
      }`;
      const code = await onSubmitOrder({
        projectTitle: projectTitle.trim(),
        fileName: fileName.trim() || undefined,
        fileSizeKb,
        material: activeMaterial,
        laserMode: mode,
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

  const bedWidth = activeMaterial?.sheetWidthCm || 60;
  const bedHeight = activeMaterial?.sheetHeightCm || 40;
  const previewWidthPct = Math.min(100, Math.max(8, (widthCm / bedWidth) * 100));
  const previewHeightPct = Math.min(100, Math.max(8, (heightCm / bedHeight) * 100));

  return (
    <div className="space-y-12">
      {/* Laser Studio Hero Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-6 bg-white border border-[#E2E2DF] rounded-xl p-8 sm:p-10 flex flex-col justify-between">
          <div className="space-y-4">
            <p className="text-xs font-medium tracking-wide text-[#C2410C]">
              CO2 Vector Cutting &amp; High-DPI Engraving
            </p>
            <h1 className="text-3xl sm:text-[2.5rem] font-semibold tracking-tight leading-[1.12] text-[#18181B] text-balance">
              Laser engraving and precision sheet cutting on walnut, birch, acrylic, and slate.
            </h1>
            <p className="text-base text-[#52525B] leading-relaxed max-w-[54ch]">
              Upload vector SVG or DXF artwork, preview your piece footprint directly on the
              material sheet, and get instant laser pricing synced with studio rates.
            </p>
          </div>
          <div className="pt-6 mt-6 border-t border-[#EFEFED] flex flex-wrap items-center gap-3 text-xs text-[#52525B]">
            <span>600 × 400 mm max bed</span>
            <span aria-hidden="true">·</span>
            <span>0.15 mm kerf tolerance</span>
            <span aria-hidden="true">·</span>
            <span>300 / 600 DPI raster engraving</span>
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
                01. Artwork Upload &amp; Laser Operation
              </h2>
              <div className="flex items-center gap-1 p-1 bg-[#EFEFED] rounded-lg">
                {LASER_MODES.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMode(m)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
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
              <div>
                <label htmlFor="laser-project-title" className="block text-sm font-medium text-[#18181B] mb-1.5">
                  Project Title
                </label>
                <input
                  id="laser-project-title"
                  type="text"
                  value={projectTitle}
                  onChange={(e) => setProjectTitle(e.target.value)}
                  placeholder="e.g. Engraved Walnut Studio Plaque"
                  className="w-full px-3.5 py-2.5 text-sm bg-[#F8F8F6] border border-[#D4D4D0] rounded-lg focus:outline-none focus:border-[#C2410C] focus:bg-white"
                />
                {errors.projectTitle && (
                  <p className="mt-1 text-xs text-[#DC2626]">{errors.projectTitle}</p>
                )}
              </div>

              <div>
                <span className="block text-sm font-medium text-[#18181B] mb-1.5">
                  Vector / Image File (.svg, .dxf, .png, .pdf)
                </span>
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
            </div>
          </div>

          {/* Laser Material Selector */}
          <div className="bg-white border border-[#E2E2DF] rounded-xl p-6 sm:p-8 space-y-6">
            <div className="border-b border-[#EFEFED] pb-4">
              <h2 className="text-xl font-semibold text-[#18181B]">
                02. Choose Sheet or Blank Material
              </h2>
              <p className="text-xs text-[#52525B] mt-1">
                Stocked materials managed in Inventory · Compatible with selected laser mode
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {inStockMaterials.map((mat) => {
                const isSelected = activeMaterial?.id === mat.id;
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
                        {mat.thicknessMm}mm {mat.category} · {mat.sheetWidthCm}×{mat.sheetHeightCm}cm · {mat.stockSheets} left
                      </p>
                      <p className="text-xs text-[#71717A] mt-0.5">
                        {mat.supportsEngrave && mat.supportsCut
                          ? 'Cut & Engrave'
                          : mat.supportsEngrave
                            ? 'Engrave Only'
                            : 'Cut Only'}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
            {errors.mode && <p className="text-xs text-[#DC2626]">{errors.mode}</p>}
          </div>

          {/* Dimensions & Bed Preview */}
          <div className="bg-white border border-[#E2E2DF] rounded-xl p-6 sm:p-8 space-y-6">
            <h2 className="text-xl font-semibold text-[#18181B] border-b border-[#EFEFED] pb-4">
              03. Dimensions, Passes &amp; Contact
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
              <div className="md:col-span-7 space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="laser-width" className="block text-sm font-medium text-[#18181B] mb-1.5">
                      Width (cm)
                    </label>
                    <input
                      id="laser-width"
                      type="number"
                      min={1}
                      max={bedWidth}
                      value={widthCm}
                      onChange={(e) => setWidthCm(Number(e.target.value))}
                      className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-[#F8F8F6] border border-[#D4D4D0] rounded-lg focus:outline-none focus:border-[#C2410C] focus:bg-white"
                    />
                  </div>
                  <div>
                    <label htmlFor="laser-height" className="block text-sm font-medium text-[#18181B] mb-1.5">
                      Height (cm)
                    </label>
                    <input
                      id="laser-height"
                      type="number"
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

                <div className="grid grid-cols-3 gap-4">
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
                      className="w-full px-3 py-2.5 text-sm font-mono tabular-nums bg-[#F8F8F6] border border-[#D4D4D0] rounded-lg focus:outline-none focus:border-[#C2410C] focus:bg-white"
                    />
                  </div>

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
                      className="w-full px-3 py-2.5 text-sm font-mono tabular-nums bg-[#F8F8F6] border border-[#D4D4D0] rounded-lg focus:outline-none focus:border-[#C2410C] focus:bg-white"
                    />
                  </div>
                </div>
              </div>

              {/* Material Sheet Bed Footprint Preview */}
              <div className="md:col-span-5 bg-[#F8F8F6] border border-[#E2E2DF] rounded-lg p-4 space-y-2.5">
                <div className="flex items-center justify-between text-xs text-[#52525B]">
                  <span className="inline-flex items-center gap-1.5 font-medium text-[#18181B]">
                    <Layers className="w-3.5 h-3.5" aria-hidden="true" />
                    Sheet Footprint
                  </span>
                  <span className="font-mono tabular-nums">
                    Bed {bedWidth} × {bedHeight} cm
                  </span>
                </div>
                <div className="w-full aspect-[3/2] bg-white border border-[#D4D4D0] rounded p-2 flex items-start justify-start relative overflow-hidden">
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
                  Area {(widthCm * heightCm).toFixed(0)} cm² · ~{quote.sheetSharePct}% of sheet
                </p>
              </div>
            </div>

            <div className="pt-2">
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
                ? 'Submitting Laser Order...'
                : `Submit Laser Order · ${formatCurrency(quote.totalPrice)}`}
            </button>
          </div>
        </form>

        {/* Contiguous Right-Column Laser Quote */}
        <aside className="lg:col-span-4 lg:sticky lg:top-24 bg-white border border-[#E2E2DF] rounded-xl p-6 space-y-5">
          <div className="border-b border-[#EFEFED] pb-4">
            <h2 className="text-lg font-semibold text-[#18181B]">Live Laser Quote</h2>
            <p className="text-xs text-[#52525B] mt-1">
              Calculated from active laser engraving &amp; cutting rates
            </p>
          </div>

          <div className="space-y-3 text-sm">
            <div className="flex justify-between gap-2">
              <span className="text-[#52525B]">Material</span>
              <span className="font-medium text-[#18181B] text-right">
                {activeMaterial ? activeMaterial.name : 'None'}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-[#52525B]">Stock Allocation (~{quote.sheetSharePct}%/unit)</span>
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
            <div className="flex justify-between gap-2">
              <span className="text-[#52525B]">Alignment &amp; Focus Setup</span>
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
              <span>Per unit ({quantity} {quantity === 1 ? 'piece' : 'pieces'})</span>
              <span className="font-mono tabular-nums">{formatCurrency(quote.unitPrice)}</span>
            </div>
            {quote.totalPrice === pricing.minimumOrderTotal && (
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
