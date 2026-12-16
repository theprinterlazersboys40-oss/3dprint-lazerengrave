import { useEffect, useState } from 'react';
import { ArrowRight, ImageOff } from 'lucide-react';
import { FILAMENT_TYPE_GUIDES } from '../data/defaults';

interface HelpGuideViewProps {
  onNavigateToPrint: () => void;
  focusSection?: 'top' | 'filaments';
}

const CORE_STUDIO_TYPES = new Set([
  'PLA Basic',
  'PETG Basic',
  'ABS',
  'PLA CF',
  'PLA Support',
]);

const TIME_CONVERSION_EXAMPLES = [
  { label: '15m', decimal: '0.25' },
  { label: '30m', decimal: '0.50' },
  { label: '45m', decimal: '0.75' },
  { label: '1h 30m', decimal: '1.50' },
  { label: '2h 15m', decimal: '2.25' },
  { label: '3h 30m', decimal: '3.50' },
  { label: '4h 45m', decimal: '4.75' },
  { label: '6h 20m', decimal: '6.33' },
];

const MODEL_PAGE_SCREENSHOT = '/assets/aistudio/Screenshot_2026-12-16_061038_5de90230.png';
const PROFILE_DETAIL_SCREENSHOT = '/assets/aistudio/Screenshot_2026-12-16_061141_2e2a1d61.png';

export function HelpGuideView({ onNavigateToPrint, focusSection = 'top' }: HelpGuideViewProps) {
  const [hoursInput, setHoursInput] = useState<number>(3);
  const [minutesInput, setMinutesInput] = useState<number>(30);
  const [modelImgFailed, setModelImgFailed] = useState<boolean>(false);
  const [detailImgFailed, setDetailImgFailed] = useState<boolean>(false);
  const [guideScope, setGuideScope] = useState<'all' | 'core'>('all');

  useEffect(() => {
    if (focusSection !== 'filaments') return;
    const el = document.getElementById('filament-types-guide');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [focusSection]);

  const scrollToSection = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const visibleFilamentGuides =
    guideScope === 'core'
      ? FILAMENT_TYPE_GUIDES.filter((g) => CORE_STUDIO_TYPES.has(g.type))
      : FILAMENT_TYPE_GUIDES;

  const safeHours = Number.isFinite(hoursInput) ? Math.max(0, Math.floor(hoursInput)) : 0;
  const safeMinutes = Number.isFinite(minutesInput)
    ? Math.min(59, Math.max(0, Math.floor(minutesInput)))
    : 0;
  const convertedDecimal = Math.round((safeHours + safeMinutes / 60) * 100) / 100;

  return (
    <div className="space-y-10">
      {/* Header Banner */}
      <section className="bg-white border border-[#E2E2DF] rounded-xl p-6 sm:p-10 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
        <div className="space-y-4 max-w-2xl">
          <p className="text-xs font-medium tracking-wide text-[#C2410C]">
            Studio Help &amp; Material Reference
          </p>
          <h1 className="text-2xl sm:text-4xl font-semibold tracking-tight text-[#18181B] text-balance">
            How to find model specs and choose the right filament.
          </h1>
          <p className="text-sm sm:text-base text-[#52525B] leading-relaxed">
            Follow the arrows on these real MakerWorld screens before submitting your 3D print
            quote, or jump down to compare every supported filament type.
          </p>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => scrollToSection('makerworld-step-1')}
              className="px-3.5 py-1.5 text-xs font-medium text-[#18181B] bg-[#F8F8F6] border border-[#D4D4D0] rounded-lg hover:border-[#C2410C] hover:text-[#C2410C] transition-colors whitespace-nowrap"
            >
              MakerWorld Step Guide
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('filament-types-guide')}
              className="px-3.5 py-1.5 text-xs font-medium text-[#C2410C] bg-[#FFF7ED] border border-[#FDBA74] rounded-lg hover:bg-[#FFEDD5] transition-colors whitespace-nowrap"
            >
              Filament Types Guide
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={onNavigateToPrint}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#C2410C] rounded-lg hover:bg-[#9A3412] transition-colors whitespace-nowrap shrink-0"
        >
          <span>Back to 3D Printing</span>
          <ArrowRight className="w-4 h-4" aria-hidden="true" />
        </button>
      </section>

      {/* Step 01: MakerWorld Model Link & Print Files Profile */}
      <article
        id="makerworld-step-1"
        className="scroll-mt-24 bg-white border border-[#E2E2DF] rounded-xl p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center"
      >
        <div className="lg:col-span-5 space-y-4">
          <p className="text-xs font-medium tracking-wide text-[#C2410C]">Step 01 · Print Profile</p>
          <h2 className="text-xl font-semibold text-[#18181B]">
            Copy the MakerWorld link and pick a profile under Print Files
          </h2>
          <ol className="space-y-2.5 text-sm text-[#52525B] leading-relaxed list-decimal list-inside">
            <li>
              Copy the full page link from your browser address bar and paste it into{' '}
              <span className="font-medium text-[#18181B]">01. Upload Design</span>.
            </li>
            <li>
              On the right side under <span className="font-medium text-[#18181B]">Print Files</span>
              , click the profile you want (for example{' '}
              <span className="font-medium text-[#18181B]">All printers</span>).
            </li>
            <li>
              Clicking a profile opens its full breakdown showing total weight, print time, and each
              filament color&apos;s grams.
            </li>
          </ol>
        </div>

        <div className="lg:col-span-7">
          <figure className="bg-[#F8F8F6] border border-[#E2E2DF] rounded-lg p-3 sm:p-4">
            <div className="relative w-full overflow-hidden rounded-md border border-[#D4D4D0] bg-[#1F1F21]">
              {!modelImgFailed ? (
                <>
                  <img
                    src={MODEL_PAGE_SCREENSHOT}
                    alt="MakerWorld model page showing the Print Files list on the right with the All printers profile highlighted"
                    referrerPolicy="no-referrer"
                    onError={() => setModelImgFailed(true)}
                    className="w-full h-auto block select-none"
                  />
                  <svg
                    viewBox="0 0 1086 602"
                    className="absolute inset-0 w-full h-full pointer-events-none"
                    aria-hidden="true"
                  >
                    <defs>
                      <marker
                        id="mw-arrow-1"
                        viewBox="0 0 10 10"
                        refX="8"
                        refY="5"
                        markerWidth="6.5"
                        markerHeight="6.5"
                        orient="auto-start-reverse"
                      >
                        <path d="M 0 1 L 10 5 L 0 9 z" fill="#F97316" />
                      </marker>
                    </defs>

                    {/* Highlight box around the selected All printers profile card */}
                    <rect
                      x="674"
                      y="164"
                      width="383"
                      height="89"
                      rx="10"
                      fill="none"
                      stroke="#F97316"
                      strokeWidth="4.5"
                    />

                    {/* Callout 1 -> Print Profile card */}
                    <rect
                      x="252"
                      y="168"
                      width="344"
                      height="76"
                      rx="10"
                      fill="#C2410C"
                      stroke="#FFFFFF"
                      strokeWidth="2.5"
                    />
                    <text x="272" y="198" fontSize="20" fontWeight="700" fill="#FFFFFF">
                      1. Pick a Print Profile here
                    </text>
                    <text x="272" y="226" fontSize="15" fill="#FED7AA">
                      Click to open weight &amp; color grams
                    </text>
                    <path
                      d="M 598 206 L 664 206"
                      fill="none"
                      stroke="#FFFFFF"
                      strokeWidth="7"
                      strokeLinecap="round"
                    />
                    <path
                      d="M 598 206 L 666 206"
                      fill="none"
                      stroke="#F97316"
                      strokeWidth="4.5"
                      strokeLinecap="round"
                      markerEnd="url(#mw-arrow-1)"
                    />

                    {/* Highlight around quick preview print time */}
                    <rect
                      x="786"
                      y="196"
                      width="48"
                      height="24"
                      rx="5"
                      fill="none"
                      stroke="#FACC15"
                      strokeWidth="3"
                    />

                    {/* Callout 2 -> Other profile options */}
                    <rect
                      x="252"
                      y="272"
                      width="344"
                      height="70"
                      rx="10"
                      fill="#18181B"
                      stroke="#F97316"
                      strokeWidth="2.5"
                    />
                    <text x="272" y="301" fontSize="18" fontWeight="700" fill="#FFFFFF">
                      2. Or choose another profile
                    </text>
                    <text x="272" y="325" fontSize="14.5" fill="#D4D4D8">
                      Each card shows its own time &amp; plates
                    </text>
                    <path
                      d="M 598 307 L 666 307"
                      fill="none"
                      stroke="#FFFFFF"
                      strokeWidth="6.5"
                      strokeLinecap="round"
                    />
                    <path
                      d="M 598 307 L 668 307"
                      fill="none"
                      stroke="#F97316"
                      strokeWidth="4"
                      strokeLinecap="round"
                      markerEnd="url(#mw-arrow-1)"
                    />
                  </svg>
                </>
              ) : (
                <div className="py-16 px-6 text-center text-white/80 flex flex-col items-center gap-2">
                  <ImageOff className="w-8 h-8 text-[#F97316]" aria-hidden="true" />
                  <p className="text-sm font-medium">MakerWorld Print Files preview</p>
                </div>
              )}
            </div>
            <figcaption className="mt-2.5 text-xs text-[#52525B]">
              Select a profile under Print Files on the right of the MakerWorld model page to view
              its full print details.
            </figcaption>
          </figure>
        </div>
      </article>

      {/* Step 02: Total Weight & Print Time */}
      <article className="bg-white border border-[#E2E2DF] rounded-xl p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        <div className="lg:col-span-5 space-y-4">
          <p className="text-xs font-medium tracking-wide text-[#C2410C]">
            Step 02 · Total Weight &amp; Print Time
          </p>
          <h2 className="text-xl font-semibold text-[#18181B]">
            Read Print Time and Total Weight (g) on the profile details
          </h2>
          <ol className="space-y-2.5 text-sm text-[#52525B] leading-relaxed list-decimal list-inside">
            <li>
              Look next to the <span className="font-medium text-[#18181B]">clock icon</span> for
              Print Time (here it says <span className="font-mono text-[#18181B]">3 h</span>) and
              enter <span className="font-mono text-[#18181B]">3</span> in{' '}
              <span className="font-medium text-[#18181B]">Print Time (hours)</span>.
            </li>
            <li>
              Look right beside it next to the{' '}
              <span className="font-medium text-[#18181B]">spool icon</span> for Total Weight (here
              it says <span className="font-mono text-[#18181B]">134 g</span>) and enter{' '}
              <span className="font-mono text-[#18181B]">134</span> in{' '}
              <span className="font-medium text-[#18181B]">Total Weight (g)</span>.
            </li>
            <li>
              If MakerWorld lists hours and minutes (like{' '}
              <span className="font-mono text-[#18181B]">3h 30m</span>), use the converter in Step
              04 below.
            </li>
          </ol>
        </div>

        <div className="lg:col-span-7">
          <figure className="bg-[#F8F8F6] border border-[#E2E2DF] rounded-lg p-3 sm:p-4">
            <div className="relative max-w-[540px] mx-auto w-full overflow-hidden rounded-md border border-[#D4D4D0] bg-[#262626]">
              {!detailImgFailed ? (
                <>
                  <img
                    src={PROFILE_DETAIL_SCREENSHOT}
                    alt="MakerWorld Print Profile details showing 3 h print time next to the clock icon and 134 g total weight next to the spool icon"
                    referrerPolicy="no-referrer"
                    onError={() => setDetailImgFailed(true)}
                    className="w-full h-auto block select-none"
                  />
                  <svg
                    viewBox="0 0 454 383"
                    className="absolute inset-0 w-full h-full pointer-events-none"
                    aria-hidden="true"
                  >
                    <defs>
                      <marker
                        id="mw-arrow-2"
                        viewBox="0 0 10 10"
                        refX="8"
                        refY="5"
                        markerWidth="6"
                        markerHeight="6"
                        orient="auto-start-reverse"
                      >
                        <path d="M 0 1 L 10 5 L 0 9 z" fill="#F97316" />
                      </marker>
                    </defs>

                    {/* Highlight box around 3 h */}
                    <rect
                      x="124"
                      y="243"
                      width="54"
                      height="25"
                      rx="5"
                      fill="none"
                      stroke="#F97316"
                      strokeWidth="2.5"
                    />

                    {/* Highlight box around 134 g */}
                    <rect
                      x="200"
                      y="243"
                      width="69"
                      height="25"
                      rx="5"
                      fill="none"
                      stroke="#F97316"
                      strokeWidth="2.5"
                    />

                    {/* Callout 1 -> Print Time (3 h) placed in blank upper-right region */}
                    <rect
                      x="244"
                      y="112"
                      width="196"
                      height="38"
                      rx="6"
                      fill="#18181B"
                      stroke="#F97316"
                      strokeWidth="2"
                    />
                    <text x="254" y="128" fontSize="11.5" fontWeight="700" fill="#FFFFFF">
                      1. Print Time (hours) → 3
                    </text>
                    <text x="254" y="142" fontSize="10" fill="#D4D4D8">
                      Clock icon shows 3 h
                    </text>

                    {/* Unobstructed path from Print Time callout around text through y=222 band to 3 h */}
                    <path
                      d="M 244 131 C 234 131, 234 222, 200 222 L 158 222 C 151 222, 151 228, 151 238"
                      fill="none"
                      stroke="#FFFFFF"
                      strokeWidth="4"
                      strokeLinecap="round"
                    />
                    <path
                      d="M 244 131 C 234 131, 234 222, 200 222 L 158 222 C 151 222, 151 228, 151 238"
                      fill="none"
                      stroke="#F97316"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      markerEnd="url(#mw-arrow-2)"
                    />

                    {/* Callout 2 -> Total Weight (134 g) placed in blank right region */}
                    <rect
                      x="244"
                      y="162"
                      width="196"
                      height="38"
                      rx="6"
                      fill="#C2410C"
                      stroke="#FFFFFF"
                      strokeWidth="2"
                    />
                    <text x="254" y="178" fontSize="11.5" fontWeight="700" fill="#FFFFFF">
                      2. Total Weight (g) → 134
                    </text>
                    <text x="254" y="192" fontSize="10" fill="#FED7AA">
                      Spool icon shows 134 g
                    </text>

                    <path
                      d="M 294 200 C 294 224, 240 218, 240 238"
                      fill="none"
                      stroke="#FFFFFF"
                      strokeWidth="4"
                      strokeLinecap="round"
                    />
                    <path
                      d="M 294 200 C 294 224, 240 218, 240 238"
                      fill="none"
                      stroke="#F97316"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      markerEnd="url(#mw-arrow-2)"
                    />
                  </svg>
                </>
              ) : (
                <div className="py-16 px-6 text-center text-white/80 flex flex-col items-center gap-2">
                  <ImageOff className="w-8 h-8 text-[#F97316]" aria-hidden="true" />
                  <p className="text-sm font-medium">MakerWorld Print Profile stats</p>
                </div>
              )}
            </div>
            <figcaption className="mt-2.5 text-xs text-[#52525B] max-w-[540px] mx-auto">
              The clock icon always gives Print Time, and the spool icon right next to it gives
              Total Weight in grams.
            </figcaption>
          </figure>
        </div>
      </article>

      {/* Step 03: Per-Filament Weight */}
      <article className="bg-white border border-[#E2E2DF] rounded-xl p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        <div className="lg:col-span-5 space-y-4">
          <p className="text-xs font-medium tracking-wide text-[#C2410C]">
            Step 03 · Per-Filament Weight (Multi-Color)
          </p>
          <h2 className="text-xl font-semibold text-[#18181B]">
            Find the gram weight for each filament color
          </h2>
          <ol className="space-y-2.5 text-sm text-[#52525B] leading-relaxed list-decimal list-inside">
            <li>
              Right below Total Weight, look at the colored{' '}
              <span className="font-medium text-[#18181B]">AMS / PLA</span> badges (here:{' '}
              <span className="font-mono text-[#18181B]">1 g</span>,{' '}
              <span className="font-mono text-[#18181B]">116 g</span>,{' '}
              <span className="font-mono text-[#18181B]">2 g</span>,{' '}
              <span className="font-mono text-[#18181B]">3 g</span>,{' '}
              <span className="font-mono text-[#18181B]">2 g</span>,{' '}
              <span className="font-mono text-[#18181B]">10 g</span>).
            </li>
            <li>
              Pick up to <span className="font-medium text-[#18181B]">5 filament colors</span> in
              Step 02 on the 3D Printing page.
            </li>
            <li>
              Type each color&apos;s gram number into its{' '}
              <span className="font-medium text-[#18181B]">Grams</span> box—our form totals them
              for you automatically.
            </li>
          </ol>
        </div>

        <div className="lg:col-span-7">
          <figure className="bg-[#F8F8F6] border border-[#E2E2DF] rounded-lg p-3 sm:p-4">
            <div className="relative max-w-[540px] mx-auto w-full overflow-hidden rounded-md border border-[#D4D4D0] bg-[#262626]">
              {!detailImgFailed ? (
                <>
                  <img
                    src={PROFILE_DETAIL_SCREENSHOT}
                    alt="MakerWorld Print Profile showing individual colored PLA filament chips with gram weights (1 g, 116 g, 2 g, 3 g, 2 g, 10 g)"
                    referrerPolicy="no-referrer"
                    onError={() => setDetailImgFailed(true)}
                    className="w-full h-auto block select-none"
                  />
                  <svg
                    viewBox="0 0 454 383"
                    className="absolute inset-0 w-full h-full pointer-events-none"
                    aria-hidden="true"
                  >
                    <defs>
                      <marker
                        id="mw-arrow-3"
                        viewBox="0 0 10 10"
                        refX="8"
                        refY="5"
                        markerWidth="6"
                        markerHeight="6"
                        orient="auto-start-reverse"
                      >
                        <path d="M 0 1 L 10 5 L 0 9 z" fill="#F97316" />
                      </marker>
                    </defs>

                    {/* Highlight frame around Row 1 filament badges */}
                    <rect
                      x="62"
                      y="274"
                      width="370"
                      height="27"
                      rx="6"
                      fill="none"
                      stroke="#F97316"
                      strokeWidth="2.5"
                    />

                    {/* Highlight frame around Row 2 filament badge (PLA | 10 g) */}
                    <rect
                      x="14"
                      y="303"
                      width="75"
                      height="26"
                      rx="6"
                      fill="none"
                      stroke="#F97316"
                      strokeWidth="2.5"
                    />

                    {/* Callout box in clean bottom-right region */}
                    <rect
                      x="116"
                      y="324"
                      width="324"
                      height="46"
                      rx="7"
                      fill="#C2410C"
                      stroke="#FFFFFF"
                      strokeWidth="2"
                    />
                    <text x="128" y="343" fontSize="11.5" fontWeight="700" fill="#FFFFFF">
                      Weight per filament color (grams)
                    </text>
                    <text x="128" y="359" fontSize="10" fill="#FED7AA">
                      Enter each badge&apos;s grams (up to 5 colors)
                    </text>

                    {/* Arrow left to PLA | 10 g */}
                    <path
                      d="M 116 346 C 98 346, 52 346, 52 334"
                      fill="none"
                      stroke="#FFFFFF"
                      strokeWidth="4"
                      strokeLinecap="round"
                    />
                    <path
                      d="M 116 346 C 98 346, 52 346, 52 334"
                      fill="none"
                      stroke="#F97316"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      markerEnd="url(#mw-arrow-3)"
                    />

                    {/* Arrow up to PLA | 116 g */}
                    <path
                      d="M 175 324 L 175 306"
                      fill="none"
                      stroke="#FFFFFF"
                      strokeWidth="4"
                      strokeLinecap="round"
                    />
                    <path
                      d="M 175 324 L 175 306"
                      fill="none"
                      stroke="#F97316"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      markerEnd="url(#mw-arrow-3)"
                    />

                    {/* Arrow up to PLA | 3 g */}
                    <path
                      d="M 324 324 L 324 306"
                      fill="none"
                      stroke="#FFFFFF"
                      strokeWidth="4"
                      strokeLinecap="round"
                    />
                    <path
                      d="M 324 324 L 324 306"
                      fill="none"
                      stroke="#F97316"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      markerEnd="url(#mw-arrow-3)"
                    />
                  </svg>
                </>
              ) : (
                <div className="py-16 px-6 text-center text-white/80 flex flex-col items-center gap-2">
                  <ImageOff className="w-8 h-8 text-[#F97316]" aria-hidden="true" />
                  <p className="text-sm font-medium">MakerWorld per-filament chips preview</p>
                </div>
              )}
            </div>
            <figcaption className="mt-2.5 text-xs text-[#52525B] max-w-[540px] mx-auto">
              Each colored pill shows the filament type and exact gram weight for that color.
            </figcaption>
          </figure>
        </div>
      </article>

      {/* Step 04: Quick Print Time Converter */}
      <section className="bg-white border border-[#E2E2DF] rounded-xl p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-6 space-y-4">
          <p className="text-xs font-medium tracking-wide text-[#C2410C]">
            Step 04 · Minutes to Decimal Hours
          </p>
          <h2 className="text-xl font-semibold text-[#18181B]">
            Quick Print Time Converter
          </h2>
          <p className="text-sm text-[#52525B] leading-relaxed">
            MakerWorld lists print duration in hours and minutes (like{' '}
            <span className="font-mono text-[#18181B]">3h 30m</span> or{' '}
            <span className="font-mono text-[#18181B]">42 min</span>). Enter that time below to get
            the decimal hours for the order form.
          </p>

          <div className="grid grid-cols-3 gap-3 pt-2">
            <div>
              <label htmlFor="help-conv-hours" className="block text-xs font-medium text-[#18181B] mb-1">
                Hours
              </label>
              <input
                id="help-conv-hours"
                type="number"
                min={0}
                max={200}
                value={hoursInput}
                onChange={(e) => setHoursInput(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-[#F8F8F6] border border-[#D4D4D0] rounded-lg focus:outline-none focus:border-[#C2410C] focus:bg-white"
              />
            </div>

            <div>
              <label htmlFor="help-conv-mins" className="block text-xs font-medium text-[#18181B] mb-1">
                Minutes
              </label>
              <input
                id="help-conv-mins"
                type="number"
                min={0}
                max={59}
                value={minutesInput}
                onChange={(e) => setMinutesInput(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-[#F8F8F6] border border-[#D4D4D0] rounded-lg focus:outline-none focus:border-[#C2410C] focus:bg-white"
              />
            </div>

            <div>
              <span className="block text-xs font-medium text-[#52525B] mb-1">
                Enter in Print Time
              </span>
              <div className="w-full px-3 py-2 text-sm font-mono font-semibold tabular-nums bg-[#FFF7ED] border border-[#C2410C] text-[#C2410C] rounded-lg">
                {convertedDecimal}h
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-6 space-y-3">
          <p className="text-xs font-medium text-[#52525B]">Common MakerWorld Conversions</p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {TIME_CONVERSION_EXAMPLES.map((row) => (
              <div
                key={row.label}
                className="px-3 py-2.5 bg-[#F8F8F6] border border-[#E2E2DF] rounded-lg flex items-center justify-between text-xs font-mono tabular-nums"
              >
                <span className="text-[#52525B]">{row.label}</span>
                <span className="font-semibold text-[#18181B]">{row.decimal}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Material Reference: Filament Types Guide */}
      <section
        id="filament-types-guide"
        aria-labelledby="filament-types-guide-heading"
        className="scroll-mt-24 bg-white border border-[#E2E2DF] rounded-xl p-6 sm:p-8 space-y-6"
      >
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#EFEFED] pb-5">
          <div className="space-y-1.5 max-w-2xl">
            <p className="text-xs font-medium tracking-wide text-[#C2410C]">
              Filament Types Guide
            </p>
            <h2
              id="filament-types-guide-heading"
              className="text-xl sm:text-2xl font-semibold text-[#18181B]"
            >
              What each filament type is best for
            </h2>
            <p className="text-sm text-[#52525B]">
              Compare strength, heat resistance, finish, and nozzle temperatures before selecting
              studio spools or bringing your own filament.
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 bg-[#EFEFED] rounded-lg shrink-0">
            <button
              type="button"
              onClick={() => setGuideScope('all')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                guideScope === 'all'
                  ? 'bg-white text-[#18181B] shadow-sm'
                  : 'text-[#52525B] hover:text-[#18181B]'
              }`}
            >
              All Filaments ({FILAMENT_TYPE_GUIDES.length})
            </button>
            <button
              type="button"
              onClick={() => setGuideScope('core')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                guideScope === 'core'
                  ? 'bg-white text-[#18181B] shadow-sm'
                  : 'text-[#52525B] hover:text-[#18181B]'
              }`}
            >
              Core Studio Sheet (5)
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {visibleFilamentGuides.map((guide) => (
            <article
              key={guide.type}
              className="bg-[#F8F8F6] border border-[#E2E2DF] rounded-lg p-5 space-y-3"
            >
              <div className="flex items-baseline justify-between gap-3">
                <h3 className="text-base font-semibold text-[#18181B]">{guide.type}</h3>
                <span className="text-xs font-mono tabular-nums text-[#52525B] shrink-0">
                  {guide.nozzleTempC}°C nozzle
                </span>
              </div>

              <p className="text-xs font-medium text-[#C2410C]">{guide.tagline}</p>
              <p className="text-sm text-[#52525B] leading-relaxed">{guide.description}</p>

              <div className="pt-3 border-t border-[#E2E2DF] space-y-1.5 text-xs">
                <div className="flex justify-between gap-3">
                  <span className="text-[#71717A] shrink-0">Best for</span>
                  <span className="text-[#18181B] text-right">{guide.bestFor}</span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-[#71717A] shrink-0">Strength &amp; Heat</span>
                  <span className="text-[#18181B] text-right">
                    {guide.strength} · {guide.heatResistance}
                  </span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-[#71717A] shrink-0">Finish</span>
                  <span className="text-[#18181B] text-right">{guide.finish}</span>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
