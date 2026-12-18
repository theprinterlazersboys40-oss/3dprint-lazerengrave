import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Lock, LogIn, MessageSquarePlus, ShieldCheck, Ticket, XCircle } from 'lucide-react';
import {
  PAYMENT_METHODS,
  PICKUP_HOURS_LABEL,
  PICKUP_ROOM_LABEL,
  type PaymentMethod,
  type SpecialRequest,
  type SpecialRequestStatus,
  type SpecialRequestType,
  type ThreadMessage,
} from '../types/fabrication';
import { formatCurrency, validateSpecialRequestInput } from '../utils/fabricationLogic';
import { MessageThreadPanel } from './MessageThreadPanel';

interface SpecialRequestsViewProps {
  requests: SpecialRequest[];
  loading: boolean;
  isSignedIn: boolean;
  isEmailVerified: boolean;
  isAdmin: boolean;
  defaultCustomerName: string;
  defaultCustomerEmail: string;
  onSignIn: () => void;
  onCreateRequest: (payload: {
    requestType: SpecialRequestType;
    clubName?: string;
    title: string;
    customerName: string;
    customerEmail: string;
    paymentMethod: PaymentMethod;
    initialMessage: string;
  }) => Promise<string>;
  onUpdateRequest: (
    requestId: string,
    patch: { status?: SpecialRequestStatus; quotedPrice?: number }
  ) => Promise<void>;
  subscribeMessages: (
    requestId: string,
    onMessages: (msgs: ThreadMessage[]) => void
  ) => () => void;
  onSendMessage: (requestId: string, body: string) => Promise<void>;
}

const REQUEST_TYPE_OPTIONS: { id: SpecialRequestType; label: string; hint: string }[] = [
  {
    id: 'self-print',
    label: 'Print Yourself (Self-Print)',
    hint: 'Come in and run the printers yourself with studio guidance',
  },
  {
    id: 'club-event',
    label: 'Club / Group Order',
    hint: 'Student clubs, organizations, or group fabrication runs',
  },
  {
    id: 'custom',
    label: 'Other Special Request',
    hint: 'Custom pricing, multi-day access, or unique materials',
  },
];

function getRequestTypeLabel(type: SpecialRequestType): string {
  if (type === 'club-event') return 'Club / Group';
  if (type === 'custom') return 'Custom Request';
  return 'Self-Print';
}

export function SpecialRequestsView({
  requests,
  loading,
  isSignedIn,
  isEmailVerified,
  isAdmin,
  defaultCustomerName,
  defaultCustomerEmail,
  onSignIn,
  onCreateRequest,
  onUpdateRequest,
  subscribeMessages,
  onSendMessage,
}: SpecialRequestsViewProps) {
  const [showNewForm, setShowNewForm] = useState<boolean>(requests.length === 0);
  const [requestType, setRequestType] = useState<SpecialRequestType>('self-print');
  const [clubName, setClubName] = useState<string>('');
  const [title, setTitle] = useState<string>('');
  const [customerName, setCustomerName] = useState<string>(defaultCustomerName);
  const [customerEmail, setCustomerEmail] = useState<string>(defaultCustomerEmail);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Cash');
  const [initialMessage, setInitialMessage] = useState<string>('');
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [createdCode, setCreatedCode] = useState<string | null>(null);

  const [selectedRequestId, setSelectedRequestId] = useState<string>(requests[0]?.id || '');
  const [messages, setMessages] = useState<ThreadMessage[]>([]);
  const [messagesLoading, setMessagesLoading] = useState<boolean>(false);
  const [priceDraft, setPriceDraft] = useState<string>('');
  const [updatingRequest, setUpdatingRequest] = useState<boolean>(false);

  useEffect(() => {
    if (defaultCustomerName && !customerName) setCustomerName(defaultCustomerName);
    if (defaultCustomerEmail && !customerEmail) setCustomerEmail(defaultCustomerEmail);
  }, [defaultCustomerName, defaultCustomerEmail, customerName, customerEmail]);

  const selectedRequest = useMemo(() => {
    return requests.find((r) => r.id === selectedRequestId) || requests[0] || null;
  }, [requests, selectedRequestId]);

  useEffect(() => {
    if (selectedRequest?.quotedPrice !== undefined) {
      setPriceDraft(selectedRequest.quotedPrice.toFixed(2));
    } else {
      setPriceDraft('');
    }
  }, [selectedRequest?.id, selectedRequest?.quotedPrice]);

  useEffect(() => {
    if (!selectedRequest || !isSignedIn || !isEmailVerified) {
      setMessages([]);
      return;
    }
    setMessagesLoading(true);
    const unsubscribe = subscribeMessages(selectedRequest.id, (nextMsgs) => {
      setMessages(nextMsgs);
      setMessagesLoading(false);
    });
    return unsubscribe;
  }, [selectedRequest?.id, isSignedIn, isEmailVerified, subscribeMessages]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatedCode(null);
    const validation = validateSpecialRequestInput({
      title,
      clubName,
      customerName,
      customerEmail,
      initialMessage,
    });
    if (!validation.valid) {
      setFormErrors(validation.errors);
      return;
    }
    setFormErrors({});
    setSubmitting(true);
    try {
      const code = await onCreateRequest({
        requestType,
        clubName: clubName.trim() || undefined,
        title: title.trim(),
        customerName: customerName.trim(),
        customerEmail: customerEmail.trim(),
        paymentMethod,
        initialMessage: initialMessage.trim(),
      });
      setCreatedCode(code);
      setTitle('');
      setClubName('');
      setInitialMessage('');
      setShowNewForm(false);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendPriceOffer = async (markAgreed = false) => {
    if (!selectedRequest || !isAdmin) return;
    const parsed = Number(priceDraft);
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > 100000) return;
    setUpdatingRequest(true);
    try {
      const rounded = Math.round(parsed * 100) / 100;
      await onUpdateRequest(selectedRequest.id, {
        quotedPrice: rounded,
        status: markAgreed ? 'Price Agreed' : 'Negotiating',
      });
      await onSendMessage(
        selectedRequest.id,
        markAgreed
          ? `Studio confirmed final price: ${formatCurrency(rounded)}. Pick up your physical ticket (#${selectedRequest.requestCode}) at ${PICKUP_ROOM_LABEL} ${PICKUP_HOURS_LABEL} and pay with ${selectedRequest.paymentMethod}.`
          : `Studio proposed a custom price of ${formatCurrency(rounded)}. Let us know if this works for you or reply to adjust!`
      );
    } finally {
      setUpdatingRequest(false);
    }
  };

  const handleAcceptPrice = async () => {
    if (!selectedRequest || selectedRequest.quotedPrice === undefined) return;
    setUpdatingRequest(true);
    try {
      await onUpdateRequest(selectedRequest.id, { status: 'Price Agreed' });
      await onSendMessage(
        selectedRequest.id,
        `Accepted price of ${formatCurrency(selectedRequest.quotedPrice)}. I will pick up the physical ticket at ${PICKUP_ROOM_LABEL} ${PICKUP_HOURS_LABEL} (${selectedRequest.paymentMethod}).`
      );
    } finally {
      setUpdatingRequest(false);
    }
  };

  const handleStatusChange = async (status: SpecialRequestStatus) => {
    if (!selectedRequest) return;
    setUpdatingRequest(true);
    try {
      await onUpdateRequest(selectedRequest.id, { status });
    } finally {
      setUpdatingRequest(false);
    }
  };

  if (!isSignedIn || !isEmailVerified) {
    return (
      <div className="space-y-8">
        <section className="bg-white border border-[#E2E2DF] rounded-xl p-8 sm:p-10 space-y-5">
          <div className="inline-flex items-center gap-2 text-xs font-medium text-[#C2410C]">
            <Lock className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Private Studio &amp; Club Requests</span>
          </div>
          <h1 className="text-2xl sm:text-4xl font-semibold tracking-tight text-[#18181B] text-balance max-w-2xl">
            Want to print yourself or book for a club? Message us privately to work out a price.
          </h1>
          <p className="text-sm sm:text-base text-[#52525B] max-w-[62ch] leading-relaxed">
            Special requests are strictly private — only you and the Layer &amp; Laser Studio team can view
            your messages and custom pricing. Sign in with your Google account to start a private
            request thread.
          </p>
          <div className="pt-2">
            <button
              type="button"
              onClick={onSignIn}
              className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-[#18181B] rounded-lg hover:bg-[#27272A] transition-colors"
            >
              <LogIn className="w-4 h-4" aria-hidden="true" />
              <span>Sign In to Start Private Request</span>
            </button>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-10">
      {/* Header */}
      <section className="bg-white border border-[#E2E2DF] rounded-xl p-6 sm:p-8 flex flex-wrap items-end justify-between gap-6">
        <div className="space-y-2 max-w-[65ch]">
          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#C2410C]">
            <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Private: Visible Only to You &amp; Layer &amp; Laser Studio</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-semibold text-[#18181B]">
            Special Requests &amp; Self-Print Pricing
          </h1>
          <p className="text-sm text-[#52525B]">
            Clubs, organizations, or makers who want to come in and print themselves can message us
            privately here to agree on a custom price, then pick up a physical ticket at{' '}
            <strong>{PICKUP_ROOM_LABEL} {PICKUP_HOURS_LABEL}</strong>.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowNewForm((prev) => !prev)}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#C2410C] rounded-lg hover:bg-[#9A3412] transition-colors whitespace-nowrap shrink-0"
        >
          <MessageSquarePlus className="w-4 h-4" aria-hidden="true" />
          <span>{showNewForm ? 'Hide Request Form' : 'New Special Request'}</span>
        </button>
      </section>

      {createdCode && (
        <div className="bg-white border-2 border-[#16A34A] rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-sm font-semibold text-[#18181B]">
              Private Special Request{' '}
              <span className="font-mono tabular-nums text-[#C2410C]">{createdCode}</span> sent!
            </p>
            <p className="text-xs text-[#52525B]">
              Only you and the Layer &amp; Laser Studio team can view this thread. Use the chat below to
              work out your custom price, then pick up your physical ticket in {PICKUP_ROOM_LABEL} {PICKUP_HOURS_LABEL}.
            </p>
          </div>
        </div>
      )}

      {/* New Special Request Form */}
      {showNewForm && (
        <section className="bg-white border border-[#E2E2DF] rounded-xl p-6 sm:p-8 space-y-6">
          <div className="border-b border-[#EFEFED] pb-4">
            <h2 className="text-lg font-semibold text-[#18181B]">
              Send a Private Special Request
            </h2>
            <p className="text-xs text-[#52525B] mt-1">
              Tell us what your club or project needs — no payment is due until we agree on a price
              and you pick up your ticket at {PICKUP_ROOM_LABEL} {PICKUP_HOURS_LABEL}.
            </p>
          </div>

          <form onSubmit={handleSubmit} noValidate className="space-y-5">
            <div>
              <span className="block text-sm font-medium text-[#18181B] mb-2">Request Type</span>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {REQUEST_TYPE_OPTIONS.map((opt) => {
                  const selected = requestType === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setRequestType(opt.id)}
                      className={`p-3.5 rounded-lg border text-left transition-all ${
                        selected
                          ? 'border-[#C2410C] bg-[#FFF7ED]/60 ring-1 ring-[#C2410C]'
                          : 'border-[#E2E2DF] bg-[#F8F8F6] hover:border-[#A1A1AA]'
                      }`}
                    >
                      <span className="block text-xs font-semibold text-[#18181B]">
                        {opt.label}
                      </span>
                      <span className="block text-[11px] text-[#52525B] mt-1">{opt.hint}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="sr-title" className="block text-sm font-medium text-[#18181B] mb-1.5">
                  Request Subject
                </label>
                <input
                  id="sr-title"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Robotics Club Self-Print Session (5 parts)"
                  className="w-full px-3.5 py-2.5 text-sm bg-[#F8F8F6] border border-[#D4D4D0] rounded-lg focus:outline-none focus:border-[#C2410C] focus:bg-white"
                />
                {formErrors.title && (
                  <p className="mt-1 text-xs text-[#DC2626]">{formErrors.title}</p>
                )}
              </div>

              <div>
                <label htmlFor="sr-club" className="block text-sm font-medium text-[#18181B] mb-1.5">
                  Club / Organization Name (Optional)
                </label>
                <input
                  id="sr-club"
                  type="text"
                  value={clubName}
                  onChange={(e) => setClubName(e.target.value)}
                  placeholder="e.g. Robotics Club, Art Society"
                  className="w-full px-3.5 py-2.5 text-sm bg-[#F8F8F6] border border-[#D4D4D0] rounded-lg focus:outline-none focus:border-[#C2410C] focus:bg-white"
                />
                {formErrors.clubName && (
                  <p className="mt-1 text-xs text-[#DC2626]">{formErrors.clubName}</p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="sr-name" className="block text-sm font-medium text-[#18181B] mb-1.5">
                  Your Name
                </label>
                <input
                  id="sr-name"
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-[#F8F8F6] border border-[#D4D4D0] rounded-lg focus:outline-none focus:border-[#C2410C] focus:bg-white"
                />
                {formErrors.customerName && (
                  <p className="mt-1 text-xs text-[#DC2626]">{formErrors.customerName}</p>
                )}
              </div>

              <div>
                <label htmlFor="sr-email" className="block text-sm font-medium text-[#18181B] mb-1.5">
                  Contact Email
                </label>
                <input
                  id="sr-email"
                  type="email"
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-[#F8F8F6] border border-[#D4D4D0] rounded-lg focus:outline-none focus:border-[#C2410C] focus:bg-white"
                />
                {formErrors.customerEmail && (
                  <p className="mt-1 text-xs text-[#DC2626]">{formErrors.customerEmail}</p>
                )}
              </div>
            </div>

            <div>
              <label htmlFor="sr-message" className="block text-sm font-medium text-[#18181B] mb-1.5">
                Private Message to Studio
              </label>
              <textarea
                id="sr-message"
                rows={3}
                value={initialMessage}
                onChange={(e) => setInitialMessage(e.target.value)}
                placeholder="Tell us if you want to print yourself, how many people/parts, filament or laser sheet details, and preferred times..."
                className="w-full px-3.5 py-2.5 text-sm bg-[#F8F8F6] border border-[#D4D4D0] rounded-lg focus:outline-none focus:border-[#C2410C] focus:bg-white"
              />
              {formErrors.initialMessage && (
                <p className="mt-1 text-xs text-[#DC2626]">{formErrors.initialMessage}</p>
              )}
            </div>

            <div className="pt-3 border-t border-[#EFEFED] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-3">
                <div>
                  <span className="block text-xs font-semibold text-[#18181B]">
                    Payment Type (Once Price Agreed)
                  </span>
                  <span className="block text-[11px] text-[#52525B]">
                    Pay at {PICKUP_ROOM_LABEL} {PICKUP_HOURS_LABEL} when picking up ticket
                  </span>
                </div>
                <div
                  role="group"
                  aria-label="Special request payment type"
                  className="inline-flex items-center gap-1 p-1 bg-[#EFEFED] rounded-lg"
                >
                  {PAYMENT_METHODS.map((method) => (
                    <button
                      key={method}
                      type="button"
                      aria-pressed={paymentMethod === method}
                      onClick={() => setPaymentMethod(method)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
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
                className="w-full sm:w-auto px-6 py-3 text-sm font-semibold text-white bg-[#C2410C] rounded-lg hover:bg-[#9A3412] disabled:opacity-60 transition-colors whitespace-nowrap"
              >
                {submitting ? 'Sending Private Request...' : 'Send Private Special Request'}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Requests List + Private Chat & Price Negotiation */}
      {loading ? (
        <div className="bg-white border border-[#E2E2DF] rounded-xl p-10 text-center">
          <p className="text-sm text-[#52525B]">Loading private special requests...</p>
        </div>
      ) : requests.length === 0 ? (
        <div className="bg-white border border-[#E2E2DF] rounded-xl p-10 text-center space-y-2">
          <p className="text-base font-semibold text-[#18181B]">No special requests yet</p>
          <p className="text-sm text-[#52525B] max-w-md mx-auto">
            Click &ldquo;New Special Request&rdquo; above to message the studio privately for club
            orders or self-print sessions.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Request List */}
          <div className="lg:col-span-5 bg-white border border-[#E2E2DF] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#EFEFED] flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-[#18181B]">
                {isAdmin ? `All Special Requests (${requests.length})` : `Your Requests (${requests.length})`}
              </h2>
              <span className="text-[11px] text-[#52525B] inline-flex items-center gap-1">
                <Lock className="w-3 h-3" aria-hidden="true" />
                Private
              </span>
            </div>

            <div className="divide-y divide-[#EFEFED]">
              {requests.map((req) => {
                const isSelected = selectedRequest?.id === req.id;
                return (
                  <button
                    key={req.id}
                    type="button"
                    onClick={() => setSelectedRequestId(req.id)}
                    className={`w-full text-left p-4 space-y-1.5 transition-colors ${
                      isSelected ? 'bg-[#FFF7ED]/60' : 'hover:bg-[#F8F8F6]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono tabular-nums text-xs font-semibold text-[#C2410C]">
                        {req.requestCode} · {getRequestTypeLabel(req.requestType)}
                      </span>
                      <span className="text-xs font-mono tabular-nums font-semibold text-[#18181B]">
                        {req.quotedPrice !== undefined ? formatCurrency(req.quotedPrice) : 'TBD'}
                      </span>
                    </div>
                    <p className="text-sm font-medium text-[#18181B]">{req.title}</p>
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-[#52525B] truncate">
                        {req.clubName ? `${req.clubName} (${req.customerName})` : req.customerName}
                      </span>
                      <span
                        className={`font-medium shrink-0 ${
                          req.status === 'Price Agreed' || req.status === 'Completed'
                            ? 'text-[#16A34A]'
                            : req.status === 'Cancelled'
                              ? 'text-[#DC2626]'
                              : req.status === 'Negotiating'
                                ? 'text-[#C2410C]'
                                : 'text-[#52525B]'
                        }`}
                      >
                        {req.status}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Selected Request Detail, Price Agreement & Chat */}
          {selectedRequest && (
            <aside className="lg:col-span-7 bg-white border border-[#E2E2DF] rounded-xl p-6 space-y-6">
              <div className="border-b border-[#EFEFED] pb-4 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono tabular-nums text-xs font-semibold text-[#C2410C]">
                    Ticket #{selectedRequest.requestCode} · {getRequestTypeLabel(selectedRequest.requestType)}
                  </span>
                  <span className="text-xs font-medium px-2.5 py-0.5 rounded-full bg-[#F8F8F6] border border-[#E2E2DF] text-[#18181B]">
                    {selectedRequest.status}
                  </span>
                </div>
                <h2 className="text-lg font-semibold text-[#18181B]">{selectedRequest.title}</h2>
                <p className="text-xs text-[#52525B]">
                  {selectedRequest.clubName ? `${selectedRequest.clubName} · ` : ''}
                  {selectedRequest.customerName} · {selectedRequest.customerEmail} · Pay via{' '}
                  <strong>{selectedRequest.paymentMethod}</strong>
                </p>
              </div>

              {/* Price Negotiation & Ticket Pickup Card */}
              <div className="bg-[#F8F8F6] border border-[#E2E2DF] rounded-lg p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-[#18181B]">Custom Price Quote</p>
                    <p className="text-[11px] text-[#52525B]">
                      {selectedRequest.status === 'Price Agreed' || selectedRequest.status === 'Completed'
                        ? 'Agreed price locked in for pickup'
                        : selectedRequest.quotedPrice !== undefined
                          ? 'Studio proposed price — accept or reply below to negotiate'
                          : 'Discuss your needs below so the studio can set a price'}
                    </p>
                  </div>
                  <span className="text-xl font-semibold font-mono tabular-nums text-[#18181B]">
                    {selectedRequest.quotedPrice !== undefined
                      ? formatCurrency(selectedRequest.quotedPrice)
                      : 'Pending'}
                  </span>
                </div>

                {/* Walsh Room 245 Ticket Callout once price is agreed */}
                {(selectedRequest.status === 'Price Agreed' || selectedRequest.status === 'Completed') && (
                  <div className="bg-[#FFF7ED] border border-[#FDBA74] rounded-lg p-3.5 text-xs text-[#7C2D12] flex items-start gap-2.5">
                    <Ticket className="w-4 h-4 text-[#C2410C] shrink-0 mt-0.5" aria-hidden="true" />
                    <div>
                      <p className="font-semibold text-[#18181B]">
                        Ticket #{selectedRequest.requestCode} — Pick up at {PICKUP_ROOM_LABEL}
                      </p>
                      <p className="mt-0.5">
                        Come to <strong>{PICKUP_ROOM_LABEL}</strong> <strong>{PICKUP_HOURS_LABEL}</strong> to pick up your physical ticket
                        and pay{' '}
                        <strong className="font-mono tabular-nums">
                          {selectedRequest.quotedPrice !== undefined
                            ? formatCurrency(selectedRequest.quotedPrice)
                            : 'the agreed price'}
                        </strong>{' '}
                        with <strong>{selectedRequest.paymentMethod}</strong> to get your ticket.
                      </p>
                    </div>
                  </div>
                )}

                {/* Admin Price Controls */}
                {isAdmin && selectedRequest.status !== 'Cancelled' && (
                  <div className="pt-2 border-t border-[#E2E2DF] space-y-2.5">
                    <div className="flex flex-wrap items-end gap-2">
                      <div className="flex-1 min-w-[140px]">
                        <label
                          htmlFor="sr-quote-price"
                          className="block text-[11px] font-medium text-[#52525B] mb-1"
                        >
                          Set / Propose Price ($)
                        </label>
                        <input
                          id="sr-quote-price"
                          type="number"
                          min={0}
                          max={100000}
                          step="0.01"
                          value={priceDraft}
                          onChange={(e) => setPriceDraft(e.target.value)}
                          placeholder="25.00"
                          className="w-full px-3 py-1.5 text-xs font-mono tabular-nums bg-white border border-[#D4D4D0] rounded-lg focus:outline-none focus:border-[#C2410C]"
                        />
                      </div>
                      <button
                        type="button"
                        disabled={updatingRequest || !priceDraft}
                        onClick={() => handleSendPriceOffer(false)}
                        className="px-3.5 py-2 text-xs font-semibold text-white bg-[#18181B] rounded-lg hover:bg-[#27272A] disabled:opacity-50 transition-colors whitespace-nowrap"
                      >
                        Send Price Offer
                      </button>
                      <button
                        type="button"
                        disabled={updatingRequest || !priceDraft}
                        onClick={() => handleSendPriceOffer(true)}
                        className="px-3.5 py-2 text-xs font-semibold text-white bg-[#C2410C] rounded-lg hover:bg-[#9A3412] disabled:opacity-50 transition-colors whitespace-nowrap"
                      >
                        Confirm Price Agreed
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {selectedRequest.status !== 'Completed' && (
                        <button
                          type="button"
                          disabled={updatingRequest}
                          onClick={() => handleStatusChange('Completed')}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-[#16A34A] bg-white border border-[#BBF7D0] rounded-lg hover:bg-[#F0FDF4] transition-colors"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Mark Completed</span>
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={updatingRequest}
                        onClick={() => handleStatusChange('Cancelled')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-[#DC2626] bg-white border border-[#FECACA] rounded-lg hover:bg-[#FEF2F2] transition-colors"
                      >
                        <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Cancel Request</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Client Accept / Cancel Controls */}
                {!isAdmin &&
                  (selectedRequest.status === 'Open' || selectedRequest.status === 'Negotiating') && (
                    <div className="pt-2 border-t border-[#E2E2DF] flex flex-wrap items-center gap-2">
                      {selectedRequest.status === 'Negotiating' &&
                        selectedRequest.quotedPrice !== undefined && (
                          <button
                            type="button"
                            disabled={updatingRequest}
                            onClick={handleAcceptPrice}
                            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#16A34A] rounded-lg hover:bg-[#15803D] disabled:opacity-50 transition-colors"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>
                              Accept Price ({formatCurrency(selectedRequest.quotedPrice)})
                            </span>
                          </button>
                        )}
                      <button
                        type="button"
                        disabled={updatingRequest}
                        onClick={() => handleStatusChange('Cancelled')}
                        className="px-3.5 py-2 text-xs font-medium text-[#DC2626] bg-white border border-[#FECACA] rounded-lg hover:bg-[#FEF2F2] transition-colors"
                      >
                        Cancel Request
                      </button>
                    </div>
                  )}
              </div>

              {/* Private Back-and-Forth Chat */}
              <MessageThreadPanel
                title="Private Request Messages"
                subtitle="Only you and Layer & Laser Studio admins can view and reply in this thread."
                messages={messages}
                loading={messagesLoading}
                viewerRole={isAdmin ? 'studio' : 'client'}
                canSend={selectedRequest.status !== 'Cancelled'}
                disabledReason="This special request has been cancelled."
                placeholder={
                  isAdmin
                    ? 'Reply privately to the client or discuss pricing...'
                    : 'Message the studio privately about self-printing, club needs, or pricing...'
                }
                onSendMessage={(body) => onSendMessage(selectedRequest.id, body)}
              />
            </aside>
          )}
        </div>
      )}
    </div>
  );
}
