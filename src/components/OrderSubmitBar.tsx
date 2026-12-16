import { AlertCircle, LogIn } from 'lucide-react';
import {
  PAYMENT_METHODS,
  PICKUP_ROOM_LABEL,
  type FabricationOrder,
  type PaymentMethod,
} from '../types/fabrication';
import { formatCurrency } from '../utils/fabricationLogic';

interface OrderSubmitBarProps {
  paymentMethod: PaymentMethod;
  onChangePaymentMethod: (method: PaymentMethod) => void;
  totalPrice: number;
  submitting: boolean;
  submitLabel: string;
  submittingLabel: string;
  isSignedIn: boolean;
  isEmailVerified: boolean;
  onSignIn: () => void;
  activeOrder: FabricationOrder | null;
  onNavigateToTracker: () => void;
  submitError?: string;
}

export function OrderSubmitBar({
  paymentMethod,
  onChangePaymentMethod,
  totalPrice,
  submitting,
  submitLabel,
  submittingLabel,
  isSignedIn,
  isEmailVerified,
  onSignIn,
  activeOrder,
  onNavigateToTracker,
  submitError,
}: OrderSubmitBarProps) {
  const canSubmitAsVerifiedUser = isSignedIn && isEmailVerified;
  const blockedByActiveOrder = canSubmitAsVerifiedUser && activeOrder !== null;

  return (
    <div className="space-y-4">
      {!canSubmitAsVerifiedUser && (
        <div className="bg-[#FFF7ED] border border-[#FDBA74] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <p className="text-xs font-semibold text-[#18181B]">
              Google Sign-In required to submit orders
            </p>
            <p className="text-xs text-[#7C2D12]">
              Signing in sends your ticket directly to the Layer &amp; Beam studio queue so we can
              track your print and message you.
            </p>
          </div>
          <button
            type="button"
            onClick={onSignIn}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#18181B] rounded-lg hover:bg-[#27272A] transition-colors whitespace-nowrap shrink-0"
          >
            <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Sign In with Google</span>
          </button>
        </div>
      )}

      {blockedByActiveOrder && activeOrder && (
        <div className="bg-[#FEF2F2] border border-[#FECACA] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-[#DC2626] shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-0.5">
              <p className="text-xs font-semibold text-[#991B1B]">
                Maximum 1 active order at a time
              </p>
              <p className="text-xs text-[#7F1D1D]">
                You already have active ticket{' '}
                <strong className="font-mono">{activeOrder.orderCode}</strong> ({activeOrder.status}
                ). Wait until it is Picked Up or cancel it in Order Tracker before placing another
                order.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onNavigateToTracker}
            className="px-3.5 py-2 text-xs font-semibold text-white bg-[#18181B] rounded-lg hover:bg-[#27272A] transition-colors whitespace-nowrap shrink-0"
          >
            View {activeOrder.orderCode}
          </button>
        </div>
      )}

      {submitError && (
        <p className="text-xs text-[#DC2626] bg-white border border-[#FECACA] rounded-lg px-4 py-2.5">
          {submitError}
        </p>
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
                onClick={() => onChangePaymentMethod(method)}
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

        {canSubmitAsVerifiedUser ? (
          <button
            type="submit"
            disabled={submitting || blockedByActiveOrder}
            className="w-full sm:w-auto px-7 py-3.5 text-sm font-semibold text-white bg-[#C2410C] rounded-lg hover:bg-[#9A3412] disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
          >
            {submitting
              ? submittingLabel
              : `${submitLabel} · ${formatCurrency(totalPrice)}`}
          </button>
        ) : (
          <button
            type="button"
            onClick={onSignIn}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3.5 text-sm font-semibold text-white bg-[#18181B] rounded-lg hover:bg-[#27272A] transition-colors whitespace-nowrap shrink-0"
          >
            <LogIn className="w-4 h-4" aria-hidden="true" />
            <span>Sign In to Submit · {formatCurrency(totalPrice)}</span>
          </button>
        )}
      </div>
    </div>
  );
}
