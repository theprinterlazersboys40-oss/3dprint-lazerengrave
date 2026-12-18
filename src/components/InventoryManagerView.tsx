import { useEffect, useMemo, useRef, useState } from 'react';
import { Lock, Package, Plus, Trash2 } from 'lucide-react';
import { LASER_BLANK_PRESETS } from '../data/defaults';
import {
  FILAMENT_GROUPS,
  LASER_CATEGORIES,
  LASER_CATEGORY_GROUPS,
  STAIN_TONES,
  XTOOL_S1_MAX_HEIGHT_CM,
  XTOOL_S1_MAX_WIDTH_CM,
  type LaserCategory,
  type LaserItemKind,
  type LaserMaterialItem,
  type PlaType,
  type PrintMaterialItem,
  type StainOption,
  type StainTone,
} from '../types/fabrication';
import {
  getDefaultLaserCategoryCapabilities,
  getEffectiveLaserBedSize,
  getRecommendedNozzleTemp,
  isLaserBlankItem,
  isLowStockLaser,
  isLowStockPrint,
  resolveColorHex,
} from '../utils/fabricationLogic';

interface InventoryManagerViewProps {
  printMaterials: PrintMaterialItem[];
  laserMaterials: LaserMaterialItem[];
  stainOptions: StainOption[];
  isAdmin: boolean;
  isSignedIn: boolean;
  onSignIn: () => void;
  onUpsertPrintMaterial: (item: PrintMaterialItem) => Promise<void>;
  onDeletePrintMaterial: (id: string) => Promise<void>;
  onUpsertLaserMaterial: (item: LaserMaterialItem) => Promise<void>;
  onDeleteLaserMaterial: (id: string) => Promise<void>;
  onUpsertStainOption: (item: StainOption) => Promise<void>;
  onDeleteStainOption: (id: string) => Promise<void>;
}

export function InventoryManagerView({
  printMaterials,
  laserMaterials,
  stainOptions,
  isAdmin,
  isSignedIn,
  onSignIn,
  onUpsertPrintMaterial,
  onDeletePrintMaterial,
  onUpsertLaserMaterial,
  onDeleteLaserMaterial,
  onUpsertStainOption,
  onDeleteStainOption,
}: InventoryManagerViewProps) {
  const [imgFailed, setImgFailed] = useState<boolean>(false);
  const [laserFilter, setLaserFilter] = useState<'All' | 'Blanks' | LaserCategory>('All');

  // Inline new spreadsheet row state (Owner only)
  const [newRowPlaType, setNewRowPlaType] = useState<PlaType>('PLA Basic');
  const [newRowColor, setNewRowColor] = useState<string>('');
  const [newRowHex, setNewRowHex] = useState<string>('#71717A');
  const [newRowHexCustom, setNewRowHexCustom] = useState<boolean>(false);
  const [newRowRolls, setNewRowRolls] = useState<number>(1);
  const [printFormError, setPrintFormError] = useState<string>('');

  // New laser material / studio blank form state (Owner only)
  const [showAddLaser, setShowAddLaser] = useState<boolean>(false);
  const [newLaserKind, setNewLaserKind] = useState<LaserItemKind>('sheet');
  const [newLaserName, setNewLaserName] = useState<string>('');
  const [newLaserCat, setNewLaserCat] = useState<LaserCategory>('Hardwood');
  const [newLaserColor, setNewLaserColor] = useState<string>('Walnut');
  const [newLaserHex, setNewLaserHex] = useState<string>('#5C4033');
  const [newLaserHexCustom, setNewLaserHexCustom] = useState<boolean>(false);
  const [newLaserThickness, setNewLaserThickness] = useState<number>(3.0);
  const [newLaserWidth, setNewLaserWidth] = useState<number>(45);
  const [newLaserHeight, setNewLaserHeight] = useState<number>(30);
  const [newLaserPrice, setNewLaserPrice] = useState<number>(15);
  const [newLaserSheets, setNewLaserSheets] = useState<number>(10);
  const [newLaserCut, setNewLaserCut] = useState<boolean>(true);
  const [newLaserEngrave, setNewLaserEngrave] = useState<boolean>(true);
  const [laserFormError, setLaserFormError] = useState<string>('');

  // New stain option form state (Owner only)
  const [showAddStain, setShowAddStain] = useState<boolean>(false);
  const [newStainName, setNewStainName] = useState<string>('');
  const [newStainTone, setNewStainTone] = useState<StainTone>('Medium');
  const [newStainHex, setNewStainHex] = useState<string>('#8B5A2B');
  const [newStainNotes, setNewStainNotes] = useState<string>('');
  const [stainFormError, setStainFormError] = useState<string>('');

  const hasBlanks = useMemo(
    () => laserMaterials.some((m) => isLaserBlankItem(m)),
    [laserMaterials]
  );

  const availableLaserCategories = useMemo(
    () =>
      LASER_CATEGORIES.filter((cat) =>
        laserMaterials.some((m) => m.category === cat)
      ),
    [laserMaterials]
  );

  useEffect(() => {
    if (laserFilter === 'Blanks' && !hasBlanks) {
      setLaserFilter('All');
      return;
    }
    if (
      laserFilter !== 'All' &&
      laserFilter !== 'Blanks' &&
      !availableLaserCategories.includes(laserFilter)
    ) {
      setLaserFilter('All');
    }
  }, [laserFilter, availableLaserCategories, hasBlanks]);

  const filteredLaser = useMemo(() => {
    if (laserFilter === 'All') return laserMaterials;
    if (laserFilter === 'Blanks') return laserMaterials.filter((m) => isLaserBlankItem(m));
    return laserMaterials.filter((m) => m.category === laserFilter);
  }, [laserMaterials, laserFilter]);

  const handleSelectNewLaserCategory = (cat: LaserCategory) => {
    setNewLaserCat(cat);
    const defaults = getDefaultLaserCategoryCapabilities(cat);
    setNewLaserCut(newLaserKind === 'blank' ? false : defaults.supportsCut);
    setNewLaserEngrave(defaults.supportsEngrave);
  };

  const handleSwitchNewLaserKind = (kind: LaserItemKind) => {
    setNewLaserKind(kind);
    setLaserFormError('');
    if (kind === 'blank') {
      const firstPreset = LASER_BLANK_PRESETS[0];
      setNewLaserName(firstPreset.name);
      setNewLaserCat(firstPreset.category);
      setNewLaserColor(firstPreset.colorName);
      setNewLaserHex(firstPreset.swatchHex);
      setNewLaserHexCustom(false);
      setNewLaserThickness(firstPreset.thicknessMm);
      setNewLaserWidth(firstPreset.widthCm);
      setNewLaserHeight(firstPreset.heightCm);
      setNewLaserPrice(firstPreset.pricePerItem);
      setNewLaserSheets(firstPreset.stockItems);
      setNewLaserCut(false);
      setNewLaserEngrave(true);
    } else {
      setNewLaserName('');
      setNewLaserCat('Hardwood');
      setNewLaserColor('Walnut');
      setNewLaserHex('#5C4033');
      setNewLaserHexCustom(false);
      setNewLaserThickness(3.0);
      setNewLaserWidth(45);
      setNewLaserHeight(30);
      setNewLaserPrice(15);
      setNewLaserSheets(10);
      setNewLaserCut(true);
      setNewLaserEngrave(true);
    }
  };

  const applyLaserBlankPreset = (preset: (typeof LASER_BLANK_PRESETS)[number]) => {
    setNewLaserKind('blank');
    setNewLaserName(preset.name);
    setNewLaserCat(preset.category);
    setNewLaserColor(preset.colorName);
    setNewLaserHex(preset.swatchHex);
    setNewLaserHexCustom(false);
    setNewLaserThickness(preset.thicknessMm);
    setNewLaserWidth(preset.widthCm);
    setNewLaserHeight(preset.heightCm);
    setNewLaserPrice(preset.pricePerItem);
    setNewLaserSheets(preset.stockItems);
    setNewLaserCut(false);
    setNewLaserEngrave(true);
    setLaserFormError('');
  };

  const totalRolls = useMemo(
    () => printMaterials.reduce((sum, m) => sum + Math.max(0, m.spoolCount), 0),
    [printMaterials]
  );

  const handleAddPrintRow = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    const cleanColor = newRowColor.trim();
    if (!cleanColor) {
      setPrintFormError('Enter a filament color name (e.g. orange, charcoal).');
      return;
    }
    setPrintFormError('');
    const rolls = Math.max(0, Math.floor(Number.isFinite(newRowRolls) ? newRowRolls : 0));
    const slug = `${newRowPlaType}-${cleanColor}`
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '')
      .slice(0, 32);
    const nextIdx = String(printMaterials.length + 1).padStart(2, '0');
    const id = `row-${nextIdx}-${slug || 'filament'}-${Date.now().toString().slice(-4)}`;

    const resolvedHex = /^#[0-9A-Fa-f]{6}$/.test(newRowHex)
      ? newRowHex
      : resolveColorHex(cleanColor);

    await onUpsertPrintMaterial({
      id,
      name: `${newRowPlaType} — ${cleanColor}`,
      plaType: newRowPlaType,
      colorName: cleanColor,
      colorHex: resolvedHex,
      brand: 'Studio Stock',
      nozzleTempC: getRecommendedNozzleTemp(newRowPlaType),
      stockGrams: rolls * 1000,
      spoolCount: rolls,
      reorderThresholdGrams: 1000,
      inStock: rolls > 0,
      updatedAt: new Date().toISOString(),
    });
    setNewRowColor('');
    setNewRowHex('#71717A');
    setNewRowHexCustom(false);
    setNewRowRolls(1);
  };

  const handleAddLaserMaterial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    if (!newLaserName.trim()) {
      setLaserFormError(
        newLaserKind === 'blank'
          ? 'Enter a studio blank or keychain name.'
          : 'Enter a laser sheet or material name.'
      );
      return;
    }
    if (!newLaserCut && !newLaserEngrave) {
      setLaserFormError('Enable at least Cut or Engrave capability.');
      return;
    }
    setLaserFormError('');
    const cleanColorName = newLaserColor.trim();
    const resolvedHex = /^#[0-9A-Fa-f]{6}$/.test(newLaserHex)
      ? newLaserHex
      : resolveColorHex(cleanColorName || newLaserName);
    const slug = `${newLaserName}-${cleanColorName}`
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '')
      .slice(0, 32);
    const id = `laser-${newLaserKind === 'blank' ? 'blank-' : ''}${slug || 'mat'}-${Date.now()
      .toString()
      .slice(-4)}`;
    await onUpsertLaserMaterial({
      id,
      name: newLaserName.trim(),
      category: newLaserCat,
      itemKind: newLaserKind,
      colorName: cleanColorName || undefined,
      thicknessMm: Math.max(0.5, newLaserThickness),
      sheetWidthCm: Math.min(XTOOL_S1_MAX_WIDTH_CM, Math.max(1, newLaserWidth)),
      sheetHeightCm: Math.min(XTOOL_S1_MAX_HEIGHT_CM, Math.max(1, newLaserHeight)),
      pricePerSheet: Math.max(0, newLaserPrice),
      supportsCut: newLaserCut,
      supportsEngrave: newLaserEngrave,
      stockSheets: Math.max(0, newLaserSheets),
      reorderThresholdSheets: 4,
      swatchHex: resolvedHex,
      inStock: newLaserSheets > 0,
      updatedAt: new Date().toISOString(),
    });
    setNewLaserName('');
    setNewLaserColor('');
    setNewLaserHex('#5C4033');
    setNewLaserHexCustom(false);
    setShowAddLaser(false);
  };

  const adjustLaserStock = async (item: LaserMaterialItem, deltaSheets: number) => {
    if (!isAdmin) return;
    const nextSheets = Math.max(0, item.stockSheets + deltaSheets);
    await onUpsertLaserMaterial({
      ...item,
      stockSheets: nextSheets,
      inStock: nextSheets > 0 ? item.inStock : false,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleAddStainOption = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    const cleanName = newStainName.trim();
    if (!cleanName) {
      setStainFormError('Enter a wood stain name (e.g. Honey Maple).');
      return;
    }
    setStainFormError('');
    const slug = cleanName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '')
      .slice(0, 32);
    const id = `stain-${slug || 'finish'}-${Date.now().toString().slice(-4)}`;
    await onUpsertStainOption({
      id,
      name: cleanName,
      tone: newStainTone,
      swatchHex: /^#[0-9A-Fa-f]{6}$/.test(newStainHex) ? newStainHex : '#8B5A2B',
      notes: newStainNotes.trim() || `${newStainTone} wood stain finish.`,
      inStock: true,
      updatedAt: new Date().toISOString(),
    });
    setNewStainName('');
    setNewStainNotes('');
    setShowAddStain(false);
  };

  return (
    <div className="space-y-10">
      {/* Studio Inventory Header */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-7 bg-white border border-[#E2E2DF] rounded-xl p-6 sm:p-8 flex flex-col justify-between">
          <div className="space-y-3">
            <h1 className="text-2xl sm:text-3xl font-semibold text-[#18181B]">
              Printing &amp; Laser Material Inventory
            </h1>
            <p className="text-sm text-[#52525B] max-w-[58ch] leading-relaxed">
              Live studio spool ledger and laser sheet stock. Any filament with 1 or more rolls in
              stock is immediately selectable by customers in the 3D Printing Studio.
            </p>
          </div>

          <div className="pt-6 mt-6 border-t border-[#EFEFED] flex flex-wrap items-center justify-between gap-4 text-sm">
            <div className="flex flex-wrap items-center gap-6">
              <div>
                <span className="text-xs text-[#52525B] block">Filament Rolls</span>
                <span className="font-mono tabular-nums font-semibold text-[#18181B]">
                  {totalRolls} rolls across {printMaterials.length} rows
                </span>
              </div>
              <div className="h-8 w-px bg-[#E2E2DF]" aria-hidden="true" />
              <div>
                <span className="text-xs text-[#52525B] block">Laser Sheets &amp; Blanks</span>
                <span className="font-mono tabular-nums font-semibold text-[#18181B]">
                  {laserMaterials.reduce((sum, m) => sum + m.stockSheets, 0)} units across{' '}
                  {laserMaterials.length} SKUs
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 rounded-xl overflow-hidden border border-[#E2E2DF] bg-[#EFEFED] min-h-[200px]">
          {!imgFailed ? (
            <img
              src="/src/assets/images/material_pla_spools_1797426493011.jpg"
              alt="Five PLA filament spools in charcoal, ivory, sage, terracotta, and bronze"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover lg:h-full"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center">
              <Package className="w-8 h-8 text-[#52525B] mb-2" aria-hidden="true" />
              <p className="text-sm font-medium text-[#18181B]">Studio Filament &amp; Sheet Rack</p>
            </div>
          )}
        </div>
      </section>

      {/* Read-Only vs Owner Mode Banner */}
      {!isAdmin && (
        <section className="bg-white border border-[#E2E2DF] rounded-xl px-6 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Lock className="w-4 h-4 text-[#52525B] shrink-0" aria-hidden="true" />
            <p className="text-xs sm:text-sm text-[#52525B]">
              {isSignedIn
                ? 'Viewing studio stock in read-only mode. Sign in with the studio owner account to add, edit, or delete inventory rows.'
                : 'Customers view live studio inventory in read-only mode. Studio owners can sign in to edit rolls, colors, and materials.'}
            </p>
          </div>
          {!isSignedIn && (
            <button
              type="button"
              onClick={onSignIn}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#18181B] rounded-lg hover:bg-[#27272A] transition-colors whitespace-nowrap"
            >
              Sign In as Studio Owner
            </button>
          )}
        </section>
      )}

      {/* SECTION 1: 3-COLUMN FILAMENT SPREADSHEET */}
      <section className="bg-white border border-[#D4D4D0] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E2E2DF] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-[#18181B]">3D Printing Filament Sheet</h2>
            <p className="text-xs text-[#52525B] mt-0.5">
              {isAdmin
                ? 'Click any cell to edit PLA Type, Color, or Number of Rolls directly.'
                : 'Current filament inventory by type, color, and roll count.'}
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums text-[#52525B]">
            {printMaterials.filter((m) => m.spoolCount > 0 && m.inStock).length} in stock ·{' '}
            {printMaterials.filter((m) => m.spoolCount === 0 || !m.inStock).length} out of stock
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              {/* Spreadsheet column letters A / B / C */}
              <tr className="bg-[#F3F4F6] border-b border-[#D4D4D0] text-[11px] font-medium text-[#52525B] select-none">
                <th
                  aria-label="Row"
                  className="w-12 py-1.5 px-2 text-center border-r border-[#D4D4D0] bg-[#E5E7EB]/60"
                />
                <th className="py-1.5 px-3 text-center border-r border-[#D4D4D0] font-semibold text-[#1D4ED8] bg-[#DBEAFE]/50 min-w-[180px]">
                  A
                </th>
                <th className="py-1.5 px-3 text-center border-r border-[#D4D4D0] font-medium min-w-[180px]">
                  B
                </th>
                <th className="py-1.5 px-3 text-center border-r border-[#D4D4D0] font-medium min-w-[155px]">
                  C
                </th>
                {isAdmin && (
                  <th className="py-1.5 px-3 text-center font-medium w-20">D</th>
                )}
              </tr>

              {/* Row 1: Sheet column titles */}
              <tr className="border-b-2 border-[#18181B] bg-white">
                <td className="py-2.5 px-2 text-center text-xs font-mono tabular-nums text-[#52525B] bg-[#E5E7EB]/40 border-r border-[#D4D4D0]">
                  1
                </td>
                <th
                  scope="col"
                  className="py-2.5 px-4 text-center font-semibold text-[#18181B] border-r border-[#D4D4D0]"
                >
                  PLA Type
                </th>
                <th
                  scope="col"
                  className="py-2.5 px-4 text-center font-semibold text-[#18181B] border-r border-[#D4D4D0]"
                >
                  Color
                </th>
                <th
                  scope="col"
                  className="py-2.5 px-4 text-center font-semibold text-[#18181B] border-r border-[#D4D4D0]"
                >
                  Number of Rolls
                </th>
                {isAdmin && (
                  <th scope="col" className="py-2.5 px-3 text-center font-semibold text-[#18181B]">
                    Remove
                  </th>
                )}
              </tr>
            </thead>

            <tbody>
              {printMaterials.map((item, idx) => (
                <FilamentSpreadsheetRow
                  key={item.id}
                  rowNumber={idx + 2}
                  item={item}
                  isAdmin={isAdmin}
                  onUpsert={onUpsertPrintMaterial}
                  onDelete={onDeletePrintMaterial}
                />
              ))}
            </tbody>
          </table>
        </div>

        {/* Inline Add Row (Owner Only) */}
        {isAdmin && (
          <form
            onSubmit={handleAddPrintRow}
            className="px-4 py-3.5 bg-[#F8F8F6] border-t border-[#D4D4D0] flex flex-wrap items-center gap-3"
          >
            <span className="text-xs font-semibold text-[#18181B] mr-1">+ Add Row</span>
            <select
              aria-label="New row PLA type"
              value={newRowPlaType}
              onChange={(e) => setNewRowPlaType(e.target.value as PlaType)}
              className="px-3 py-1.5 text-sm bg-white border border-[#D4D4D0] rounded-md focus:outline-none focus:border-[#2563EB]"
            >
              {FILAMENT_GROUPS.map((group) => (
                <optgroup key={group.id} label={group.label}>
                  {group.types.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
            <div className="flex items-center gap-2 px-2.5 py-1 bg-white border border-[#D4D4D0] rounded-md focus-within:border-[#2563EB]">
              <label
                className="relative w-6 h-6 rounded border border-black/15 shrink-0 cursor-pointer block overflow-hidden focus-within:ring-2 focus-within:ring-[#2563EB]"
                style={{ backgroundColor: newRowHex }}
                title={
                  newRowHexCustom
                    ? `Custom swatch (${newRowHex.toUpperCase()}) — click square to change`
                    : 'Auto-matched color — click square to customize'
                }
              >
                <input
                  aria-label="New row color swatch"
                  type="color"
                  value={newRowHex}
                  onChange={(e) => {
                    setNewRowHex(e.target.value);
                    setNewRowHexCustom(true);
                  }}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                />
              </label>
              <input
                aria-label="New row color"
                type="text"
                value={newRowColor}
                onChange={(e) => {
                  const nextColor = e.target.value;
                  setNewRowColor(nextColor);
                  if (!newRowHexCustom) {
                    setNewRowHex(resolveColorHex(nextColor));
                  }
                }}
                placeholder="Color (e.g. orange)"
                className="py-0.5 text-sm bg-transparent focus:outline-none min-w-[145px]"
              />
              {newRowHexCustom && (
                <button
                  type="button"
                  onClick={() => {
                    setNewRowHexCustom(false);
                    setNewRowHex(resolveColorHex(newRowColor));
                  }}
                  title="Reset square to automatic color from name"
                  className="px-1.5 py-0.5 text-[11px] font-medium text-[#52525B] hover:text-[#18181B] bg-[#EFEFED] hover:bg-[#E2E2DF] rounded transition-colors whitespace-nowrap shrink-0"
                >
                  Auto
                </button>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              <label htmlFor="new-row-rolls" className="text-xs text-[#52525B]">
                Rolls:
              </label>
              <input
                id="new-row-rolls"
                type="number"
                min={0}
                max={500}
                value={newRowRolls}
                onChange={(e) => setNewRowRolls(Math.max(0, Math.floor(Number(e.target.value) || 0)))}
                className="w-20 px-2.5 py-1.5 text-sm font-mono tabular-nums text-center bg-white border border-[#D4D4D0] rounded-md focus:outline-none focus:border-[#2563EB]"
              />
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-white bg-[#18181B] rounded-md hover:bg-[#27272A] transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Add Filament Row</span>
            </button>
            {printFormError && <p className="text-xs text-[#DC2626] w-full">{printFormError}</p>}
          </form>
        )}
      </section>

      {/* SECTION 2: LASER CUTTING & ENGRAVING MATERIAL INVENTORY */}
      <section className="bg-white border border-[#E2E2DF] rounded-xl overflow-hidden">
        <div className="p-6 border-b border-[#EFEFED] flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold text-[#18181B]">
              Laser Materials &amp; Studio Blanks
            </h2>
            <p className="text-xs text-[#52525B] mt-1">
              {isAdmin
                ? 'Manage cuttable sheets and studio blanks (like leather, metal, and wood keychains). Click any color square or color name to update.'
                : 'xTool S1 Diode & 2W IR sheets and studio-supplied keychain blanks.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex flex-wrap items-center gap-1 p-1 bg-[#EFEFED] rounded-lg">
              <button
                type="button"
                onClick={() => setLaserFilter('All')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  laserFilter === 'All' ? 'bg-white text-[#18181B] shadow-sm' : 'text-[#52525B]'
                }`}
              >
                All
              </button>
              {hasBlanks && (
                <button
                  type="button"
                  onClick={() => setLaserFilter('Blanks')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    laserFilter === 'Blanks'
                      ? 'bg-white text-[#18181B] shadow-sm'
                      : 'text-[#52525B]'
                  }`}
                >
                  Studio Blanks
                </button>
              )}
              {availableLaserCategories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setLaserFilter(cat)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    laserFilter === cat ? 'bg-white text-[#18181B] shadow-sm' : 'text-[#52525B]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            {isAdmin && (
              <button
                type="button"
                onClick={() => setShowAddLaser((v) => !v)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#C2410C] rounded-lg hover:bg-[#9A3412] transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{showAddLaser ? 'Close Form' : 'Add Sheet or Blank'}</span>
              </button>
            )}
          </div>
        </div>

        {isAdmin && showAddLaser && (
          <form
            onSubmit={handleAddLaserMaterial}
            className="p-6 bg-[#F8F8F6] border-b border-[#E2E2DF] space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1 p-1 bg-[#EFEFED] rounded-lg">
                <button
                  type="button"
                  onClick={() => handleSwitchNewLaserKind('sheet')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    newLaserKind === 'sheet'
                      ? 'bg-white text-[#18181B] shadow-sm'
                      : 'text-[#52525B] hover:text-[#18181B]'
                  }`}
                >
                  Sheet Stock (Per Sheet)
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchNewLaserKind('blank')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    newLaserKind === 'blank'
                      ? 'bg-white text-[#18181B] shadow-sm'
                      : 'text-[#52525B] hover:text-[#18181B]'
                  }`}
                >
                  Studio Blank / Keychain (Per Item)
                </button>
              </div>

              {newLaserKind === 'blank' && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs text-[#52525B]">Quick keychains:</span>
                  {LASER_BLANK_PRESETS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => applyLaserBlankPreset(preset)}
                      className="px-2.5 py-1 text-xs font-medium text-[#18181B] bg-white border border-[#D4D4D0] rounded-md hover:border-[#C2410C] hover:text-[#C2410C] transition-colors whitespace-nowrap"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label htmlFor="new-laser-name" className="block text-xs font-medium text-[#18181B] mb-1">
                  {newLaserKind === 'blank' ? 'Blank / Keychain Name' : 'Material Name'}
                </label>
                <input
                  id="new-laser-name"
                  type="text"
                  value={newLaserName}
                  onChange={(e) => setNewLaserName(e.target.value)}
                  placeholder={
                    newLaserKind === 'blank'
                      ? 'e.g. Leather Keychain Blank'
                      : 'e.g. Cherry Hardwood'
                  }
                  className="w-full px-3 py-2 text-sm bg-white border border-[#D4D4D0] rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="new-laser-cat" className="block text-xs font-medium text-[#18181B] mb-1">
                  Category
                </label>
                <select
                  id="new-laser-cat"
                  value={newLaserCat}
                  onChange={(e) => handleSelectNewLaserCategory(e.target.value as LaserCategory)}
                  className="w-full px-3 py-2 text-sm bg-white border border-[#D4D4D0] rounded-lg"
                >
                  {LASER_CATEGORY_GROUPS.map((group) => (
                    <optgroup key={group.label} label={group.label}>
                      {group.categories.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="new-laser-color-name" className="block text-xs font-medium text-[#18181B] mb-1">
                  Color &amp; Swatch
                </label>
                <div className="flex items-center gap-2 px-2.5 py-1.5 bg-white border border-[#D4D4D0] rounded-lg focus-within:border-[#C2410C]">
                  <label
                    className="relative w-6 h-6 rounded border border-black/15 shrink-0 cursor-pointer block overflow-hidden focus-within:ring-2 focus-within:ring-[#C2410C]"
                    style={{ backgroundColor: newLaserHex }}
                    title={
                      newLaserHexCustom
                        ? `Custom swatch (${newLaserHex.toUpperCase()}) — click square to change`
                        : 'Auto-matched color — click square to customize'
                    }
                  >
                    <input
                      aria-label="New laser swatch hex"
                      type="color"
                      value={newLaserHex}
                      onChange={(e) => {
                        setNewLaserHex(e.target.value);
                        setNewLaserHexCustom(true);
                      }}
                      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                    />
                  </label>
                  <input
                    id="new-laser-color-name"
                    type="text"
                    maxLength={40}
                    value={newLaserColor}
                    onChange={(e) => {
                      const nextColor = e.target.value;
                      setNewLaserColor(nextColor);
                      if (!newLaserHexCustom) {
                        setNewLaserHex(resolveColorHex(nextColor));
                      }
                    }}
                    placeholder="e.g. Saddle Brown"
                    className="w-full text-sm bg-transparent focus:outline-none min-w-0"
                  />
                  {newLaserHexCustom && (
                    <button
                      type="button"
                      onClick={() => {
                        setNewLaserHexCustom(false);
                        setNewLaserHex(resolveColorHex(newLaserColor || newLaserName));
                      }}
                      title="Reset square to automatic color from name"
                      className="px-1.5 py-0.5 text-[11px] font-medium text-[#52525B] hover:text-[#18181B] bg-[#EFEFED] hover:bg-[#E2E2DF] rounded transition-colors whitespace-nowrap shrink-0"
                    >
                      Auto
                    </button>
                  )}
                </div>
              </div>
              <div>
                <label htmlFor="new-laser-price" className="block text-xs font-medium text-[#18181B] mb-1">
                  {newLaserKind === 'blank' ? 'Flat Price / Item ($)' : 'Sheet Price ($)'}
                </label>
                <input
                  id="new-laser-price"
                  type="number"
                  step="0.25"
                  min={0}
                  value={newLaserPrice}
                  onChange={(e) => setNewLaserPrice(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-[#D4D4D0] rounded-lg"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-6 gap-4 items-end">
              <div>
                <label htmlFor="new-laser-thick" className="block text-xs font-medium text-[#18181B] mb-1">
                  Thickness (mm)
                </label>
                <input
                  id="new-laser-thick"
                  type="number"
                  step="0.1"
                  min={0.5}
                  value={newLaserThickness}
                  onChange={(e) => setNewLaserThickness(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-[#D4D4D0] rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="new-laser-w" className="block text-xs font-medium text-[#18181B] mb-1">
                  {newLaserKind === 'blank'
                    ? `Engrave W (cm · max ${XTOOL_S1_MAX_WIDTH_CM})`
                    : `Width (cm · max ${XTOOL_S1_MAX_WIDTH_CM})`}
                </label>
                <input
                  id="new-laser-w"
                  type="number"
                  step="0.1"
                  min={1}
                  max={XTOOL_S1_MAX_WIDTH_CM}
                  value={newLaserWidth}
                  onChange={(e) => setNewLaserWidth(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-[#D4D4D0] rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="new-laser-h" className="block text-xs font-medium text-[#18181B] mb-1">
                  {newLaserKind === 'blank'
                    ? `Engrave H (cm · max ${XTOOL_S1_MAX_HEIGHT_CM})`
                    : `Height (cm · max ${XTOOL_S1_MAX_HEIGHT_CM})`}
                </label>
                <input
                  id="new-laser-h"
                  type="number"
                  step="0.1"
                  min={1}
                  max={XTOOL_S1_MAX_HEIGHT_CM}
                  value={newLaserHeight}
                  onChange={(e) => setNewLaserHeight(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-[#D4D4D0] rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="new-laser-sheets" className="block text-xs font-medium text-[#18181B] mb-1">
                  {newLaserKind === 'blank' ? 'Items in Stock' : 'Sheets in Stock'}
                </label>
                <input
                  id="new-laser-sheets"
                  type="number"
                  min={0}
                  value={newLaserSheets}
                  onChange={(e) => setNewLaserSheets(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-[#D4D4D0] rounded-lg"
                />
              </div>
              <div className="flex flex-col gap-1.5 text-xs">
                <label className="inline-flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={newLaserCut}
                    onChange={(e) => setNewLaserCut(e.target.checked)}
                    className="accent-[#C2410C]"
                  />
                  <span>Supports Cut</span>
                </label>
                <label className="inline-flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={newLaserEngrave}
                    onChange={(e) => setNewLaserEngrave(e.target.checked)}
                    className="accent-[#C2410C]"
                  />
                  <span>Supports Engrave</span>
                </label>
              </div>
              <button
                type="submit"
                className="px-4 py-2 text-sm font-semibold text-white bg-[#18181B] rounded-lg hover:bg-[#27272A] transition-colors whitespace-nowrap"
              >
                {newLaserKind === 'blank' ? 'Save Studio Blank' : 'Save Material'}
              </button>
            </div>
            {laserFormError && <p className="text-xs text-[#DC2626]">{laserFormError}</p>}
          </form>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#EFEFED] text-xs font-medium text-[#52525B]">
                <th className="py-3 px-4">Material &amp; Color</th>
                <th className="py-3 px-4">Size &amp; Mode</th>
                <th className="py-3 px-4 text-right">Price</th>
                <th className="py-3 px-4 text-right">Stock</th>
                {isAdmin && <th className="py-3 px-4 text-right">Adjust</th>}
                <th className="py-3 px-4 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFEFED] text-sm">
              {filteredLaser.map((mat) => (
                <LaserMaterialRow
                  key={mat.id}
                  mat={mat}
                  isAdmin={isAdmin}
                  onUpsert={onUpsertLaserMaterial}
                  onAdjustStock={adjustLaserStock}
                  onDelete={onDeleteLaserMaterial}
                />
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* SECTION 3: WOOD STAIN FINISHES */}
      <section className="bg-white border border-[#E2E2DF] rounded-xl overflow-hidden">
        <div className="p-6 border-b border-[#EFEFED] flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold text-[#18181B]">Wood Stain Finishes</h2>
            <p className="text-xs text-[#52525B] mt-1">
              Preset stain swatches available for Hardwood, Plywood, Bring Your Own Wood, and Stain Only drop-offs
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <span className="text-xs font-mono tabular-nums text-[#52525B]">
              {stainOptions.filter((s) => s.inStock).length} of {stainOptions.length} available
            </span>
            {isAdmin && (
              <button
                type="button"
                onClick={() => setShowAddStain((v) => !v)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#C2410C] rounded-lg hover:bg-[#9A3412] transition-colors whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{showAddStain ? 'Close Form' : 'Add Stain Swatch'}</span>
              </button>
            )}
          </div>
        </div>

        {isAdmin && showAddStain && (
          <form
            onSubmit={handleAddStainOption}
            className="p-6 bg-[#F8F8F6] border-b border-[#E2E2DF] space-y-4"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
              <div>
                <label htmlFor="new-stain-name" className="block text-xs font-medium text-[#18181B] mb-1">
                  Stain Name
                </label>
                <input
                  id="new-stain-name"
                  type="text"
                  value={newStainName}
                  onChange={(e) => setNewStainName(e.target.value)}
                  placeholder="e.g. Honey Amber"
                  className="w-full px-3 py-2 text-sm bg-white border border-[#D4D4D0] rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="new-stain-tone" className="block text-xs font-medium text-[#18181B] mb-1">
                  Tone
                </label>
                <select
                  id="new-stain-tone"
                  value={newStainTone}
                  onChange={(e) => setNewStainTone(e.target.value as StainTone)}
                  className="w-full px-3 py-2 text-sm bg-white border border-[#D4D4D0] rounded-lg"
                >
                  {STAIN_TONES.map((tone) => (
                    <option key={tone} value={tone}>
                      {tone}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="new-stain-hex" className="block text-xs font-medium text-[#18181B] mb-1">
                  Swatch Color
                </label>
                <input
                  id="new-stain-hex"
                  type="color"
                  value={newStainHex}
                  onChange={(e) => setNewStainHex(e.target.value)}
                  className="w-full h-9 p-1 bg-white border border-[#D4D4D0] rounded-lg cursor-pointer"
                />
              </div>
              <div>
                <label htmlFor="new-stain-notes" className="block text-xs font-medium text-[#18181B] mb-1">
                  Finish Notes (Optional)
                </label>
                <input
                  id="new-stain-notes"
                  type="text"
                  value={newStainNotes}
                  onChange={(e) => setNewStainNotes(e.target.value)}
                  placeholder="e.g. Satin amber seal for maple & birch"
                  className="w-full px-3 py-2 text-sm bg-white border border-[#D4D4D0] rounded-lg"
                />
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              {stainFormError ? (
                <p className="text-xs text-[#DC2626]">{stainFormError}</p>
              ) : (
                <span className="text-xs text-[#52525B]">
                  Customers choose from available stains when ordering laser wood or Stain Only drop-offs.
                </span>
              )}
              <button
                type="submit"
                className="px-4 py-2 text-sm font-semibold text-white bg-[#18181B] rounded-lg hover:bg-[#27272A] transition-colors"
              >
                Save Stain Swatch
              </button>
            </div>
          </form>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#EFEFED] text-xs font-medium text-[#52525B]">
                <th className="py-3 px-4">Stain &amp; Swatch</th>
                <th className="py-3 px-4">Tone</th>
                <th className="py-3 px-4">Notes</th>
                <th className="py-3 px-4 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFEFED] text-sm">
              {stainOptions.map((stain) => (
                <tr key={stain.id} className="hover:bg-[#F8F8F6]">
                  <td className="py-3.5 px-4">
                    <div className="flex items-center gap-3">
                      <span
                        className="w-5 h-5 rounded border border-black/15 shrink-0"
                        style={{ backgroundColor: stain.swatchHex }}
                        aria-hidden="true"
                      />
                      <span className="font-medium text-[#18181B]">{stain.name}</span>
                    </div>
                  </td>
                  <td className="py-3.5 px-4 text-xs text-[#52525B]">{stain.tone}</td>
                  <td className="py-3.5 px-4 text-xs text-[#52525B] max-w-[36ch]">
                    {stain.notes || '—'}
                  </td>
                  <td className="py-3.5 px-4 text-right whitespace-nowrap">
                    {isAdmin ? (
                      <div className="inline-flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() =>
                            onUpsertStainOption({
                              ...stain,
                              inStock: !stain.inStock,
                              updatedAt: new Date().toISOString(),
                            })
                          }
                          className={`text-xs font-medium underline-offset-2 hover:underline ${
                            stain.inStock ? 'text-[#16A34A]' : 'text-[#71717A]'
                          }`}
                        >
                          {stain.inStock ? 'Available' : 'Paused'}
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteStainOption(stain.id)}
                          aria-label={`Delete ${stain.name} stain`}
                          className="p-1.5 text-[#71717A] hover:text-[#DC2626] transition-colors"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                    ) : (
                      <span
                        className={`text-xs font-medium ${
                          stain.inStock ? 'text-[#16A34A]' : 'text-[#71717A]'
                        }`}
                      >
                        {stain.inStock ? 'Available' : 'Out of Stock'}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

interface FilamentSpreadsheetRowProps {
  rowNumber: number;
  item: PrintMaterialItem;
  isAdmin: boolean;
  onUpsert: (item: PrintMaterialItem) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

function FilamentSpreadsheetRow({
  rowNumber,
  item,
  isAdmin,
  onUpsert,
  onDelete,
}: FilamentSpreadsheetRowProps) {
  const [colorDraft, setColorDraft] = useState<string>(item.colorName);
  const [hexDraft, setHexDraft] = useState<string>(item.colorHex);
  const [rollsDraft, setRollsDraft] = useState<string>(String(item.spoolCount));
  const hexSaveTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setColorDraft(item.colorName);
  }, [item.colorName]);

  useEffect(() => {
    setHexDraft(item.colorHex);
  }, [item.colorHex]);

  useEffect(() => {
    setRollsDraft(String(item.spoolCount));
  }, [item.spoolCount]);

  useEffect(() => {
    return () => {
      if (hexSaveTimerRef.current !== null) {
        window.clearTimeout(hexSaveTimerRef.current);
      }
    };
  }, []);

  const commitPlaType = async (nextType: PlaType) => {
    if (!isAdmin || nextType === item.plaType) return;
    await onUpsert({
      ...item,
      plaType: nextType,
      name: `${nextType} — ${item.colorName}`,
      nozzleTempC: getRecommendedNozzleTemp(nextType),
      updatedAt: new Date().toISOString(),
    });
  };

  const commitColorHex = async (nextHex: string) => {
    if (!isAdmin || !/^#[0-9A-Fa-f]{6}$/.test(nextHex)) return;
    if (nextHex.toLowerCase() === item.colorHex.toLowerCase()) return;
    await onUpsert({
      ...item,
      colorHex: nextHex,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleHexPickerChange = (nextHex: string) => {
    setHexDraft(nextHex);
    if (hexSaveTimerRef.current !== null) {
      window.clearTimeout(hexSaveTimerRef.current);
    }
    hexSaveTimerRef.current = window.setTimeout(() => {
      hexSaveTimerRef.current = null;
      void commitColorHex(nextHex);
    }, 450);
  };

  const commitColor = async () => {
    const clean = colorDraft.trim();
    if (!isAdmin || !clean || clean === item.colorName) {
      setColorDraft(item.colorName);
      return;
    }
    const wasAutoColor =
      hexDraft.toLowerCase() === resolveColorHex(item.colorName).toLowerCase();
    const nextHex = wasAutoColor ? resolveColorHex(clean) : hexDraft;
    setHexDraft(nextHex);
    await onUpsert({
      ...item,
      colorName: clean,
      colorHex: /^#[0-9A-Fa-f]{6}$/.test(nextHex) ? nextHex : resolveColorHex(clean),
      name: `${item.plaType} — ${clean}`,
      updatedAt: new Date().toISOString(),
    });
  };

  const commitRolls = async (nextCount: number) => {
    if (!isAdmin) return;
    const rolls = Math.max(0, Math.floor(Number.isFinite(nextCount) ? nextCount : 0));
    setRollsDraft(String(rolls));
    if (rolls === item.spoolCount && item.inStock === (rolls > 0)) return;
    await onUpsert({
      ...item,
      spoolCount: rolls,
      stockGrams: rolls * 1000,
      inStock: rolls > 0,
      updatedAt: new Date().toISOString(),
    });
  };

  const outOfStock = item.spoolCount === 0 || !item.inStock;
  const low = isLowStockPrint(item) && !outOfStock;

  return (
    <tr className="border-b border-[#E2E2DF] hover:bg-[#F8F8F6]/70">
      {/* Row number */}
      <td className="py-2 px-2 text-center text-xs font-mono tabular-nums text-[#52525B] bg-[#F3F4F6]/60 border-r border-[#D4D4D0] select-none">
        {rowNumber}
      </td>

      {/* Column A: PLA Type */}
      <td className="p-0 border-r border-[#E2E2DF] align-middle">
        {isAdmin ? (
          <select
            aria-label={`Row ${rowNumber} PLA Type`}
            value={item.plaType}
            onChange={(e) => commitPlaType(e.target.value as PlaType)}
            className="w-full h-full py-2.5 px-3 text-center text-sm font-medium text-[#18181B] bg-transparent focus:outline-none focus:ring-2 focus:ring-inset focus:ring-[#2563EB] focus:bg-[#EFF6FF]/40 cursor-pointer"
          >
            {FILAMENT_GROUPS.map((group) => (
              <optgroup key={group.id} label={group.label}>
                {group.types.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        ) : (
          <div className="py-2.5 px-3 text-center text-sm text-[#18181B]">{item.plaType}</div>
        )}
      </td>

      {/* Column B: Color */}
      <td className="p-0 border-r border-[#E2E2DF] align-middle">
        {isAdmin ? (
          <div className="flex items-center px-3 focus-within:ring-2 focus-within:ring-inset focus-within:ring-[#2563EB] focus-within:bg-[#EFF6FF]/40">
            <label
              className="relative w-5 h-5 rounded-sm border border-black/15 shrink-0 cursor-pointer block overflow-hidden focus-within:ring-2 focus-within:ring-[#2563EB]"
              style={{ backgroundColor: hexDraft }}
              title={`Click square to customize color swatch (${hexDraft.toUpperCase()})`}
            >
              <input
                aria-label={`Row ${rowNumber} Color Swatch`}
                type="color"
                value={hexDraft}
                onChange={(e) => handleHexPickerChange(e.target.value)}
                onBlur={() => {
                  if (hexSaveTimerRef.current !== null) {
                    window.clearTimeout(hexSaveTimerRef.current);
                    hexSaveTimerRef.current = null;
                  }
                  void commitColorHex(hexDraft);
                }}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              />
            </label>
            <input
              aria-label={`Row ${rowNumber} Color`}
              type="text"
              value={colorDraft}
              onChange={(e) => setColorDraft(e.target.value)}
              onBlur={commitColor}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.currentTarget.blur();
                }
              }}
              className="w-full py-2.5 px-2 text-center text-sm text-[#18181B] bg-transparent focus:outline-none"
            />
          </div>
        ) : (
          <div className="py-2.5 px-3 flex items-center justify-center gap-2 text-sm text-[#18181B]">
            <span
              className="w-3 h-3 rounded-sm border border-black/15 shrink-0"
              style={{ backgroundColor: item.colorHex }}
              aria-hidden="true"
            />
            <span>{item.colorName}</span>
          </div>
        )}
      </td>

      {/* Column C: Number of Rolls */}
      <td className="p-0 border-r border-[#E2E2DF] align-middle">
        {isAdmin ? (
          <div className="flex items-center justify-center gap-1 px-2 py-1 focus-within:ring-2 focus-within:ring-inset focus-within:ring-[#2563EB] focus-within:bg-[#EFF6FF]/40">
            <button
              type="button"
              onClick={() => commitRolls(Math.max(0, item.spoolCount - 1))}
              aria-label={`Decrease rolls for ${item.plaType} ${item.colorName}`}
              className="w-6 h-6 text-xs font-mono rounded bg-[#EFEFED] hover:bg-[#E2E2DF] text-[#18181B]"
            >
              -
            </button>
            <input
              aria-label={`Row ${rowNumber} Number of Rolls`}
              type="number"
              min={0}
              max={500}
              value={rollsDraft}
              onChange={(e) => setRollsDraft(e.target.value)}
              onBlur={() => commitRolls(Number(rollsDraft))}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.currentTarget.blur();
                }
              }}
              className="w-14 py-1 text-center text-sm font-mono tabular-nums text-[#18181B] bg-transparent focus:outline-none"
            />
            <button
              type="button"
              onClick={() => commitRolls(item.spoolCount + 1)}
              aria-label={`Increase rolls for ${item.plaType} ${item.colorName}`}
              className="w-6 h-6 text-xs font-mono rounded bg-[#EFEFED] hover:bg-[#E2E2DF] text-[#18181B]"
            >
              +
            </button>
          </div>
        ) : (
          <div
            className={`py-2.5 px-3 text-center text-sm font-mono tabular-nums ${
              outOfStock
                ? 'text-[#A1A1AA]'
                : low
                  ? 'text-[#D97706] font-medium'
                  : 'text-[#18181B]'
            }`}
          >
            {item.spoolCount}
          </div>
        )}
      </td>

      {/* Column D: Delete (Owner Only) */}
      {isAdmin && (
        <td className="py-1.5 px-3 text-center align-middle">
          <button
            type="button"
            onClick={() => onDelete(item.id)}
            aria-label={`Delete row ${rowNumber} ${item.plaType} ${item.colorName}`}
            className="p-1.5 text-[#71717A] hover:text-[#DC2626] transition-colors rounded"
          >
            <Trash2 className="w-4 h-4" aria-hidden="true" />
          </button>
        </td>
      )}
    </tr>
  );
}

interface LaserMaterialRowProps {
  mat: LaserMaterialItem;
  isAdmin: boolean;
  onUpsert: (item: LaserMaterialItem) => Promise<void>;
  onAdjustStock: (item: LaserMaterialItem, delta: number) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

function LaserMaterialRow({
  mat,
  isAdmin,
  onUpsert,
  onAdjustStock,
  onDelete,
}: LaserMaterialRowProps) {
  const [hexDraft, setHexDraft] = useState<string>(mat.swatchHex);
  const [colorNameDraft, setColorNameDraft] = useState<string>(mat.colorName || '');
  const hexTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setHexDraft(mat.swatchHex);
  }, [mat.swatchHex]);

  useEffect(() => {
    setColorNameDraft(mat.colorName || '');
  }, [mat.colorName]);

  useEffect(() => {
    return () => {
      if (hexTimerRef.current !== null) {
        window.clearTimeout(hexTimerRef.current);
      }
    };
  }, []);

  const commitHex = async (nextHex: string) => {
    if (!isAdmin || !/^#[0-9A-Fa-f]{6}$/.test(nextHex)) return;
    if (nextHex.toLowerCase() === mat.swatchHex.toLowerCase()) return;
    await onUpsert({
      ...mat,
      swatchHex: nextHex,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleHexChange = (nextHex: string) => {
    setHexDraft(nextHex);
    if (hexTimerRef.current !== null) {
      window.clearTimeout(hexTimerRef.current);
    }
    hexTimerRef.current = window.setTimeout(() => {
      hexTimerRef.current = null;
      void commitHex(nextHex);
    }, 450);
  };

  const commitColorName = async () => {
    const clean = colorNameDraft.trim();
    const current = (mat.colorName || '').trim();
    if (!isAdmin || clean === current) {
      setColorNameDraft(mat.colorName || '');
      return;
    }
    const prevAutoHex = current ? resolveColorHex(current) : '';
    const wasAuto = Boolean(prevAutoHex && hexDraft.toLowerCase() === prevAutoHex.toLowerCase());
    const nextHex = clean && wasAuto ? resolveColorHex(clean) : hexDraft;
    setHexDraft(nextHex);
    await onUpsert({
      ...mat,
      colorName: clean || undefined,
      swatchHex: /^#[0-9A-Fa-f]{6}$/.test(nextHex) ? nextHex : mat.swatchHex,
      updatedAt: new Date().toISOString(),
    });
  };

  const isBlank = isLaserBlankItem(mat);
  const low = isLowStockLaser(mat);
  const eff = getEffectiveLaserBedSize(mat, false);
  const unitWord = isBlank ? 'item' : 'sheet';
  const unitPlural = isBlank ? 'items' : 'sheets';

  return (
    <tr className="hover:bg-[#F8F8F6]">
      <td className="py-3.5 px-4">
        <div className="flex items-start gap-3">
          {isAdmin ? (
            <label
              className="relative w-5 h-5 mt-0.5 rounded border border-black/15 shrink-0 cursor-pointer block overflow-hidden focus-within:ring-2 focus-within:ring-[#C2410C]"
              style={{ backgroundColor: hexDraft }}
              title={`Click square to change color swatch (${hexDraft.toUpperCase()})`}
            >
              <input
                aria-label={`${mat.name} color swatch`}
                type="color"
                value={hexDraft}
                onChange={(e) => handleHexChange(e.target.value)}
                onBlur={() => {
                  if (hexTimerRef.current !== null) {
                    window.clearTimeout(hexTimerRef.current);
                    hexTimerRef.current = null;
                  }
                  void commitHex(hexDraft);
                }}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              />
            </label>
          ) : (
            <span
              className="w-5 h-5 mt-0.5 rounded border border-black/15 shrink-0"
              style={{ backgroundColor: mat.swatchHex }}
              aria-hidden="true"
            />
          )}
          <div className="min-w-0">
            <p className="font-medium text-[#18181B]">{mat.name}</p>
            <div className="text-xs text-[#52525B] flex flex-wrap items-center gap-1.5 mt-0.5">
              <span>{isBlank ? 'Studio Blank' : 'Sheet'}</span>
              <span aria-hidden="true">·</span>
              <span>{mat.category}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{mat.thicknessMm} mm</span>
              {isAdmin ? (
                <>
                  <span aria-hidden="true">·</span>
                  <input
                    aria-label={`${mat.name} color name`}
                    type="text"
                    maxLength={40}
                    value={colorNameDraft}
                    onChange={(e) => setColorNameDraft(e.target.value)}
                    onBlur={commitColorName}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.currentTarget.blur();
                      }
                    }}
                    placeholder="Color name..."
                    className="px-1.5 py-0.5 text-xs text-[#18181B] bg-[#F8F8F6] border border-[#E2E2DF] rounded focus:outline-none focus:border-[#C2410C] focus:bg-white w-28"
                  />
                </>
              ) : (
                mat.colorName && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{mat.colorName}</span>
                  </>
                )
              )}
            </div>
          </div>
        </div>
      </td>
      <td className="py-3.5 px-4 text-xs text-[#52525B]">
        <span className="font-mono tabular-nums text-[#18181B]">
          {eff.widthCm} × {eff.heightCm} cm
        </span>
        <span className="block">
          {mat.supportsCut && mat.supportsEngrave
            ? 'Cut & Engrave'
            : mat.supportsEngrave
              ? 'Engrave Only'
              : 'Cut Only'}
        </span>
      </td>
      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#18181B] whitespace-nowrap">
        ${mat.pricePerSheet.toFixed(2)}/{unitWord}
      </td>
      <td className="py-3.5 px-4 text-right font-mono tabular-nums">
        <p className="font-medium text-[#18181B]">
          {mat.stockSheets} {unitPlural}
        </p>
        {low && <p className="text-xs text-[#D97706] font-medium">Low stock</p>}
      </td>
      {isAdmin && (
        <td className="py-3.5 px-4 text-right whitespace-nowrap">
          <div className="inline-flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onAdjustStock(mat, -1)}
              aria-label={`Remove 1 ${unitWord} from ${mat.name}`}
              className="px-2 py-1 text-xs font-mono bg-[#EFEFED] hover:bg-[#E2E2DF] rounded text-[#18181B]"
            >
              -1
            </button>
            <button
              type="button"
              onClick={() => onAdjustStock(mat, 5)}
              aria-label={`Add 5 ${unitPlural} to ${mat.name}`}
              className="px-2 py-1 text-xs font-mono bg-[#EFEFED] hover:bg-[#E2E2DF] rounded text-[#18181B]"
            >
              +5
            </button>
          </div>
        </td>
      )}
      <td className="py-3.5 px-4 text-right whitespace-nowrap">
        {isAdmin ? (
          <div className="inline-flex items-center gap-3">
            <button
              type="button"
              onClick={() =>
                onUpsert({
                  ...mat,
                  inStock: !mat.inStock,
                  updatedAt: new Date().toISOString(),
                })
              }
              className={`text-xs font-medium underline-offset-2 hover:underline ${
                mat.inStock ? 'text-[#16A34A]' : 'text-[#71717A]'
              }`}
            >
              {mat.inStock ? 'Available' : 'Paused'}
            </button>
            <button
              type="button"
              onClick={() => onDelete(mat.id)}
              aria-label={`Delete ${mat.name}`}
              className="p-1.5 text-[#71717A] hover:text-[#DC2626] transition-colors"
            >
              <Trash2 className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        ) : (
          <span
            className={`text-xs font-medium ${
              mat.inStock && mat.stockSheets > 0
                ? 'text-[#16A34A]'
                : 'text-[#71717A]'
            }`}
          >
            {mat.inStock && mat.stockSheets > 0 ? 'Available' : 'Out of Stock'}
          </span>
        )}
      </td>
    </tr>
  );
}
