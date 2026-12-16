import { useEffect, useMemo, useState } from 'react';
import { Check, HelpCircle, Lock, RotateCcw } from 'lucide-react';
import {
  DEFAULT_LASER_MATERIALS,
  DEFAULT_LASER_PRICING,
  DEFAULT_PRINT_PRICING,
  FILAMENT_TYPE_GUIDES,
} from '../data/defaults';
import type { LaserPricingConfig, PrintPricingConfig } from '../types/fabrication';
import {
  calculateLaserQuote,
  calculatePrintQuote,
  formatCurrency,
} from '../utils/fabricationLogic';

interface PricingManagerViewProps {
  printPricing: PrintPricingConfig;
  laserPricing: LaserPricingConfig;
  onSavePrintPricing: (next: PrintPricingConfig) => Promise<void>;
  onSaveLaserPricing: (next: LaserPricingConfig) => Promise<void>;
  isAdmin: boolean;
  isSignedIn: boolean;
  onSignIn: () => void;
}

export function PricingManagerView({
  printPricing,
  laserPricing,
  onSavePrintPricing,
  onSaveLaserPricing,
  isAdmin,
  isSignedIn,
  onSignIn,
}: PricingManagerViewProps) {
  const [printDraft, setPrintDraft] = useState<PrintPricingConfig>(printPricing);
  const [laserDraft, setLaserDraft] = useState<LaserPricingConfig>(laserPricing);
  const [savingPrint, setSavingPrint] = useState<boolean>(false);
  const [savingLaser, setSavingLaser] = useState<boolean>(false);
  const [printSavedNotice, setPrintSavedNotice] = useState<boolean>(false);
  const [laserSavedNotice, setLaserSavedNotice] = useState<boolean>(false);
  const [showFilamentGuide, setShowFilamentGuide] = useState<boolean>(false);

  useEffect(() => {
    setPrintDraft(printPricing);
  }, [printPricing]);

  useEffect(() => {
    setLaserDraft(laserPricing);
  }, [laserPricing]);

  const samplePrintQuote = useMemo(() => {
    return calculatePrintQuote(
      {
        plaType: 'PLA Basic',
        weightGrams: 100,
        printHours: 3,
        quantity: 1,
        rushOrder: false,
      },
      printDraft
    );
  }, [printDraft]);

  const sampleLaserQuote = useMemo(() => {
    return calculateLaserQuote(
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
      },
      laserDraft,
      DEFAULT_LASER_MATERIALS[0]
    );
  }, [laserDraft]);

  const updatePrintField = (key: keyof PrintPricingConfig, value: number) => {
    if (!isAdmin) return;
    setPrintSavedNotice(false);
    setPrintDraft((prev) => ({
      ...prev,
      [key]: Number.isFinite(value) ? Math.max(0, value) : 0,
    }));
  };

  const updateLaserField = (key: keyof LaserPricingConfig, value: number) => {
    if (!isAdmin) return;
    setLaserSavedNotice(false);
    setLaserDraft((prev) => ({
      ...prev,
      [key]: Number.isFinite(value) ? Math.max(0, value) : 0,
    }));
  };

  const handleSavePrint = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    setSavingPrint(true);
    try {
      await onSavePrintPricing(printDraft);
      setPrintSavedNotice(true);
    } finally {
      setSavingPrint(false);
    }
  };

  const handleSaveLaser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    setSavingLaser(true);
    try {
      await onSaveLaserPricing(laserDraft);
      setLaserSavedNotice(true);
    } finally {
      setSavingLaser(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <section className="bg-white border border-[#E2E2DF] rounded-xl p-6 sm:p-8 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1.5">
          <h1 className="text-2xl sm:text-3xl font-semibold text-[#18181B]">
            Studio Pricing Schedule
          </h1>
          <p className="text-sm text-[#52525B] max-w-[64ch]">
            {isAdmin
              ? 'Adjust 3D printing filament rates and laser engraving/cutting pricing independently. Saved changes update customer quote calculators immediately.'
              : 'Transparent studio rates for 3D printing filaments and laser cutting/engraving jobs.'}
          </p>
        </div>

        {!isAdmin && (
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1.5 text-xs text-[#52525B]">
              <Lock className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {isSignedIn ? 'Owner account required to edit' : 'Read-only customer view'}
              </span>
            </span>
            {!isSignedIn && (
              <button
                type="button"
                onClick={onSignIn}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#18181B] rounded-lg hover:bg-[#27272A] transition-colors whitespace-nowrap"
              >
                Sign In as Studio Owner
              </button>
            )}
          </div>
        )}
      </section>

      {/* Two Distinct Pricing Areas: 3D Printing Pricing & Laser Engraving Pricing */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-8 items-start">
        {/* AREA 1: 3D PRINTING PRICING */}
        <form
          onSubmit={handleSavePrint}
          className="bg-white border border-[#E2E2DF] rounded-xl p-6 sm:p-8 space-y-6"
        >
          <div className="flex items-start justify-between gap-4 border-b border-[#EFEFED] pb-4">
            <div className="min-w-0">
              <h2 className="text-xl font-semibold text-[#18181B]">3D Printing Pricing</h2>
              <p className="text-xs text-[#52525B] mt-1">
                Base machine rates, filament per-gram rates, and multipliers
              </p>
            </div>
            <div className="text-right shrink-0">
              <span className="text-xs text-[#52525B] block whitespace-nowrap">
                Sample 100g · 3h PLA Basic
              </span>
              <span className="text-lg font-semibold font-mono tabular-nums text-[#C2410C]">
                {formatCurrency(samplePrintQuote.totalPrice)}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <RateField
              id="pp-setup"
              label="Bed Setup Fee ($)"
              step="0.25"
              value={printDraft.setupFee}
              editable={isAdmin}
              formatPrefix="$"
              onChange={(v) => updatePrintField('setupFee', v)}
            />
            <RateField
              id="pp-hourly"
              label="Machine Time ($/hr)"
              step="0.25"
              value={printDraft.hourlyRate}
              editable={isAdmin}
              formatPrefix="$"
              onChange={(v) => updatePrintField('hourlyRate', v)}
            />
            <RateField
              id="pp-min"
              label="Minimum Order ($)"
              step="0.50"
              value={printDraft.minimumOrderTotal}
              editable={isAdmin}
              formatPrefix="$"
              onChange={(v) => updatePrintField('minimumOrderTotal', v)}
            />
          </div>

          <div className="pt-2 border-t border-[#EFEFED] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-[#18181B]">Filament Rates ($ / gram)</h3>
              <button
                type="button"
                aria-expanded={showFilamentGuide}
                onClick={() => setShowFilamentGuide((prev) => !prev)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#C2410C] hover:text-[#9A3412] transition-colors whitespace-nowrap"
              >
                <HelpCircle className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{showFilamentGuide ? 'Hide filament guide' : 'What each filament is for'}</span>
              </button>
            </div>
            {showFilamentGuide && (
              <div className="bg-[#F8F8F6] border border-[#E2E2DF] rounded-lg p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {FILAMENT_TYPE_GUIDES.map((guide) => (
                  <div key={guide.type} className="bg-white border border-[#E2E2DF] rounded-md p-2.5 space-y-0.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-xs font-semibold text-[#18181B]">{guide.type}</span>
                      <span className="text-[11px] font-mono tabular-nums text-[#71717A]">
                        {guide.nozzleTempC}°C
                      </span>
                    </div>
                    <p className="text-[11px] text-[#52525B] leading-snug">{guide.tagline}</p>
                    <p className="text-[11px] text-[#71717A] leading-snug">Best for: {guide.bestFor}</p>
                  </div>
                ))}
              </div>
            )}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
              <RateField
                id="pp-pla-basic"
                label="PLA Basic ($/g)"
                step="0.005"
                value={printDraft.plaBasicPerGram}
                editable={isAdmin}
                formatPrefix="$"
                decimals={3}
                onChange={(v) => updatePrintField('plaBasicPerGram', v)}
              />
              <RateField
                id="pp-petg-basic"
                label="PETG Basic ($/g)"
                step="0.005"
                value={printDraft.petgBasicPerGram}
                editable={isAdmin}
                formatPrefix="$"
                decimals={3}
                onChange={(v) => updatePrintField('petgBasicPerGram', v)}
              />
              <RateField
                id="pp-abs"
                label="ABS ($/g)"
                step="0.005"
                value={printDraft.absPerGram}
                editable={isAdmin}
                formatPrefix="$"
                decimals={3}
                onChange={(v) => updatePrintField('absPerGram', v)}
              />
              <RateField
                id="pp-pla-cf"
                label="PLA CF ($/g)"
                step="0.005"
                value={printDraft.plaCfPerGram}
                editable={isAdmin}
                formatPrefix="$"
                decimals={3}
                onChange={(v) => updatePrintField('plaCfPerGram', v)}
              />
              <RateField
                id="pp-pla-support"
                label="PLA Support ($/g)"
                step="0.005"
                value={printDraft.plaSupportPerGram}
                editable={isAdmin}
                formatPrefix="$"
                decimals={3}
                onChange={(v) => updatePrintField('plaSupportPerGram', v)}
              />
              <RateField
                id="pp-pla-filament"
                label="PLA Filament ($/g)"
                step="0.005"
                value={printDraft.plaFilamentPerGram}
                editable={isAdmin}
                formatPrefix="$"
                decimals={3}
                onChange={(v) => updatePrintField('plaFilamentPerGram', v)}
              />
              <RateField
                id="pp-matte"
                label="Matte PLA ($/g)"
                step="0.005"
                value={printDraft.mattePlaPerGram}
                editable={isAdmin}
                formatPrefix="$"
                decimals={3}
                onChange={(v) => updatePrintField('mattePlaPerGram', v)}
              />
              <RateField
                id="pp-silk"
                label="Silk PLA ($/g)"
                step="0.005"
                value={printDraft.silkPlaPerGram}
                editable={isAdmin}
                formatPrefix="$"
                decimals={3}
                onChange={(v) => updatePrintField('silkPlaPerGram', v)}
              />
              <RateField
                id="pp-plus"
                label="PLA+ ($/g)"
                step="0.005"
                value={printDraft.plaPlusPerGram}
                editable={isAdmin}
                formatPrefix="$"
                decimals={3}
                onChange={(v) => updatePrintField('plaPlusPerGram', v)}
              />
              <RateField
                id="pp-marble"
                label="Marble PLA ($/g)"
                step="0.005"
                value={printDraft.marblePlaPerGram}
                editable={isAdmin}
                formatPrefix="$"
                decimals={3}
                onChange={(v) => updatePrintField('marblePlaPerGram', v)}
              />
            </div>
          </div>

          <div className="pt-2 border-t border-[#EFEFED] space-y-3">
            <h3 className="text-sm font-semibold text-[#18181B]">Turnaround &amp; Volume Discounts</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <RateField
                id="pp-rush"
                label="Rush Multiplier"
                step="0.05"
                min={1}
                value={printDraft.rushMultiplier}
                editable={isAdmin}
                formatSuffix="×"
                onChange={(v) => updatePrintField('rushMultiplier', Math.max(1, v))}
              />
              <RateField
                id="pp-bulk5"
                label="5+ Units Off (%)"
                step="1"
                value={printDraft.bulkDiscountFivePct}
                editable={isAdmin}
                decimals={0}
                formatSuffix="%"
                onChange={(v) => updatePrintField('bulkDiscountFivePct', Math.min(80, v))}
              />
              <RateField
                id="pp-bulk10"
                label="10+ Units Off (%)"
                step="1"
                value={printDraft.bulkDiscountTenPct}
                editable={isAdmin}
                decimals={0}
                formatSuffix="%"
                onChange={(v) => updatePrintField('bulkDiscountTenPct', Math.min(80, v))}
              />
            </div>
          </div>

          {isAdmin && (
            <div className="pt-4 border-t border-[#EFEFED] flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => {
                  setPrintDraft(DEFAULT_PRINT_PRICING);
                  setPrintSavedNotice(false);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#52525B] hover:text-[#18181B] border border-[#D4D4D0] rounded-lg transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Reset Print Defaults</span>
              </button>

              <div className="flex items-center gap-3">
                {printSavedNotice && (
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-[#16A34A]">
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    3D Print Pricing Saved
                  </span>
                )}
                <button
                  type="submit"
                  disabled={savingPrint}
                  className="px-5 py-2.5 text-sm font-semibold text-white bg-[#18181B] rounded-lg hover:bg-[#27272A] disabled:opacity-60 transition-colors"
                >
                  {savingPrint ? 'Saving...' : 'Save 3D Print Pricing'}
                </button>
              </div>
            </div>
          )}
        </form>

        {/* AREA 2: LASER ENGRAVING & CUTTING PRICING */}
        <form
          onSubmit={handleSaveLaser}
          className="bg-white border border-[#E2E2DF] rounded-xl p-6 sm:p-8 space-y-6"
        >
          <div className="flex items-start justify-between gap-4 border-b border-[#EFEFED] pb-4">
            <div className="min-w-0">
              <h2 className="text-xl font-semibold text-[#18181B]">
                Laser Engraving &amp; Cutting Pricing
              </h2>
              <p className="text-xs text-[#52525B] mt-1">
                Engraving area rates, vector cut rates, and sheet markups
              </p>
            </div>
            <div className="text-right shrink-0">
              <span className="text-xs text-[#52525B] block whitespace-nowrap">
                Sample 15×10cm Walnut
              </span>
              <span className="text-lg font-semibold font-mono tabular-nums text-[#C2410C]">
                {formatCurrency(sampleLaserQuote.totalPrice)}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <RateField
              id="lp-setup"
              label="Laser Setup Fee ($)"
              step="0.25"
              value={laserDraft.setupFee}
              editable={isAdmin}
              formatPrefix="$"
              onChange={(v) => updateLaserField('setupFee', v)}
            />
            <RateField
              id="lp-engrave"
              label="Engrave ($ / cm²)"
              step="0.01"
              value={laserDraft.engraveRatePerSqCm}
              editable={isAdmin}
              formatPrefix="$"
              onChange={(v) => updateLaserField('engraveRatePerSqCm', v)}
            />
            <RateField
              id="lp-cut"
              label="Vector Cut ($ / cm)"
              step="0.01"
              value={laserDraft.cutRatePerLinearCm}
              editable={isAdmin}
              formatPrefix="$"
              onChange={(v) => updateLaserField('cutRatePerLinearCm', v)}
            />
          </div>

          <div className="pt-2 border-t border-[#EFEFED] space-y-3">
            <h3 className="text-sm font-semibold text-[#18181B]">Detail, Passes &amp; Sheet Markup</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <RateField
                id="lp-dpi"
                label="600 DPI Multiplier"
                step="0.05"
                min={1}
                value={laserDraft.highDetailDpiMultiplier}
                editable={isAdmin}
                formatSuffix="×"
                onChange={(v) => updateLaserField('highDetailDpiMultiplier', Math.max(1, v))}
              />
              <RateField
                id="lp-pass"
                label="Extra Pass Factor"
                step="0.05"
                value={laserDraft.passMultiplier}
                editable={isAdmin}
                formatSuffix="×"
                onChange={(v) => updateLaserField('passMultiplier', v)}
              />
              <RateField
                id="lp-markup"
                label="Material Markup (%)"
                step="1"
                value={laserDraft.materialMarkupPct}
                editable={isAdmin}
                decimals={0}
                formatSuffix="%"
                onChange={(v) => updateLaserField('materialMarkupPct', v)}
              />
            </div>
          </div>

          <div className="pt-2 border-t border-[#EFEFED] space-y-3">
            <h3 className="text-sm font-semibold text-[#18181B]">Turnaround, Minimums &amp; Discounts</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <RateField
                id="lp-rush"
                label="Rush Multiplier"
                step="0.05"
                min={1}
                value={laserDraft.rushMultiplier}
                editable={isAdmin}
                formatSuffix="×"
                onChange={(v) => updateLaserField('rushMultiplier', Math.max(1, v))}
              />
              <RateField
                id="lp-bulk10"
                label="10+ Pieces Off (%)"
                step="1"
                value={laserDraft.bulkDiscountTenPct}
                editable={isAdmin}
                decimals={0}
                formatSuffix="%"
                onChange={(v) => updateLaserField('bulkDiscountTenPct', Math.min(80, v))}
              />
              <RateField
                id="lp-min"
                label="Minimum Order ($)"
                step="0.50"
                value={laserDraft.minimumOrderTotal}
                editable={isAdmin}
                formatPrefix="$"
                onChange={(v) => updateLaserField('minimumOrderTotal', v)}
              />
            </div>
          </div>

          {isAdmin && (
            <div className="pt-4 border-t border-[#EFEFED] flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => {
                  setLaserDraft(DEFAULT_LASER_PRICING);
                  setLaserSavedNotice(false);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#52525B] hover:text-[#18181B] border border-[#D4D4D0] rounded-lg transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Reset Laser Defaults</span>
              </button>

              <div className="flex items-center gap-3">
                {laserSavedNotice && (
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-[#16A34A]">
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    Laser Pricing Saved
                  </span>
                )}
                <button
                  type="submit"
                  disabled={savingLaser}
                  className="px-5 py-2.5 text-sm font-semibold text-white bg-[#C2410C] rounded-lg hover:bg-[#9A3412] disabled:opacity-60 transition-colors"
                >
                  {savingLaser ? 'Saving...' : 'Save Laser Pricing'}
                </button>
              </div>
            </div>
          )}
        </form>
      </div>
    </div>
  );
}

interface RateFieldProps {
  id: string;
  label: string;
  value: number;
  step: string;
  min?: number;
  editable: boolean;
  decimals?: number;
  formatPrefix?: string;
  formatSuffix?: string;
  onChange: (value: number) => void;
}

function RateField({
  id,
  label,
  value,
  step,
  min = 0,
  editable,
  decimals = 2,
  formatPrefix = '',
  formatSuffix = '',
  onChange,
}: RateFieldProps) {
  return (
    <div>
      <label htmlFor={id} className="block text-xs font-medium text-[#52525B] mb-1.5">
        {label}
      </label>
      {editable ? (
        <input
          id={id}
          type="number"
          step={step}
          min={min}
          value={value}
          onChange={(e) => onChange(parseFloat(e.target.value))}
          className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-[#F8F8F6] border border-[#D4D4D0] rounded-lg focus:outline-none focus:border-[#C2410C] focus:bg-white"
        />
      ) : (
        <div
          id={id}
          className="w-full px-3 py-2 text-sm font-mono tabular-nums text-[#18181B] bg-[#F8F8F6] border border-[#E2E2DF] rounded-lg"
        >
          {formatPrefix}
          {value.toFixed(decimals)}
          {formatSuffix}
        </div>
      )}
    </div>
  );
}
