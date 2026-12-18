import { AlertCircle, Lock, LogIn } from 'lucide-react';
import {
  MAX_ACTIVE_ORDERS_PER_USER,
  PAYMENT_METHODS,
  PICKUP_LOCATION_AND_HOURS,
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
  isAdmin: boolean;
  onSignIn: () => void;
  activeOrders: FabricationOrder[];
  onNavigateToTracker: () => void;
  onNavigateToSpecialRequests: () => void;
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
  isAdmin,
  onSignIn,
  activeOrders,
  onNavigateToTracker,
  onNavigateToSpecialRequests,
  submitError,
}: OrderSubmitBarProps) {
  const canSubmitAsVerifiedUser = isSignedIn && isEmailVerified;
  const activeCount = activeOrders.length;
  const atActiveOrderLimit = !isAdmin && activeCount >= MAX_ACTIVE_ORDERS_PER_USER;

  return (
    <div className="space-y-4">
      {!canSubmitAsVerifiedUser && (
        <div className="bg-[#FFF7ED] border border-[#FDBA74] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <p className="text-xs font-semibold text-[#18181B]">
              Google Sign-In required to submit orders
            </p>
            <p className="text-xs text-[#7C2D12]">
              Signing in sends your ticket directly to the Layer &amp; Laser Studio queue so we can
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

      {canSubmitAsVerifiedUser && activeCount > 0 && (
        <div
          className={`rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 border ${
            atActiveOrderLimit
              ? 'bg-[#FEF2F2] border-[#FECACA]'
              : 'bg-[#F8F8F6] border-[#E2E2DF]'
          }`}
        >
          <div className="flex items-start gap-2.5">
            {atActiveOrderLimit ? (
              <Lock className="w-4 h-4 text-[#DC2626] shrink-0 mt-0.5" aria-hidden="true" />
            ) : (
              <AlertCircle className="w-4 h-4 text-[#C2410C] shrink-0 mt-0.5" aria-hidden="true" />
            )}
            <div className="space-y-0.5">
              <p className="text-xs font-semibold text-[#18181B] font-mono tabular-nums">
                {atActiveOrderLimit
                  ? `Active Order Limit Reached (${activeCount}/${MAX_ACTIVE_ORDERS_PER_USER} active across 3D Print & Laser)`
                  : isAdmin
                    ? `Active Studio Orders: ${activeCount} (Studio Admin Exempt)`
                    : `Active Orders: ${activeCount}/${MAX_ACTIVE_ORDERS_PER_USER} used (${
                        MAX_ACTIVE_ORDERS_PER_USER - activeCount
                      } slot remaining across 3D Print & Laser)`}
              </p>
              <p className="text-xs text-[#52525B]">
                {atActiveOrderLimit ? (
                  <>
                    You currently have{' '}
                    <span className="font-mono text-[#18181B]">
                      {activeOrders.map((o) => `#${o.orderCode}`).join(' & ')}
                    </span>{' '}
                    in progress. Customers can hold up to {MAX_ACTIVE_ORDERS_PER_USER} combined
                    active orders until one is picked up or cancelled—or submit a{' '}
                    <strong className="font-medium text-[#18181B]">Special Request</strong> anytime.
                  </>
                ) : (
                  <>
                    Active tickets:{' '}
                    <span className="font-mono text-[#18181B]">
                      {activeOrders.map((o) => `#${o.orderCode} (${o.status})`).join(', ')}
                    </span>
                    . Pickup in {PICKUP_LOCATION_AND_HOURS}.
                  </>
                )}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onNavigateToTracker}
              className="px-3 py-1.5 text-xs font-medium text-[#18181B] bg-white border border-[#D4D4D0] rounded-lg hover:bg-[#EFEFED] transition-colors whitespace-nowrap shrink-0"
            >
              View Active Orders
            </button>
            {atActiveOrderLimit && (
              <button
                type="button"
                onClick={onNavigateToSpecialRequests}
                className="px-3 py-1.5 text-xs font-semibold text-white bg-[#18181B] rounded-lg hover:bg-[#27272A] transition-colors whitespace-nowrap shrink-0"
              >
                Open Special Requests
              </button>
            )}
          </div>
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
              No charge at submit — pay at {PICKUP_LOCATION_AND_HOURS}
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
            disabled={submitting || atActiveOrderLimit}
            className="w-full sm:w-auto px-7 py-3.5 text-sm font-semibold text-white bg-[#C2410C] rounded-lg hover:bg-[#9A3412] disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
          >
            {atActiveOrderLimit
              ? `2 Active Orders Limit Reached`
              : submitting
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
