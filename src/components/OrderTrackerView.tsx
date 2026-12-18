import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  LogIn,
  Search,
  Ticket,
  X,
  XCircle,
} from 'lucide-react';
import {
  ORDER_STATUS_STEPS,
  PICKUP_HOURS_LABEL,
  PICKUP_ROOM_LABEL,
  type FabricationOrder,
  type OrderStatus,
  type PaymentMethod,
  type ServiceType,
  type ThreadMessage,
} from '../types/fabrication';
import {
  buildOrdersCsv,
  formatCurrency,
  getNextOrderStatus,
  isOrderActive,
} from '../utils/fabricationLogic';
import { MessageThreadPanel } from './MessageThreadPanel';

export interface SubmittedTicketNotice {
  orderId: string;
  orderCode: string;
  paymentMethod: PaymentMethod;
  totalPrice: number;
  serviceType?: ServiceType;
  projectTitle?: string;
}

interface OrderTrackerViewProps {
  orders: FabricationOrder[];
  loading: boolean;
  isAdmin: boolean;
  isSignedIn: boolean;
  isEmailVerified: boolean;
  canManageOrders: boolean;
  selectedOrderId?: string;
  onSelectOrderId?: (orderId: string) => void;
  recentSubmittedTicket?: SubmittedTicketNotice | null;
  onDismissRecentTicket?: () => void;
  onSignIn: () => void;
  onUpdateStatus: (orderId: string, status: OrderStatus) => Promise<void>;
  onDeleteOrder?: (orderId: string) => Promise<void>;
  subscribeMessages: (
    orderId: string,
    onMessages: (msgs: ThreadMessage[]) => void
  ) => () => void;
  onSendMessage: (orderId: string, body: string) => Promise<void>;
  onNavigateToPrint?: () => void;
  onNavigateToLaser?: () => void;
}

type StatusFilter = 'all' | 'active' | 'picked-up' | 'cancelled';

const STATUS_FILTERS: { id: StatusFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'active', label: 'Active' },
  { id: 'picked-up', label: 'Picked Up' },
  { id: 'cancelled', label: 'Cancelled' },
];

export function OrderTrackerView({
  orders,
  loading,
  isAdmin,
  isSignedIn,
  isEmailVerified,
  canManageOrders,
  selectedOrderId: controlledSelectedOrderId,
  onSelectOrderId,
  recentSubmittedTicket,
  onDismissRecentTicket,
  onSignIn,
  onUpdateStatus,
  onDeleteOrder,
  subscribeMessages,
  onSendMessage,
  onNavigateToPrint,
  onNavigateToLaser,
}: OrderTrackerViewProps) {
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [serviceFilter, setServiceFilter] = useState<'all' | ServiceType>('all');
  const [internalSelectedOrderId, setInternalSelectedOrderId] = useState<string>(orders[0]?.id || '');
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ThreadMessage[]>([]);
  const [messagesLoading, setMessagesLoading] = useState<boolean>(false);
  const [confirmCancelOrderId, setConfirmCancelOrderId] = useState<string | null>(null);
  const [confirmDeleteOrderId, setConfirmDeleteOrderId] = useState<string | null>(null);

  const activeSelectedId = controlledSelectedOrderId ?? internalSelectedOrderId;
  const setSelectedOrderId = (id: string) => {
    setInternalSelectedOrderId(id);
    onSelectOrderId?.(id);
  };

  useEffect(() => {
    if (!recentSubmittedTicket) return;
    setSearchQuery('');
    setStatusFilter('all');
    setServiceFilter('all');
    setInternalSelectedOrderId(recentSubmittedTicket.orderId);
  }, [recentSubmittedTicket]);

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders.filter((order) => {
      if (serviceFilter !== 'all' && order.serviceType !== serviceFilter) return false;
      if (statusFilter === 'active') {
        if (order.status === 'Picked Up' || order.status === 'Cancelled') return false;
      } else if (statusFilter === 'picked-up' && order.status !== 'Picked Up') {
        return false;
      } else if (statusFilter === 'cancelled' && order.status !== 'Cancelled') {
        return false;
      }

      if (!q) return true;
      return (
        order.orderCode.toLowerCase().includes(q) ||
        order.projectTitle.toLowerCase().includes(q) ||
        order.customerName.toLowerCase().includes(q) ||
        order.materialLabel.toLowerCase().includes(q) ||
        (order.makerWorldModelId || '').toLowerCase().includes(q)
      );
    });
  }, [orders, searchQuery, statusFilter, serviceFilter]);

  const activeOrders = useMemo(() => orders.filter((o) => isOrderActive(o.status)), [orders]);

  const selectedOrder = useMemo(() => {
    return (
      filteredOrders.find((o) => o.id === activeSelectedId) ||
      filteredOrders[0] ||
      null
    );
  }, [filteredOrders, activeSelectedId]);

  // Queue Position Calculation (orders ahead of this order in the same serviceType queue that are active or Not Viewed/Viewed/Printing)
  const queuePositionInfo = useMemo(() => {
    if (!selectedOrder || !isOrderActive(selectedOrder.status)) return null;
    const sameServiceActive = orders
      .filter((o) => o.serviceType === selectedOrder.serviceType && isOrderActive(o.status))
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    const idx = sameServiceActive.findIndex((o) => o.id === selectedOrder.id);
    if (idx === -1) return null;
    return {
      position: idx + 1,
      totalInQueue: sameServiceActive.length,
    };
  }, [orders, selectedOrder]);

  useEffect(() => {
    if (!selectedOrder || !isSignedIn || !isEmailVerified) {
      setMessages([]);
      return;
    }
    setMessagesLoading(true);
    const unsubscribe = subscribeMessages(selectedOrder.id, (nextMsgs) => {
      setMessages(nextMsgs);
      setMessagesLoading(false);
    });
    return unsubscribe;
  }, [selectedOrder?.id, isSignedIn, isEmailVerified, subscribeMessages]);

  const handleAdvance = async (order: FabricationOrder) => {
    const next = getNextOrderStatus(order.status);
    if (!next) return;
    setUpdatingId(order.id);
    try {
      await onUpdateStatus(order.id, next);
    } finally {
      setUpdatingId(null);
    }
  };

  const handleSelectStatus = async (orderId: string, status: OrderStatus) => {
    setUpdatingId(orderId);
    try {
      await onUpdateStatus(orderId, status);
    } finally {
      setUpdatingId(null);
    }
  };

  const handleDelete = async (orderId: string) => {
    if (!onDeleteOrder) return;
    setUpdatingId(orderId);
    try {
      await onDeleteOrder(orderId);
      setConfirmDeleteOrderId(null);
    } finally {
      setUpdatingId(null);
    }
  };

  const handleExportCsv = () => {
    if (!canManageOrders || filteredOrders.length === 0) return;
    const csv = buildOrdersCsv(filteredOrders);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const dateStamp = new Date().toISOString().slice(0, 10);
    const link = document.createElement('a');
    link.href = url;
    link.download = `layer-laser-orders-${dateStamp}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-10">
      {recentSubmittedTicket && (
        <section className="bg-white border-2 border-[#16A34A] rounded-xl p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#16A34A]">
                Order Submitted — No Payment Taken Online
              </p>
              <p className="text-xl font-semibold text-[#18181B]">
                Ticket Number:{' '}
                <span className="font-mono tabular-nums text-[#C2410C]">
                  {recentSubmittedTicket.orderCode}
                </span>
              </p>
            </div>
            {onDismissRecentTicket && (
              <button
                type="button"
                onClick={onDismissRecentTicket}
                aria-label="Dismiss confirmation banner"
                className="p-1.5 text-[#71717A] hover:text-[#18181B] rounded-lg hover:bg-[#F8F8F6] transition-colors"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </div>
          <div className="bg-[#FFF7ED] border border-[#FDBA74] rounded-lg p-4 text-xs text-[#7C2D12] space-y-1">
            <p className="font-semibold text-[#18181B]">
              Physical Ticket Pickup &amp; Payment: {PICKUP_ROOM_LABEL}
            </p>
            <p>
              Come to <strong>{PICKUP_ROOM_LABEL}</strong> <strong>{PICKUP_HOURS_LABEL}</strong> to pick up your physical ticket and pay{' '}
              <strong className="font-mono tabular-nums">
                {formatCurrency(recentSubmittedTicket.totalPrice)}
              </strong>{' '}
              with <strong>{recentSubmittedTicket.paymentMethod}</strong> to receive your ticket.
            </p>
          </div>
        </section>
      )}

      {/* Header & Summary Counts */}
      <section className="bg-white border border-[#E2E2DF] rounded-xl p-6 sm:p-8 flex flex-wrap items-end justify-between gap-6">
        <div className="space-y-2">
          <h1 className="text-2xl sm:text-3xl font-semibold text-[#18181B]">
            Order Status &amp; Fabrication History
          </h1>
          <p className="text-sm text-[#52525B] max-w-[60ch]">
            Track your submitted 3D printing and laser jobs from Not Viewed through Picked Up.{' '}
            {canManageOrders
              ? 'Studio owner controls are active.'
              : 'Status progression is updated by the studio owner.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-6 text-sm">
          <div>
            <p className="text-xs text-[#52525B]">Active Queue</p>
            <p className="text-xl font-semibold font-mono tabular-nums text-[#18181B]">
              {activeOrders.length}
            </p>
          </div>
          <div className="h-8 w-px bg-[#E2E2DF]" aria-hidden="true" />
          <div>
            <p className="text-xs text-[#52525B]">Total Orders</p>
            <p className="text-xl font-semibold font-mono tabular-nums text-[#18181B]">
              {orders.length}
            </p>
          </div>
          {canManageOrders && (
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filteredOrders.length === 0}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-[#18181B] bg-[#F8F8F6] border border-[#D4D4D0] rounded-lg hover:bg-[#EFEFED] disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {filteredOrders.length !== orders.length
                  ? `Export CSV (${filteredOrders.length})`
                  : 'Export Orders CSV'}
              </span>
            </button>
          )}
        </div>
      </section>

      {/* Search & Segmented Filters */}
      <section className="flex flex-wrap items-center justify-between gap-4">
        <div className="relative flex-1 min-w-[240px] max-w-md">
          <Search className="w-4 h-4 text-[#71717A] absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
          <label htmlFor="order-search" className="sr-only">
            Search orders by code, project, or customer
          </label>
          <input
            id="order-search"
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by code (LB-1042), title, or customer..."
            className="w-full pl-10 pr-4 py-2.5 text-sm bg-white border border-[#D4D4D0] rounded-lg focus:outline-none focus:border-[#C2410C]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-[#EFEFED] rounded-lg">
            {STATUS_FILTERS.map((sf) => (
              <button
                key={sf.id}
                type="button"
                onClick={() => setStatusFilter(sf.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  statusFilter === sf.id
                    ? 'bg-white text-[#18181B] shadow-sm'
                    : 'text-[#52525B] hover:text-[#18181B]'
                }`}
              >
                {sf.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 p-1 bg-[#EFEFED] rounded-lg">
            {[
              { id: 'all', label: 'All Services' },
              { id: '3d-print', label: '3D Print' },
              { id: 'laser', label: 'Laser' },
            ].map((srv) => (
              <button
                key={srv.id}
                type="button"
                onClick={() => setServiceFilter(srv.id as 'all' | ServiceType)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  serviceFilter === srv.id
                    ? 'bg-white text-[#18181B] shadow-sm'
                    : 'text-[#52525B] hover:text-[#18181B]'
                }`}
              >
                {srv.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {!isSignedIn || !isEmailVerified ? (
        <div className="bg-white border border-[#E2E2DF] rounded-xl p-10 text-center space-y-4">
          <div className="space-y-1.5">
            <p className="text-base font-semibold text-[#18181B]">
              Sign in to view your tickets &amp; order status
            </p>
            <p className="text-sm text-[#52525B] max-w-md mx-auto">
              Sign in with Google to track your submitted orders, see live studio updates, and
              message the Layer &amp; Laser Studio team.
            </p>
          </div>
          <button
            type="button"
            onClick={onSignIn}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-[#18181B] rounded-lg hover:bg-[#27272A] transition-colors"
          >
            <LogIn className="w-4 h-4" aria-hidden="true" />
            <span>Sign In with Google</span>
          </button>
        </div>
      ) : loading ? (
        <div className="bg-white border border-[#E2E2DF] rounded-xl p-10 text-center">
          <p className="text-sm text-[#52525B]">Loading order queue and history...</p>
        </div>
      ) : orders.length === 0 ? (
        <div className="bg-white border border-[#E2E2DF] rounded-xl p-10 text-center space-y-4">
          <div className="space-y-1.5">
            <p className="text-base font-semibold text-[#18181B]">No orders placed yet</p>
            <p className="text-sm text-[#52525B] max-w-md mx-auto">
              Submit a 3D printing or laser project to track it here from Not Viewed through Picked Up.
            </p>
          </div>
          {(onNavigateToPrint || onNavigateToLaser) && (
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              {onNavigateToPrint && (
                <button
                  type="button"
                  onClick={onNavigateToPrint}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#C2410C] rounded-lg hover:bg-[#9A3412] transition-colors"
                >
                  Start 3D Print Order
                </button>
              )}
              {onNavigateToLaser && (
                <button
                  type="button"
                  onClick={onNavigateToLaser}
                  className="px-4 py-2 text-xs font-medium text-[#18181B] bg-[#F8F8F6] border border-[#D4D4D0] rounded-lg hover:bg-[#EFEFED] transition-colors"
                >
                  Start Laser Order
                </button>
              )}
            </div>
          )}
        </div>
      ) : filteredOrders.length === 0 ? (
        <div className="bg-white border border-[#E2E2DF] rounded-xl p-10 text-center space-y-2">
          <p className="text-base font-semibold text-[#18181B]">No matching orders found</p>
          <p className="text-sm text-[#52525B]">
            Adjust your tracking code search or status filter to view submitted orders.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Order History & Active Table */}
          <div className="lg:col-span-7 bg-white border border-[#E2E2DF] rounded-xl overflow-hidden">
            <div className="px-5 sm:px-6 py-4 border-b border-[#EFEFED] flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-[#18181B]">
                Orders ({filteredOrders.length})
              </h2>
              <span className="text-xs text-[#52525B]">Select an order to view timeline</span>
            </div>

            {/* Mobile stacked rows (< md) so nothing clips at 390px */}
            <div className="md:hidden divide-y divide-[#EFEFED]">
              {filteredOrders.map((order) => {
                const isSelected = selectedOrder?.id === order.id;
                return (
                  <button
                    key={order.id}
                    type="button"
                    onClick={() => setSelectedOrderId(order.id)}
                    className={`w-full text-left p-4 space-y-1.5 transition-colors ${
                      isSelected ? 'bg-[#FFF7ED]/60' : 'hover:bg-[#F8F8F6]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono tabular-nums text-xs font-semibold text-[#18181B] whitespace-nowrap">
                        {order.orderCode} · {order.serviceType === '3d-print' ? '3D Print' : 'Laser'}
                      </span>
                      <span className="font-mono tabular-nums text-sm font-semibold text-[#18181B] whitespace-nowrap">
                        {formatCurrency(order.totalPrice)}
                      </span>
                    </div>
                    <p className="text-sm font-medium text-[#18181B]">{order.projectTitle}</p>
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-[#52525B] truncate">{order.customerName}</span>
                      <span
                        className={`font-medium shrink-0 ${
                          order.status === 'Picked Up'
                            ? 'text-[#16A34A]'
                            : order.status === 'Cancelled'
                              ? 'text-[#DC2626]'
                              : order.status === 'Ready to be Picked Up'
                                ? 'text-[#C2410C]'
                                : order.status === 'Not Viewed'
                                  ? 'text-[#52525B]'
                                  : 'text-[#18181B]'
                        }`}
                      >
                        {order.status}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Desktop table (md+) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#EFEFED] text-xs font-medium text-[#52525B]">
                    <th className="py-3 px-4">Order</th>
                    <th className="py-3 px-4">Project &amp; Material</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFEFED] text-sm">
                  {filteredOrders.map((order) => {
                    const isSelected = selectedOrder?.id === order.id;
                    return (
                      <tr
                        key={order.id}
                        className={`transition-colors ${
                          isSelected ? 'bg-[#FFF7ED]/60' : 'hover:bg-[#F8F8F6]'
                        }`}
                      >
                        <td className="py-3.5 px-4 align-top whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => setSelectedOrderId(order.id)}
                            className="text-left font-mono tabular-nums font-semibold text-[#18181B] hover:text-[#C2410C] underline-offset-2 hover:underline whitespace-nowrap"
                          >
                            {order.orderCode}
                          </button>
                          <p className="text-xs text-[#71717A] mt-0.5">
                            {order.serviceType === '3d-print' ? '3D Print' : 'Laser'} · ×{order.quantity}
                          </p>
                        </td>
                        <td className="py-3.5 px-4 align-top">
                          <button
                            type="button"
                            onClick={() => setSelectedOrderId(order.id)}
                            className="text-left font-medium text-[#18181B] hover:text-[#C2410C] block"
                          >
                            {order.projectTitle}
                          </button>
                          <p className="text-xs text-[#52525B] mt-0.5">
                            {order.customerName} · {order.materialLabel}
                          </p>
                        </td>
                        <td className="py-3.5 px-4 align-top whitespace-nowrap">
                          <span
                            className={`text-xs font-medium ${
                              order.status === 'Picked Up'
                                ? 'text-[#16A34A]'
                                : order.status === 'Cancelled'
                                  ? 'text-[#DC2626]'
                                  : order.status === 'Ready to be Picked Up'
                                    ? 'text-[#C2410C]'
                                    : order.status === 'Not Viewed'
                                      ? 'text-[#52525B]'
                                      : 'text-[#18181B]'
                            }`}
                          >
                            {order.status}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 align-top text-right font-mono tabular-nums font-medium text-[#18181B] whitespace-nowrap">
                          {formatCurrency(order.totalPrice)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Selected Order Timeline & Management Panel */}
          {selectedOrder && (
            <aside className="lg:col-span-5 bg-white border border-[#E2E2DF] rounded-xl p-6 space-y-6">
              <div className="border-b border-[#EFEFED] pb-4 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono tabular-nums text-xs font-semibold text-[#C2410C]">
                    Ticket #{selectedOrder.orderCode} · {selectedOrder.serviceType === '3d-print' ? '3D Printing' : 'Laser Studio'}
                  </span>
                  <span className="text-xs text-[#52525B] font-mono tabular-nums">
                    {new Date(selectedOrder.createdAt).toLocaleDateString()}
                  </span>
                </div>
                <h2 className="text-lg font-semibold text-[#18181B]">
                  {selectedOrder.projectTitle}
                </h2>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <p className="text-xs text-[#52525B]">
                    {selectedOrder.customerName} · {selectedOrder.customerEmail}
                  </p>
                  {queuePositionInfo && (
                    <div className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#FFF7ED] border border-[#FDBA74] rounded-full text-xs font-semibold text-[#C2410C]">
                      <span>Queue Position:</span>
                      <span className="font-mono">#{queuePositionInfo.position}</span>
                      <span className="text-[10px] text-[#7C2D12] font-normal">
                        (of {queuePositionInfo.totalInQueue})
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {selectedOrder.status !== 'Cancelled' && selectedOrder.status !== 'Picked Up' && (
                <div className="bg-[#FFF7ED] border border-[#FDBA74] rounded-lg p-3.5 text-xs text-[#7C2D12] flex items-start gap-2.5">
                  <Ticket className="w-4 h-4 text-[#C2410C] shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <p className="font-semibold text-[#18181B]">
                      Physical Ticket Pickup: {PICKUP_ROOM_LABEL}
                    </p>
                    <p className="mt-0.5">
                      Pick up your physical ticket for{' '}
                      <strong className="font-mono">{selectedOrder.orderCode}</strong> in{' '}
                      <strong>{PICKUP_ROOM_LABEL}</strong> <strong>{PICKUP_HOURS_LABEL}</strong> and pay{' '}
                      <strong className="font-mono tabular-nums">
                        {formatCurrency(selectedOrder.totalPrice)}
                      </strong>{' '}
                      via <strong>{selectedOrder.paymentMethod || 'Cash'}</strong> to receive your
                      ticket.
                    </p>
                  </div>
                </div>
              )}

              {/* 6-Stage Fabrication Progress */}
              <div className="space-y-3">
                <h3 className="text-xs font-semibold tracking-wide text-[#52525B]">
                  Fabrication Stage
                </h3>

                {selectedOrder.status === 'Cancelled' ? (
                  <div className="flex items-center gap-2.5 p-3.5 bg-[#FEF2F2] border border-[#FECACA] rounded-lg text-sm text-[#991B1B]">
                    <XCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Order Cancelled</span>
                  </div>
                ) : (
                  <ol className="space-y-2.5">
                    {ORDER_STATUS_STEPS.map((step, index) => {
                      const currentIdx = ORDER_STATUS_STEPS.indexOf(selectedOrder.status);
                      const isDone = index <= currentIdx;
                      const isCurrent = index === currentIdx;
                      return (
                        <li key={step} className="flex items-center justify-between gap-3 text-sm">
                          <div className="flex items-center gap-2.5">
                            {isDone ? (
                              <CheckCircle2
                                className={`w-4 h-4 shrink-0 ${
                                  isCurrent ? 'text-[#C2410C]' : 'text-[#16A34A]'
                                }`}
                                aria-hidden="true"
                              />
                            ) : (
                              <Clock className="w-4 h-4 shrink-0 text-[#D4D4D0]" aria-hidden="true" />
                            )}
                            <span
                              className={
                                isCurrent
                                  ? 'font-semibold text-[#18181B]'
                                  : isDone
                                    ? 'text-[#18181B]'
                                    : 'text-[#A1A1AA]'
                              }
                            >
                              {step}
                            </span>
                          </div>
                          <span className="text-xs font-mono tabular-nums text-[#71717A]">
                            0{index + 1}
                          </span>
                        </li>
                      );
                    })}
                  </ol>
                )}
              </div>

              {/* Technical Specs & Links */}
              <div className="pt-4 border-t border-[#EFEFED] space-y-2.5 text-sm">
                <div className="flex justify-between gap-4">
                  <span className="text-[#52525B]">Material</span>
                  <span className="font-medium text-[#18181B] text-right">
                    {selectedOrder.materialLabel}
                  </span>
                </div>
                {selectedOrder.stainLabel && (
                  <div className="flex justify-between gap-4">
                    <span className="text-[#52525B]">Wood Stain</span>
                    <span className="font-medium text-[#18181B] text-right">
                      {selectedOrder.stainLabel}
                    </span>
                  </div>
                )}
                <div className="flex justify-between gap-4">
                  <span className="text-[#52525B]">Specs</span>
                  <span className="text-[#18181B] text-right font-mono tabular-nums text-xs">
                    {selectedOrder.specsSummary}
                  </span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-[#52525B]">Quantity &amp; Total</span>
                  <span className="font-mono tabular-nums font-semibold text-[#18181B]">
                    {selectedOrder.quantity} × {formatCurrency(selectedOrder.unitPrice)} ={' '}
                    {formatCurrency(selectedOrder.totalPrice)}
                  </span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-[#52525B]">Payment Method</span>
                  <span className="font-medium text-[#18181B]">
                    {selectedOrder.paymentMethod || 'Cash'} (Pay at {PICKUP_ROOM_LABEL} {PICKUP_HOURS_LABEL})
                  </span>
                </div>
                {selectedOrder.makerWorldUrl && (
                  <div className="flex justify-between gap-4">
                    <span className="text-[#52525B]">
                      {selectedOrder.makerWorldModelId ? 'MakerWorld' : 'Design Link'}
                    </span>
                    <a
                      href={selectedOrder.makerWorldUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs text-[#C2410C] hover:underline"
                    >
                      <span>
                        {selectedOrder.makerWorldModelId
                          ? `Model #${selectedOrder.makerWorldModelId}`
                          : 'Open Design'}
                      </span>
                      <ExternalLink className="w-3 h-3" aria-hidden="true" />
                    </a>
                  </div>
                )}
                {selectedOrder.fileName && (
                  <div className="flex justify-between gap-4">
                    <span className="text-[#52525B]">Design File</span>
                    <span className="text-xs font-mono text-[#18181B] truncate max-w-[200px]">
                      {selectedOrder.fileName}
                    </span>
                  </div>
                )}
                {selectedOrder.notes && (
                  <div className="pt-2">
                    <p className="text-xs text-[#52525B] mb-1">Notes</p>
                    <p className="text-xs text-[#18181B] bg-[#F8F8F6] border border-[#E2E2DF] rounded-lg p-3">
                      {selectedOrder.notes}
                    </p>
                  </div>
                )}
              </div>

              {/* Status Controls */}
              <div className="pt-4 border-t border-[#EFEFED] space-y-3">
                {canManageOrders ? (
                  <>
                    <div className="flex flex-wrap items-center gap-2">
                      {getNextOrderStatus(selectedOrder.status) && (
                        <button
                          type="button"
                          disabled={updatingId === selectedOrder.id}
                          onClick={() => handleAdvance(selectedOrder)}
                          className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#C2410C] rounded-lg hover:bg-[#9A3412] disabled:opacity-60 transition-colors whitespace-nowrap"
                        >
                          <span>Advance to {getNextOrderStatus(selectedOrder.status)}</span>
                          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      )}
                      {selectedOrder.status !== 'Cancelled' && selectedOrder.status !== 'Picked Up' && (
                        <button
                          type="button"
                          disabled={updatingId === selectedOrder.id}
                          onClick={() => handleSelectStatus(selectedOrder.id, 'Cancelled')}
                          className="px-3.5 py-2.5 text-xs font-medium text-[#DC2626] bg-white border border-[#FECACA] rounded-lg hover:bg-[#FEF2F2] transition-colors whitespace-nowrap"
                        >
                          Cancel Order
                        </button>
                      )}
                    </div>
                    <div>
                      <label htmlFor="order-status-select" className="block text-xs text-[#52525B] mb-1">
                        Set Stage Manually
                      </label>
                      <select
                        id="order-status-select"
                        value={selectedOrder.status}
                        disabled={updatingId === selectedOrder.id}
                        onChange={(e) =>
                          handleSelectStatus(selectedOrder.id, e.target.value as OrderStatus)
                        }
                        className="w-full px-3 py-2 text-xs bg-[#F8F8F6] border border-[#D4D4D0] rounded-lg focus:outline-none focus:border-[#C2410C]"
                      >
                        {[...ORDER_STATUS_STEPS, 'Cancelled' as OrderStatus].map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </div>

                    {(selectedOrder.status === 'Picked Up' || selectedOrder.status === 'Cancelled') && (
                      <div className="pt-2">
                        {confirmDeleteOrderId === selectedOrder.id ? (
                          <div className="bg-[#FEF2F2] border border-[#FECACA] rounded-lg p-3.5 space-y-2.5">
                            <p className="text-xs font-semibold text-[#991B1B]">
                              Permanently delete order #{selectedOrder.orderCode}?
                            </p>
                            <div className="flex items-center gap-2 pt-1">
                              <button
                                type="button"
                                disabled={updatingId === selectedOrder.id}
                                onClick={() => handleDelete(selectedOrder.id)}
                                className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#DC2626] rounded-md hover:bg-[#B91C1C] transition-colors whitespace-nowrap"
                              >
                                {updatingId === selectedOrder.id ? 'Deleting...' : 'Confirm Delete'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteOrderId(null)}
                                className="px-3 py-1.5 text-xs font-medium text-[#18181B] bg-white border border-[#D4D4D0] rounded-md hover:bg-[#EFEFED] transition-colors whitespace-nowrap"
                              >
                                Keep Order
                              </button>
                            </div>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={updatingId === selectedOrder.id}
                            onClick={() => setConfirmDeleteOrderId(selectedOrder.id)}
                            className="w-full px-4 py-2.5 text-xs font-medium text-[#DC2626] bg-white border border-[#FECACA] rounded-lg hover:bg-[#FEF2F2] transition-colors"
                          >
                            Delete Order (Admin)
                          </button>
                        )}
                      </div>
                    )}
                  </>
                ) : (
                  <div className="space-y-3">
                    <p className="text-xs text-[#52525B] bg-[#F8F8F6] border border-[#E2E2DF] rounded-lg px-3.5 py-2.5">
                      Order status is tracked live and advanced by the studio owner.
                    </p>

                    {(selectedOrder.status === 'Not Viewed' || selectedOrder.status === 'Viewed') && (
                      <div>
                        {confirmCancelOrderId === selectedOrder.id ? (
                          <div className="bg-[#FEF2F2] border border-[#FECACA] rounded-lg p-3.5 space-y-2.5">
                            <p className="text-xs font-semibold text-[#991B1B]">
                              Cancel ticket #{selectedOrder.orderCode}?
                            </p>
                            <p className="text-[11px] text-[#7F1D1D]">
                              This order has not started printing yet. You can cancel it now. This action cannot be undone.
                            </p>
                            <div className="flex items-center gap-2 pt-1">
                              <button
                                type="button"
                                disabled={updatingId === selectedOrder.id}
                                onClick={async () => {
                                  await handleSelectStatus(selectedOrder.id, 'Cancelled');
                                  setConfirmCancelOrderId(null);
                                }}
                                className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#DC2626] rounded-md hover:bg-[#B91C1C] transition-colors whitespace-nowrap"
                              >
                                {updatingId === selectedOrder.id ? 'Cancelling...' : 'Confirm Cancellation'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmCancelOrderId(null)}
                                className="px-3 py-1.5 text-xs font-medium text-[#18181B] bg-white border border-[#D4D4D0] rounded-md hover:bg-[#EFEFED] transition-colors whitespace-nowrap"
                              >
                                Keep Order
                              </button>
                            </div>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={updatingId === selectedOrder.id}
                            onClick={() => setConfirmCancelOrderId(selectedOrder.id)}
                            className="w-full px-4 py-2.5 text-xs font-medium text-[#DC2626] bg-white border border-[#FECACA] rounded-lg hover:bg-[#FEF2F2] transition-colors"
                          >
                            Cancel My Order (Before Printing Starts)
                          </button>
                        )}
                      </div>
                    )}

                    {selectedOrder.status === 'Printing' && (
                      <div className="p-3 bg-[#FFF7ED] border border-[#FDBA74] rounded-lg text-xs text-[#7C2D12]">
                        <p className="font-semibold text-[#18181B]">Printing in progress</p>
                        <p className="mt-0.5">
                          Fabrication has begun on the studio machines. Orders cannot be cancelled online once set to Printing. Visit {PICKUP_ROOM_LABEL} {PICKUP_HOURS_LABEL} if you need in-person assistance.
                        </p>
                      </div>
                    )}

                    {(selectedOrder.status === 'Finished' || selectedOrder.status === 'Ready to be Picked Up') && (
                      <div className="p-3 bg-[#F0FDF4] border border-[#BBF7D0] rounded-lg text-xs text-[#166534]">
                        <p className="font-semibold text-[#18181B]">Ready for pickup</p>
                        <p className="mt-0.5">
                          Your job is completed. Come pay via {selectedOrder.paymentMethod || 'Cash'} and pick up your physical ticket at {PICKUP_ROOM_LABEL} {PICKUP_HOURS_LABEL}.
                        </p>
                      </div>
                    )}

                    {selectedOrder.status === 'Picked Up' && (
                      <div className="space-y-3">
                        <div className="p-3 bg-[#F8F8F6] border border-[#E2E2DF] rounded-lg text-xs text-[#52525B]">
                          Physical ticket picked up and job completed.
                        </div>
                        {confirmDeleteOrderId === selectedOrder.id ? (
                          <div className="bg-[#FEF2F2] border border-[#FECACA] rounded-lg p-3.5 space-y-2.5">
                            <p className="text-xs font-semibold text-[#991B1B]">
                              Permanently delete completed order #{selectedOrder.orderCode}?
                            </p>
                            <p className="text-[11px] text-[#7F1D1D]">
                              This will remove the completed order from your history. This cannot be undone.
                            </p>
                            <div className="flex items-center gap-2 pt-1">
                              <button
                                type="button"
                                disabled={updatingId === selectedOrder.id}
                                onClick={() => handleDelete(selectedOrder.id)}
                                className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#DC2626] rounded-md hover:bg-[#B91C1C] transition-colors whitespace-nowrap"
                              >
                                {updatingId === selectedOrder.id ? 'Deleting...' : 'Confirm Delete'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteOrderId(null)}
                                className="px-3 py-1.5 text-xs font-medium text-[#18181B] bg-white border border-[#D4D4D0] rounded-md hover:bg-[#EFEFED] transition-colors whitespace-nowrap"
                              >
                                Keep Order
                              </button>
                            </div>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={updatingId === selectedOrder.id}
                            onClick={() => setConfirmDeleteOrderId(selectedOrder.id)}
                            className="w-full px-4 py-2.5 text-xs font-medium text-[#71717A] bg-white border border-[#D4D4D0] rounded-lg hover:bg-[#F8F8F6] transition-colors"
                          >
                            Delete Completed Order
                          </button>
                        )}
                      </div>
                    )}

                    {selectedOrder.status === 'Cancelled' && (
                      <div className="space-y-3">
                        <div className="p-3 bg-[#FEF2F2] border border-[#FECACA] rounded-lg text-xs text-[#991B1B]">
                          This order was cancelled before fabrication began.
                        </div>
                        {confirmDeleteOrderId === selectedOrder.id ? (
                          <div className="bg-[#FEF2F2] border border-[#FECACA] rounded-lg p-3.5 space-y-2.5">
                            <p className="text-xs font-semibold text-[#991B1B]">
                              Permanently delete cancelled order #{selectedOrder.orderCode}?
                            </p>
                            <p className="text-[11px] text-[#7F1D1D]">
                              This will remove the cancelled order from your history. This cannot be undone.
                            </p>
                            <div className="flex items-center gap-2 pt-1">
                              <button
                                type="button"
                                disabled={updatingId === selectedOrder.id}
                                onClick={() => handleDelete(selectedOrder.id)}
                                className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#DC2626] rounded-md hover:bg-[#B91C1C] transition-colors whitespace-nowrap"
                              >
                                {updatingId === selectedOrder.id ? 'Deleting...' : 'Confirm Delete'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteOrderId(null)}
                                className="px-3 py-1.5 text-xs font-medium text-[#18181B] bg-white border border-[#D4D4D0] rounded-md hover:bg-[#EFEFED] transition-colors whitespace-nowrap"
                              >
                                Keep Order
                              </button>
                            </div>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={updatingId === selectedOrder.id}
                            onClick={() => setConfirmDeleteOrderId(selectedOrder.id)}
                            className="w-full px-4 py-2.5 text-xs font-medium text-[#71717A] bg-white border border-[#D4D4D0] rounded-lg hover:bg-[#F8F8F6] transition-colors"
                          >
                            Delete Cancelled Order
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Client-Studio Back-and-Forth Messaging */}
              {isSignedIn && isEmailVerified ? (
                <MessageThreadPanel
                  title="Order Messages"
                  subtitle="Private conversation between the client and Layer & Laser Studio."
                  messages={messages}
                  loading={messagesLoading}
                  viewerRole={isAdmin ? 'studio' : 'client'}
                  canSend={true}
                  placeholder={
                    isAdmin
                      ? 'Send an update, question, or cancellation note to the client...'
                      : 'Ask the studio a question about your order...'
                  }
                  onSendMessage={(body) => onSendMessage(selectedOrder.id, body)}
                />
              ) : (
                <div className="pt-4 border-t border-[#EFEFED] space-y-2.5">
                  <p className="text-xs font-semibold text-[#18181B]">Order Messages</p>
                  <p className="text-xs text-[#52525B]">
                    Sign in with Google to message the studio privately back and forth about this
                    order.
                  </p>
                  <button
                    type="button"
                    onClick={onSignIn}
                    className="px-3.5 py-2 text-xs font-medium text-white bg-[#18181B] rounded-lg hover:bg-[#27272A] transition-colors"
                  >
                    Sign In to Message Studio
                  </button>
                </div>
              )}
            </aside>
          )}
        </div>
      )}
    </div>
  );
}
