import { useState, useMemo, useCallback } from 'react';
import { PageSkeleton } from '../../../shared/components/feedback/Skeleton';
import * as Lucide from 'lucide-react';
import { Modal } from '../../../shared/components/ui/overlays';
import { toast } from '../../../shared/utils/toast';
import { folioApi, type FolioDetailRow } from '../../../shared/services/folioApi';
import { frontDeskApi, type StayRow } from '../../../shared/services/frontDeskApi';
import { BUSINESS_DATE, GUESTS } from '../../../shared/mocks/catalog';
import { todayIso } from '../../../shared/utils/date';
import { addDays, nightsBetween } from '../../../shared/mocks/model';
import { useApiResource } from '../../../shared/services/useApiResource';
import { formatINR, formatNumber } from '../../../shared/utils/currency';
import { Button, Checkbox, IconButton, ListItem, SelectField, TextField } from '../../../shared/components/ui/primitives';
import { useAuth } from '../../../shared/features/auth/AuthContext';
import { propertyApi } from '../../../shared/services/propertyApi';
import { PrintableInvoiceModal } from './PrintableInvoiceModal';
import {
  groupTaxSlabs,
  isIndiaProperty,
  propertyInfoFromDetails,
  sacCodeForLine,
  type InvoiceDocumentData,
  type InvoiceLineItem,
  type InvoicePaymentRow,
} from './invoiceUtils';

// Types
export interface BillingTransaction {
  id: string;
  date: string;
  time: string;
  rawDate: string;
  category: 'room' | 'food' | 'service' | 'spa' | 'transport' | 'minibar' | 'payment' | 'other';
  title: string;
  detail: string;
  reference: string;
  charge: number;
  credit: number;
  balance: number;
  iconType: 'room' | 'breakfast' | 'lunch' | 'spa' | 'car' | 'dinner' | 'minibar' | 'card' | 'other';
  recordId?: string;
  isVoided?: boolean;
}

export interface GuestBillingData {
  id: string;
  guestId: string;
  name: string;
  avatarInitials: string;
  status: 'In-house' | 'Checked-out' | 'Reserved';
  phone: string;
  email: string;
  stayDates: string;
  fromDate: string;
  toDate: string;
  nights: number;
  room: string;
  roomNumber: string;
  roomType: string;
  occupancy: string;
  adults: number;
  children: number;
  reservationCode: string;
  reservationStatus: 'Confirmed' | 'Checked-in' | 'Pending';
  folioStatus: 'Open' | 'Settled';
  currency: string;
  currencyCode: string;
  transactions: BillingTransaction[];
  payments: Array<{
    id: string;
    date: string;
    amount: number;
    method: string;
    ref: string;
    status: 'Received' | 'Refunded';
    cardLast4?: string;
  }>;
  summary: {
    roomCharges: number;
    extraServices: number;
    foodBeverage: number;
    otherCharges: number;
    subtotal: number;
    discount: number;
    taxesAndFees: number;
    gstAmount: number;
    occupancyTax: number;
    totalAmount: number;
    paymentsReceived: number;
    outstandingBalance: number;
  };
  folioRecordId?: string;
}

/* Store rows -> billing view. Every figure comes from the stay, the folio or the guest catalog. */

const ITEM_CATEGORY: Record<string, BillingTransaction['category']> = {
  ROOM: 'room',
  POS: 'food',
  MINIBAR: 'minibar',
  LAUNDRY: 'service',
  DISCOUNT: 'other',
};

const ITEM_ICON: Record<string, BillingTransaction['iconType']> = {
  ROOM: 'room',
  POS: 'dinner',
  MINIBAR: 'minibar',
  LAUNDRY: 'other',
  DISCOUNT: 'other',
};

function toDisplayDate(iso: string): string {
  const [y, m, d] = iso.split('-');
  return `${d}-${m}-${y}`;
}

function formatLongDate(iso: string): string {
  return new Date(`${iso.slice(0, 10)}T12:00:00Z`).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function formatDateTime(iso: string): { date: string; time: string } {
  const d = new Date(iso);
  return {
    date: d.toLocaleDateString('en-US', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }),
    time: d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' }),
  };
}

function billingGuestFromStore(stay: StayRow, folio: FolioDetailRow): GuestBillingData {
  const guest = GUESTS.find((g) => g.id === (stay.primaryGuestId || stay.guestId));
  const name = stay.guestName || (guest ? `${guest.firstName} ${guest.lastName}` : 'Guest');
  const initials = name.split(' ').map((n) => n[0]).join('').slice(0, 2).toUpperCase();
  const checkIn = String(stay.checkInDate).slice(0, 10);
  const checkOut = String(stay.checkOutDate).slice(0, 10);
  const nights = nightsBetween(checkIn, checkOut);
  const adults = Number(stay.adults ?? 1);
  const children = Number(stay.children ?? 0);
  const items = folio.items.filter((item) => !item.isVoided);
  const sumWhere = (types: string[]) =>
    items.filter((item) => types.includes(item.type)).reduce((total, item) => total + Number(item.totalAmount), 0);

  const transactions: BillingTransaction[] = [];
  let running = 0;
  for (const item of [...items].sort((x, y) => x.createdAt.localeCompare(y.createdAt))) {
    running += Number(item.totalAmount);
    const when = formatDateTime(item.createdAt);
    transactions.push({
      id: item.id,
      date: when.date,
      time: when.time,
      rawDate: item.createdAt.slice(0, 10),
      category: ITEM_CATEGORY[item.type] ?? 'other',
      title: item.description,
      detail: `${item.quantity} × ${item.unitAmount}`,
      reference: item.id,
      charge: Number(item.totalAmount),
      credit: 0,
      balance: running,
      iconType: ITEM_ICON[item.type] ?? 'other',
    });
  }
  for (const payment of folio.payments) {
    running -= Number(payment.amount);
    const when = formatDateTime(payment.recordedAt);
    transactions.push({
      id: `pay-${payment.id}`,
      date: when.date,
      time: when.time,
      rawDate: payment.recordedAt.slice(0, 10),
      category: 'payment',
      title: `Payment · ${payment.method}`,
      detail: payment.reference ?? '',
      reference: payment.reference ?? payment.id,
      charge: 0,
      credit: Number(payment.amount),
      balance: running,
      iconType: 'card',
    });
  }
  transactions.sort((x, y) => x.rawDate.localeCompare(y.rawDate));

  const { balance } = folio;
  return {
    id: stay.id,
    guestId: guest?.id ?? stay.guestId ?? '',
    name,
    avatarInitials: initials,
    status: 'In-house',
    phone: guest?.phone ?? '',
    email: guest?.email ?? '',
    stayDates: `${formatLongDate(checkIn)} → ${formatLongDate(checkOut)} (${nights} night${nights === 1 ? '' : 's'})`,
    fromDate: checkIn,
    toDate: checkOut,
    nights,
    room: `Room ${stay.roomNumber ?? '—'}`,
    roomNumber: stay.roomNumber ?? '—',
    roomType: stay.roomLines?.[0]?.roomTypeName ?? stay.roomTypeName ?? '',
    occupancy: `${adults} Adult${adults === 1 ? '' : 's'} • ${children} Child${children === 1 ? '' : 'ren'}`,
    adults,
    children,
    reservationCode: stay.bookingCode ?? stay.id,
    reservationStatus: 'Checked-in',
    folioStatus: folio.status === 'CLOSED' ? 'Settled' : 'Open',
    currency: folio.currencyCode === 'INR' ? '₹' : folio.currencyCode,
    currencyCode: folio.currencyCode,
    transactions,
    payments: folio.payments.map((payment) => {
      const when = formatDateTime(payment.recordedAt);
      return {
        id: payment.id,
        date: `${when.date}, ${when.time}`,
        amount: Number(payment.amount),
        method: payment.method,
        ref: payment.reference ?? payment.id,
        status: payment.status === 'REFUNDED' ? 'Refunded' : 'Received',
      };
    }),
    summary: {
      roomCharges: sumWhere(['ROOM']),
      extraServices: sumWhere(['LAUNDRY']),
      foodBeverage: sumWhere(['POS']),
      otherCharges: sumWhere(['MINIBAR', 'DISCOUNT']),
      subtotal: Number(balance.charges),
      discount: 0,
      taxesAndFees: Number(balance.tax),
      gstAmount: Number(balance.tax),
      occupancyTax: 0,
      totalAmount: Number(balance.total),
      paymentsReceived: Number(balance.paid),
      outstandingBalance: Number(balance.balance),
    },
    folioRecordId: folio.id,
  };
}

export function Billing() {
  // In-house guests and their folios, all read from the store.
  const loadGuests = useCallback(async (): Promise<GuestBillingData[]> => {
    const res = await frontDeskApi.inHouse();
    const stays = res.data.filter((stay) => stay.folioId);
    return Promise.all(
      stays.map(async (stay) => billingGuestFromStore(stay, await folioApi.detail(stay.folioId as string))),
    );
  }, []);

  const resource = useApiResource(loadGuests);
  const [guests, setGuests] = useState<GuestBillingData[]>([]);
  const [prevLoaded, setPrevLoaded] = useState(resource.data);
  if (resource.data !== prevLoaded) {
    setPrevLoaded(resource.data);
    setGuests(resource.data ?? []);
  }
  const [selectedGuestId, setSelectedGuestId] = useState<string>('');

  // Currently active guest
  const currentGuest = useMemo(() => {
    return guests.find((g) => g.id === selectedGuestId) || guests[0];
  }, [guests, selectedGuestId]);

  // Main navigation tabs
  const [activeTab, setActiveTab] = useState<
    'Guest Folio' | 'Room Folios (1)' | 'Other Folios (0)' | 'Payments' | 'Statements' | 'History'
  >('Guest Folio');

  // Table filters
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [fromDate, setFromDate] = useState<string>(toDisplayDate(addDays(BUSINESS_DATE, -4)));
  const [toDate, setToDate] = useState<string>(toDisplayDate(BUSINESS_DATE));
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [rowsPerPage, setRowsPerPage] = useState<number>(10);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [selectedTxIds, setSelectedTxIds] = useState<string[]>([]);
  const [taxesExpanded, setTaxesExpanded] = useState<boolean>(true);

  // Modals state
  const [postChargeModalOpen, setPostChargeModalOpen] = useState(false);
  const [postChargeData, setPostChargeData] = useState({
    title: '',
    category: 'service' as BillingTransaction['category'],
    amount: '',
    reference: '',
    detail: '',
  });

  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [paymentData, setPaymentData] = useState({
    amount: '',
    method: 'Card (VISA **** 4242)',
    ref: 'PAY-1001',
  });

  const [discountModalOpen, setDiscountModalOpen] = useState(false);
  const [discountData, setDiscountData] = useState({
    type: 'amount' as 'percent' | 'amount',
    value: '',
    reason: '',
  });

  const [splitFolioModalOpen, setSplitFolioModalOpen] = useState(false);
  const [splitMethod, setSplitMethod] = useState<'percent' | 'items'>('percent');
  const [splitPercent, setSplitPercent] = useState('50');

  const [settleFolioModalOpen, setSettleFolioModalOpen] = useState(false);
  const { me } = useAuth();
  const activePropertyId = me?.activePropertyId ?? null;
  const activeMembership = me?.user.propertyMemberships.find((m) => m.propertyId === activePropertyId);
  const propertyResource = useApiResource(
    () => (activePropertyId ? propertyApi.get(activePropertyId) : Promise.resolve(null)),
    [activePropertyId],
  );
  const [invoiceModalOpen, setInvoiceModalOpen] = useState(false);
  const [emailModalOpen, setEmailModalOpen] = useState(false);
  const [voidModalOpen, setVoidModalOpen] = useState<{ id: string; title: string } | null>(null);
  const [voidReason, setVoidReason] = useState('');
  const [moreFiltersOpen, setMoreFiltersOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);



  // Filter transactions
  const guestTransactions = currentGuest?.transactions;
  const filteredTransactions = useMemo(() => {
    return (guestTransactions ?? []).filter((tx) => {
      // Category filter
      if (categoryFilter !== 'All') {
        if (categoryFilter === 'Room charges' && tx.category !== 'room') return false;
        if (categoryFilter === 'Extra Services' && tx.category !== 'service' && tx.category !== 'spa' && tx.category !== 'transport') return false;
        if (categoryFilter === 'Food & Beverage' && tx.category !== 'food') return false;
        if (categoryFilter === 'Other charges' && tx.category !== 'minibar' && tx.category !== 'other') return false;
        if (categoryFilter === 'Payments & Credits' && tx.category !== 'payment') return false;
      }
      // Search query
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const matchTitle = tx.title.toLowerCase().includes(query);
        const matchDetail = tx.detail.toLowerCase().includes(query);
        const matchRef = tx.reference.toLowerCase().includes(query);
        if (!matchTitle && !matchDetail && !matchRef) return false;
      }
      return true;
    });
  }, [guestTransactions, categoryFilter, searchQuery]);

  // Toggle selection
  const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.checked) {
      setSelectedTxIds(filteredTransactions.map((t) => t.id));
    } else {
      setSelectedTxIds([]);
    }
  };

  const handleToggleSelect = (id: string) => {
    setSelectedTxIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  // Helper to recompute totals for the active guest
  const recalculateGuestTotals = (updatedGuest: GuestBillingData): GuestBillingData => {
    let roomTotal = 0;
    let extraServicesTotal = 0;
    let foodBeverageTotal = 0;
    let otherTotal = 0;
    let runningBalance = 0;

    const newTransactions = updatedGuest.transactions.map((tx) => {
      if (!tx.isVoided) {
        if (tx.category === 'room') roomTotal += tx.charge;
        else if (tx.category === 'service' || tx.category === 'spa' || tx.category === 'transport') extraServicesTotal += tx.charge;
        else if (tx.category === 'food') foodBeverageTotal += tx.charge;
        else if (tx.category === 'minibar' || tx.category === 'other') otherTotal += tx.charge;

        runningBalance += tx.charge - tx.credit;
      }
      return {
        ...tx,
        balance: runningBalance,
      };
    });

    const subtotal = roomTotal + extraServicesTotal + foodBeverageTotal + otherTotal;
    const discount = updatedGuest.summary.discount;
    const taxableAmount = Math.max(0, subtotal - discount);
    const gstAmount = Number((taxableAmount * 0.1).toFixed(2));
    const occupancyTax = Number((taxableAmount * 0.02).toFixed(2));
    const taxesAndFees = Number((gstAmount + occupancyTax).toFixed(2));
    const totalAmount = Number((taxableAmount + taxesAndFees).toFixed(2));
    const paymentsReceived = updatedGuest.payments.reduce((acc, p) => acc + p.amount, 0);
    const outstandingBalance = Number((totalAmount - paymentsReceived).toFixed(2));

    return {
      ...updatedGuest,
      transactions: newTransactions,
      folioStatus: outstandingBalance <= 0 ? 'Settled' : 'Open',
      summary: {
        ...updatedGuest.summary,
        roomCharges: roomTotal,
        extraServices: extraServicesTotal,
        foodBeverage: foodBeverageTotal,
        otherCharges: otherTotal,
        subtotal,
        taxesAndFees,
        gstAmount,
        occupancyTax,
        totalAmount,
        paymentsReceived,
        outstandingBalance,
      },
    };
  };

  // Action: Add Charge
  const handlePostCharge = async () => {
    const num = parseFloat(postChargeData.amount);
    if (!postChargeData.title.trim()) {
      toast('Please enter a charge description', { tone: 'warning' });
      return;
    }
    if (isNaN(num) || num <= 0) {
      toast('Please enter a valid amount', { tone: 'warning' });
      return;
    }

    setIsSubmitting(true);
    try {
      if (currentGuest.folioRecordId) {
        await folioApi.postItem(currentGuest.folioRecordId, {
          type: 'INCIDENTAL',
          description: postChargeData.title,
          quantity: '1',
          unitAmount: num.toFixed(2),
        });
      }

      const now = new Date();
      const dateStr = `${now.getDate()} Oct ${now.getFullYear()}`;
      const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

      let iconType: BillingTransaction['iconType'] = 'other';
      if (postChargeData.category === 'room') iconType = 'room';
      else if (postChargeData.category === 'food') iconType = 'lunch';
      else if (postChargeData.category === 'spa') iconType = 'spa';
      else if (postChargeData.category === 'transport') iconType = 'car';
      else if (postChargeData.category === 'minibar') iconType = 'minibar';
      else if (postChargeData.category === 'service') iconType = 'breakfast';

      const newTx: BillingTransaction = {
        id: `tx-${Date.now()}`,
        date: dateStr,
        time: timeStr,
        rawDate: todayIso(),
        category: postChargeData.category,
        title: postChargeData.title,
        detail: postChargeData.detail || `Room ${currentGuest.roomNumber}`,
        reference: postChargeData.reference || `SVC-${Math.floor(1000 + Math.random() * 9000)}`,
        charge: num,
        credit: 0,
        balance: 0,
        iconType,
      };

      setGuests((prev) =>
        prev.map((g) => {
          if (g.id === currentGuest.id) {
            const updated = {
              ...g,
              transactions: [...g.transactions, newTx],
            };
            return recalculateGuestTotals(updated);
          }
          return g;
        }),
      );

      toast('Charge posted successfully', {
        detail: `${postChargeData.title} · ${formatINR(num)} posted to Room ${currentGuest.roomNumber}`,
        tone: 'success',
      });
      setPostChargeModalOpen(false);
      setPostChargeData({ title: '', category: 'service', amount: '', reference: '', detail: '' });
    } catch {
      toast('Failed to post charge', { tone: 'danger' });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Action: Add Payment
  const handleRecordPayment = async () => {
    const num = parseFloat(paymentData.amount);
    if (isNaN(num) || num <= 0) {
      toast('Please enter a valid payment amount', { tone: 'warning' });
      return;
    }

    setIsSubmitting(true);
    try {
      if (currentGuest.folioRecordId) {
        await folioApi.payment(currentGuest.folioRecordId, {
          amount: num.toFixed(2),
          method: 'CARD_TERMINAL',
        });
      }

      const now = new Date();
      const dateStr = `${now.getDate()} Oct ${now.getFullYear()}`;
      const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

      const newPayment = {
        id: `pm-${Date.now()}`,
        date: `${dateStr}, ${timeStr}`,
        amount: num,
        method: paymentData.method,
        ref: paymentData.ref,
        status: 'Received' as const,
      };

      const newTx: BillingTransaction = {
        id: `tx-${Date.now()}`,
        date: dateStr,
        time: timeStr,
        rawDate: todayIso(),
        category: 'payment',
        title: `Payment - ${paymentData.method.split(' ')[0]}`,
        detail: paymentData.method,
        reference: paymentData.ref,
        charge: 0,
        credit: num,
        balance: 0,
        iconType: 'card',
      };

      setGuests((prev) =>
        prev.map((g) => {
          if (g.id === currentGuest.id) {
            const updated = {
              ...g,
              transactions: [...g.transactions, newTx],
              payments: [newPayment, ...g.payments],
            };
            return recalculateGuestTotals(updated);
          }
          return g;
        }),
      );

      toast('Payment recorded successfully', {
        detail: `${formatINR(num)} received via ${paymentData.method} (${paymentData.ref})`,
        tone: 'success',
      });
      setPaymentModalOpen(false);
      setPaymentData({
        amount: '',
        method: 'Card (VISA **** 4242)',
        ref: `PAY-${Math.floor(1000 + Math.random() * 9000)}`,
      });
    } catch {
      toast('Failed to record payment', { tone: 'danger' });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Action: Void Charge
  const handleVoidCharge = () => {
    if (!voidModalOpen) return;
    if (!voidReason.trim()) {
      toast('Please provide a reason to void this item', { tone: 'warning' });
      return;
    }

    setGuests((prev) =>
      prev.map((g) => {
        if (g.id === currentGuest.id) {
          const updated = {
            ...g,
            transactions: g.transactions.filter((t) => t.id !== voidModalOpen.id),
          };
          return recalculateGuestTotals(updated);
        }
        return g;
      }),
    );

    toast('Charge voided', {
      detail: `${voidModalOpen.title} voided: "${voidReason}"`,
      tone: 'success',
    });
    setVoidModalOpen(null);
    setVoidReason('');
  };

  // Action: Apply Discount
  const handleApplyDiscount = () => {
    const val = parseFloat(discountData.value);
    if (isNaN(val) || val <= 0) {
      toast('Please enter a valid discount value', { tone: 'warning' });
      return;
    }

    let discountAmount = val;
    if (discountData.type === 'percent') {
      discountAmount = (currentGuest.summary.subtotal * val) / 100;
    }

    setGuests((prev) =>
      prev.map((g) => {
        if (g.id === currentGuest.id) {
          const updated = {
            ...g,
            summary: {
              ...g.summary,
              discount: discountAmount,
            },
          };
          return recalculateGuestTotals(updated);
        }
        return g;
      }),
    );

    toast('Discount applied', {
      detail: `${formatINR(discountAmount)} applied to Folio ${currentGuest.reservationCode}`,
      tone: 'success',
    });
    setDiscountModalOpen(false);
    setDiscountData({ type: 'amount', value: '', reason: '' });
  };

  // Action: Settle Folio
  const handleSettleFolio = () => {
    const bal = currentGuest.summary.outstandingBalance;
    if (bal <= 0) {
      toast('Folio is already fully settled', { tone: 'info' });
      setSettleFolioModalOpen(false);
      return;
    }

    const now = new Date();
    const dateStr = `${now.getDate()} Oct ${now.getFullYear()}`;
    const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const ref = `PAY-SETTLE-${Math.floor(1000 + Math.random() * 9000)}`;

    const newPayment = {
      id: `pm-settle-${Date.now()}`,
      date: `${dateStr}, ${timeStr}`,
      amount: bal,
      method: 'Card Terminal (Settlement)',
      ref,
      status: 'Received' as const,
    };

    const newTx: BillingTransaction = {
      id: `tx-settle-${Date.now()}`,
      date: dateStr,
      time: timeStr,
      rawDate: todayIso(),
      category: 'payment',
      title: 'Payment - final settlement',
      detail: 'Card Terminal settlement',
      reference: ref,
      charge: 0,
      credit: bal,
      balance: 0,
      iconType: 'card',
    };

    setGuests((prev) =>
      prev.map((g) => {
        if (g.id === currentGuest.id) {
          const updated = {
            ...g,
            transactions: [...g.transactions, newTx],
            payments: [newPayment, ...g.payments],
          };
          return recalculateGuestTotals(updated);
        }
        return g;
      }),
    );

    toast('Folio settled successfully', {
      detail: `Full balance of ${formatINR(bal)} cleared. Folio marked as Settled.`,
      tone: 'success',
    });
    setSettleFolioModalOpen(false);
  };

  // Render category icon badge for table
  const renderItemIcon = (type: BillingTransaction['iconType']) => {
    switch (type) {
      case 'room':
        return (
          <Lucide.BedDouble size={16} className="flex-none text-ink-secondary" aria-hidden="true" />
        );
      case 'breakfast':
        return (
          <Lucide.Coffee size={16} className="flex-none text-ink-secondary" aria-hidden="true" />
        );
      case 'lunch':
        return (
          <Lucide.Utensils size={16} className="flex-none text-ink-secondary" aria-hidden="true" />
        );
      case 'spa':
        return (
          <Lucide.Sparkles size={16} className="flex-none text-ink-secondary" aria-hidden="true" />
        );
      case 'car':
        return (
          <Lucide.Car size={16} className="flex-none text-ink-secondary" aria-hidden="true" />
        );
      case 'dinner':
        return (
          <Lucide.UtensilsCrossed size={16} className="flex-none text-ink-secondary" aria-hidden="true" />
        );
      case 'minibar':
        return (
          <Lucide.Package size={16} className="flex-none text-ink-secondary" aria-hidden="true" />
        );
      case 'card':
        return (
          <Lucide.CreditCard size={16} className="flex-none text-ink-secondary" aria-hidden="true" />
        );
      default:
        return (
          <Lucide.FileText size={16} className="flex-none text-ink-secondary" aria-hidden="true" />
        );
    }
  };

  if (resource.initialLoading) return <PageSkeleton />;

  if (!currentGuest) {
    return (
      <div className="pms-page">
        <div className="flex items-start gap-3">
          <Lucide.ReceiptText size={20} className="mt-0.5 flex-none text-ink-secondary" aria-hidden="true" />
          <div>
            <h1 className="text-disp3 font-semibold leading-tight text-ink">Folios & billing</h1>
            <p className="mt-1 text-label text-ink-secondary">
              View, manage and settle guest folios, post charges and generate invoices
            </p>
          </div>
        </div>
        <div className="pms-card flex flex-col items-center gap-2 p-8 text-center">
          <Lucide.ReceiptText size={28} className="text-ink-secondary" aria-hidden="true" />
          <p className="text-body font-medium text-ink">No open folios</p>
          <p className="text-label text-ink-secondary">No in-house guests have an open folio. Check in a guest to start billing.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="pms-page">
      {/* 1. TOP HEADER & GUEST SELECTOR */}
      <div className="flex flex-col gap-4">
        {/* Title & Action Buttons Row */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Lucide.ReceiptText size={20} className="flex-none mt-0.5 text-ink-secondary" aria-hidden="true" />
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-disp3 font-semibold text-ink leading-tight">
                  Folios & billing
                </h1>
                <span className="flex items-center gap-2 rounded-md bg-success-bg px-3 py-0.5 text-micro font-semibold text-success-text border border-success-border/60">
                  <span className="relative flex h-1.5 w-1.5">
                    <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-success-text"></span>
                  </span>
                  Active ledger
                </span>
              </div>
              <p className="text-label text-ink-secondary mt-1">
                View, manage and settle guest folios, post charges and generate invoices
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <Button variant="secondary"
              type="button"
              onClick={() => setInvoiceModalOpen(true)}
              className="flex items-center gap-2"
            >
              <Lucide.Printer size={16} />
              <span>Print invoice</span>
            </Button>
            <Button variant="secondary"
              type="button"
              onClick={() => setEmailModalOpen(true)}
              className="flex items-center gap-2"
            >
              <Lucide.Mail size={16} />
              <span>Email</span>
            </Button>
            <Button variant="primary"
              type="button"
              onClick={() => setPostChargeModalOpen(true)}
              className="flex items-center gap-2"
            >
              <Lucide.Plus size={16} />
              <span>Add charge</span>
              <Lucide.ChevronDown size={16} className="opacity-70" />
            </Button>
          </div>
        </div>

        {/* PROMINENT GUEST SELECT BOX AT THE TOP (User requested) */}
        <div
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl border shadow-xs bg-surface border-border"
        >
          <div className="flex items-center gap-2">
            <div
              className="w-8 h-8 rounded-xl flex items-center justify-center font-semibold text-primary"
              style={{ background: 'color-mix(in srgb, var(--color-primary) 12%, transparent)' }}
            >
              <Lucide.UserCheck size={16} />
            </div>
            <div>
              <label htmlFor="top-guest-select" className="text-label font-semibold text-ink-secondary block">
                Select guest / folio
              </label>
              <span className="text-label text-ink-secondary font-medium">
                Choose an in-house guest to manage charges &amp; invoices
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="relative min-w-[280px] sm:min-w-[360px]">
              <SelectField
                id="top-guest-select"
                value={selectedGuestId}
                onChange={(e) => setSelectedGuestId(e.target.value)}
                className="w-full cursor-pointer transition-colors pl-4 pr-10 bg-page border-border"
              >
                {guests.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name} · Room {g.roomNumber} ({g.roomType}) — {g.reservationCode}
                  </option>
                ))}
              </SelectField>
              <Lucide.ChevronDown size={16} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-ink-secondary pointer-events-none" />
            </div>

            <span
              className="hidden md:inline-flex items-center gap-2 px-3 py-2 rounded-md text-label font-medium border bg-subtle text-primary border-border"
            >
              <span className="w-2 h-2 rounded-full bg-success-text" />
              <span>In-house ({guests.length})</span>
            </span>
          </div>
        </div>
      </div>

      {/* 2. GUEST & STAY SUMMARY BANNER (Matching reference 100%) */}
      <div
        className="rounded-2xl border p-4 sm:p-5 shadow-xs grid grid-cols-1 md:grid-cols-12 gap-5 items-center bg-surface border-border"
      >
        {/* Left Column: Avatar & Guest Profile */}
        <div className="md:col-span-5 flex items-center gap-4">
          <div className="w-14 h-14 rounded-full bg-primary text-primary-foreground font-semibold text-disp2 flex items-center justify-center flex-shrink-0 shadow-xs">
            {currentGuest.avatarInitials}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-title font-semibold text-ink truncate">{currentGuest.name}</h2>
              <span className="px-3 py-0.5 rounded-md text-label font-medium bg-info-bg text-info-text border border-info-border">
                {currentGuest.status}
              </span>
            </div>
            <div className="flex items-center gap-3 text-label text-ink-secondary mt-2 flex-wrap">
              <span className="flex items-center gap-1">
                <Lucide.Phone size={16} className="text-ink-secondary" />
                <span>{currentGuest.phone}</span>
              </span>
              <span className="flex items-center gap-1">
                <Lucide.Mail size={16} className="text-ink-secondary" />
                <span>{currentGuest.email}</span>
              </span>
              <span className="flex items-center gap-1">
                <Lucide.User size={16} className="text-ink-secondary" />
                <span>{currentGuest.guestId}</span>
              </span>
            </div>
          </div>
        </div>

        {/* Center Column: Stay Details */}
        <div className="md:col-span-4 border-t md:border-t-0 md:border-l pt-4 md:pt-0 md:pl-5 flex flex-col gap-2 text-label text-ink-secondary" style={{ borderColor: 'var(--color-divider)' }}>
          <p className="font-medium text-ink-secondary text-label ">Stay details</p>
          <div className="flex items-center gap-2 text-ink">
            <Lucide.Calendar size={16} className="text-ink-secondary flex-shrink-0" />
            <span className="font-medium">{currentGuest.stayDates}</span>
          </div>
          <div className="flex items-center gap-2 text-ink">
            <Lucide.BedDouble size={16} className="text-ink-secondary flex-shrink-0" />
            <span className="font-medium">{currentGuest.room}</span>
          </div>
          <div className="flex items-center gap-2 text-ink">
            <Lucide.Users size={16} className="text-ink-secondary flex-shrink-0" />
            <span className="font-medium">{currentGuest.occupancy}</span>
          </div>
        </div>

        {/* Right Column: Reservation & Status */}
        <div className="md:col-span-3 border-t md:border-t-0 md:border-l pt-4 md:pt-0 md:pl-5 flex flex-col justify-center gap-2" style={{ borderColor: 'var(--color-divider)' }}>
          <div>
            <p className="font-medium text-ink-secondary text-label ">Reservation</p>
            <div className="flex items-center gap-2 mt-0.5">
              <span className="font-semibold text-ink text-title">{currentGuest.reservationCode}</span>
              <span className="inline-flex items-center gap-1 px-3 py-0.5 rounded-md text-label font-semibold bg-success-bg text-success-text border border-success-border">
                <span className="w-1.5 h-1.5 rounded-full bg-success-text" />
                <span>{currentGuest.reservationStatus}</span>
              </span>
            </div>
          </div>
          <Button variant="link"
            type="button"
            onClick={() => toast(`Opening details for ${currentGuest.reservationCode}`, { tone: 'info' })}
            className="hover:underline flex items-center gap-1 w-fit mt-0.5"
          >
            <span>View reservation</span>
            <Lucide.ArrowRight size={16} />
          </Button>
        </div>
      </div>

      {/* 3. NAVIGATION TABS */}
      <div className="border-b border-divider">
        <div className="flex items-center gap-6 overflow-x-auto no-scrollbar">
          {(
            [
              'Guest Folio',
              'Room Folios (1)',
              'Other Folios (0)',
              'Payments',
              'Statements',
              'History',
            ] as const
          ).map((tab) => {
            const isActive = activeTab === tab;
            return (
              <Button variant="text"
                key={tab}
                type="button"
                onClick={() => setActiveTab(tab)}
                className={`pb-3 text-body font-medium whitespace-nowrap transition-colors relative ${ isActive ? 'text-primary' : 'text-ink-secondary hover:text-ink' }`}
              >
                <span>{tab}</span>
                {isActive ? (
                  <span
                    className="absolute bottom-0 left-0 right-0 h-0.5 rounded-full bg-primary"
                  />
                ) : null}
              </Button>
            );
          })}
        </div>
      </div>

      {/* TAB CONTENT: GUEST FOLIO VIEW */}
      {activeTab === 'Guest Folio' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* LEFT COLUMN: CHARGES & TRANSACTIONS TABLE (~68%) */}
          <div className="lg:col-span-8 flex flex-col gap-4">
            {/* Filters Bar above table */}
            <div
              className="p-3 rounded-2xl border shadow-xs flex flex-wrap items-center justify-between gap-3 bg-surface border-border"
            >
              <div className="flex items-center gap-2 flex-wrap flex-1 min-w-[280px]">
                {/* Category Select */}
                <div className="relative min-w-[130px]">
                  <SelectField
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value)}
                    className="w-full cursor-pointer pl-3 pr-8 bg-page border-border"
                  >
                    <option value="All">All charges</option>
                    <option value="Room charges">Room charges</option>
                    <option value="Extra Services">Extra Services</option>
                    <option value="Food &amp; Beverage">Food &amp; Beverage</option>
                    <option value="Other charges">Other charges</option>
                    <option value="Payments &amp; Credits">Payments &amp; Credits</option>
                  </SelectField>
                  <Lucide.ChevronDown size={16} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-secondary pointer-events-none" />
                </div>

                {/* From Date */}
                <div className="flex items-center gap-2 text-label text-ink-secondary font-medium">
                  <span>From</span>
                  <div className="relative">
                    <TextField
                      type="text"
                      value={fromDate}
                      onChange={(e) => setFromDate(e.target.value)}
                      className="w-[110px] pl-3 pr-7 bg-page border-border"
                    />
                    <Lucide.Calendar size={16} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-secondary pointer-events-none" />
                  </div>
                </div>

                {/* To Date */}
                <div className="flex items-center gap-2 text-label text-ink-secondary font-medium">
                  <span>To</span>
                  <div className="relative">
                    <TextField
                      type="text"
                      value={toDate}
                      onChange={(e) => setToDate(e.target.value)}
                      className="w-[110px] pl-3 pr-7 bg-page border-border"
                    />
                    <Lucide.Calendar size={16} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-secondary pointer-events-none" />
                  </div>
                </div>

                {/* Search Input */}
                <div className="relative flex-1 min-w-[180px]">
                  <Lucide.Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-secondary pointer-events-none" />
                  <TextField
                    type="text"
                    placeholder="Search description or reference..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full placeholder:text-ink-muted transition-colors focus:outline-none focus:ring-2 pl-9 pr-8 bg-page border-border"
                  />
                  {searchQuery ? (
                    <IconButton variant="plain"
                      type="button"
                      aria-label="Clear search"
                      onClick={() => setSearchQuery('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-secondary hover:text-ink"
                    >
                      <Lucide.X size={14} />
                    </IconButton>
                  ) : null}
                </div>
              </div>

              {/* More Filters button */}
              <Button variant="secondary"
                type="button"
                onClick={() => setMoreFiltersOpen(!moreFiltersOpen)}
                className={`flex items-center gap-2 ${ moreFiltersOpen ? 'bg-primary/10 text-primary border-primary/30' : '' }`}
              >
                <Lucide.SlidersHorizontal size={16} />
                <span>More filters</span>
              </Button>
            </div>

            {/* More filters drawer panel if toggled */}
            {moreFiltersOpen ? (
              <div
                className="p-4 rounded-2xl border text-label flex flex-wrap items-center gap-4 bg-surface border-border"
              >
                <span className="font-semibold text-ink">Active filters:</span>
                <span className="text-ink-secondary">Showing charges for stay period 13-10-2026 to 17-10-2026.</span>
                <Button variant="link"
                  type="button"
                  onClick={() => {
                    setCategoryFilter('All');
                    setSearchQuery('');
                  }}
                  className="hover:underline ml-auto"
                >
                  Reset all filters
                </Button>
              </div>
            ) : null}

            {/* Charges Table Card */}
            <div
              className="rounded-2xl border shadow-xs overflow-hidden bg-surface border-border"
            >
              <div className="pms-table-scroll overflow-x-auto">
                <table className="pms-table w-full text-left border-collapse min-w-[700px]">
                  <thead>
                    <tr
                      className="border-b text-label font-semibold text-ink-secondary bg-page/90 border-divider"
                    >
                      <th className="py-2 px-3 w-10 text-center">
                        <Checkbox
                          type="checkbox"
                          onChange={handleSelectAll}
                          checked={
                            selectedTxIds.length > 0 &&
                            selectedTxIds.length === filteredTransactions.length
                          }
                        />
                      </th>
                      <th className="py-2 px-3 font-semibold">Date</th>
                      <th className="py-2 px-3 font-semibold">Description</th>
                      <th className="py-2 px-3 font-semibold">Reference</th>
                      <th className="py-2 px-3 font-semibold text-right">Charges ({currentGuest.currency})</th>
                      <th className="py-2 px-3 font-semibold text-right">Credits ({currentGuest.currency})</th>
                      <th className="py-2 px-3 font-semibold text-right">Balance ({currentGuest.currency})</th>
                      <th className="py-2 px-3 font-semibold text-center w-12">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y text-label text-ink border-divider">
                    {filteredTransactions.map((tx) => {
                      const isSelected = selectedTxIds.includes(tx.id);
                      return (
                        <tr
                          key={tx.id}
                          className={`transition-colors hover:bg-ink/[0.015] ${
                            isSelected ? 'bg-primary/5' : ''
                          }`}
                        >
                          <td className="py-2 px-3 text-center">
                            <Checkbox
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => handleToggleSelect(tx.id)}
                            />
                          </td>

                          {/* Date & Time */}
                          <td className="py-2 px-3 whitespace-nowrap">
                            <div className="font-medium text-ink text-label">{tx.date}</div>
                            <div className="text-label text-ink-secondary font-medium">{tx.time}</div>
                          </td>

                          {/* Description with Icon */}
                          <td className="py-2 px-3">
                            <div className="flex items-center gap-3">
                              {renderItemIcon(tx.iconType)}
                              <div>
                                <div className="font-semibold text-ink text-label">{tx.title}</div>
                                <div className="text-label text-ink-secondary">{tx.detail}</div>
                              </div>
                            </div>
                          </td>

                          {/* Reference */}
                          <td className="py-2 px-3 whitespace-nowrap">
                            <span className="font-mono text-label font-medium text-ink-secondary bg-subtle border border-border/40 px-2 py-0.5 rounded">
                              {tx.reference}
                            </span>
                          </td>

                          {/* Charges */}
                          <td className="py-2 px-3 text-right whitespace-nowrap font-medium text-ink text-label">
                            {tx.charge > 0 ? formatNumber(tx.charge) : '—'}
                          </td>

                          {/* Credits */}
                          <td className="py-2 px-3 text-right whitespace-nowrap font-medium text-success-text text-label">
                            {tx.credit > 0 ? formatNumber(tx.credit) : '—'}
                          </td>

                          {/* Running Balance */}
                          <td className="py-2 px-3 text-right whitespace-nowrap font-semibold text-ink text-label">
                            {formatNumber(tx.balance)}
                          </td>

                          {/* Actions */}
                          <td className="py-2 px-3 text-center whitespace-nowrap">
                            <div className="relative inline-block text-left group">
                              <IconButton variant="ghost"
                                type="button"
                                aria-label="Transaction actions"
                                className="flex items-center justify-center transition-colors"
                              >
                                <Lucide.MoreVertical size={16} />
                              </IconButton>
                              <div className="hidden group-hover:flex group-focus-within:flex flex-col absolute right-0 top-full z-20 w-36 bg-surface rounded-xl border border-border shadow-lg py-1 text-label">
                                <ListItem
                                  type="button"
                                  onClick={() => toast(`Item details: ${tx.title} (${tx.reference})`, { tone: 'info' })}
                                  className="w-full text-left hover:bg-page font-medium text-ink flex items-center gap-2"
                                >
                                  <Lucide.FileText size={16} />
                                  <span>View details</span>
                                </ListItem>
                                <ListItem
                                  type="button"
                                  onClick={() => window.print()}
                                  className="w-full text-left hover:bg-page font-medium text-ink flex items-center gap-2"
                                >
                                  <Lucide.Printer size={16} />
                                  <span>Receipt</span>
                                </ListItem>
                                {tx.category !== 'payment' ? (
                                  <Button variant="secondary"
                                    type="button"
                                    onClick={() => setVoidModalOpen({ id: tx.id, title: tx.title })}
                                    className="w-full text-left flex items-center gap-2 hover:bg-danger-bg text-danger-text"
                                  >
                                    <Lucide.AlertCircle size={16} />
                                    <span>Void charge</span>
                                  </Button>
                                ) : null}
                              </div>
                            </div>
                          </td>
                        </tr>
                      );
                    })}

                    {filteredTransactions.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-8 text-center text-ink-secondary">
                          No transactions found matching the selected filters.
                        </td>
                      </tr>
                    ) : null}
                  </tbody>
                </table>
              </div>

              {/* Table Footer: Add Manual Charge & Pagination */}
              <div
                className="p-4 border-t flex flex-wrap items-center justify-between gap-3 text-label bg-surface border-divider"
              >
                <div>
                  <Button variant="secondary"
                    type="button"
                    onClick={() => setPostChargeModalOpen(true)}
                    className="flex items-center gap-2"
                  >
                    <Lucide.Plus size={16} />
                    <span>Add manual charge</span>
                  </Button>
                </div>

                <div className="flex items-center gap-4 flex-wrap">
                  <div className="flex items-center gap-2 text-ink-secondary font-medium">
                    <span>Rows per page</span>
                    <SelectField
                      value={rowsPerPage}
                      onChange={(e) => setRowsPerPage(Number(e.target.value))}
                      className="bg-page border-border"
                    >
                      <option value={10}>10</option>
                      <option value={25}>25</option>
                      <option value={50}>50</option>
                    </SelectField>
                  </div>

                  <div className="flex items-center gap-1">
                    <IconButton variant="ghost"
                      type="button"
                      aria-label="Previous page"
                      disabled={currentPage === 1}
                      onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                      className="flex items-center justify-center disabled:opacity-40 border-border"
                    >
                      <Lucide.ChevronLeft size={16} />
                    </IconButton>
                    {[1, 2, 3].map((page) => (
                      <IconButton variant="ghost"
                        key={page}
                        type="button"
                        onClick={() => setCurrentPage(page)}
                        className={`transition-colors ${ currentPage === page ? 'bg-primary text-primary-foreground shadow-xs' : 'border text-ink hover:bg-ink/5' }`}
                        style={{
                          borderColor: currentPage === page ? 'transparent' : 'var(--color-border)',
                          background: currentPage === page ? 'var(--color-primary)' : 'transparent',
                        }}
                      >
                        {page}
                      </IconButton>
                    ))}
                    <IconButton variant="ghost"
                      type="button"
                      aria-label="Next page"
                      onClick={() => setCurrentPage((p) => Math.min(3, p + 1))}
                      className="flex items-center justify-center border-border"
                    >
                      <Lucide.ChevronRight size={16} />
                    </IconButton>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT COLUMN: FOLIO SUMMARY & ACTIONS (~32%) */}
          <div className="lg:col-span-4 flex flex-col gap-4">
            {/* Card 1: Folio Summary */}
            <div
              className="rounded-2xl border p-4 sm:p-5 shadow-xs flex flex-col gap-4 bg-surface border-border"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-4 mb-4 border-b border-divider">
                <div className="flex items-center gap-2">
                  <Lucide.ReceiptText size={16} className="flex-none text-ink-secondary" aria-hidden="true" />
                  <div>
                    <h3 className="text-title font-semibold text-ink ">Folio summary</h3>
                    <p className="text-label text-ink-secondary mt-0.5">Department breakdown & balances</p>
                  </div>
                </div>
                <span
                  className={`inline-flex items-center gap-2 px-3 py-0.5 rounded-md text-micro font-semibold border ${
                    currentGuest.folioStatus === 'Settled'
                      ? 'bg-info-bg text-info-text border-info-border/60'
                      : 'bg-success-bg text-success-text border-success-border/60'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      currentGuest.folioStatus === 'Settled' ? 'bg-info-text' : 'bg-success-text'
                    }`}
                  />
                  <span>{currentGuest.folioStatus}</span>
                </span>
              </div>

              {/* Department Breakdown */}
              <div className="flex flex-col gap-2 text-label">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-ink-secondary">
                    <Lucide.BedDouble size={16} className="text-ink-secondary" />
                    <span>Room charges</span>
                  </span>
                  <span className="font-semibold text-ink text-body">
                    {formatINR(currentGuest.summary.roomCharges)}
                  </span>
                </div>

                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-ink-secondary">
                    <Lucide.Sparkles size={16} className="text-ink-secondary" />
                    <span>Extra services</span>
                  </span>
                  <span className="font-semibold text-ink text-body">
                    {formatINR(currentGuest.summary.extraServices)}
                  </span>
                </div>

                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-ink-secondary">
                    <Lucide.UtensilsCrossed size={16} className="text-ink-secondary" />
                    <span>Food &amp; beverage</span>
                  </span>
                  <span className="font-semibold text-ink text-body">
                    {formatINR(currentGuest.summary.foodBeverage)}
                  </span>
                </div>

                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-ink-secondary">
                    <Lucide.Package size={16} className="text-ink-secondary" />
                    <span>Other charges</span>
                  </span>
                  <span className="font-semibold text-ink text-body">
                    {formatINR(currentGuest.summary.otherCharges)}
                  </span>
                </div>
              </div>

              {/* Subtotal & Taxes */}
              <div className="border-t pt-3 flex flex-col gap-2 text-label border-divider">
                <div className="flex items-center justify-between text-ink font-medium">
                  <span>Subtotal</span>
                  <span className="text-body font-semibold">{formatINR(currentGuest.summary.subtotal)}</span>
                </div>

                <div className="flex items-center justify-between text-ink-secondary">
                  <span>Discount</span>
                  <span className="font-medium text-danger-text">
                    -{formatINR(currentGuest.summary.discount)}
                  </span>
                </div>

                {/* Taxes & Fees with accordion */}
                <div>
                  <ListItem
                    type="button"
                    onClick={() => setTaxesExpanded(!taxesExpanded)}
                    className="w-full flex items-center justify-between text-ink-secondary hover:text-ink font-medium"
                  >
                    <span className="flex items-center gap-2">
                      <Lucide.ShieldCheck size={16} className="text-ink-secondary" />
                      <span>Taxes &amp; fees</span>
                    </span>
                    <span className="flex items-center gap-1 font-semibold text-ink text-label">
                      <span>{formatINR(currentGuest.summary.taxesAndFees)}</span>
                      {taxesExpanded ? <Lucide.ChevronUp size={16} /> : <Lucide.ChevronDown size={16} />}
                    </span>
                  </ListItem>

                  {taxesExpanded ? (
                    <div className="mt-2 pl-5 pr-1 flex flex-col gap-1 text-label text-ink-secondary">
                      <div className="flex items-center justify-between">
                        <span>GST (12%)</span>
                        <span className="font-medium text-ink-secondary">
                          {formatINR(currentGuest.summary.gstAmount)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span>Hotel occupancy tax (2%)</span>
                        <span className="font-medium text-ink-secondary">
                          {formatINR(currentGuest.summary.occupancyTax)}
                        </span>
                      </div>
                    </div>
                  ) : null}
                </div>
              </div>

              {/* Total Amount Box (Soft green-tinted card) */}
              <div className="rounded-xl border border-success-border bg-success-bg/70 p-4 flex items-center justify-between">
                <span className="font-semibold text-ink text-body">Total amount</span>
                <span className="font-semibold text-ink text-disp2 ">
                  {formatINR(currentGuest.summary.totalAmount)}
                </span>
              </div>

              {/* Payments & Outstanding Balance */}
              <div className="flex flex-col gap-2 text-label pt-1">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-success-text font-medium">
                    <Lucide.CheckCircle2 size={16} />
                    <span>Payments received</span>
                  </span>
                  <span className="font-semibold text-success-text text-body">
                    -{formatINR(currentGuest.summary.paymentsReceived)}
                  </span>
                </div>

                <div className="flex items-center justify-between pt-1 border-t border-divider">
                  <span className="flex items-center gap-2 font-semibold text-danger-text text-label ">
                    <Lucide.AlertCircle size={16} />
                    <span>Outstanding balance</span>
                  </span>
                  <span className="font-semibold text-danger-text text-disp2">
                    {formatINR(currentGuest.summary.outstandingBalance)}
                  </span>
                </div>
              </div>

              {/* CTA Buttons Side-by-Side */}
              <div className="grid grid-cols-2 gap-2 pt-2">
                <Button variant="primary"
                  type="button"
                  onClick={() => setSettleFolioModalOpen(true)}
                  className="w-full"
                >
                  Settle folio
                </Button>
                <Button variant="secondary"
                  type="button"
                  onClick={() => setInvoiceModalOpen(true)}
                  className="w-full"
                >
                  Generate invoice
                </Button>
              </div>
            </div>

            {/* Card 2: Payment Details */}
            <div
              className="rounded-2xl border p-4 sm:p-5 shadow-xs flex flex-col gap-4 bg-surface border-border"
            >
              <div className="flex items-center justify-between">
                <h4 className="font-semibold text-ink text-title">Payment details</h4>
                <Button variant="link"
                  type="button"
                  onClick={() => {
                    setPaymentData({
                      amount: currentGuest.summary.outstandingBalance > 0 ? String(currentGuest.summary.outstandingBalance) : '',
                      method: 'Card (VISA **** 4242)',
                      ref: `PAY-${Math.floor(1000 + Math.random() * 9000)}`,
                    });
                    setPaymentModalOpen(true);
                  }}
                  className="hover:underline flex items-center gap-1"
                >
                  <Lucide.Plus size={16} />
                  <span>Add payment</span>
                </Button>
              </div>

              {/* Payment item tile */}
              {currentGuest.payments.map((p) => (
                <div
                  key={p.id}
                  className="rounded-xl border p-3 flex items-center justify-between gap-3 text-label bg-page border-border"
                >
                  <div className="flex items-center gap-2">
                    <Lucide.CreditCard size={16} className="flex-none text-ink-secondary" aria-hidden="true" />
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-ink text-label">{p.date}</span>
                        <span className="inline-flex items-center gap-1 px-2 py-0.2 rounded-md text-micro font-semibold bg-success-bg/70 text-success-text">
                          <span className="w-1 h-1 rounded-full bg-success-text" />
                          <span>{p.status}</span>
                        </span>
                      </div>
                      <div className="text-label text-ink-secondary mt-0.5">
                        <span>{p.method}</span>
                        <span className="mx-2">·</span>
                        <span className="font-mono">Ref: {p.ref}</span>
                      </div>
                    </div>
                  </div>
                  <span className="font-semibold text-ink text-body whitespace-nowrap">
                    {formatINR(p.amount)}
                  </span>
                </div>
              ))}
            </div>

            {/* Card 3: Quick Actions */}
            <div
              className="rounded-2xl border p-4 sm:p-5 shadow-xs flex flex-col gap-3 bg-surface border-border"
            >
              <h4 className="font-semibold text-ink text-title">Quick actions</h4>
              <div className="grid grid-cols-3 gap-2">
                <Button variant="secondary"
                  type="button"
                  onClick={() => setPostChargeModalOpen(true)}
                  className="flex flex-col items-center justify-center gap-1"
                >
                  <Lucide.Zap size={16} className="text-primary" />
                  <span>Post charge</span>
                </Button>
                <Button variant="secondary"
                  type="button"
                  onClick={() => setDiscountModalOpen(true)}
                  className="flex flex-col items-center justify-center gap-1"
                >
                  <Lucide.Tag size={16} className="text-warning-text" />
                  <span>Apply discount</span>
                </Button>
                <Button variant="secondary"
                  type="button"
                  onClick={() => setSplitFolioModalOpen(true)}
                  className="flex flex-col items-center justify-center gap-1"
                >
                  <Lucide.Split size={16} className="text-primary" />
                  <span>Split folio</span>
                </Button>
              </div>
            </div>

            {/* Card 4: Info Note */}
            <div
              className="rounded-2xl border p-4 flex items-start gap-2 text-label text-ink-secondary"
              style={{ background: 'color-mix(in srgb, var(--color-primary) 6%, var(--color-surface))', borderColor: 'color-mix(in srgb, var(--color-primary) 20%, transparent)' }}
            >
              <Lucide.Info size={16} className="text-primary flex-shrink-0 mt-0.5" />
              <p className="leading-relaxed">
                All charges, taxes and totals are calculated based on hotel configuration and tax rules.
              </p>
            </div>
          </div>
        </div>
      ) : null}

      {/* OTHER TABS CONTENT (Room Folios, Payments, Statements, History) */}
      {activeTab === 'Room Folios (1)' ? (
        <div className="p-6 rounded-2xl border bg-surface flex flex-col gap-4 border-border">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-4 mb-4 border-b border-divider">
            <div className="flex items-center gap-2">
              <Lucide.BedDouble size={16} className="flex-none text-ink-secondary" aria-hidden="true" />
              <div>
                <h3 className="text-title font-semibold text-ink ">Room Folio 1 — {currentGuest.room}</h3>
                <p className="text-label text-ink-secondary mt-0.5">Master room tariff and lodging charges for {currentGuest.stayDates}</p>
              </div>
            </div>
            <span className="font-semibold text-primary text-title">{formatINR(currentGuest.summary.roomCharges)}</span>
          </div>
          <div className="border rounded-xl p-4 text-label flex flex-col gap-2 border-divider">
            <div className="flex justify-between py-1 border-b border-divider">
              <span className="font-medium text-ink">Room tariff (Deluxe King, {currentGuest.nights} nights)</span>
              <span className="font-semibold text-ink">{formatINR(currentGuest.summary.roomCharges)}</span>
            </div>
            <div className="flex justify-between py-1 text-ink-secondary">
              <span>Nightly rate</span>
              <span>{formatINR(currentGuest.summary.roomCharges / currentGuest.nights)} / night</span>
            </div>
          </div>
        </div>
      ) : null}

      {activeTab === 'Payments' ? (
        <div className="rounded-2xl border bg-surface p-5 shadow-xs flex flex-col gap-4 border-border">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-4 mb-4 border-b border-divider">
            <div className="flex items-center gap-2">
              <Lucide.CreditCard size={16} className="flex-none text-ink-secondary" aria-hidden="true" />
              <div>
                <h3 className="text-title font-semibold text-ink ">Payment transactions &amp; vouchers</h3>
                <p className="text-label text-ink-secondary mt-0.5">All successful receipts and settlement transactions on record</p>
              </div>
            </div>
            <Button variant="primary"
              type="button"
              onClick={() => {
                setPaymentData({
                  amount: String(currentGuest.summary.outstandingBalance),
                  method: 'Card (VISA **** 4242)',
                  ref: `PAY-${Math.floor(1000 + Math.random() * 9000)}`,
                });
                setPaymentModalOpen(true);
              }}
              className="flex items-center gap-2"
            >
              <Lucide.Plus size={16} />
              <span>Record payment</span>
            </Button>
          </div>

          <div className="divide-y border rounded-xl overflow-hidden border-divider">
            {currentGuest.payments.map((pm) => (
              <div key={pm.id} className="p-4 flex items-center justify-between text-label">
                <div>
                  <div className="font-semibold text-ink">{pm.method}</div>
                  <div className="text-ink-secondary text-label mt-0.5">{pm.date} · Ref: {pm.ref}</div>
                </div>
                <div className="text-right">
                  <div className="font-semibold text-success-text text-body">{formatINR(pm.amount)}</div>
                  <Button variant="link"
                    type="button"
                    onClick={() => window.print()}
                    className="hover:underline"
                  >
                    Download receipt
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {activeTab === 'Statements' ? (
        <div className="rounded-2xl border bg-surface p-6 shadow-xs flex flex-col gap-4 border-border">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-4 mb-4 border-b border-divider">
            <div className="flex items-center gap-2">
              <Lucide.FileSpreadsheet size={16} className="flex-none text-ink-secondary" aria-hidden="true" />
              <div>
                <h3 className="text-title font-semibold text-ink ">Guest account statement</h3>
                <p className="text-label text-ink-secondary mt-0.5">Detailed line-by-line financial statement for checkout presentation</p>
              </div>
            </div>
            <Button variant="primary"
              type="button"
              onClick={() => window.print()}
              className="flex items-center gap-2"
            >
              <Lucide.Printer size={16} />
              <span>Print statement</span>
            </Button>
          </div>

          <div className="border rounded-2xl p-6 flex flex-col gap-4 font-mono text-label border-divider">
            <div className="flex justify-between border-b pb-4 border-divider">
              <div>
                <p className="font-semibold text-body font-sans">{currentGuest.name}</p>
                <p className="text-ink-secondary">{currentGuest.room} · {currentGuest.reservationCode}</p>
              </div>
              <div className="text-right">
                <p className="font-semibold font-sans">Statement date</p>
                <p className="text-ink-secondary">17 Oct 2026</p>
              </div>
            </div>

            <div className="flex justify-between font-semibold py-2 border-b border-divider">
              <span>Total charges &amp; taxes</span>
              <span>{formatINR(currentGuest.summary.totalAmount)}</span>
            </div>
            <div className="flex justify-between font-semibold py-2 border-b text-success-text border-divider">
              <span>Total payments received</span>
              <span>-{formatINR(currentGuest.summary.paymentsReceived)}</span>
            </div>
            <div className="flex justify-between font-semibold text-body py-2 text-danger-text">
              <span>Balance due</span>
              <span>{formatINR(currentGuest.summary.outstandingBalance)}</span>
            </div>
          </div>
        </div>
      ) : null}

      {activeTab === 'History' || activeTab === 'Other Folios (0)' ? (
        <div className="rounded-2xl border bg-surface p-6 shadow-xs flex flex-col gap-3 border-border">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-4 mb-4 border-b border-divider">
            <div className="flex items-center gap-2">
              <Lucide.Clock size={16} className="flex-none text-ink-secondary" aria-hidden="true" />
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-title font-semibold text-ink ">Folio audit timeline</h3>
                  <span className="flex items-center gap-2 rounded-md bg-success-bg px-3 py-0.5 text-micro font-semibold text-success-text border border-success-border/60">
                    <span className="relative flex h-1.5 w-1.5">
                      <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-success-text"></span>
                    </span>
                    Live feed
                  </span>
                </div>
                <p className="text-label text-ink-secondary mt-0.5">All system postings, modifications, and payments logged for this reservation</p>
              </div>
            </div>
          </div>
          <div className="border-l-2 border-primary/30 pl-4 ml-2 flex flex-col gap-4 mt-2 text-label">
            {currentGuest.transactions.map((tx) => (
              <div key={tx.id} className="relative">
                <span className="w-2.5 h-2.5 rounded-full bg-primary absolute -left-[21px] top-1" />
                <p className="font-semibold text-ink">{tx.title}</p>
                <p className="text-ink-secondary text-label">{tx.date} {tx.time} · {tx.reference} · {tx.charge > 0 ? `Charged ${formatINR(tx.charge)}` : `Credited ${formatINR(tx.credit)}`}</p>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {/* 4. MODALS & OVERLAYS (Portaled to document.body) */}

      {/* Post Charge Modal */}
      <Modal
        open={postChargeModalOpen}
        onClose={() => setPostChargeModalOpen(false)}
        title="Post charge to folio"
        subtitle={`${currentGuest.name} · Room ${currentGuest.roomNumber} (${currentGuest.reservationCode})`}
        footer={
          <div className="flex items-center justify-end gap-2 w-full">
            <Button variant="secondary"
              type="button"
              onClick={() => setPostChargeModalOpen(false)}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button variant="primary"
              type="button"
              onClick={() => void handlePostCharge()}
              disabled={isSubmitting}
            >
              {isSubmitting ? 'Posting…' : 'Post Charge'}
            </Button>
          </div>
        }
      >
        <div className="flex flex-col gap-4 py-2 text-label">
          <div>
            <label className="font-semibold text-ink block mb-1">Department / category</label>
            <SelectField
              value={postChargeData.category}
              onChange={(e) => setPostChargeData({ ...postChargeData, category: e.target.value as BillingTransaction['category'] })}
              className="w-full"
            >
              <option value="service">Extra Services / Amenities</option>
              <option value="food">Food &amp; Beverage / Restaurant</option>
              <option value="spa">Spa &amp; Wellness</option>
              <option value="transport">Airport Transfer / Car</option>
              <option value="minibar">Minibar Consumption</option>
              <option value="room">Room Charge Extension</option>
              <option value="other">Other Incidentals</option>
            </SelectField>
          </div>

          <div>
            <label className="font-semibold text-ink block mb-1">Item description</label>
            <TextField
              type="text"
              placeholder="e.g. Laundry Express, Spa Massage, Dinner Platter"
              value={postChargeData.title}
              onChange={(e) => setPostChargeData({ ...postChargeData, title: e.target.value })}
              className="w-full"
              autoFocus
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="font-semibold text-ink block mb-1">Charge amount ({currentGuest.currency})</label>
              <TextField
                type="number"
                placeholder="0.00"
                step="0.01"
                value={postChargeData.amount}
                onChange={(e) => setPostChargeData({ ...postChargeData, amount: e.target.value })}
                className="w-full"
              />
            </div>
            <div>
              <label className="font-semibold text-ink block mb-1">Reference code</label>
              <TextField
                type="text"
                placeholder="e.g. POS-9812, SVC-301"
                value={postChargeData.reference}
                onChange={(e) => setPostChargeData({ ...postChargeData, reference: e.target.value })}
                className="w-full font-mono"
              />
            </div>
          </div>

          <div>
            <label className="font-semibold text-ink block mb-1">Additional detail / note</label>
            <TextField
              type="text"
              placeholder="e.g. 2 guests, Room 201 charge"
              value={postChargeData.detail}
              onChange={(e) => setPostChargeData({ ...postChargeData, detail: e.target.value })}
              className="w-full"
            />
          </div>
        </div>
      </Modal>

      {/* Record Payment Modal */}
      <Modal
        open={paymentModalOpen}
        onClose={() => setPaymentModalOpen(false)}
        title="Record folio payment"
        subtitle={`${currentGuest.name} · Outstanding: ${formatINR(currentGuest.summary.outstandingBalance)}`}
        footer={
          <div className="flex items-center justify-end gap-2 w-full">
            <Button variant="secondary"
              type="button"
              onClick={() => setPaymentModalOpen(false)}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button variant="primary"
              type="button"
              onClick={() => void handleRecordPayment()}
              disabled={isSubmitting}
            >
              {isSubmitting ? 'Recording…' : 'Record Payment'}
            </Button>
          </div>
        }
      >
        <div className="flex flex-col gap-4 py-2 text-label">
          <div>
            <label className="font-semibold text-ink block mb-1">Payment method</label>
            <SelectField
              value={paymentData.method}
              onChange={(e) => setPaymentData({ ...paymentData, method: e.target.value })}
              className="w-full"
            >
              <option value="Card (VISA **** 4242)">Card (VISA **** 4242)</option>
              <option value="Card (Mastercard **** 8812)">Card (Mastercard)</option>
              <option value="Cash Counter">Cash Counter</option>
              <option value="Bank Transfer (NEFT/IMPS)">Bank transfer (NEFT/IMPS)</option>
              <option value="UPI / QR Payment">UPI / QR Code</option>
              <option value="Corporate Account">Corporate Account Billing</option>
            </SelectField>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="font-semibold text-ink">Payment amount ({currentGuest.currency})</label>
              {currentGuest.summary.outstandingBalance > 0 ? (
                <Button variant="link"
                  type="button"
                  onClick={() => setPaymentData({ ...paymentData, amount: String(currentGuest.summary.outstandingBalance) })}
                  className="hover:underline"
                >
                  Pay full balance ({formatINR(currentGuest.summary.outstandingBalance)})
                </Button>
              ) : null}
            </div>
            <TextField
              type="number"
              placeholder="0.00"
              step="0.01"
              value={paymentData.amount}
              onChange={(e) => setPaymentData({ ...paymentData, amount: e.target.value })}
              className="w-full"
              autoFocus
            />
          </div>

          <div>
            <label className="font-semibold text-ink block mb-1">Transaction reference</label>
            <TextField
              type="text"
              value={paymentData.ref}
              onChange={(e) => setPaymentData({ ...paymentData, ref: e.target.value })}
              className="w-full font-mono"
            />
          </div>
        </div>
      </Modal>

      {/* Settle Folio Modal */}
      <Modal
        open={settleFolioModalOpen}
        onClose={() => setSettleFolioModalOpen(false)}
        title="Settle folio &amp; close account"
        subtitle={`Settle remaining balance for ${currentGuest.name}`}
        footer={
          <div className="flex items-center justify-end gap-2 w-full">
            <Button variant="secondary"
              type="button"
              onClick={() => setSettleFolioModalOpen(false)}
            >
              Cancel
            </Button>
            <Button variant="primary"
              type="button"
              onClick={handleSettleFolio}
            >
              Confirm settlement
            </Button>
          </div>
        }
      >
        <div className="flex flex-col gap-4 py-2 text-label">
          <div className="p-4 rounded-xl border bg-page flex flex-col gap-2">
            <div className="flex justify-between">
              <span className="text-ink-secondary">Guest Name:</span>
              <span className="font-semibold text-ink">{currentGuest.name}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-ink-secondary">Reservation:</span>
              <span className="font-mono font-semibold text-ink">{currentGuest.reservationCode}</span>
            </div>
            <div className="flex justify-between border-t pt-2 border-divider">
              <span className="font-semibold text-ink">Total Billed:</span>
              <span className="font-semibold text-ink">{formatINR(currentGuest.summary.totalAmount)}</span>
            </div>
            <div className="flex justify-between text-success-text">
              <span className="font-semibold">Payments Received:</span>
              <span className="font-semibold">-{formatINR(currentGuest.summary.paymentsReceived)}</span>
            </div>
            <div className="flex justify-between text-title font-semibold text-danger-text border-t pt-2 border-divider">
              <span>Settlement Amount Due:</span>
              <span>{formatINR(currentGuest.summary.outstandingBalance)}</span>
            </div>
          </div>
          <p className="text-ink-secondary leading-relaxed">
            Upon clicking confirm, the outstanding balance will be marked as paid via Card Terminal, and the folio will transition to Settled status.
          </p>
        </div>
      </Modal>

      {/* Original Printable Tax Invoice Modal */}
      <PrintableInvoiceModal
        open={invoiceModalOpen}
        onClose={() => setInvoiceModalOpen(false)}
        property={propertyResource.data}
        invoice={(() => {
          const propInfo = propertyInfoFromDetails(
            propertyResource.data,
            activeMembership?.property.name ?? 'Hotel Property',
            currentGuest.currencyCode || activeMembership?.property.currencyCode || 'INR',
          );
          const chargeTxns = currentGuest.transactions.filter(
            (t) => !t.isVoided && t.category !== 'payment' && t.charge > 0,
          );
          const effectiveTaxRate =
            currentGuest.summary.subtotal > 0
              ? Number(((currentGuest.summary.taxesAndFees / Math.max(1, currentGuest.summary.subtotal - currentGuest.summary.discount)) * 100).toFixed(2))
              : 12;
          const totalGross = chargeTxns.reduce((s, t) => s + t.charge, 0);
          const lines: InvoiceLineItem[] = chargeTxns.map((t) => {
            const share = totalGross > 0 ? t.charge / totalGross : 0;
            const disc = Number((currentGuest.summary.discount * share).toFixed(2));
            const taxable = Number((t.charge - disc).toFixed(2));
            const taxAmt = Number(((taxable * effectiveTaxRate) / 100).toFixed(2));
            const kind = t.category === 'room' ? 'ROOM' : 'EXTRA';
            return {
              id: t.id,
              date: t.rawDate,
              description: t.detail ? `${t.title} — ${t.detail}` : t.title,
              kind,
              sacCode: sacCodeForLine(kind, t.title),
              amount: t.charge,
              discountAmount: disc,
              taxableValue: taxable,
              taxRate: effectiveTaxRate,
              taxAmount: taxAmt,
              lineTotal: Number((taxable + taxAmt).toFixed(2)),
            };
          });
          const payments: InvoicePaymentRow[] = currentGuest.payments.map((p) => ({
            id: p.id,
            date: p.date,
            kind: p.status === 'Refunded' ? 'REFUND' : 'PAYMENT',
            mode: p.method,
            reference: p.ref || null,
            receivedBy: me?.user.fullName ?? 'Front Desk',
            amount: p.amount,
          }));
          const isTaxInv = currentGuest.status === 'Checked-out' || currentGuest.folioStatus === 'Settled';
          const cleanCode = (propInfo.code || 'INV').replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 6);
          const bookingNum = currentGuest.reservationCode.replace(/^RSV-/i, '');
          const doc: InvoiceDocumentData = {
            invoiceNumber: `${isTaxInv ? 'INV' : 'PRO'}-${cleanCode}-${bookingNum}`,
            invoiceDate: todayIso(),
            documentKind: isTaxInv ? 'TAX INVOICE' : 'PROFORMA INVOICE',
            folioStatus: currentGuest.folioStatus.toUpperCase(),
            reservationStatus: currentGuest.status,
            payer: 'GUEST',
            bookingCode: currentGuest.reservationCode,
            checkIn: currentGuest.fromDate,
            checkOut: currentGuest.toDate,
            nights: currentGuest.nights,
            roomNumbers: [currentGuest.roomNumber],
            roomCategories: [currentGuest.roomType],
            adults: currentGuest.adults,
            children: currentGuest.children,
            bookingSource: null,
            mealPlan: null,
            ratePlan: null,
            billedToName: currentGuest.name,
            billedToGstin: null,
            billedToPhone: currentGuest.phone || null,
            billedToEmail: currentGuest.email || null,
            billedToAddress: null,
            guestName: currentGuest.name,
            property: propInfo,
            lines,
            payments,
            grossTotal: Number(currentGuest.summary.subtotal.toFixed(2)),
            discountTotal: Number(currentGuest.summary.discount.toFixed(2)),
            taxableTotal: Number((currentGuest.summary.subtotal - currentGuest.summary.discount).toFixed(2)),
            taxTotal: Number(currentGuest.summary.taxesAndFees.toFixed(2)),
            grandTotal: Number(currentGuest.summary.totalAmount.toFixed(2)),
            paidTotal: Number(currentGuest.summary.paymentsReceived.toFixed(2)),
            balance: Number(currentGuest.summary.outstandingBalance.toFixed(2)),
            isIndiaGst: isIndiaProperty(propInfo.country, propInfo.currencyCode),
            taxSlabs: groupTaxSlabs(lines),
          };
          return doc;
        })()}
      />

      {/* Apply Discount Modal */}
      <Modal
        open={discountModalOpen}
        onClose={() => setDiscountModalOpen(false)}
        title="Apply folio discount"
        subtitle={`Current Subtotal: ${formatINR(currentGuest.summary.subtotal)}`}
        footer={
          <div className="flex items-center justify-end gap-2 w-full">
            <Button variant="secondary"
              type="button"
              onClick={() => setDiscountModalOpen(false)}
            >
              Cancel
            </Button>
            <Button variant="primary"
              type="button"
              onClick={handleApplyDiscount}
            >
              Apply discount
            </Button>
          </div>
        }
      >
        <div className="flex flex-col gap-4 py-2 text-label">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="font-semibold text-ink block mb-1">Discount type</label>
              <SelectField
                value={discountData.type}
                onChange={(e) => setDiscountData({ ...discountData, type: e.target.value as 'percent' | 'amount' })}
                className="w-full"
              >
                <option value="amount">Fixed amount (₹)</option>
                <option value="percent">Percentage (%)</option>
              </SelectField>
            </div>
            <div>
              <label className="font-semibold text-ink block mb-1">
                Value ({discountData.type === 'amount' ? '₹' : '%'})
              </label>
              <TextField
                type="number"
                placeholder="e.g. 500 or 10"
                value={discountData.value}
                onChange={(e) => setDiscountData({ ...discountData, value: e.target.value })}
                className="w-full"
                autoFocus
              />
            </div>
          </div>

          <div>
            <label className="font-semibold text-ink block mb-1">Reason / promo code</label>
            <TextField
              type="text"
              placeholder="e.g. Corporate Agreement, VIP Courtesy, Management Approval"
              value={discountData.reason}
              onChange={(e) => setDiscountData({ ...discountData, reason: e.target.value })}
              className="w-full"
            />
          </div>
        </div>
      </Modal>

      {/* Split Folio Modal */}
      <Modal
        open={splitFolioModalOpen}
        onClose={() => setSplitFolioModalOpen(false)}
        title="Split guest folio"
        subtitle={`Split charges from ${currentGuest.name} to Secondary Folio`}
        footer={
          <div className="flex items-center justify-end gap-2 w-full">
            <Button variant="secondary"
              type="button"
              onClick={() => setSplitFolioModalOpen(false)}
            >
              Cancel
            </Button>
            <Button variant="primary"
              type="button"
              onClick={() => {
                toast('Folio split created', {
                  detail: `Secondary Folio B created with ${splitPercent}% split rule.`,
                  tone: 'success',
                });
                setSplitFolioModalOpen(false);
              }}
            >
              Split folio
            </Button>
          </div>
        }
      >
        <div className="flex flex-col gap-4 py-2 text-label">
          <div>
            <label className="font-semibold text-ink block mb-1">Split strategy</label>
            <div className="grid grid-cols-2 gap-2">
              <ListItem
                type="button"
                onClick={() => setSplitMethod('percent')}
                className={` border text-left font-medium ${ splitMethod === 'percent' ? 'border-primary bg-primary/10 text-primary' : 'border-border text-ink bg-page' }`}
              >
                Percentage split
              </ListItem>
              <ListItem
                type="button"
                onClick={() => setSplitMethod('items')}
                className={` border text-left font-medium ${ splitMethod === 'items' ? 'border-primary bg-primary/10 text-primary' : 'border-border text-ink bg-page' }`}
              >
                Itemized selection
              </ListItem>
            </div>
          </div>

          {splitMethod === 'percent' ? (
            <div>
              <label className="font-semibold text-ink block mb-1">Percentage to split (%)</label>
              <TextField
                type="number"
                min="1"
                max="99"
                value={splitPercent}
                onChange={(e) => setSplitPercent(e.target.value)}
                className="w-full"
              />
            </div>
          ) : (
            <p className="text-ink-secondary">
              Select specific items from the table checkboxes to move to Secondary Folio B.
            </p>
          )}
        </div>
      </Modal>

      {/* Email Folio Modal */}
      <Modal
        open={emailModalOpen}
        onClose={() => setEmailModalOpen(false)}
        title="Email folio statement"
        subtitle={`Send PDF copy to ${currentGuest.name}`}
        footer={
          <div className="flex items-center justify-end gap-2 w-full">
            <Button variant="secondary"
              type="button"
              onClick={() => setEmailModalOpen(false)}
            >
              Cancel
            </Button>
            <Button variant="primary"
              type="button"
              onClick={() => {
                toast('Folio emailed successfully', {
                  detail: `PDF statement sent to ${currentGuest.email}`,
                  tone: 'success',
                });
                setEmailModalOpen(false);
              }}
              className="flex items-center gap-2"
            >
              <Lucide.Mail size={16} />
              <span>Send email</span>
            </Button>
          </div>
        }
      >
        <div className="flex flex-col gap-4 py-2 text-label">
          <div>
            <label className="font-semibold text-ink block mb-1">Recipient email</label>
            <TextField
              type="email"
              defaultValue={currentGuest.email}
              className="w-full"
            />
          </div>
          <div>
            <label className="font-semibold text-ink block mb-1">Subject</label>
            <TextField
              type="text"
              defaultValue={`Your Hotel Folio Statement — ${currentGuest.reservationCode}`}
              className="w-full"
            />
          </div>
          <div>
            <label className="font-semibold text-ink block mb-1">Attachment</label>
            <div className="p-3 rounded-xl border bg-page flex items-center gap-2 text-ink-secondary">
              <Lucide.FileText size={16} className="text-primary" />
              <span className="font-medium">Folio_{currentGuest.reservationCode}.pdf (Generated)</span>
            </div>
          </div>
        </div>
      </Modal>

      {/* Void Charge Confirmation Modal */}
      <Modal
        open={voidModalOpen !== null}
        onClose={() => setVoidModalOpen(null)}
        title="Void charge item"
        subtitle={voidModalOpen?.title}
        footer={
          <div className="flex items-center justify-end gap-2 w-full">
            <Button variant="secondary"
              type="button"
              onClick={() => setVoidModalOpen(null)}
            >
              Cancel
            </Button>
            <Button variant="danger"
              type="button"
              onClick={handleVoidCharge}
            >
              Confirm void
            </Button>
          </div>
        }
      >
        <div className="flex flex-col gap-3 py-2 text-label">
          <p className="text-ink">
            Are you sure you want to void this item from the guest folio? This action will adjust the running balance and tax calculations.
          </p>
          <div>
            <label className="font-semibold text-ink block mb-1">Reason for voiding (required)</label>
            <TextField
              type="text"
              placeholder="e.g. Guest dispute, billing correction, courtesy cancellation"
              value={voidReason}
              onChange={(e) => setVoidReason(e.target.value)}
              className="w-full"
              autoFocus
            />
          </div>
        </div>
      </Modal>
    </div>
  );
}
