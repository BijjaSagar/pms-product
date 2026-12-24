import { NumberInput, PlainInput } from '../../../shared/components/ui/primitives';
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as Lucide from "lucide-react";
import type { NavDraft, NavTarget } from "../../../shared/config/navigation";
import { rememberSavedBooking } from "./savedBooking";
import { toast } from "../../../shared/utils/toast";
import { Modal } from "../../../shared/components/ui/overlays";
import { fieldClass, labelClass, selectClass } from "../../../shared/components/ui/formStyles";
import { PageSkeleton } from "../../../shared/components/feedback/Skeleton";
import { inventoryApi } from "../../../shared/services/inventoryApi";
import { guestApi } from "../../../shared/services/guestApi";
import { requireActivePropertyId } from "../../../shared/services/propertyAccess";
import {
  rateManagementApi,
  salesChannelFromBookingSource,
} from "../../../shared/services/rateManagementApi";
import { reservationApi, type ReservationPendingPaymentRow, type ReservationRoomRow, type ReservationRow } from '../../../shared/services/reservationApi';
import { useApiResource } from "../../../shared/services/useApiResource";
import { useMealPlans } from "../../../shared/services/useMealPlans";
import { roomListingApi } from "../../../shared/services/roomListingApi";
import { useAuth } from "../../../shared/features/auth/AuthContext";
import { displayError } from "../../../shared/services/errors";
import { newIdempotencyKey } from "../../../shared/services/nightAuditApi";
import { StatusPill } from "./ReservationDrawer";
import { StayStepButton, UndoStepButton } from "./StayStepControls";
import { AllowWithReasonDialog } from "./StayStepParts";
import { needsReason, withoutHint } from "./stayStep";
import { guestFromApi, reservationFromApi } from "../../../shared/services/adapters";
import type { Guest } from "../../../shared/types/index";
import { taxApi } from "../../../shared/services/taxApi";
import { priceBooking, type TaxRules } from "../../../shared/utils/tax";
import { round2 } from "../../../shared/mocks/model";
import { todayIso } from "../../../shared/utils/date";
import { isServerProperty } from "../../../shared/services/serverProperty";
import { AddGuestModal } from "./new-reservation/AddGuestModal";
import { GuestActivityLog } from "./new-reservation/GuestActivityLog";
import { BillingRoutingFields } from "./new-reservation/BillingRoutingFields";
import { OutletPOSSection } from "./new-reservation/OutletPOSSection";
import { RoomRequirementsSection } from "./new-reservation/RoomRequirementsSection";
import {
  NO_ROOM_CATEGORY,
  RATE_PLANS,
  roomCategoriesFromStore,
} from "./new-reservation/data";
import type {
  BillingPreferences,
  FrontDeskTask,
  OutletAddonLine,
  OutletCatalogItem,
  RoomCategoryOption,
  RoomOccupant,
  RoomRequirement,
} from "./new-reservation/types";

/** ISO date (YYYY-MM-DD) for the day after the given ISO date. */
function nextDayIso(iso: string): string {
  const date = new Date(`${iso}T12:00:00Z`);
  if (Number.isNaN(date.getTime())) return iso;
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

const iconFieldClass = `${fieldClass} pl-8 pr-3`;
const textareaClass = "pms-input w-full px-2.5 py-1.5 text-title font-semibold resize-none";

interface ExistingReservation {
  row: ReservationRow;
  guest: Guest | null;
}

/** New booking, or edit mode when `editId` names a reservation (opened from the room calendar). */
export function NewReservation({
  go,
  initialDraft,
  editId,
  viewOnly = false,
}: {
  go: (t: NavTarget) => void;
  initialDraft?: NavDraft;
  editId?: string;
  /** Show the booking as it is saved, with nothing to change. */
  viewOnly?: boolean;
}) {
  const loadExisting = useCallback(async (): Promise<ExistingReservation | null> => {
    if (!editId) return null;
    const row = await reservationApi.get(editId);
    const guestId = row.primaryGuestId ?? row.guest?.id;
    const guest = guestId ? guestFromApi(await guestApi.get(guestId)) : null;
    return { row, guest };
  }, [editId]);
  const existingResource = useApiResource(loadExisting, [editId]);
  const taxResource = useApiResource(() => taxApi.rules(requireActivePropertyId()), []);

  if (taxResource.error) return <div role="alert" className="p-4 text-ink">Could not load the tax rates: {taxResource.error}</div>;
  if (!taxResource.data || (editId && existingResource.initialLoading)) return <PageSkeleton />;
  if (editId && !existingResource.data) {
    return (
      <div className="pms-page">
        <div className="flex items-center gap-2 rounded-xl border border-danger-border bg-danger-bg p-4 text-label text-danger-text">
          <Lucide.AlertCircle size={16} />
          <span>Could not load this reservation{existingResource.error ? `: ${existingResource.error}` : "."}</span>
        </div>
      </div>
    );
  }
  return (
    <ReservationForm
      key={`${editId ?? "new"}${viewOnly ? "-view" : ""}`}
      go={go}
      viewOnly={viewOnly && Boolean(editId)}
      initialDraft={initialDraft}
      existing={existingResource.data ?? undefined}
      taxRules={taxResource.data}
      onChanged={existingResource.refresh}
    />
  );
}

function ReservationForm({
  go,
  initialDraft,
  existing,
  taxRules,
  viewOnly,
  onChanged,
}: {
  go: (t: NavTarget) => void;
  initialDraft?: NavDraft;
  existing?: ExistingReservation;
  viewOnly: boolean;
  taxRules: TaxRules;
  /** Reads the booking again after it was changed outside the form. */
  onChanged: () => void;
}) {
  const { can } = useAuth();
  const editRow = existing?.row;
  const isEdit = Boolean(editRow);
  const bookingStatus = editRow ? reservationFromApi(editRow).status : "Confirmed";
  const [activeTab, setActiveTab] = useState<"general" | "outlet">("general");

  // Prefill from the room calendar (room + night clicked on the rack).
  const draftRoomTypeName = initialDraft?.roomType ?? "";
  const [storeCategories] = useState(roomCategoriesFromStore);
  const draftCategory =
    storeCategories.find(
      (category) =>
        category.name.toLowerCase() === draftRoomTypeName.toLowerCase(),
    ) ??
    storeCategories[0] ??
    NO_ROOM_CATEGORY;
  const initialCheckIn = editRow?.checkInDate.slice(0, 10) ?? initialDraft?.checkIn ?? todayIso();
  const initialCheckOut =
    editRow?.checkOutDate.slice(0, 10) ?? initialDraft?.checkOut ?? nextDayIso(initialCheckIn);

  // Booking Parameters
  const [bookingSource, setBookingSource] = useState(editRow?.source ?? "Direct");
  const [sourceType, setSourceType] = useState(editRow?.sourceType ?? "Phone");
  const [externalReferenceId, setExternalReferenceId] = useState(editRow?.externalReferenceId ?? "");
  const [bookingId, setBookingId] = useState(editRow?.bookingCode ?? "");
  const [sourceContactNumber, setSourceContactNumber] = useState(editRow?.sourceContactNumber ?? "");
  const [checkInDate, setCheckInDate] = useState(initialCheckIn);
  const [checkOutDate, setCheckOutDate] = useState(initialCheckOut);
  const [bookingType, setBookingType] = useState(
    editRow
      ? editRow.status === "DRAFT"
        ? (editRow.bookingType === "Waitlist" ? "Waitlist" : "Tentative")
        : (editRow.bookingType === "Guaranteed" ? "Guaranteed" : "Confirmed")
      : "Confirmed",
  ); // Status
  const [bookingCategory, setBookingCategory] = useState(editRow?.bookingCategory ?? "FIT"); // Booking Type
  const [checkInTime, setCheckInTime] = useState(editRow?.checkInTime ?? "13:00");
  const [checkOutTime, setCheckOutTime] = useState(editRow?.checkOutTime ?? "11:00");
  const [samePlanAllRooms, setSamePlanAllRooms] = useState(editRow?.samePlan ?? true);
  const [ratePlan, setRatePlan] = useState(editRow?.ratePlan || editRow?.roomLines?.[0]?.ratePlanName || "Best Available Rates");
  const [mealPlan, setMealPlan] = useState(editRow?.mealPlan || editRow?.roomLines?.[0]?.mealPlanName || "EP");

  // One key per booking attempt: a retry or double-click returns the booking already made.
  const idempotencyKey = useRef(newIdempotencyKey("reservation"));

  const mealPlans = useMealPlans();

  const loadInventory = useCallback(async () => {
    const roomTypes = await inventoryApi.roomTypes();
    const availabilityEntries = await Promise.all(
      roomTypes.map(
        async (roomType) =>
          [
            roomType.id,
            await inventoryApi.availability(
              checkInDate,
              checkOutDate,
              roomType.id,
              editRow?.id,
            ),
          ] as const,
      ),
    );
    const allRooms = await inventoryApi.rooms();
    const listings = await roomListingApi.list(requireActivePropertyId());
    return {
      roomTypes: roomTypes
        .filter(
          (roomType) =>
            roomType.isActive &&
            allRooms.some(
              (room) => room.isActive && room.roomTypeId === roomType.id,
            ),
        )
        .map((roomType) => ({
        id: roomType.id,
        name: roomType.name,
        baseRate: Number(roomType.baseRate),
        maxAdults: roomType.maxAdults,
        maxChildren: roomType.maxChildren,
        desc: roomType.description ?? "",
        mealPlans: listings.find((listing) => listing.id === roomType.id)?.mealPlans,
      })),
      availableRoomsByType: Object.fromEntries(
        availabilityEntries.map(([id, availability]) => [
          id,
          availability.available,
        ]),
      ),
      // Every room of each category, so the dropdown can show the rooms that are not free for these dates too
      allRoomsByType: Object.fromEntries(
        roomTypes.map((roomType) => [
          roomType.id,
          allRooms
            .filter((room) => room.roomTypeId === roomType.id)
            .map((room) => ({ id: room.id, roomNumber: room.roomNumber, status: room.status })),
        ]),
      ),
    };
  }, [checkInDate, checkOutDate, editRow?.id]);
  const inventoryResource = useApiResource(loadInventory, [
    checkInDate,
    checkOutDate,
  ]);
  const roomTypes: RoomCategoryOption[] =
    inventoryResource.data?.roomTypes ?? storeCategories;
  const availableRoomsByType = useMemo(
    () => inventoryResource.data?.availableRoomsByType ?? {},
    [inventoryResource.data],
  );
  const allRoomsByType = useMemo(
    () => inventoryResource.data?.allRoomsByType ?? {},
    [inventoryResource.data],
  );

  // Requirements (Rooms list)
  const [overridePrice, setOverridePrice] = useState(false);
  const [overrideRoomTotal, setOverrideRoomTotal] = useState<number | null>(
    null,
  );
  const [roomRequirements, setRequirements] = useState<RoomRequirement[]>(() =>
    editRow?.roomLines?.length
      ? editRow.roomLines.map((line, index) => ({
        id: line.id,
        roomIndex: index + 1,
        roomTypeId: line.roomTypeId,
        category: line.roomTypeName ?? "",
        adults: line.adults ?? 1,
        children: line.children ?? 0,
        infant: line.infants ?? 0,
        roomId: line.roomId ?? null,
        roomNo: line.roomNumber ?? "",
        rate: Number(line.nightlyRate),
        ratePlan: line.ratePlanName ?? "Best Available Rates",
        mealPlan: line.mealPlanName ?? "",
        billingRoute: (line.billingRoute as RoomRequirement["billingRoute"] | null) ?? "Default",
        occupants: line.occupants?.length
          ? line.occupants.map((occupant) => ({
            ...occupant,
            role: occupant.role as RoomOccupant["role"],
          }))
          : [{ id: `occupant-${line.id}`, name: "", role: "Primary guest" as const }],
      }))
      : [
    {
      id: "req-1",
      roomIndex: 1,
      roomTypeId: draftCategory.id,
      category: draftCategory.name,
      adults: 2,
      children: 0,
      infant: 0,
      roomId: null,
      roomNo: initialDraft?.roomNumber ?? "",
      rate: draftCategory.baseRate,
      ratePlan: "Best Available Rates",
      mealPlan: "EP",
      billingRoute: "Default",
      occupants: [
        { id: "occupant-primary", name: "", role: "Primary guest" },
      ],
    },
  ]);

  // Resolve the physical room picked on the room calendar against live
  // availability. The calendar's room types are display-only and can differ
  // from inventory types, so the room number is the source of truth. Deriving
  // this keeps the prefill without writing state from an effect.
  const placedRequirements = useMemo(() => {
    const lookup = new Map<string, { roomId: string; typeId: string }>();
    for (const [typeId, rooms] of Object.entries(availableRoomsByType)) {
      for (const option of rooms) {
        lookup.set(option.roomNumber, { roomId: option.id, typeId });
      }
    }
    return roomRequirements.map((requirement) => {
      const match = requirement.roomNo
        ? lookup.get(requirement.roomNo)
        : undefined;
      if (!match) return requirement;
      if (
        match.roomId === requirement.roomId &&
        match.typeId === requirement.roomTypeId
      ) {
        return requirement;
      }
      const type = roomTypes.find((item) => item.id === match.typeId);
      return {
        ...requirement,
        roomTypeId: match.typeId,
        category: type?.name ?? requirement.category,
        // The booked rate stays unless the room is of another category
        rate: match.typeId === requirement.roomTypeId ? requirement.rate : (type?.baseRate ?? requirement.rate),
        roomId: match.roomId,
      };
    });
  }, [roomRequirements, availableRoomsByType, roomTypes]);

  // A room can only take a meal plan its category offers. A line already booked keeps what it was booked with.
  const resolvedRequirements = placedRequirements.map((room) => {
    const offered = roomTypes.find((type) => type.id === room.roomTypeId)?.mealPlans;
    const booked = editRow?.roomLines?.find((line) => line.id === room.id);
    const keepsBooked = booked?.roomTypeId === room.roomTypeId && (booked.mealPlanName ?? "") === room.mealPlan;
    if (!offered || keepsBooked || offered.includes(room.mealPlan)) return room;
    return { ...room, mealPlan: mealPlans.inOrder(offered)[0] ?? "" };
  });
  const bookingMealPlan = samePlanAllRooms
    ? (resolvedRequirements.find((room) => room.mealPlan)?.mealPlan ?? "")
    : mealPlan;
  // With one plan for all rooms, offer what every category has in common.
  const offeredLists = resolvedRequirements
    .map((room) => roomTypes.find((type) => type.id === room.roomTypeId)?.mealPlans ?? [])
    .filter((list) => list.length > 0);
  const inAll = (offeredLists[0] ?? []).filter((code) => offeredLists.every((list) => list.includes(code)));
  const sharedMealPlans = mealPlans.inOrder(inAll.length ? inAll : [...new Set(offeredLists.flat())]);
  const mealPlanChoicesFor = (roomTypeId: string) =>
    mealPlans
      .inOrder(roomTypes.find((type) => type.id === roomTypeId)?.mealPlans ?? [])
      .map((code) => ({ code, label: mealPlans.nameOf(code) }));

  // Sync nightly rates from the Rate Planner + Best Available Rates for the chosen stay dates & channel.
  const salesChannel = salesChannelFromBookingSource(bookingSource);
  const quoteRoomInputs = useMemo(
    () =>
      resolvedRequirements.map((room) => ({
        id: room.id,
        roomTypeId: room.roomTypeId,
        mealPlan: room.mealPlan,
        adults: room.adults,
        children: room.children,
      })),
    [resolvedRequirements],
  );
  const quoteSignature = JSON.stringify({
    isEdit,
    checkInDate,
    checkOutDate,
    salesChannel,
    rooms: quoteRoomInputs,
  });
  const loadStayQuote = useCallback(async () => {
    if (isEdit || quoteRoomInputs.every((r) => !r.roomTypeId)) return null;
    return rateManagementApi.quoteStay(requireActivePropertyId(), {
      checkIn: checkInDate,
      checkOut: checkOutDate,
      channel: salesChannel,
      rooms: quoteRoomInputs.map(({ roomTypeId, mealPlan: mp, adults, children }) => ({
        roomTypeId,
        mealPlan: mp,
        adults,
        children,
      })),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quoteSignature]);
  const stayQuoteResource = useApiResource(loadStayQuote, [quoteSignature]);

  const requirements = useMemo(() => {
    const quotedRooms = stayQuoteResource.data?.rooms;
    if (!quotedRooms || isEdit) return resolvedRequirements;
    return resolvedRequirements.map((room, idx) => {
      const q = quotedRooms[idx];
      if (!q || q.total <= 0) return room;
      return { ...room, rate: round2(q.averageNightlyRate) };
    });
  }, [resolvedRequirements, stayQuoteResource.data, isEdit]);

  // Billing Preferences
  const [billingPreferences, setBillingPreferences] =
    useState<BillingPreferences>({
      roomBillTo: (editRow?.billingPreferences?.roomBillTo as BillingPreferences["roomBillTo"] | undefined) ?? "To Guest",
      extrasBillTo: (editRow?.billingPreferences?.extrasBillTo as BillingPreferences["extrasBillTo"] | undefined) ?? "To Guest",
      billToCompany: editRow?.billingPreferences?.billToCompany ?? false,
      noPost: editRow?.billingPreferences?.noPost ?? false,
      companyName: editRow?.billingPreferences?.companyName ?? "",
      companyGst: editRow?.billingPreferences?.companyGst ?? "",
    });
  const [posAddons, setPosAddons] = useState<OutletAddonLine[]>(() =>
    (editRow?.pendingCharges ?? []).map((charge) => ({
      id: charge.id,
      catalogItemId: charge.id,
      outletId: charge.outletId,
      outletName: charge.outletName,
      name: charge.description,
      quantity: Number(charge.quantity),
      unitPrice: Number(charge.unitAmount),
      roomRequirementId: charge.roomLineId ?? editRow?.roomLines?.[0]?.id ?? "",
      billingRoute: (charge.billingRoute as OutletAddonLine["billingRoute"]) ?? "Default",
    })),
  );

  // Guest: either picked from the guest directory, or typed in as a new guest
  const [guestQuery, setGuestQuery] = useState("");
  const [guestModalOpen, setGuestModalOpen] = useState(false);
  const [guestSearchOpen, setGuestSearchOpen] = useState(false);
  const [additionalGuests, setAdditionalGuests] = useState<Guest[]>([]);
  const [guestName, setGuestName] = useState(existing?.guest?.name ?? "");
  const [primaryGuestId, setPrimaryGuestId] = useState<string | null>(existing?.guest?.id ?? null);
  const [guestContact, setGuestContact] = useState(existing?.guest?.phone ?? "");
  const [guestEmail, setGuestEmail] = useState(existing?.guest?.email ?? "");
  const trimmedGuestQuery = guestQuery.trim();
  // Debounced, and the previous results stay on screen until the new ones
  // arrive, so the dropdown does not flash between "Searching…" and the list.
  const [guestResults, setGuestResults] = useState<{
    query: string;
    data: Guest[];
    error: string | null;
  } | null>(null);
  useEffect(() => {
    if (!trimmedGuestQuery) return;
    let active = true;
    const timer = setTimeout(() => {
      guestApi
        .list(trimmedGuestQuery, 1, 6)
        .then((response) => {
          if (active) {
            setGuestResults({ query: trimmedGuestQuery, data: response.data.map(guestFromApi), error: null });
          }
        })
        .catch((cause: unknown) => {
          if (active) setGuestResults({ query: trimmedGuestQuery, data: [], error: displayError(cause) });
        });
    }, 250);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [trimmedGuestQuery]);
  const guestSearchSettled = guestResults?.query === trimmedGuestQuery;
  const guestSearchError = guestSearchSettled ? guestResults.error : null;
  const availableGuestMatches = (guestResults?.data ?? []).filter(
    (guest) => guest.id !== primaryGuestId && !additionalGuests.some((added) => added.id === guest.id),
  );

  // The primary guest is also the first occupant of the first room
  const syncPrimaryOccupantName = (name: string) =>
    setRequirements((previous) =>
      previous.map((room, index) =>
        index === 0
          ? {
            ...room,
            occupants: room.occupants.map((occupant, occupantIndex) =>
              occupantIndex === 0 ? { ...occupant, name } : occupant
            ),
          }
          : room
      )
    );

  const updateFirstRoomOccupants = (
    update: (occupants: RoomOccupant[]) => RoomOccupant[],
  ) =>
    setRequirements((previous) =>
      previous.map((room, index) =>
        index === 0 ? { ...room, occupants: update(room.occupants) } : room,
      ),
    );

  const addAdditionalGuest = (guest: Guest) => {
    if (guest.id === primaryGuestId || additionalGuests.some((g) => g.id === guest.id)) {
      toast.error("Guest already added", { detail: `${guest.name} is already on this reservation.` });
      return;
    }
    setAdditionalGuests((previous) => [...previous, guest]);
    updateFirstRoomOccupants((occupants) => [
      ...occupants,
      { id: `occupant-${guest.id}`, name: guest.name, role: "Family member" },
    ]);
    setGuestQuery("");
    setGuestSearchOpen(false);
  };

  const removeAdditionalGuest = (guestId: string) => {
    setAdditionalGuests((previous) => previous.filter((g) => g.id !== guestId));
    updateFirstRoomOccupants((occupants) =>
      occupants.filter((occupant) => occupant.id !== `occupant-${guestId}`),
    );
  };

  const selectGuest = (guest: Guest) => {
    if (primaryGuestId) {
      addAdditionalGuest(guest);
      return;
    }
    setPrimaryGuestId(guest.id);
    setGuestName(guest.name);
    setGuestContact(guest.phone);
    setGuestEmail(guest.email);
    syncPrimaryOccupantName(guest.name);
    setGuestQuery("");
    setGuestSearchOpen(false);
  };

  const clearGuest = () => {
    setPrimaryGuestId(null);
    setGuestName("");
    setGuestContact("");
    setGuestEmail("");
    syncPrimaryOccupantName("");
  };
  const [specialRequests, setSpecialRequests] = useState(
    editRow?.specialRequests ?? "",
  );

  // Payments & Financials
  const [paymentNotes, setPaymentNotes] = useState(
    editRow?.paymentNotes ?? "",
  );
  // Payments already on an edited booking are shown; only ones added on this screen are recorded on save.
  const existingPayments = useMemo(
    () =>
      (editRow?.pendingPayments ?? []).map((payment, index) => ({
        id: `paid-${index}`,
        method: payment.method,
        amount: Number(payment.amount),
        time: payment.recordedAt
          ? new Date(payment.recordedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
          : "",
        ref: payment.reference ?? "—",
      })),
    [editRow],
  );
  const [paymentsList, setPaymentsList] = useState<
    { id: string; method: string; amount: number; time: string; ref: string }[]
  >(existingPayments);
  const [discountAmount, setDiscountAmount] = useState(Number(editRow?.discountAmount ?? 0));

  // Front Desk Tasks & Checklist
  const [tasks, setTasks] = useState<FrontDeskTask[]>([]);
  const [newTaskInput, setNewTaskInput] = useState("");

  // Modal states
  const [collectModalOpen, setCollectModalOpen] = useState(false);
  const [collectAmount, setCollectAmount] = useState("");
  const [collectMethod, setCollectMethod] = useState<
    "UPI / QR" | "Credit Card" | "Debit Card" | "Cash" | "Bank Transfer"
  >("UPI / QR");
  const [collectRef, setCollectRef] = useState("");
  const [copiedCode, setCopiedCode] = useState(false);
  const [savingReservation, setSavingReservation] = useState(false);

  // Confirmation state
  const [confirmedBooking, setConfirmedBooking] = useState<{
    code: string;
    referenceId: string;
    total: number;
    guest: string;
    rooms: number;
    nights: number;
  } | null>(null);

  // Night calculation
  const nightsCount = useMemo(() => {
    try {
      const d1 = new Date(checkInDate);
      const d2 = new Date(checkOutDate);
      const diff = Math.ceil(
        (d2.getTime() - d1.getTime()) / (1000 * 60 * 60 * 24),
      );
      return Math.max(1, isNaN(diff) ? 1 : diff);
    } catch {
      return 1;
    }
  }, [checkInDate, checkOutDate]);

  // Financial calculations, done as the server does them so the total shown is the total that gets saved.
  const enteredRoomTotal = useMemo(
    () => round2(requirements.reduce((acc, r) => acc + round2(r.rate) * nightsCount, 0)),
    [requirements, nightsCount],
  );
  /** The nightly rate that is saved for a room: an overridden total is shared out in proportion. */
  const nightlyRateOf = useCallback(
    (rate: number) => {
      if (!overridePrice || overrideRoomTotal === null) return round2(rate);
      return round2(
        enteredRoomTotal > 0
          ? rate * (overrideRoomTotal / enteredRoomTotal)
          : overrideRoomTotal / Math.max(1, requirements.length * nightsCount),
      );
    },
    [overridePrice, overrideRoomTotal, enteredRoomTotal, requirements.length, nightsCount],
  );

  const priced = useMemo(() => {
    const discountChanged = discountAmount !== Number(editRow?.discountAmount ?? 0);
    const rooms = requirements.map((room) => {
      const nightlyMinor = Math.round(nightlyRateOf(room.rate) * 100);
      // A line already on the booking keeps its rate while its price and the discount stay as they were.
      const saved = editRow?.roomLines?.find((line) => line.id === room.id);
      const kept = saved && !discountChanged && Math.round(Number(saved.nightlyRate) * 100) === nightlyMinor;
      return { nightlyMinor, ratePercent: kept ? saved.taxRate : null };
    });
    const extras = posAddons.map((addon) => ({
      minor: Math.round(addon.quantity * addon.unitPrice * 100),
      ratePercent: editRow?.pendingCharges?.find(
        (charge) => charge.outletId === addon.outletId && charge.description === addon.name && Number(charge.unitAmount) === addon.unitPrice,
      )?.taxRate,
    }));
    const gross =
      rooms.reduce((sum, room) => sum + room.nightlyMinor * nightsCount, 0) + extras.reduce((sum, extra) => sum + extra.minor, 0);
    return priceBooking({
      nights: nightsCount,
      rooms,
      extras,
      discountMinor: Math.min(Math.round(discountAmount * 100), gross),
      rules: taxRules,
    });
  }, [requirements, posAddons, nightsCount, discountAmount, editRow, nightlyRateOf, taxRules]);

  const roomCharges = priced.roomMinor / 100;
  const addonSubtotal = priced.extrasMinor / 100;
  const bookingSubtotal = (priced.roomMinor + priced.extrasMinor) / 100;
  const subTotal = Math.max(0, round2(bookingSubtotal - discountAmount));
  const taxAmount = priced.taxMinor / 100;
  const totalBill = priced.totalMinor / 100;
  const totalPaid = paymentsList.reduce((acc, p) => acc + p.amount, 0);
  /** Restaurant bills and other charges on the folio, which this form does not list but the guest owes. */
  const folioCharges = Number(editRow?.folioCharges ?? 0);
  const amountDue = round2(totalBill + folioCharges);
  const outstanding = Math.max(0, round2(amountDue - totalPaid));
  const roomTax = priced.charges.reduce((sum, charge) => sum + (charge.kind === "ROOM" ? charge.taxMinor : 0), 0) / 100;
  const taxRatesLabel = [...new Set(priced.charges.map((charge) => charge.taxRate))].sort((a, b) => a - b).map((rate) => `${rate}%`).join(" / ");

  const totalsByRoute = useMemo(() => {
    const totals: Record<string, number> = {};
    const resolveRoute = (route: string, fallback: string) =>
      route === "Default" ? fallback : route;
    for (const charge of priced.charges) {
      const addon = charge.kind === "EXTRA" ? posAddons[charge.index] : undefined;
      const route = !addon
        ? resolveRoute(requirements[charge.index].billingRoute, billingPreferences.roomBillTo)
        : billingPreferences.noPost
          ? "Direct Settlement"
          : resolveRoute(addon.billingRoute, billingPreferences.extrasBillTo);
      totals[route] = (totals[route] ?? 0) + charge.amountMinor - charge.discountMinor + charge.taxMinor;
    }
    const split = Object.entries(totals).map(([route, minor]) => [route, Math.round(minor / 100)] as const);
    if (split.length > 0) {
      const last = split.length - 1;
      split[last] = [split[last][0], round2(split[last][1] + totalBill - split.reduce((sum, [, amount]) => sum + amount, 0))];
    }
    return Object.fromEntries(split);
  }, [priced, requirements, posAddons, billingPreferences, totalBill]);

  const formatDisplayDate = (dStr: string) => {
    const parsed = new Date(`${dStr.slice(0, 10)}T00:00:00`);
    const date = isNaN(parsed.getTime()) ? new Date() : parsed;
    const day = date.getDate();
    const month = date
      .toLocaleString("en-US", { month: "short" })
      .toUpperCase();
    const year = date.getFullYear();
    const weekday = date.toLocaleString("en-US", { weekday: "short" });
    return {
      day: String(day).padStart(2, "0"),
      month,
      year,
      weekday,
    };
  };

  const inDate = formatDisplayDate(checkInDate);
  const outDate = formatDisplayDate(checkOutDate);

  const handleAddRoom = () => {
    const nextIdx = requirements.length + 1;
    const defaultType =
      requirements[requirements.length - 1]?.roomTypeId ?? roomTypes[0]?.id ?? "";
    const category =
      roomTypes.find((item) => item.id === defaultType) ??
      roomTypes[0] ??
      NO_ROOM_CATEGORY;
    const newReq: RoomRequirement = {
      id: `req-${Date.now()}`,
      roomIndex: nextIdx,
      roomTypeId: category.id,
      category: category.name,
      adults: 2,
      children: 0,
      infant: 0,
      roomId: null,
      roomNo: "",
      rate: category.baseRate,
      ratePlan,
      mealPlan,
      billingRoute: "Default",
      occupants: [
        { id: `occupant-${Date.now()}`, name: "", role: "Family member" },
      ],
    };
    setRequirements((prev) => [...prev, newReq]);
    toast.success("Room Added", {
      detail: `Room ${nextIdx} (${category.name}) added to requirements.`,
    });
  };

  const handleRemoveRoom = (id: string) => {
    if (requirements.length <= 1) {
      toast.warning("Minimum Required", {
        detail: "At least one room requirement must remain.",
      });
      return;
    }
    const remaining = requirements.filter((room) => room.id !== id);
    setRequirements(
      remaining.map((room, index) => ({ ...room, roomIndex: index + 1 })),
    );
    setPosAddons((previous) =>
      previous.map((addon) =>
        addon.roomRequirementId === id
          ? { ...addon, roomRequirementId: remaining[0].id }
          : addon,
      ),
    );
    toast.info("Room Removed", {
      detail: "Room requirement removed from folio.",
    });
  };

  const handleUpdateRequirement = (
    id: string,
    updates: Partial<RoomRequirement>,
  ) => {
    setRequirements((prev) =>
      prev.map((room) => (room.id === id ? { ...room, ...updates } : room)),
    );
  };

  const handleAddAddon = (item: OutletCatalogItem) => {
    const firstRoom = requirements[0];
    if (!firstRoom) return;
    setPosAddons((previous) => [
      ...previous,
      {
        id: `addon-${Date.now()}`,
        catalogItemId: item.id,
        outletId: item.outletId,
        outletName: item.outletName,
        name: item.name,
        quantity: 1,
        unitPrice: item.unitPrice,
        roomRequirementId: firstRoom.id,
        billingRoute: "Default",
      },
    ]);
  };

  const handleUpdateAddon = (id: string, updates: Partial<OutletAddonLine>) => {
    setPosAddons((previous) =>
      previous.map((addon) =>
        addon.id === id ? { ...addon, ...updates } : addon,
      ),
    );
    if (updates.billingRoute === "To Company")
      setBillingPreferences((previous) => ({
        ...previous,
        billToCompany: true,
      }));
  };

  const handleToggleTask = (id: string) => {
    setTasks((prev) =>
      prev.map((t) => (t.id === id ? { ...t, done: !t.done } : t)),
    );
  };

  const handleAddTask = () => {
    if (!newTaskInput.trim()) return;
    setTasks((prev) => [
      ...prev,
      {
        id: `t-${Date.now()}`,
        text: newTaskInput.trim(),
        done: false,
        priority: "medium",
      },
    ]);
    setNewTaskInput("");
    toast.success("Task Added", { detail: "Front desk task recorded." });
  };

  const handleRecordPayment = () => {
    const amt = parseFloat(collectAmount);
    if (!amt || amt <= 0) {
      toast.error("Invalid Amount", {
        detail: "Please specify an amount greater than ₹0.",
      });
      return;
    }
    const newPayment = {
      id: `pay-${Date.now()}`,
      method: collectMethod,
      amount: amt,
      time: new Date().toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      }),
      ref: collectRef.trim(),
    };
    setPaymentsList((prev) => [...prev, newPayment]);
    setCollectModalOpen(false);
    setCollectRef("");
    toast.success("Payment Recorded", {
      detail: `₹${amt.toLocaleString("en-IN")} via ${collectMethod}`,
    });
  };

  // An edited booking keeps its own dates; someone who may allow exceptions can enter a past stay.
  const earliestDay = editRow || can("stay.override") ? undefined : todayIso();
  /** A rule this person may go past with a reason, such as a price below the limit. */
  const [allowing, setAllowing] = useState<{ problem: string; withEmail: boolean } | null>(null);
  const handleConfirmReservation = async (withEmail = false, overrideReason?: string) => {
    if (!guestName.trim()) {
      toast.error("Guest Name Required", {
        detail: "Please provide guest name before confirming.",
      });
      return;
    }
    if (!guestContact.trim()) {
      toast.error("Guest Phone Required", {
        detail: "Please provide a contact phone number before confirming.",
      });
      return;
    }
    if (
      new Date(`${checkOutDate}T00:00:00`).getTime() <=
      new Date(`${checkInDate}T00:00:00`).getTime()
    ) {
      toast.error("Invalid Stay Dates", {
        detail: "Check-out must be after check-in.",
      });
      return;
    }
    if (inventoryResource.loading) {
      toast.info("Inventory Loading", {
        detail: "Please wait until room availability has loaded.",
      });
      return;
    }
    if (!isEdit && !(overridePrice && overrideRoomTotal !== null) && requirements.some((room) => room.rate <= 0)) {
      toast.error("No Room Rate", {
        detail: "No price is set for this room and these dates. Set it in Rate Management, or use Override Price.",
      });
      return;
    }
    const roomIds = requirements.map((room) => room.roomId).filter(Boolean);
    if (new Set(roomIds).size !== roomIds.length) {
      toast.error("Room Assigned Twice", {
        detail: "Each reservation room must use a different physical room.",
      });
      return;
    }
    // Rooms left on Auto-assign take the first free room of their category that no other line has taken
    // The waitlist keeps no room, so it is open when the room type is full.
    const waits = !isEdit && bookingType === "Waitlist" && isServerProperty(requireActivePropertyId());
    const takenRoomIds = new Set(roomIds);
    const resolvedRequirements: RoomRequirement[] = [];
    for (const room of requirements) {
      if (room.roomId) {
        resolvedRequirements.push(room);
        continue;
      }
      const free = (availableRoomsByType[room.roomTypeId] ?? []).find(
        (option) => !takenRoomIds.has(option.id),
      );
      if (!free && waits) {
        resolvedRequirements.push(room);
        continue;
      }
      if (!free) {
        toast.error("No Room Available", {
          detail: `No free ${room.category} room is left for Room ${room.roomIndex}. Pick a room number or change its category.`,
        });
        return;
      }
      takenRoomIds.add(free.id);
      resolvedRequirements.push({ ...room, roomId: free.id, roomNo: free.roomNumber });
    }
    setSavingReservation(true);
    try {
      let guestId = primaryGuestId;
      if (!guestId) {
        const nameParts = guestName.trim().split(/\s+/);
        const createdGuest = await guestApi.create({
          firstName: nameParts.shift() ?? "Guest",
          lastName: nameParts.join(" "),
          email: guestEmail.trim() || null,
          phone: guestContact.trim() || null,
          companyName: billingPreferences.companyName || null,
        });
        guestId = createdGuest.id;
        setPrimaryGuestId(guestId);
      }

      const persistedRooms: ReservationRoomRow[] = resolvedRequirements.map((room) => {
        const baseRate = nightlyRateOf(room.rate);
        return {
          id: room.id,
          roomTypeId: room.roomTypeId,
          roomId: room.roomId,
          roomNumber: room.roomNo || null,
          roomTypeName: room.category,
          baseRate: String(baseRate),
          nightlyRate: String(baseRate),
          ratePlanName: samePlanAllRooms ? ratePlan : room.ratePlan,
          adults: room.adults,
          children: room.children,
          infants: room.infant,
          mealPlanName: room.mealPlan,
          billingRoute:
            room.billingRoute === "Default"
              ? billingPreferences.roomBillTo
              : room.billingRoute,
          occupants: room.occupants,
        };
      });
      const persistedAddons = posAddons.map((addon) => {
        const room =
          resolvedRequirements.find(
            (candidate) => candidate.id === addon.roomRequirementId,
          ) ?? resolvedRequirements[0];
        const route = billingPreferences.noPost
          ? "Direct Settlement"
          : addon.billingRoute === "Default"
            ? billingPreferences.extrasBillTo
            : addon.billingRoute;
        return {
          id: addon.id,
          outletId: addon.outletId,
          outletName: addon.outletName,
          description: addon.name,
          quantity: String(addon.quantity),
          unitAmount: String(addon.unitPrice),
          billingRoute: route,
          roomLineId: room.id,
          roomNumber: room.roomNo || null,
          postToFolio:
            !billingPreferences.noPost && route !== "Direct Settlement",
        };
      });
      const pendingPayments: ReservationPendingPaymentRow[] = paymentsList.map(
        (payment) => ({
          amount: String(payment.amount),
          method: payment.method,
          reference: payment.ref,
        }),
      );
      if (editRow) {
        const datesChanged =
          checkInDate !== editRow.checkInDate.slice(0, 10) ||
          checkOutDate !== editRow.checkOutDate.slice(0, 10);
        const firm = bookingType === "Confirmed" || bookingType === "Guaranteed";
        await reservationApi.update(editRow.id, {
          version: editRow.version,
          overrideReason,
          ...(datesChanged ? { checkInDate, checkOutDate } : {}),
          ...(editRow.status === "DRAFT" && firm ? { status: "CONFIRMED" } : {}),
          primaryGuestId: guestId,
          guestName: guestName.trim(),
          source: bookingSource,
          sourceType,
          sourceContactNumber: sourceContactNumber.trim() || null,
          externalReferenceId: externalReferenceId.trim() || null,
          bookingCategory,
          bookingType,
          samePlan: samePlanAllRooms,
          ratePlan,
          mealPlan: bookingMealPlan,
          paymentNotes: paymentNotes.trim() || null,
          checkInTime,
          checkOutTime,
          specialRequests: specialRequests.trim() || null,
          roomLines: persistedRooms,
          pendingCharges: persistedAddons,
          discountAmount: String(discountAmount),
          billingPreferences: {
            roomBillTo: billingPreferences.roomBillTo,
            extrasBillTo: billingPreferences.extrasBillTo,
            billToCompany: billingPreferences.billToCompany,
            noPost: billingPreferences.noPost,
            companyName: billingPreferences.companyName || undefined,
            companyGst: billingPreferences.companyGst || undefined,
          },
        });
        // Payments taken on this screen are recorded after the edit, against the new total
        for (const [index, payment] of pendingPayments.slice(existingPayments.length).entries()) {
          await reservationApi.addPayment(editRow.id, {
            amount: payment.amount,
            method: payment.method,
            reference: payment.reference ?? undefined,
            key: `${idempotencyKey.current}:${index}`,
          });
        }
        rememberSavedBooking({ id: editRow.id, checkIn: checkInDate });
        toast.success("Reservation Updated", {
          detail: `${guestName} · Booking ID ${editRow.bookingCode}`,
        });
        go(isServerProperty(requireActivePropertyId()) ? { view: "booking", focusId: editRow.id } : { view: "reservations" });
        return;
      }
      const saved = await reservationApi.create({
        overrideReason,
        externalReferenceId: externalReferenceId.trim() || null,
        status:
          bookingType === "Confirmed" || bookingType === "Guaranteed"
            ? "CONFIRMED"
            : "DRAFT",
        source: bookingSource,
        sourceType,
        sourceContactNumber: sourceContactNumber.trim() || null,
        bookingCategory,
        // The booking's other choices, kept in the reservations table.
        bookingType,
        samePlan: samePlanAllRooms,
        ratePlan,
        mealPlan: bookingMealPlan,
        paymentNotes: paymentNotes.trim() || null,
        tasks: tasks.map((task) => ({ text: task.text, done: task.done, priority: task.priority })),
        primaryGuestId: guestId,
        checkInDate,
        checkOutDate,
        checkInTime,
        checkOutTime,
        adults: persistedRooms.reduce(
          (sum, room) => sum + Number(room.adults ?? 0),
          0,
        ),
        children: persistedRooms.reduce(
          (sum, room) => sum + Number(room.children ?? 0),
          0,
        ),
        infants: persistedRooms.reduce(
          (sum, room) => sum + Number(room.infants ?? 0),
          0,
        ),
        roomLines: persistedRooms,
        pendingCharges: persistedAddons,
        pendingPayments,
        discountAmount: String(discountAmount),
        billingPreferences,
        specialRequests,
        internalNotes: [
          sourceType && `Booking mode: ${sourceType}`,
          paymentNotes,
          ...tasks.map((task) => `${task.done ? "[x]" : "[ ]"} ${task.text}`),
        ]
          .filter(Boolean)
          .join("\n"),
      }, idempotencyKey.current);
      idempotencyKey.current = newIdempotencyKey("reservation");
      rememberSavedBooking({ id: saved.id, checkIn: checkInDate });
      const code = saved.bookingCode;
      setBookingId(code);
      setConfirmedBooking({
        code,
        referenceId: externalReferenceId.trim(),
        total: totalBill,
        guest: guestName,
        rooms: requirements.length,
        nights: nightsCount,
      });
      toast.success("Reservation Confirmed", {
        detail: `${guestName} · Booking ID ${code}${externalReferenceId.trim() ? ` · Ref ${externalReferenceId.trim()}` : ""} ${withEmail ? "· Email was not sent: email delivery is not set up yet" : ""}`,
      });
    } catch (error) {
      const refusal = displayError(error);
      if (needsReason(refusal)) {
        setAllowing({ problem: withoutHint(refusal), withEmail });
        return;
      }
      toast.error("Reservation Not Saved", {
        detail:
          error instanceof Error
            ? error.message
            : "Please check the booking details and try again.",
      });
    } finally {
      setSavingReservation(false);
    }
  };

  const handleCopyCode = () => {
    if (!bookingId) return;
    navigator.clipboard.writeText(bookingId);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
    toast.info("Copied", { detail: "Booking ID copied to clipboard." });
  };

  // SUCCESS CONFIRMATION SCREEN
  if (confirmedBooking) {
    return (
      <div className="max-w-4xl mx-auto py-8 px-4 text-ink font-sans">
        <div className="bg-surface rounded-3xl border border-border/90 shadow-md p-6 md:p-10 text-center relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-2 bg-gradient-to-r from-success-text via-[var(--color-primary)] to-success-border" />

          <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-2xl bg-success-bg text-success-text shadow-sm border border-success-border mb-5">
            <Lucide.CheckCircle2 size={44} />
          </div>

          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-success-bg border border-success-border text-success-text text-label font-bold mb-3 uppercase tracking-wider">
            <Lucide.ShieldCheck size={14} />
            Folio Verified & Confirmed
          </div>

          <h2 className="text-disp2 font-extrabold tracking-tight text-ink">
            Booking ID #{confirmedBooking.code}
          </h2>
          {confirmedBooking.referenceId && (
            <p className="mt-1 text-label text-ink-secondary">
              Reference ID:{" "}
              <span className="font-mono font-semibold text-ink">
                {confirmedBooking.referenceId}
              </span>
            </p>
          )}
          <p className="max-w-lg mx-auto text-label text-ink-secondary mt-2">
            Reservation successfully saved for{" "}
            <strong className="text-ink">{confirmedBooking.guest}</strong>. Room
            lines, billing routes, add-ons, and payments are saved to the PMS.
          </p>

          {/* Quick Summary Grid */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 max-w-2xl mx-auto mt-6 text-left">
            <div className="p-3.5 rounded-xl border border-divider bg-page/70">
              <span className="block text-micro font-bold text-ink-muted uppercase">
                Check-in
              </span>
              <span className="text-label font-bold text-ink mt-0.5 block">
                {checkInDate}
              </span>
              <span className="text-micro text-ink-secondary">
                {checkInTime} hrs
              </span>
            </div>
            <div className="p-3.5 rounded-xl border border-divider bg-page/70">
              <span className="block text-micro font-bold text-ink-muted uppercase">
                Check-out
              </span>
              <span className="text-label font-bold text-ink mt-0.5 block">
                {checkOutDate}
              </span>
              <span className="text-micro text-ink-secondary">
                {checkOutTime} hrs
              </span>
            </div>
            <div className="p-3.5 rounded-xl border border-divider bg-page/70">
              <span className="block text-micro font-bold text-ink-muted uppercase">
                Allotment
              </span>
              <span className="text-label font-bold text-ink mt-0.5 block">
                {confirmedBooking.rooms} Room(s)
              </span>
              <span className="text-micro text-ink-secondary">
                {confirmedBooking.nights} Night(s)
              </span>
            </div>
            <div className="p-3.5 rounded-xl border border-divider bg-page/70">
              <span className="block text-micro font-bold text-ink-muted uppercase">
                Total Bill
              </span>
              <span className="text-label font-bold text-success-text font-mono mt-0.5 block">
                ₹{confirmedBooking.total.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
              <span className="text-micro text-ink-secondary font-semibold">
                {outstanding === 0
                  ? "Fully Settled"
                  : `₹${outstanding.toLocaleString("en-IN")} Due`}
              </span>
            </div>
          </div>

          {/* Actions */}
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold bg-[var(--color-primary)] hover:opacity-95 text-white shadow-sm transition-all text-label cursor-pointer"
              onClick={() => go({ view: "reservations" })}
            >
              <Lucide.CalendarDays size={15} />
              <span>View All Reservations</span>
            </button>
            <button
              type="button"
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl font-semibold border border-border bg-surface hover:bg-page text-ink shadow-xs transition-colors text-label cursor-pointer"
              onClick={() => window.print()}
            >
              <Lucide.Printer size={15} className="text-ink-secondary" />
              <span>Print Registration Slip</span>
            </button>
            <button
              type="button"
              className="px-4 py-2.5 rounded-xl font-semibold border border-border bg-surface hover:bg-page text-ink shadow-xs transition-colors text-label cursor-pointer"
              onClick={() => {
                setConfirmedBooking(null);
                setBookingId("");
                setExternalReferenceId("");
                setSourceContactNumber("");
              }}
            >
              Create Another Booking
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="pms-page">
      {roomTypes.length === 0 && (
        <div className="flex items-center gap-2 rounded-xl border border-warning-border bg-warning-bg p-3 text-label text-warning-text">
          <Lucide.AlertTriangle size={16} />
          <span>
            This property has no bookable rooms yet. Add rooms and a floor plan in Room Settings before taking
            reservations.
          </span>
        </div>
      )}
      {viewOnly && editRow ? (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-info-border bg-info-bg px-4 py-3 text-body text-info-text" role="status">
          <Lucide.Eye size={16} aria-hidden="true" />
          <span className="min-w-0 flex-1">Viewing booking {editRow.bookingCode}. Use Edit booking to change its details.</span>
          <StatusPill status={bookingStatus} />
        </div>
      ) : null}
      {/* ================= 4-COLUMN MASTER WORKBENCH ================= */}
      <div className="grid grid-cols-1 gap-4 items-start lg:max-[1279px]:grid-cols-[minmax(280px,320px)_minmax(0,1fr)] xl:grid-cols-[minmax(240px,3fr)_minmax(0,5fr)_minmax(32px,1fr)_minmax(240px,3fr)]">
        {/* ================= LEFT COLUMN: LUXURY FOLIO BOARDING TICKET ================= */}
        <div inert={viewOnly} className="flex min-w-0 flex-col rounded-3xl border border-border/90 bg-surface shadow-sm overflow-hidden lg:max-[1279px]:col-start-1 lg:row-start-1 xl:col-start-1 xl:row-start-1 xl:sticky xl:top-6 xl:self-start">
          {/* Top Boarding Pass Header Strip */}
          <div className="bg-gradient-to-r from-primary via-primary-hover to-dark-accent p-3 md:p-4 text-primary-foreground border-b border-dark-accent lg:sticky lg:top-0 lg:z-10">
            <div className="grid grid-cols-2 gap-2 md:gap-3">
              <div className="min-w-0 border-r border-primary-foreground/25 pr-2 md:pr-3">
                <span className="block text-micro font-bold tracking-wider text-primary-foreground/75 uppercase">
                  BOOKING ID
                </span>
                <div className="mt-0.5 md:mt-1 flex min-w-0 items-center justify-between gap-1">
                  <span
                    className="min-w-0 truncate text-label font-bold font-mono"
                    title={bookingId || "Auto on save"}
                  >
                    {bookingId || "Auto on save"}
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyCode}
                    disabled={!bookingId}
                    className="flex-none text-primary-foreground/70 transition-colors hover:text-primary-foreground disabled:cursor-not-allowed disabled:opacity-40 p-0.5"
                    title="Copy Booking ID"
                    aria-label="Copy Booking ID"
                  >
                    {copiedCode ? (
                      <Lucide.Check
                        size={12}
                        className="text-success-foreground shrink-0"
                      />
                    ) : (
                      <Lucide.Copy size={12} className="shrink-0" />
                    )}
                  </button>
                </div>
              </div>
              <div className="min-w-0 pl-1 md:pl-0">
                <span className="block text-micro font-bold tracking-wider text-primary-foreground/75 uppercase">
                  REFERENCE ID
                </span>
                <span
                  className="mt-0.5 md:mt-1 block truncate text-label font-bold font-mono"
                  title={externalReferenceId || "No external reference"}
                >
                  {externalReferenceId || "—"}
                </span>
              </div>
            </div>
          </div>

          {/* Ticket Body with Notched Perforations */}
          <div className="relative flex flex-col gap-3.5 md:gap-4 p-3 md:p-4 min-[1440px]:p-5">
            {/* Elegant Calendar Journey Tile */}
            <div className="bg-gradient-to-b from-page to-surface rounded-2xl border border-border/80 p-2.5 md:p-3 min-[1440px]:p-4 shadow-2xs">
              <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 text-center">
                {/* Check In */}
                <div className="text-left min-w-0">
                  <span className="text-micro font-bold text-ink-muted uppercase tracking-wider whitespace-nowrap block">
                    CHECK-IN
                  </span>
                  <div className="flex items-baseline gap-1 mt-0.5">
                    <span className="text-disp2 font-black text-ink leading-none">
                      {inDate.day}
                    </span>
                    <span className="text-micro font-bold text-ink-secondary uppercase">
                      {inDate.month}
                    </span>
                  </div>
                  <span className="text-micro font-semibold text-ink-muted mt-1 block truncate">
                    {inDate.weekday} · {checkInTime}
                  </span>
                </div>

                {/* Duration Badge with line */}
                <div className="flex min-w-[72px] flex-col items-center px-1">
                  <div className="flex items-center gap-1 whitespace-nowrap rounded-full border border-border bg-surface px-1.5 md:px-2 py-0.5 md:py-1 text-micro font-bold text-ink shadow-2xs">
                    <Lucide.Moon size={10} className="text-primary shrink-0" />
                    <span className="truncate">
                      {nightsCount} {nightsCount === 1 ? "Night" : "Nights"}
                    </span>
                  </div>
                  <div className="w-full relative flex items-center justify-center my-1 md:my-1.5">
                    <div className="w-full border-t border-dashed border-ink-disabled" />
                    <Lucide.BedDouble
                      size={12}
                      className="text-ink-muted absolute bg-surface px-0.5"
                    />
                  </div>
                  <span className="text-micro text-ink-muted font-medium">
                    Allotment
                  </span>
                </div>

                {/* Check Out */}
                <div className="text-right min-w-0">
                  <span className="text-micro font-bold text-ink-muted uppercase tracking-wider whitespace-nowrap block">
                    CHECK-OUT
                  </span>
                  <div className="flex items-baseline justify-end gap-1 mt-0.5">
                    <span className="text-disp2 font-black text-ink leading-none">
                      {outDate.day}
                    </span>
                    <span className="text-micro font-bold text-ink-secondary uppercase">
                      {outDate.month}
                    </span>
                  </div>
                  <span className="text-micro font-semibold text-ink-muted mt-1 block truncate">
                    {outDate.weekday} · {checkOutTime}
                  </span>
                </div>
              </div>
            </div>

            <p
              className="break-words text-label font-semibold tracking-wide text-ink-secondary"
              aria-label="Room summary"
            >
              {requirements.length}-
              {Array.from(
                new Set(requirements.map((room) => room.category)),
              ).join("+")}
              {requirements.some((room) => room.mealPlan) &&
                `-${Array.from(new Set(requirements.map((room) => room.mealPlan).filter(Boolean))).join("+")}`}{" "}
              × {nightsCount}
            </p>

            {/* Guest Profile Chip with Confirmed Stamp Overlay */}
            {guestName.trim() && (
            <div className="relative flex items-center justify-between gap-2 rounded-xl border border-divider bg-surface p-2.5 md:p-3 shadow-2xs">
              <div className="flex min-w-0 flex-1 items-center gap-2 md:gap-2.5 relative z-10">
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--color-primary)] text-white font-bold text-label shrink-0 shadow-2xs">
                  {guestName.trim().charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="truncate text-label font-bold text-ink" title={guestName}>
                      {guestName}
                    </span>
                  </div>
                  <span className="text-micro text-ink-secondary font-medium truncate block">
                    {guestContact || "No contact"}
                  </span>
                </div>
              </div>
              <a
                href={`tel:${guestContact}`}
                className="relative z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-border text-ink-secondary hover:bg-page transition-colors"
                title="Call Guest"
              >
                <Lucide.Phone size={13} />
              </a>

              {/* Confirmed front desk stamp: sits half inside and half over the top edge of the guest chip */}
              <div
                className="pointer-events-none absolute -top-3 right-8 md:right-10 flex items-center justify-center select-none z-20 opacity-60"
                aria-hidden="true"
              >
                <div className="relative inline-flex items-center justify-center p-1 rounded-full border-2 border-dashed border-success-text bg-success-bg/25 rotate-[-12deg]">
                  <div className="flex flex-col h-13 w-13 items-center justify-center rounded-full border-2 border-success-text text-success-text text-center">
                    <Lucide.ShieldCheck size={13} className="text-success-text" />
                    <span className="font-black text-micro uppercase tracking-wider mt-0.5 leading-none">{editRow ? bookingStatus : "Confirmed"}</span>
                    <span className="text-micro font-bold text-success-text/90 font-mono mt-0.5">FRONT DESK</span>
                  </div>
                </div>
              </div>

            </div>
            )}

                        {/* Receipt-style bill summary */}
            <div className="border-y border-divider py-2.5 md:py-3">
              <div className="grid grid-cols-2 divide-x divide-divider">
                <div className="pr-3 min-w-0">
                  <span className="block text-micro font-bold uppercase tracking-wider text-ink-muted">
                    Total Bill
                  </span>
                  <span className="mt-1 block text-title font-extrabold font-mono text-ink truncate">
                    ₹{amountDue.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </span>
                </div>
                <div className="pl-3 min-w-0">
                  <span className="block text-micro font-bold uppercase tracking-wider text-ink-muted">
                    Outstanding
                  </span>
                  <div className="mt-1 flex items-center gap-1.5 min-w-0">
                    <span
                      className={`text-title font-extrabold font-mono truncate ${outstanding > 0 ? "text-warning-text" : "text-success-text"}`}
                    >
                      ₹{outstanding.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                    {outstanding > 0 ? (
                      <button
                        type="button"
                        onClick={() => {
                          setCollectAmount(String(outstanding));
                          setCollectModalOpen(true);
                        }}
                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-warning-text hover:bg-warning-bg"
                        title="e-Collect payment"
                        aria-label="e-Collect payment"
                      >
                        <Lucide.Banknote size={14} />
                      </button>
                    ) : (
                      <Lucide.Check
                        size={14}
                        className="text-success-text shrink-0"
                        aria-label="Paid in full"
                      />
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Quick Tile Buttons Footer - 4 buttons in 1 compact row */}
            <div className="grid grid-cols-4 gap-1 md:gap-1.5 pt-2 border-t border-divider text-center">
              <button
                type="button"
                className="flex flex-col items-center justify-center py-1.5 px-0.5 rounded-xl border border-border/80 hover:bg-page text-ink-secondary transition-colors shadow-2xs cursor-pointer group min-w-0"
                title="Direct Phone Booking"
              >
                <Lucide.PhoneCall
                  size={13}
                  className="text-ink-secondary group-hover:text-[var(--color-primary)] transition-colors shrink-0"
                />
                <span className="text-micro font-bold mt-1 text-ink truncate w-full">
                  DIRECT
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setCollectAmount(String(outstanding));
                  setCollectModalOpen(true);
                }}
                className="flex flex-col items-center justify-center py-1.5 px-0.5 rounded-xl border border-border/80 hover:bg-page text-ink-secondary transition-colors shadow-2xs cursor-pointer group min-w-0"
                title="Collect Payment"
              >
                <Lucide.Banknote size={13} className="text-warning-text shrink-0" />
                <span className="text-micro font-bold mt-1 text-ink truncate w-full">
                  ₹ PAY
                </span>
              </button>
              <button
                type="button"
                className="flex flex-col items-center justify-center py-1.5 px-0.5 rounded-xl border border-border/80 hover:bg-page text-ink-secondary transition-colors shadow-2xs cursor-pointer group min-w-0"
                title="Assigned Rooms"
              >
                <Lucide.BedDouble size={13} className="text-primary shrink-0" />
                <span className="text-micro font-bold mt-1 text-ink truncate w-full">
                  ROOMS
                </span>
              </button>
              <button
                type="button"
                className="flex flex-col items-center justify-center py-1.5 px-0.5 rounded-xl border border-border/80 hover:bg-page text-ink-secondary transition-colors shadow-2xs cursor-pointer group min-w-0"
                title="Guest ID Verification"
              >
                <Lucide.CreditCard size={13} className="text-success-text shrink-0" />
                <span className="text-micro font-bold mt-1 text-ink truncate w-full">
                  ID / CARD
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* ================= CENTER COLUMN: REFINED WORKBENCH & INTAKE CONSOLE ================= */}
        <div inert={viewOnly} className="@container flex flex-col gap-4 min-w-0 lg:max-[1279px]:col-start-2 lg:row-start-1 lg:max-[1279px]:row-span-2 xl:col-start-2 xl:row-start-1 xl:row-span-1">
          {/* Sub Navigation Segmented Tabs */}
          <div className="flex w-full max-w-full items-center gap-1.5 overflow-x-auto p-1 bg-muted-surface/80 rounded-2xl border border-border/80 md:w-fit">
            <button
              type="button"
              onClick={() => setActiveTab("general")}
              className={`flex flex-1 md:flex-none min-h-[40px] items-center justify-center gap-1.5 whitespace-normal md:whitespace-nowrap text-center leading-tight px-3 md:px-4 py-2 text-label font-bold rounded-xl transition-all cursor-pointer ${activeTab === "general"
                ? "bg-surface text-ink shadow-sm border border-border/60"
                : "text-ink-secondary hover:text-ink"
                }`}
            >
              <Lucide.FileText
                size={13}
                className={
                  activeTab === "general"
                    ? "text-[var(--color-primary)]"
                    : "text-ink-muted"
                }
              />
              <span>General Reservation</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("outlet")}
              className={`flex flex-1 md:flex-none min-h-[40px] items-center justify-center gap-1.5 whitespace-normal md:whitespace-nowrap text-center leading-tight px-3 md:px-4 py-2 text-label font-bold rounded-xl transition-all cursor-pointer ${activeTab === "outlet"
                ? "bg-surface text-ink shadow-sm border border-border/60"
                : "text-ink-secondary hover:text-ink"
                }`}
            >
              <Lucide.Receipt
                size={13}
                className={
                  activeTab === "outlet"
                    ? "text-[var(--color-primary)]"
                    : "text-ink-muted"
                }
              />
              <span>+ Outlet / POS Addons</span>
            </button>
          </div>

          {activeTab === "general" && (
            <div className="flex flex-col gap-4">
              {/* SECTION 1: BOOKING PARAMETERS & DETAILS */}
              <section className="min-w-0 bg-surface rounded-2xl md:rounded-3xl border border-border/80 p-4 md:p-5 min-[1440px]:p-6 shadow-xs flex flex-col gap-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-divider pb-3">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-tr from-primary to-dark-accent text-white font-bold text-label shadow-xs shadow-primary/20">
                      1
                    </span>
                    <div>
                      <h2 className="text-title font-bold text-ink-secondary tracking-tight">
                        Booking Details & Rate Plan
                      </h2>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-micro font-bold text-ink-muted uppercase tracking-wider">
                      Status:
                    </span>
                    {editRow && !["DRAFT", "CONFIRMED"].includes(editRow.status) ? <StatusPill status={bookingStatus} /> : <select
                      value={bookingType}
                      onChange={(e) => setBookingType(e.target.value)}
                      className="pms-input w-auto min-h-[34px] md:min-h-[32px] px-2.5 py-1 text-label font-semibold cursor-pointer"
                    >
                      <option value="Confirmed">Confirmed</option>
                      <option value="Guaranteed">Guaranteed</option>
                      {/* A firm booking cannot go back to tentative */}
                      <option value="Tentative" disabled={isEdit && editRow?.status !== "DRAFT"}>Tentative</option>
                      <option value="Waitlist" disabled={isEdit && editRow?.status !== "DRAFT"}>Waitlist</option>
                    </select>}
                  </div>
                </div>

                {/* Booking source and source-specific booking type */}
                <div className="grid grid-cols-1 gap-3 @md:grid-cols-3">
                  <div>
                    <label htmlFor="res-booking-source" className={labelClass}>
                      Booking Source
                    </label>
                    <select id="res-booking-source"
                      value={bookingSource}
                      onChange={(e) => {
                        setBookingSource(e.target.value);
                        // Reset dependent fields when source changes
                        if (e.target.value === "Direct") {
                          setSourceType("Walkin");
                        } else if (e.target.value === "OTA") {
                          setSourceType("Booking.com");
                        } else if (e.target.value === "Agent") {
                          setSourceType("");
                        } else if (e.target.value === "GDS") {
                          setSourceType("");
                        } else if (
                          e.target.value === "Corp" ||
                          e.target.value === "Corporate"
                        ) {
                          setSourceType("");
                        } else if (e.target.value === "Booking Engine") {
                          setSourceType("Website");
                        } else if (e.target.value === "Meta") {
                          setSourceType("Google ads");
                        } else {
                          setSourceType("Phone");
                        }
                      }}
                      className={selectClass}
                    >
                      <option value="Direct">Direct</option>
                      <option value="OTA">OTA</option>
                      <option value="Agent">Agent</option>
                      <option value="GDS">GDS</option>
                      <option value="Corp">Corporate</option>
                      <option value="Booking Engine">Booking Engine</option>
                      <option value="Meta">Meta</option>
                    </select>
                  </div>

                  <div>
                    {bookingSource === "Direct" ? (
                      <>
                        <label htmlFor="res-booking-type" className={labelClass}>
                          Booking Type
                        </label>
                        <select id="res-booking-type"
                          value={sourceType}
                          onChange={(e) => setSourceType(e.target.value)}
                          className={selectClass}
                        >
                          <option value="Walkin">Walkin</option>
                          <option value="Phone">Phone</option>
                          <option value="Email">Email</option>
                          <option value="Whatsapp">Whatsapp</option>
                        </select>
                      </>
                    ) : bookingSource === "OTA" ? (
                      <>
                        <label htmlFor="res-ota-channel" className={labelClass}>
                          OTA Channel
                        </label>
                        <select id="res-ota-channel"
                          value={sourceType}
                          onChange={(e) => setSourceType(e.target.value)}
                          className={selectClass}
                        >
                          <option value="Booking.com">Booking.com</option>
                          <option value="Expedia">Expedia</option>
                          <option value="Agoda">Agoda</option>
                          <option value="MakeMyTrip">MakeMyTrip</option>
                          <option value="Goibibo">Goibibo</option>
                          <option value="Airbnb">Airbnb</option>
                          <option value="Other OTA">Other OTA</option>
                        </select>
                      </>
                    ) : bookingSource === "Agent" ? (
                      <>
                        <label htmlFor="res-agency-name" className={labelClass}>
                          Agency Name
                        </label>
                        <input id="res-agency-name"
                          type="text"
                          value={sourceType}
                          onChange={(e) => setSourceType(e.target.value)}
                          placeholder="Enter Agency Name"
                          className={fieldClass}
                        />
                        <label className={`${labelClass} mt-2`}>
                          Contact Number
                        </label>
                        <input
                          type="text"
                          value={sourceContactNumber}
                          onChange={(e) =>
                            setSourceContactNumber(e.target.value)
                          }
                          placeholder="Enter Contact Number"
                          className={fieldClass}
                        />
                      </>
                    ) : bookingSource === "GDS" ? (
                      <>
                        <label htmlFor="res-gds-name" className={labelClass}>
                          GDS Name
                        </label>
                        <input id="res-gds-name"
                          type="text"
                          value={sourceType}
                          onChange={(e) => setSourceType(e.target.value)}
                          placeholder="Enter GDS Name"
                          className={fieldClass}
                        />
                        <label className={`${labelClass} mt-2`}>
                          Contact Number
                        </label>
                        <input
                          type="text"
                          value={sourceContactNumber}
                          onChange={(e) =>
                            setSourceContactNumber(e.target.value)
                          }
                          placeholder="Enter Contact Number"
                          className={fieldClass}
                        />
                      </>
                    ) : bookingSource === "Corp" ||
                      bookingSource === "Corporate" ? (
                      <>
                        <label htmlFor="res-company-name" className={labelClass}>
                          Company Name
                        </label>
                        <input id="res-company-name"
                          type="text"
                          value={sourceType}
                          onChange={(e) => setSourceType(e.target.value)}
                          placeholder="Enter Company Name"
                          className={fieldClass}
                        />
                        <label className={`${labelClass} mt-2`}>
                          Contact Number
                        </label>
                        <input
                          type="text"
                          value={sourceContactNumber}
                          onChange={(e) =>
                            setSourceContactNumber(e.target.value)
                          }
                          placeholder="Enter Contact Number"
                          className={fieldClass}
                        />
                      </>
                    ) : bookingSource === "Booking Engine" ? (
                      <>
                        <label htmlFor="res-booking-engine" className={labelClass}>
                          Booking Engine
                        </label>
                        <select id="res-booking-engine"
                          value={sourceType}
                          onChange={(e) => setSourceType(e.target.value)}
                          className={selectClass}
                        >
                          <option value="Website">Website</option>
                          <option value="Djubo">Djubo</option>
                        </select>
                      </>
                    ) : bookingSource === "Meta" ? (
                      <>
                        <label htmlFor="res-meta-source" className={labelClass}>
                          Meta Source
                        </label>
                        <select id="res-meta-source"
                          value={sourceType}
                          onChange={(e) => setSourceType(e.target.value)}
                          className={selectClass}
                        >
                          <option value="Google ads">Google ads</option>
                          <option value="Trivago">Trivago</option>
                          <option value="Tripadvisor">Tripadvisor</option>
                        </select>
                      </>
                    ) : (
                      <>
                        <label htmlFor="res-booking-type-mode" className={labelClass}>
                          Booking Type / Mode
                        </label>
                        <select id="res-booking-type-mode"
                          value={sourceType}
                          onChange={(e) => setSourceType(e.target.value)}
                          className={selectClass}
                        >
                          <option value="Phone">Phone Call Inquiry</option>
                          <option value="Email">Email Confirmation</option>
                          <option value="Web Portal">
                            Web Portal / Engine
                          </option>
                          <option value="Front Desk">Front Desk Agent</option>
                        </select>
                      </>
                    )}
                  </div>
                <div>
                  <label htmlFor="res-reference-id" className={labelClass}>
                    Reference ID
                  </label>
                  <input id="res-reference-id"
                    type="text"
                    value={externalReferenceId}
                    onChange={(e) => setExternalReferenceId(e.target.value)}
                    placeholder="Enter external OTA / agent reference ID"
                    className={fieldClass}
                  />
                </div>
                </div>


                {/* Stay dates and booking category */}
                <div className="grid grid-cols-1 @md:grid-cols-3 gap-3">
                  <div>
                    <label htmlFor="res-check-in-date" className={labelClass}>
                      Check-in Date
                    </label>
                    <div className="relative">
                      <Lucide.Calendar
                        size={14}
                        className="absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-muted pointer-events-none"
                      />
                      <input id="res-check-in-date"
                        type="date"
                        min={earliestDay}
                        value={checkInDate}
                        onChange={(e) => setCheckInDate(e.target.value)}
                        className={`${iconFieldClass} rounded-xl`}
                      />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="res-check-out-date" className={labelClass}>
                      Check-out Date
                    </label>
                    <div className="relative">
                      <Lucide.Calendar
                        size={14}
                        className="absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-muted pointer-events-none"
                      />
                      <input id="res-check-out-date"
                        type="date"
                        min={earliestDay}
                        value={checkOutDate}
                        onChange={(e) => setCheckOutDate(e.target.value)}
                        className={`${iconFieldClass} rounded-xl`}
                      />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="res-booking-type-2" className={labelClass}>
                      Booking Type
                    </label>
                    <select id="res-booking-type-2"
                      value={bookingCategory}
                      onChange={(e) => setBookingCategory(e.target.value)}
                      className={selectClass}
                    >
                      <option value="FIT">FIT</option>
                      <option value="Group">Group</option>
                      <option value="MICE">MICE</option>
                      <option value="SERIES">SERIES</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div>
                    <label htmlFor="res-check-in-time" className={labelClass}>
                      Check-in Time
                    </label>
                    <div className="relative">
                      <Lucide.Clock
                        size={14}
                        className="absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-muted pointer-events-none"
                      />
                      <input id="res-check-in-time"
                        type="time"
                        value={checkInTime}
                        onChange={(e) => setCheckInTime(e.target.value)}
                        className={`${iconFieldClass} rounded-xl`}
                      />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="res-check-out-time" className={labelClass}>
                      Check-out Time
                    </label>
                    <div className="relative">
                      <Lucide.Clock
                        size={14}
                        className="absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-muted pointer-events-none"
                      />
                      <input id="res-check-out-time"
                        type="time"
                        value={checkOutTime}
                        onChange={(e) => setCheckOutTime(e.target.value)}
                        className={`${iconFieldClass} rounded-xl`}
                      />
                    </div>
                  </div>
                </div>

                <>
                <div className="grid grid-cols-2 gap-3 pt-1">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={samePlanAllRooms}
                      onChange={(e) => {
                        setSamePlanAllRooms(e.target.checked);
                        if (e.target.checked) {
                          setRequirements((previous) =>
                            previous.map((room) => ({
                              ...room,
                              ratePlan,
                              mealPlan,
                            })),
                          );
                        }
                      }}
                      className="w-4 h-4 rounded border-border text-[var(--color-primary)] focus:ring-[var(--color-primary)]/20"
                    />
                    <span className="text-label font-semibold text-ink">
                      Same Plan for All Rooms
                    </span>
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-3 pt-1 @md:grid-cols-4">
                {samePlanAllRooms && (
                  <div className="min-w-0">
                    <label htmlFor="res-rate-plan" className={labelClass}>
                      Rate Plan
                    </label>
                    <select id="res-rate-plan"
                      value={ratePlan}
                      onChange={(event) => {
                        setRatePlan(event.target.value);
                        setRequirements((previous) =>
                          previous.map((room) => ({
                            ...room,
                            ratePlan: event.target.value,
                          })),
                        );
                      }}
                      className={selectClass}
                    >
                      <option value="Best Available Rates">
                        Best Available Rates
                      </option>
                      {RATE_PLANS.filter(
                        (plan) => plan !== "Best Available Rates",
                      ).map((plan) => (
                        <option key={plan} value={plan}>
                          {plan}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                  <div>
                    <label htmlFor="res-room-type" className={labelClass}>
                      Room
                    </label>
                    <select id="res-room-type"
                      value={requirements[0]?.roomTypeId ?? roomTypes[0]?.id ?? ""}
                      onChange={(e) => {
                        const nextType = roomTypes.find(
                          (type) => type.id === e.target.value,
                        );
                        if (nextType) {
                          setRequirements((prev) =>
                            prev.map((room) => ({
                              ...room,
                              roomTypeId: nextType.id,
                              category: nextType.name,
                              rate: Number(nextType.baseRate),
                              roomId: null,
                              roomNo: "",
                            })),
                          );
                        }
                      }}
                      className={selectClass}
                    >
                      {roomTypes.map((type) => (
                        <option key={type.id} value={type.id}>
                          {type.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  {samePlanAllRooms && sharedMealPlans.length > 0 && (
                    <div>
                      <label htmlFor="res-meal-plan" className={labelClass}>
                        Meal Plan
                      </label>
                      <select id="res-meal-plan"
                        value={bookingMealPlan}
                        onChange={(event) => {
                          setMealPlan(event.target.value);
                          setRequirements((previous) =>
                            previous.map((room) => ({
                              ...room,
                              mealPlan: event.target.value,
                            })),
                          );
                        }}
                        className={selectClass}
                      >
                        {sharedMealPlans.map((code) => (
                          <option key={code} value={code}>
                            {mealPlans.nameOf(code)}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                  <div>
                    <label htmlFor="res-no-of-rooms" className={labelClass}>
                      No of Rooms
                    </label>
                    <select id="res-no-of-rooms"
                      value={requirements.length}
                      onChange={(e) => {
                        const count = parseInt(e.target.value);
                        if (count >= requirements.length) {
                          for (let i = requirements.length; i < count; i++) {
                            handleAddRoom();
                          }
                        } else {
                          for (let i = requirements.length; i > count; i--) {
                            if (requirements[i - 1]) {
                              handleRemoveRoom(requirements[i - 1].id);
                            }
                          }
                        }
                      }}
                      className={selectClass}
                    >
                      <option value="1">1</option>
                      <option value="2">2</option>
                      <option value="3">3</option>
                    </select>
                  </div>
                </div>
                </>
              </section>

              <RoomRequirementsSection
                requirements={requirements}
                roomTypes={roomTypes}
                availableRoomsByType={availableRoomsByType}
                allRoomsByType={allRoomsByType}
                samePlanAllRooms={samePlanAllRooms}
                mealPlanChoicesFor={mealPlanChoicesFor}
                locked={false}
                overridePrice={overridePrice}
                roomCharges={roomCharges}
                roomTax={roomTax}
                totalRooms={requirements.length}
                nights={nightsCount}
                onOverridePriceChange={setOverridePrice}
                onOverrideRoomTotalChange={setOverrideRoomTotal}
                onRemoveRoom={handleRemoveRoom}
                onUpdateRoom={(id, updates) => {
                  handleUpdateRequirement(id, updates);
                  if (updates.billingRoute === "To Company")
                    setBillingPreferences((previous) => ({
                      ...previous,
                      billToCompany: true,
                    }));
                }}
              />


              {/* SECTION 3: GUEST DETAILS & PROFILE SEARCH */}
              <section className="min-w-0 bg-surface rounded-2xl md:rounded-3xl border border-border/80 p-4 md:p-5 min-[1440px]:p-6 shadow-xs flex flex-col gap-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-divider pb-3">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-tr from-primary to-dark-accent text-white font-bold text-label shadow-xs shadow-primary/20">
                      3
                    </span>
                    <div>
                      <h2 className="text-title font-bold text-ink-secondary tracking-tight">
                        Guest Reservation Card
                      </h2>
                    </div>
                  </div>

                  <span className="text-label font-bold text-ink-secondary bg-page border border-border/80 px-2.5 py-1 rounded-lg">
                    Primary Resident
                  </span>
                </div>

                {primaryGuestId && (
                  <div className="flex items-center gap-2">
                    <div className="min-w-0 flex-1 rounded-xl border border-border/80 bg-surface px-3 py-2.5">
                      <p className="truncate text-label font-bold text-ink">{guestName}</p>
                      <p className="tnum truncate text-label text-ink-secondary">
                        {[guestContact, guestEmail].filter(Boolean).join(" · ") || "No contact details"}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={clearGuest}
                      aria-label="Remove Guest"
                      title="Remove Guest"
                      className="flex h-9 w-9 flex-none items-center justify-center rounded-xl border border-border text-ink-secondary hover:bg-surface cursor-pointer"
                    >
                      <Lucide.X size={13} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setGuestSearchOpen((open) => !open)}
                      aria-label="Add more Guest"
                      aria-expanded={guestSearchOpen}
                      title="Add more Guest"
                      className="flex h-9 w-9 flex-none items-center justify-center rounded-xl border border-dashed border-[var(--color-primary)]/50 text-[var(--color-primary)] hover:bg-[var(--color-primary)]/5 cursor-pointer"
                    >
                      <Lucide.Plus size={14} />
                    </button>
                  </div>
                )}

                {additionalGuests.map((guest) => (
                  <div key={guest.id} className="flex items-center gap-2">
                    <div className="min-w-0 flex-1 rounded-xl border border-border/80 bg-surface px-3 py-2.5">
                      <p className="truncate text-label font-bold text-ink">{guest.name}</p>
                      <p className="tnum truncate text-label text-ink-secondary">
                        {[guest.phone, guest.email].filter(Boolean).join(" · ") || "No contact details"}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeAdditionalGuest(guest.id)}
                      aria-label={`Remove ${guest.name}`}
                      title="Remove Guest"
                      className="flex h-9 w-9 flex-none items-center justify-center rounded-xl border border-border text-ink-secondary hover:bg-surface cursor-pointer"
                    >
                      <Lucide.X size={13} />
                    </button>
                  </div>
                ))}

                {(!primaryGuestId || guestSearchOpen) && (
                  <div className="flex flex-col gap-2">
                    <label htmlFor="res-guest-search" className={labelClass}>
                      Find Guest
                    </label>
                    <div className="flex items-center gap-2">
                      <div className="relative min-w-0 flex-1">
                        <input id="res-guest-search"
                          type="search"
                          value={guestQuery}
                          onChange={(e) => setGuestQuery(e.target.value)}
                          placeholder="Type a Guest's name or phone number"
                          className={iconFieldClass}
                        />
                        <Lucide.Search
                          size={13}
                          className="text-ink-muted absolute left-3 top-1/2 -translate-y-1/2"
                        />
                      </div>
                    </div>

                    {trimmedGuestQuery && (
                      <ul className="flex flex-col divide-y divide-divider overflow-hidden rounded-xl border border-border/80">
                        {guestSearchError ? (
                          <li role="alert" className="px-3 py-2 text-label text-danger-text">
                            Could not search Guests: {guestSearchError}
                          </li>
                        ) : availableGuestMatches.length > 0 ? (
                          availableGuestMatches.map((guest) => (
                            <li key={guest.id}>
                              <button
                                type="button"
                                onClick={() => selectGuest(guest)}
                                className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left hover:bg-page cursor-pointer"
                              >
                                <span className="min-w-0">
                                  <span className="block truncate text-body font-semibold text-ink">{guest.name}</span>
                                  <span className="block truncate text-label text-ink-secondary">
                                    {[guest.phone, guest.email].filter(Boolean).join(" · ") || "No contact details"}
                                  </span>
                                </span>
                              </button>
                            </li>
                          ))
                        ) : !guestSearchSettled ? (
                          <li className="px-3 py-2 text-label text-ink-secondary">Searching Guests…</li>
                        ) : (
                          <li>
                            <p className="px-3 pt-2 text-label text-ink-secondary">
                              No Guest matches "{trimmedGuestQuery}".
                            </p>
                            <button
                              type="button"
                              onClick={() => setGuestModalOpen(true)}
                              className="flex w-full items-center gap-2 px-3 py-2 text-left text-label font-semibold text-[var(--color-primary)] hover:bg-page cursor-pointer"
                            >
                              <Lucide.UserPlus size={13} />
                              Add "{trimmedGuestQuery}" as a new Guest
                            </button>
                          </li>
                        )}
                      </ul>
                    )}
                  </div>
                )}

                {/* Special Requests */}
                <div>
                  <label htmlFor="res-front-desk-stay" className={labelClass}>
                    Front Desk & Stay Notes
                  </label>
                  <textarea id="res-front-desk-stay"
                    rows={2}
                    value={specialRequests}
                    onChange={(e) => setSpecialRequests(e.target.value)}
                    placeholder="Guest preferences, arrival notes, or housekeeping requests..."
                    className={textareaClass}
                  />
                </div>
              </section>

              {/* SECTION 4: PAYMENTS & SUMMARY BREAKDOWN */}
              <section className="min-w-0 bg-surface rounded-2xl md:rounded-3xl border border-border/80 p-4 md:p-5 min-[1440px]:p-6 shadow-xs flex flex-col gap-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-divider pb-3">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-tr from-primary to-dark-accent text-white font-bold text-label shadow-xs shadow-primary/20">
                      4
                    </span>
                    <div>
                      <h2 className="text-title font-bold text-ink-secondary tracking-tight">
                        Payments & Master Folio Summary
                      </h2>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setCollectAmount(String(outstanding));
                      setCollectModalOpen(true);
                    }}
                    className="flex flex-none items-center gap-1.5 rounded-xl bg-warning-text px-3 py-1.5 text-label font-bold text-white shadow-xs transition-all hover:bg-warning-text cursor-pointer"
                  >
                    <Lucide.Banknote size={13} />
                    <span>Collect Payment</span>
                  </button>
                </div>

                <BillingRoutingFields
                  preferences={billingPreferences}
                  totalsByRoute={totalsByRoute}
                  onChange={(updates) =>
                    setBillingPreferences((previous) => ({
                      ...previous,
                      ...updates,
                    }))
                  }
                />

                {/* Payments Recorded List */}
                {paymentsList.length > 0 ? (
                  <div className="flex flex-col gap-2">
                    <span className="text-micro font-bold text-ink-muted uppercase tracking-wider">
                      Recorded Transactions
                    </span>
                    {paymentsList.map((p) => (
                      <div
                        key={p.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/80 bg-page/60 p-3 text-label"
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-2.5">
                          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-success-bg text-success-text">
                            <Lucide.Check size={14} />
                          </div>
                          <div>
                            <span className="font-bold text-ink block">
                              {p.method}
                            </span>
                            <span className="break-words text-micro text-ink-secondary font-mono">
                              {p.ref ? `Ref: ${p.ref} · ` : ""}{p.time}
                            </span>
                          </div>
                        </div>
                        <span className="ml-auto flex-none font-extrabold font-mono text-success-text">
                          ₹{p.amount.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : null}

                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    className="w-4 h-4 rounded border-border text-[var(--color-primary)] focus:ring-[var(--color-primary)]/20"
                  />
                  <span className="text-label font-semibold text-ink">
                    Pay at Hotel
                  </span>
                </label>

                {/* Payment Notes */}
                <div>
                  <label htmlFor="res-payment-accounting-notes" className={labelClass}>
                    Payment & Accounting Notes
                  </label>
                  <input id="res-payment-accounting-notes"
                    type="text"
                    value={paymentNotes}
                    onChange={(e) => setPaymentNotes(e.target.value)}
                    placeholder="e.g. Card pre-authorization held or UPI transaction reference..."
                    className={fieldClass}
                  />
                </div>

                {/* Itemized Bill Summary Table */}
                <div className="rounded-2xl border border-border/90 bg-surface p-3 md:p-4 flex flex-col gap-2 text-label">
                  <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1 text-ink-secondary">
                    <span className="min-w-0 flex-1">
                      Room Charges ({requirements.length} room(s), {nightsCount}{" "}
                      night(s))
                    </span>
                    <span className="shrink-0 text-right font-semibold font-mono text-ink">
                      ₹{roomCharges.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1 text-ink-secondary">
                    <span className="min-w-0 flex-1">Outlet / POS add-ons ({posAddons.length})</span>
                    <span className="shrink-0 text-right font-semibold font-mono text-ink">
                      ₹{addonSubtotal.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-ink-secondary">
                    <div className="flex min-w-0 flex-1 items-center gap-1.5">
                      <span>Discount Applied</span>
                      <span className="text-micro text-ink-muted font-medium">
                        (Editable)
                      </span>
                    </div>
                    <div className="flex flex-none items-center gap-1">
                      <span className="text-ink-muted font-mono text-label">
                        -₹
                      </span>
                      <NumberInput
                        blankZero
                        value={discountAmount}
                        onChange={setDiscountAmount}
                        placeholder="0"
                        className="pms-input w-24 min-h-[32px] px-2 py-1 text-right font-mono font-bold text-title"
                      />
                    </div>
                  </div>

                  <div className="h-[1px] bg-muted-surface my-0.5" />

                  <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1 font-bold text-ink">
                    <span className="min-w-0 flex-1">Sub-Total</span>
                    <span className="shrink-0 text-right font-mono text-ink">
                      ₹{subTotal.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1 text-ink-secondary">
                    <span className="min-w-0 flex-1">Goods & Services Tax (GST {taxRatesLabel})</span>
                    <span className="shrink-0 text-right font-semibold font-mono text-ink">
                      ₹{taxAmount.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1 text-success-text font-bold">
                    <span className="min-w-0 flex-1">Payments Received</span>
                    <span className="shrink-0 text-right font-mono">
                      ₹{totalPaid.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  </div>

                  <div className="h-[1px] bg-border my-1" />

                  <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1 pt-0.5 text-title font-extrabold text-ink">
                    <span className="min-w-0 flex-1">Net Payable at Hotel</span>
                    <span className="shrink-0 text-right font-mono text-title text-[var(--color-primary)]">
                      ₹{outstanding.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  </div>
                </div>
              </section>

            </div>
          )}

          {/* OUTLET / POS ADDONS TAB */}
          {activeTab === "outlet" && (
            <OutletPOSSection
              requirements={requirements}
              addons={posAddons}
              noPost={billingPreferences.noPost}
              defaultBillingRoute={billingPreferences.extrasBillTo}
              onAdd={handleAddAddon}
              onUpdate={handleUpdateAddon}
              onRemove={(id) =>
                setPosAddons((previous) =>
                  previous.filter((addon) => addon.id !== id),
                )
              }
            />
          )}
        </div>


        {/* ================= FOURTH COLUMN: TASKS & CHECKLIST ================= */}
        <div className="flex min-w-0 flex-col gap-4 lg:max-[1279px]:col-start-1 lg:max-[1279px]:row-start-2 xl:col-start-4 xl:row-start-1 xl:sticky xl:top-6 xl:self-start">
          {/* Front Desk Tasks Panel */}
          <div inert={viewOnly} className="min-w-0 bg-surface rounded-3xl border border-border/90 shadow-sm p-3 min-[1440px]:p-5 flex flex-col gap-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-divider pb-3">
              <div className="flex min-w-0 items-center gap-2">
                <div className="flex h-7 w-7 items-center justify-center rounded-xl bg-warning-bg text-warning-text">
                  <Lucide.CheckSquare size={15} />
                </div>
                <h3 className="min-w-0 flex-1 text-title font-bold text-ink uppercase tracking-wider">
                  Checklist & Tasks
                </h3>
              </div>
              <span className="flex-none text-micro font-bold px-2 py-0.5 rounded-full bg-muted-surface text-ink">
                {tasks.filter((t) => t.done).length}/{tasks.length} Done
              </span>
            </div>

            {/* Task Items */}
            <div className="flex flex-col gap-2">
              {tasks.map((task) => (
                <div
                  key={task.id}
                  onClick={() => handleToggleTask(task.id)}
                  className={`flex items-start gap-2.5 p-2.5 rounded-xl border transition-all cursor-pointer ${task.done
                    ? "bg-page border-border/60 opacity-60"
                    : "bg-surface border-border hover:border-ink-disabled shadow-2xs"
                    }`}
                >
                  <button
                    type="button"
                    className={`mt-0.5 flex h-4 w-4 items-center justify-center rounded border transition-colors ${task.done
                      ? "bg-success-text border-success-text text-white"
                      : "border-ink-disabled bg-surface"
                      }`}
                  >
                    {task.done && <Lucide.Check size={11} />}
                  </button>
                  <span
                    className={`min-w-0 flex-1 break-words text-label ${task.done
                      ? "line-through text-ink-muted font-normal"
                      : "font-semibold text-ink"
                      }`}
                  >
                    {task.text}
                  </span>
                </div>
              ))}
            </div>

            {/* Quick Add Task Input */}
            <div className="flex items-center gap-1.5 pt-1">
              <input
                type="text"
                value={newTaskInput}
                onChange={(e) => setNewTaskInput(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleAddTask()}
                placeholder="Add front desk task..."
                className={`${fieldClass} min-w-0 flex-1`}
              />
              <button
                type="button"
                aria-label="Add front desk task"
                title="Add front desk task"
                onClick={handleAddTask}
                className="flex h-8 w-8 items-center justify-center rounded-xl bg-ink text-surface hover:bg-ink transition-colors cursor-pointer shrink-0"
              >
                <Lucide.Plus size={14} />
              </button>
            </div>
          </div>

          {/* Not locked while viewing: it only shows things, and its filter must work. */}
          <GuestActivityLog guestId={primaryGuestId} booking={editRow ? { id: editRow.id, code: editRow.bookingCode, status: bookingStatus } : undefined} />
        </div>
      </div>

      {/* ================= FLOATING ACTION DOCK (BOTTOM BAR) ================= */}
      {viewOnly ? (
        <div className="sticky bottom-3 z-30 mx-auto w-full max-w-4xl">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border/90 bg-surface/95 p-3 shadow-lg backdrop-blur-md md:px-4">
            <span className="tnum text-label font-bold text-ink-secondary">
              {requirements.length} room(s) · {nightsCount} night(s) · ₹{amountDue.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
            <div className="ml-auto flex items-center gap-2">
              <button type="button" onClick={() => go({ view: "reservations" })} className="pms-btn-ghost cursor-pointer">
                Back to reservations
              </button>
              {editRow && (
                <StayStepButton
                  booking={{ recordId: editRow.id, code: editRow.bookingCode, guest: guestName, status: editRow.status, version: editRow.version }}
                  onDone={onChanged}
                />
              )}
              {editRow && (
                <UndoStepButton
                  booking={{ recordId: editRow.id, code: editRow.bookingCode, guest: guestName, status: editRow.status, version: editRow.version, undoable: editRow.undoable }}
                  onDone={onChanged}
                />
              )}
              {editRow && ["DRAFT", "CONFIRMED", "CHECKED_IN"].includes(editRow.status) ? (
                <button type="button" onClick={() => go({ view: "new-reservation", focusId: editRow.id })} className="pms-btn-primary cursor-pointer">
                  <Lucide.Pencil size={14} aria-hidden="true" /> Edit booking
                </button>
              ) : null}
            </div>
          </div>
        </div>
      ) : (
      <div className="sticky bottom-3 z-30 mx-auto w-full max-w-4xl">
        <div className="backdrop-blur-md bg-surface/95 rounded-2xl border border-border/90 p-3 md:px-4 shadow-lg flex flex-wrap items-center justify-between gap-2 md:gap-3">
          {/* Center: Live Total Ticker */}
          <div className="hidden md:flex items-center gap-2 text-label font-bold px-3 py-1.5 rounded-xl bg-page border border-border/60">
            <span className="text-ink-secondary">
              {requirements.length} Room(s) · {nightsCount} Night(s)
            </span>
            <span className="h-3 w-[1px] bg-ink-disabled" />
            <span className="font-mono text-ink">
              ₹{amountDue.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
          </div>

          {/* Right: Actions */}
          <div className="ml-auto flex w-full flex-wrap items-center justify-end gap-1.5 md:w-auto md:gap-2">
            <button
              type="button"
              onClick={() => go({ view: "reservations" })}
              className="rounded-xl border border-border bg-surface px-2.5 min-h-[34px] md:min-h-[32px] py-1 text-label font-bold text-ink transition-colors hover:bg-page cursor-pointer md:px-3.5"
            >
              Cancel
            </button>
            {!isEdit && (
              <button
                type="button"
                onClick={() => {
                  setCollectAmount(String(outstanding));
                  setCollectModalOpen(true);
                }}
                className="flex items-center gap-1.5 rounded-xl bg-warning-text px-3 min-h-[34px] md:min-h-[32px] py-1 text-label font-bold text-white shadow-xs transition-all hover:bg-warning-text active:bg-warning-text cursor-pointer md:px-4"
              >
                <Lucide.Banknote size={14} />
                <span>Save & Pay</span>
              </button>
            )}
            <button
              type="button"
              disabled={savingReservation}
              onClick={() => void handleConfirmReservation(true)}
              className="flex items-center gap-1.5 rounded-xl bg-[var(--color-primary)] px-3 min-h-[34px] md:min-h-[32px] py-1 text-label font-bold text-white shadow-md shadow-[var(--color-primary)]/20 transition-all hover:opacity-95 cursor-pointer md:px-5"
            >
              {savingReservation ? (
                <Lucide.LoaderCircle size={14} className="animate-spin" />
              ) : (
                <Lucide.CheckCircle2 size={14} />
              )}
              <span className="md:hidden">{savingReservation ? "Saving…" : isEdit ? "Save" : "Confirm"}</span>
              <span className="hidden md:inline">{savingReservation ? "Saving…" : isEdit ? "Save changes" : "Confirm & Email"}</span>
            </button>
          </div>
        </div>
      </div>
      )}

      {/* ================= PAYMENT COLLECT MODAL ================= */}
      <Modal
        open={collectModalOpen}
        onClose={() => setCollectModalOpen(false)}
        title="Collect Folio Payment"
        subtitle="Record advance or settle the outstanding bill"
        footer={
          <>
            <button type="button" onClick={() => setCollectModalOpen(false)} className="pms-btn-ghost">
              Cancel
            </button>
            <button type="button" onClick={handleRecordPayment} className="pms-btn-primary">
              Confirm Payment
            </button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
              <div>
                <label htmlFor="res-payment-amount" className={labelClass}>
                  Payment Amount (₹)
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 font-bold text-ink-muted">
                    ₹
                  </span>
                  <PlainInput id="res-payment-amount"
                    type="number"
                    value={collectAmount}
                    onChange={(e) => setCollectAmount(e.target.value)}
                    className={iconFieldClass}
                  />
                </div>
              </div>

              <div>
                <label className={labelClass}>
                  Payment Mode
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    ["UPI / QR", "Credit Card", "Debit Card", "Cash"] as const
                  ).map((method) => (
                    <button
                      key={method}
                      type="button"
                      onClick={() => setCollectMethod(method)}
                      className={`py-2 px-3 rounded-xl border text-label font-bold transition-all cursor-pointer ${collectMethod === method
                        ? "bg-[var(--color-primary)] text-white border-transparent shadow-xs"
                        : "bg-surface border-border text-ink hover:bg-page"
                        }`}
                    >
                      {method}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label htmlFor="res-transaction-slip-reference" className={labelClass}>
                  Transaction / Slip Reference
                </label>
                <input id="res-transaction-slip-reference"
                  type="text"
                  value={collectRef}
                  onChange={(e) => setCollectRef(e.target.value)}
                  placeholder="e.g. UPI-984210982 / POS Approval Code"
                  className={fieldClass}
                />
              </div>
            </div>
      </Modal>

      {allowing && (
        <AllowWithReasonDialog
          problem={allowing.problem}
          onClose={() => setAllowing(null)}
          onAllow={(reason) => {
            setAllowing(null);
            void handleConfirmReservation(allowing.withEmail, reason);
          }}
        />
      )}

      {guestModalOpen && (
        <AddGuestModal
          initialQuery={trimmedGuestQuery}
          onClose={() => setGuestModalOpen(false)}
          onCreated={(guest) => {
            selectGuest(guest);
            setGuestModalOpen(false);
          }}
        />
      )}
    </div>
  );
}
