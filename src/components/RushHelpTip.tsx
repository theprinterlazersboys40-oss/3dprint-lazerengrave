import { useEffect, useState } from 'react';
import { HelpCircle } from 'lucide-react';

interface RushHelpTipProps {
  text?: string;
}

export function RushHelpTip({ text = 'Be done in the next 24 hours' }: RushHelpTipProps) {
  const [open, setOpen] = useState<boolean>(false);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && target.closest('[data-rush-help="true"]')) return;
      setOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  return (
    <span
      data-rush-help="true"
      className="relative inline-flex items-center"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        aria-label={text}
        aria-expanded={open}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setOpen((prev) => !prev);
        }}
        className="inline-flex items-center justify-center w-5 h-5 rounded-full text-[#71717A] hover:text-[#18181B] hover:bg-[#EFEFED] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C] transition-colors"
      >
        <HelpCircle className="w-4 h-4" aria-hidden="true" />
      </button>

      {open && (
        <span
          role="tooltip"
          className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 z-30 px-3 py-1.5 rounded-lg bg-[#18181B] text-white text-xs font-medium shadow-lg whitespace-nowrap pointer-events-none"
        >
          {text}
          <span
            aria-hidden="true"
            className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-[#18181B]"
          />
        </span>
      )}
    </span>
  );
}
