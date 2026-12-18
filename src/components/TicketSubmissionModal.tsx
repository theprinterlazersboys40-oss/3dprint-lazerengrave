import { useEffect } from 'react';
import { ArrowRight, CheckCircle2, MapPin, Ticket, X } from 'lucide-react';
import {
  PICKUP_HOURS_LABEL,
  PICKUP_ROOM_LABEL,
  type PaymentMethod,
  type ServiceType,
} from '../types/fabrication';
import { formatCurrency } from '../utils/fabricationLogic';

export interface SubmittedTicketModalData {
  orderId: string;
  orderCode: string;
  paymentMethod: PaymentMethod;
  totalPrice: number;
  serviceType?: ServiceType;
  projectTitle?: string;
}

interface TicketSubmissionModalProps {
  ticket: SubmittedTicketModalData;
  onClose: () => void;
  onTrackOrder: (orderId: string) => void;
}

export function TicketSubmissionModal({
  ticket,
  onClose,
  onTrackOrder,
}: TicketSubmissionModalProps) {
  // Allow dismissing with Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const serviceLabel =
    ticket.serviceType === 'laser'
      ? 'Laser Studio Job'
      : ticket.serviceType === '3d-print'
        ? '3D Printing Job'
        : 'Fabrication Job';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="ticket-modal-title"
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
    >
      <div
        className="fixed inset-0"
        aria-hidden="true"
        onClick={onClose}
      />
      <div className="relative w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-[#E2E2DF] overflow-hidden z-10 animate-in fade-in zoom-in-95 duration-150">
        {/* Top header accent */}
        <div className="h-2 bg-[#C2410C]" />

        <div className="p-6 sm:p-7 space-y-6">
          {/* Header row with close icon */}
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-[#DCFCE7] text-[#16A34A] flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-6 h-6" aria-hidden="true" />
              </div>
              <div>
                <h2
                  id="ticket-modal-title"
                  className="text-lg sm:text-xl font-bold text-[#18181B]"
                >
                  Order Submitted!
                </h2>
                <p className="text-xs text-[#52525B]">
                  {serviceLabel} queued in Layer &amp; Laser Studio
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close popup"
              className="p-1.5 text-[#71717A] hover:text-[#18181B] rounded-lg hover:bg-[#F8F8F6] transition-colors"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>

          {/* Ticket Number Badge */}
          <div className="bg-[#F8F8F6] border border-[#E2E2DF] rounded-xl p-4 text-center space-y-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#71717A]">
              Your Ticket Number
            </span>
            <div className="text-3xl font-bold font-mono tracking-wider text-[#C2410C]">
              {ticket.orderCode}
            </div>
            {ticket.projectTitle && (
              <p className="text-xs text-[#52525B] truncate max-w-xs mx-auto">
                {ticket.projectTitle}
              </p>
            )}
          </div>

          {/* Primary Highlighted Notice: Walsh's Room Physical Ticket Message */}
          <div className="bg-[#FFF7ED] border-2 border-[#F97316] rounded-xl p-5 space-y-3">
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-lg bg-[#EA580C] text-white flex items-center justify-center shrink-0 mt-0.5">
                <MapPin className="w-4 h-4" aria-hidden="true" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-bold text-[#18181B]">
                  Pick Up Your Physical Ticket in {PICKUP_ROOM_LABEL}
                </p>
                <p className="text-xs leading-relaxed text-[#7C2D12]">
                  <strong>You will receive your physical ticket once you come pay at {PICKUP_ROOM_LABEL} {PICKUP_HOURS_LABEL}.</strong> No payment was charged online.
                </p>
              </div>
            </div>

            <div className="pt-3 border-t border-[#FDBA74] flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="text-[#7C2D12]">
                <span>Total Due: </span>
                <strong className="text-sm font-bold text-[#18181B]">
                  {formatCurrency(ticket.totalPrice)}
                </strong>
              </div>
              <div className="text-[#7C2D12]">
                <span>Payment Type: </span>
                <strong className="text-sm font-bold text-[#18181B]">
                  {ticket.paymentMethod}
                </strong>
              </div>
            </div>
          </div>

          {/* Three-step physical pickup checklist */}
          <div className="space-y-2 text-xs text-[#52525B]">
            <p className="font-semibold text-[#18181B]">Next steps:</p>
            <ol className="space-y-1.5 list-decimal list-inside pl-1 text-[11px] sm:text-xs text-[#52525B]">
              <li>
                Come to <strong>{PICKUP_ROOM_LABEL}</strong> <strong>{PICKUP_HOURS_LABEL}</strong> with ticket number{' '}
                <strong className="font-mono text-[#18181B]">{ticket.orderCode}</strong>.
              </li>
              <li>
                Pay <strong>{formatCurrency(ticket.totalPrice)}</strong> via{' '}
                <strong>{ticket.paymentMethod}</strong> to receive your physical stamped ticket.
              </li>
              <li>
                Track your job live in the Order Tracker. You can cancel your order anytime{' '}
                <strong>before printing begins</strong>.
              </li>
            </ol>
          </div>

          {/* Action buttons */}
          <div className="flex flex-col sm:flex-row items-center gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => onTrackOrder(ticket.orderId)}
              className="w-full sm:flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 text-xs font-semibold text-white bg-[#C2410C] rounded-lg hover:bg-[#9A3412] transition-colors whitespace-nowrap"
            >
              <Ticket className="w-4 h-4" aria-hidden="true" />
              <span>Track Ticket #{ticket.orderCode}</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-full sm:w-auto px-5 py-3 text-xs font-medium text-[#18181B] bg-white border border-[#D4D4D0] rounded-lg hover:bg-[#EFEFED] transition-colors whitespace-nowrap"
            >
              Done / Print Another Job
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
