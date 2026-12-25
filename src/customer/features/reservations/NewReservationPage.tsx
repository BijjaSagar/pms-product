import { Button, Checkbox, IconButton, NumberInput, SelectField, TextArea, TextField } from '../../../shared/components/ui/primitives';
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as Lucide from "lucide-react";
import type { NavDraft, NavTarget } from "../../../shared/config/navigation";
import { rememberSavedBooking } from "./savedBooking";
import { toast } from "../../../shared/utils/toast";
import { Modal } from "../../../shared/components/ui/overlays";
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
import { Badge } from "../../../shared/components/ui/display";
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
import { Card, CardTitle } from '../../../shared/components/ui/display';
import { SegmentedControl } from '../../../shared/components/ui/SegmentedControl';
import { PageHeader } from '../../../shared/components/layout/PageHeader';
import { showTime } from '../../../shared/utils/date';
import { formatINR } from '../../../shared/utils/currency';
import { Field } from '../../../shared/components/ui/controls';
import { Line } from '../front-desk/DeskParts';
import { day, plural } from '../front-desk/deskText';
import { pathOf, useAddress } from "../../../shared/navigation/address";

/** ISO date (YYYY-MM-DD) for the day after the given ISO date. */
function nextDayIso(iso: string): string {
  const date = new Date(`${iso}T12:00:00Z`);
  if (Number.isNaN(date.getTime())) return iso;
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

/** The line the "Pay at hotel" tick puts in the payment notes. */
const PAY_AT_HOTEL = "Pay at hotel";

type Choice = readonly [value: string, label: string];
const same = (...values: string[]): Choice[] => values.map((value) => [value, value]);

const SOURCES: readonly Choice[] = [...same("Direct", "OTA", "Agent", "GDS"), ["Corp", "Corporate"], ["Booking Engine", "Booking engine"], ["Meta", "Meta"]];

/** What each source asks for next: a choice, or a name to type when it has no choices. */
interface SourceDetail {
  label: string;
  first: string;
  choices?: readonly Choice[];
}
const SOURCE_DETAILS: Record<string, SourceDetail> = {
  Direct: { label: "Booking mode", first: "Walkin", choices: [["Walkin", "Walk-in"], ["Phone", "Phone"], ["Email", "Email"], ["Whatsapp", "WhatsApp"]] },
  OTA: { label: "OTA channel", first: "Booking.com", choices: same("Booking.com", "Expedia", "Agoda", "MakeMyTrip", "Goibibo", "Airbnb", "Other OTA") },
  Agent: { label: "Agency name", first: "" },
  GDS: { label: "GDS name", first: "" },
  Corp: { label: "Company name", first: "" },
  Corporate: { label: "Company name", first: "" },
  "Booking Engine": { label: "Booking engine", first: "Website", choices: same("Website", "Djubo") },
  Meta: { label: "Meta source", first: "Google ads", choices: [["Google ads", "Google Ads"], ["Trivago", "Trivago"], ["Tripadvisor", "Tripadvisor"]] },
};
const OTHER_DETAIL: SourceDetail = {
  label: "Booking mode",
  first: "Phone",
  choices: [["Phone", "Phone call"], ["Email", "Email"], ["Web Portal", "Web portal"], ["Front Desk", "Front desk"]],
};

const optionsOf = (choices: readonly Choice[]) => choices.map(([value, label]) => <option key={value} value={value}>{label}</option>);

/** Rooms, nights and the total, at the start of the bottom bar. */
function BookingTotal({ rooms, nights, total }: { rooms: number; nights: number; total: number }) {
  return (
    <p className="tnum flex flex-wrap items-baseline gap-x-2 text-label text-ink-secondary">
      {plural(rooms, "room")} · {plural(nights, "night")}
      <strong className="text-title font-semibold text-ink">{formatINR(total)}</strong>
    </p>
  );
}

/** One end of the stay on the booking card. */
function StayEnd({ label, date, time, end = false }: { label: string; date: string; time: string; end?: boolean }) {
  return (
    <div className={`min-w-0 ${end ? "text-right" : ""}`}>
      <p className="text-label text-ink-secondary">{label}</p>
      <p className="tnum mt-1 whitespace-nowrap text-title font-semibold text-ink">{date ? day(date.slice(0, 10)) : "Not set"}</p>
      <p className="tnum text-label text-ink-secondary">{date && time ? showTime(`${date.slice(0, 10)}T${time}`) : "Any time"}</p>
    </div>
  );
}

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

  if (taxResource.error) return <div role="alert" className="p-3 text-ink">Could not load the tax rates: {taxResource.error}</div>;
  if (!taxResource.data || (editId && existingResource.initialLoading)) return <PageSkeleton />;
  if (editId && !existingResource.data) {
    return (
      <div className="pms-page">
        <div className="pms-notice pms-notice-danger flex items-center gap-2">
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

/** What was saved, by the status chosen on the form. */
const SAVED_AS: Record<string, string> = {
  Confirmed: "Booking confirmed",
  Guaranteed: "Booking guaranteed",
  Tentative: "Rooms held",
  Waitlist: "Added to the waitlist",
};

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
  const { back, leave } = useAddress();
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
          ? showTime(payment.recordedAt)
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

  const sourceDetail = SOURCE_DETAILS[bookingSource] ?? OTHER_DETAIL;
  const openPayment = () => {
    setCollectAmount(String(outstanding));
    setCollectModalOpen(true);
  };

  const handleAddRoom = (nextIdx: number) => {
    const defaultType =
      requirements[requirements.length - 1]?.roomTypeId ?? roomTypes[0]?.id ?? "";
    const category =
      roomTypes.find((item) => item.id === defaultType) ??
      roomTypes[0] ??
      NO_ROOM_CATEGORY;
    const newReq: RoomRequirement = {
      id: `req-${Date.now()}-${nextIdx}`,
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
        { id: `occupant-${Date.now()}-${nextIdx}`, name: "", role: "Family member" },
      ],
    };
    setRequirements((prev) => [...prev, newReq]);
    toast.success("Room added", {
      detail: `Room ${nextIdx} (${category.name}) added to requirements.`,
    });
  };

  const handleRemoveRooms = (ids: string[]) => {
    if (requirements.length <= ids.length) {
      toast.warning("Minimum required", {
        detail: "At least one room requirement must remain.",
      });
      return;
    }
    const remaining = requirements.filter((room) => !ids.includes(room.id));
    setRequirements(
      remaining.map((room, index) => ({ ...room, roomIndex: index + 1 })),
    );
    setPosAddons((previous) =>
      previous.map((addon) =>
        ids.includes(addon.roomRequirementId)
          ? { ...addon, roomRequirementId: remaining[0].id }
          : addon,
      ),
    );
    toast.info("Room removed", {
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
    toast.success("Task added", { detail: "Front desk task recorded." });
  };

  const handleRecordPayment = () => {
    const amt = parseFloat(collectAmount);
    if (!amt || amt <= 0) {
      toast.error("Invalid amount", {
        detail: "Please specify an amount greater than ₹0.",
      });
      return;
    }
    const newPayment = {
      id: `pay-${Date.now()}`,
      method: collectMethod,
      amount: amt,
      time: showTime(new Date()),
      ref: collectRef.trim(),
    };
    setPaymentsList((prev) => [...prev, newPayment]);
    setCollectModalOpen(false);
    setCollectRef("");
    toast.success("Payment recorded", {
      detail: `${formatINR(amt)} via ${collectMethod}`,
    });
  };

  // An edited booking keeps its own dates; someone who may allow exceptions can enter a past stay.
  const earliestDay = editRow || can("stay.override") ? undefined : todayIso();
  /** A rule this person may go past with a reason, such as a price below the limit. */
  const [allowing, setAllowing] = useState<{ problem: string; withEmail: boolean } | null>(null);
  const handleConfirmReservation = async (withEmail = false, overrideReason?: string) => {
    if (!guestName.trim()) {
      toast.error("Guest name required", {
        detail: "Please provide guest name before confirming.",
      });
      return;
    }
    if (!guestContact.trim()) {
      toast.error("Guest phone required", {
        detail: "Please provide a contact phone number before confirming.",
      });
      return;
    }
    if (
      new Date(`${checkOutDate}T00:00:00`).getTime() <=
      new Date(`${checkInDate}T00:00:00`).getTime()
    ) {
      toast.error("Invalid stay dates", {
        detail: "Check-out must be after check-in.",
      });
      return;
    }
    if (inventoryResource.loading) {
      toast.info("Inventory loading", {
        detail: "Please wait until room availability has loaded.",
      });
      return;
    }
    if (!isEdit && !(overridePrice && overrideRoomTotal !== null) && requirements.some((room) => room.rate <= 0)) {
      toast.error("No room rate", {
        detail: "No price is set for this room and these dates. Set it in Rate management, or use Override price.",
      });
      return;
    }
    const roomIds = requirements.map((room) => room.roomId).filter(Boolean);
    if (new Set(roomIds).size !== roomIds.length) {
      toast.error("Room assigned twice", {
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
        toast.error("No room available", {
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
        toast.success("Reservation updated", {
          detail: `${guestName} · Booking ID ${editRow.bookingCode}`,
        });
        leave(isServerProperty(requireActivePropertyId()) ? pathOf("booking", editRow.id) : "/reservations");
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
      toast.success(SAVED_AS[bookingType] ?? "Booking saved", {
        detail: `${guestName} · Booking ID ${code}${externalReferenceId.trim() ? ` · Ref ${externalReferenceId.trim()}` : ""} ${withEmail ? "· Email was not sent: email delivery is not set up yet" : ""}`,
      });
    } catch (error) {
      const refusal = displayError(error);
      if (needsReason(refusal)) {
        setAllowing({ problem: withoutHint(refusal), withEmail });
        return;
      }
      toast.error("Booking not saved", {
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
      <div className="pms-page">
        <Card className="text-center">
          <div className="mx-auto flex w-full max-w-3xl flex-col items-center gap-4 py-6">
            <div>
              <Lucide.CircleCheck size={24} className="mx-auto mb-2 text-success-text" aria-hidden="true" />
              <h1 className="text-disp2 font-semibold text-ink">{SAVED_AS[bookingType] ?? "Booking saved"}</h1>
              <p className="tnum mt-1 text-body text-ink-secondary">
                {[`Booking ${confirmedBooking.code}`, confirmedBooking.referenceId && `Reference ${confirmedBooking.referenceId}`, confirmedBooking.guest].filter(Boolean).join(" · ")}
              </p>
            </div>

            <dl className="grid w-full grid-cols-2 gap-3 text-left md:grid-cols-4">
              {[
                { label: "Check-in", value: day(checkInDate), note: checkInTime ? showTime(`${checkInDate}T${checkInTime}`) : "Any time" },
                { label: "Check-out", value: day(checkOutDate), note: checkOutTime ? showTime(`${checkOutDate}T${checkOutTime}`) : "Any time" },
                { label: "Rooms", value: plural(confirmedBooking.rooms, "room"), note: plural(confirmedBooking.nights, "night") },
                { label: "Total bill", value: formatINR(confirmedBooking.total), note: outstanding === 0 ? "Paid in full" : `${formatINR(outstanding)} due` },
              ].map((item) => (
                <div key={item.label} className="pms-panel min-w-0">
                  <dt className="text-label text-ink-secondary">{item.label}</dt>
                  <dd className="tnum mt-1 break-words text-title font-semibold text-ink">{item.value}</dd>
                  <dd className="tnum break-words text-label text-ink-secondary">{item.note}</dd>
                </div>
              ))}
            </dl>

            <div className="flex flex-wrap items-center justify-center gap-2">
              <Button variant="primary" onClick={() => leave("/reservations")}>
                <Lucide.CalendarDays size={16} aria-hidden="true" /> View all reservations
              </Button>
              <Button onClick={() => window.print()}>
                <Lucide.Printer size={16} aria-hidden="true" /> Print registration slip
              </Button>
              <Button
                onClick={() => {
                  setConfirmedBooking(null);
                  // The payment belongs to the booking just saved, not to the next one.
                  setPaymentsList([]);
                  setBookingId("");
                  setExternalReferenceId("");
                  setSourceContactNumber("");
                }}
              >
                Create another booking
              </Button>
            </div>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="pms-page">
      <PageHeader
        title={editRow ? `${viewOnly ? "Booking" : "Edit booking"} ${editRow.bookingCode}` : "New booking"}
        subtitle="Dates, rooms, guest and payment on one page"
      />
      {roomTypes.length === 0 && (
        <div className="pms-notice pms-notice-warning flex items-center gap-2">
          <Lucide.AlertTriangle size={16} />
          <span>
            This property has no bookable rooms yet. Add rooms and a floor plan in Room Settings before taking
            reservations.
          </span>
        </div>
      )}
      {viewOnly && editRow ? (
        <div className="pms-notice pms-notice-info flex flex-wrap items-center gap-2" role="status">
          <Lucide.Eye size={16} aria-hidden="true" />
          <span className="min-w-0 flex-1">Viewing booking {editRow.bookingCode}. Use Edit booking to change its details.</span>
          <StatusPill status={bookingStatus} />
        </div>
      ) : null}
      <div className="grid grid-cols-1 gap-3 items-start lg:max-[1279px]:grid-cols-[minmax(280px,320px)_minmax(0,1fr)] xl:grid-cols-[272px_minmax(0,1fr)_272px]">
        {/* Left: the booking at a glance */}
        <Card className="flex flex-col !p-0 overflow-hidden lg:max-[1279px]:col-start-1 lg:row-start-1 xl:col-start-1 xl:row-start-1 xl:sticky xl:top-2 xl:self-start" inert={viewOnly}>
          <dl className="grid grid-cols-2 border-b border-hairline px-(--card-pad) py-2">
            <div className="min-w-0 border-r border-hairline pr-3">
              <dt className="text-label text-ink-secondary">Booking ID</dt>
              <dd className="flex min-h-6 min-w-0 items-center justify-between gap-1 text-body font-semibold text-ink">
                <span className="tnum truncate" title={bookingId || "Given on saving"}>{bookingId || "Auto on save"}</span>
                {bookingId ? (
                  <Button variant="bare" onClick={handleCopyCode} className="flex-none cursor-pointer p-1 text-ink-secondary hover:text-ink" title="Copy booking ID" aria-label="Copy booking ID">
                    {copiedCode ? <Lucide.Check size={16} className="text-success-text" /> : <Lucide.Copy size={16} />}
                  </Button>
                ) : null}
              </dd>
            </div>
            <div className="min-w-0 pl-3">
              <dt className="text-label text-ink-secondary">Reference ID</dt>
              <dd className="flex min-h-6 min-w-0 items-center text-body font-semibold text-ink">
                <span className="tnum truncate" title={externalReferenceId || "No reference"}>{externalReferenceId || "—"}</span>
              </dd>
            </div>
          </dl>

          <div className="flex flex-col divide-y divide-hairline px-(--card-pad)">
            <div className="flex flex-col gap-2 py-3">
              <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2">
                <StayEnd label="Check-in" date={checkInDate} time={checkInTime} />
                <div className="flex min-w-14 flex-col items-center whitespace-nowrap text-label">
                  <span className="tnum font-medium text-ink">{plural(nightsCount, "night")}</span>
                  <span className="my-1 w-full border-t border-dashed border-border" aria-hidden="true" />
                  <span className="tnum text-ink-secondary">{plural(requirements.length, "room")}</span>
                </div>
                <StayEnd label="Check-out" date={checkOutDate} time={checkOutTime} end />
              </div>
              <p className="flex items-start gap-2 break-words text-label text-ink-secondary" aria-label="Room summary">
                <Lucide.BedDouble size={16} className="flex-none" aria-hidden="true" />
                {[
                  Array.from(new Set(requirements.map((room) => room.category))).join(" + "),
                  Array.from(new Set(requirements.map((room) => room.mealPlan).filter(Boolean))).join(" + "),
                ].filter(Boolean).join(" · ")}
              </p>
            </div>

            {/* Guest, with the status the booking has or will be saved with */}
            {guestName.trim() && (
              <div className="flex items-center gap-2 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-body font-semibold text-ink" title={guestName}>{guestName}</p>
                  <p className="tnum truncate text-label text-ink-secondary">{guestContact || "No contact"}</p>
                </div>
                <span className="flex-none">{editRow ? <StatusPill status={bookingStatus} /> : <Badge tone={bookingType === "Tentative" || bookingType === "Waitlist" ? "warning" : "success"}>{bookingType}</Badge>}</span>
                {guestContact ? (
                  <a href={`tel:${guestContact}`} className="pms-icon-quiet" title="Call guest" aria-label="Call guest">
                    <Lucide.Phone size={16} aria-hidden="true" />
                  </a>
                ) : null}
              </div>
            )}

            <dl className="grid grid-cols-2 divide-x divide-hairline py-3">
              <div className="min-w-0 pr-3">
                <dt className="flex h-6 items-center text-label text-ink-secondary">Total bill</dt>
                <dd className="tnum truncate text-title font-semibold text-ink" title={formatINR(amountDue)}>{formatINR(amountDue)}</dd>
              </div>
              <div className="min-w-0 pl-3">
                <dt className="flex h-6 items-center justify-between gap-1 text-label text-ink-secondary">
                  Outstanding
                  {outstanding > 0 ? (
                    <Button variant="bare" onClick={openPayment} className="pms-icon-quiet !h-6 !w-6" title="Collect payment" aria-label="Collect payment">
                      <Lucide.Banknote size={16} />
                    </Button>
                  ) : (
                    <Lucide.Check size={16} className="flex-none text-success-text" aria-label="Paid in full" />
                  )}
                </dt>
                <dd className={`tnum truncate text-title font-semibold ${outstanding > 0 ? "text-warning-text" : "text-success-text"}`} title={formatINR(outstanding)}>{formatINR(outstanding)}</dd>
              </div>
            </dl>

            <div className="grid grid-cols-4 gap-2 py-3">
              {[
                { label: "Direct", title: "Direct phone booking", Icon: Lucide.PhoneCall },
                { label: "Pay", title: "Collect payment", Icon: Lucide.Banknote, onClick: openPayment },
                { label: "Rooms", title: "Assigned rooms", Icon: Lucide.BedDouble },
                { label: "ID / card", title: "Guest ID verification", Icon: Lucide.CreditCard },
              ].map(({ label, title, Icon, onClick }) => (
                <Button key={label} variant="bare" className="pms-tile" title={title} onClick={onClick}>
                  <Icon size={16} className="flex-none" aria-hidden="true" />
                  <span className="mt-1 w-full truncate text-label font-medium text-ink">{label}</span>
                </Button>
              ))}
            </div>
          </div>
        </Card>

        {/* Centre: the form */}
        <div inert={viewOnly} className="@container flex flex-col gap-4 min-w-0 lg:max-[1279px]:col-start-2 lg:row-start-1 lg:max-[1279px]:row-span-2 xl:col-start-2 xl:row-start-1 xl:row-span-1">
          <SegmentedControl
            label="Part of the booking"
            value={activeTab}
            onChange={setActiveTab}
            options={[{ id: "general", label: "General reservation", Icon: Lucide.FileText }, { id: "outlet", label: "Outlet and POS add-ons", Icon: Lucide.Receipt }]}
          />

          {activeTab === "general" && (
            <div className="flex flex-col gap-2">
              <Card className="flex flex-col gap-3">
                <CardTitle
                  title="1. Booking details and rate plan"
                  action={editRow && !["DRAFT", "CONFIRMED"].includes(editRow.status) ? <StatusPill status={bookingStatus} /> : (
                    <>
                      <span className="text-label text-ink-secondary" aria-hidden="true">Status</span>
                      <SelectField aria-label="Status" value={bookingType} onChange={(e) => setBookingType(e.target.value)} className="w-32">
                        <option value="Confirmed">Confirmed</option>
                        <option value="Guaranteed">Guaranteed</option>
                        {/* A firm booking cannot go back to tentative */}
                        <option value="Tentative" disabled={isEdit && editRow?.status !== "DRAFT"}>Tentative</option>
                        <option value="Waitlist" disabled={isEdit && editRow?.status !== "DRAFT"}>Waitlist</option>
                      </SelectField>
                    </>
                  )}
                />

                <div className="grid grid-cols-1 gap-3 @xs:grid-cols-2 @md:grid-cols-3">
                  <Field label="Booking source">
                    <SelectField
                      value={bookingSource}
                      onChange={(e) => {
                        setBookingSource(e.target.value);
                        setSourceType((SOURCE_DETAILS[e.target.value] ?? OTHER_DETAIL).first);
                      }}
                    >
                      {optionsOf(SOURCES)}
                    </SelectField>
                  </Field>
                  <div className="flex min-w-0 flex-col gap-3">
                    <Field label={sourceDetail.label}>
                      {sourceDetail.choices ? (
                        <SelectField value={sourceType} onChange={(e) => setSourceType(e.target.value)}>{optionsOf(sourceDetail.choices)}</SelectField>
                      ) : (
                        <TextField value={sourceType} onChange={(e) => setSourceType(e.target.value)} />
                      )}
                    </Field>
                    {sourceDetail.choices ? null : (
                      <Field label="Contact number">
                        <TextField type="tel" value={sourceContactNumber} onChange={(e) => setSourceContactNumber(e.target.value)} />
                      </Field>
                    )}
                  </div>
                  <Field label="Reference ID" className="@xs:@max-md:col-span-2">
                    <TextField value={externalReferenceId} onChange={(e) => setExternalReferenceId(e.target.value)} placeholder="OTA or agent number" />
                  </Field>
                </div>

                <div className="grid grid-cols-2 gap-3 @md:grid-cols-3 @2xl:grid-cols-5">
                  <Field label="Check-in date">
                    <TextField type="date" min={earliestDay} value={checkInDate} onChange={(e) => setCheckInDate(e.target.value)} />
                  </Field>
                  <Field label="Check-out date">
                    <TextField type="date" min={earliestDay} value={checkOutDate} onChange={(e) => setCheckOutDate(e.target.value)} />
                  </Field>
                  <Field label="Booking type" className="@max-md:col-span-2">
                    <SelectField value={bookingCategory} onChange={(e) => setBookingCategory(e.target.value)}>
                      <option value="FIT">FIT</option>
                      <option value="Group">Group</option>
                      <option value="MICE">MICE</option>
                      <option value="SERIES">Series</option>
                    </SelectField>
                  </Field>
                  <Field label="Check-in time">
                    <TextField type="time" value={checkInTime} onChange={(e) => setCheckInTime(e.target.value)} />
                  </Field>
                  <Field label="Check-out time">
                    <TextField type="time" value={checkOutTime} onChange={(e) => setCheckOutTime(e.target.value)} />
                  </Field>
                </div>

                <div className="grid grid-cols-2 gap-3 @md:grid-cols-3 @2xl:grid-cols-[auto_minmax(0,1.6fr)_minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,0.8fr)]">
                  <Checkbox
                    label="Same plan for all rooms"
                    className="self-end pb-2 @max-md:col-span-2 @max-md:pb-0"
                    checked={samePlanAllRooms}
                    onChange={(e) => {
                      setSamePlanAllRooms(e.target.checked);
                      if (e.target.checked) {
                        setRequirements((previous) => previous.map((room) => ({ ...room, ratePlan, mealPlan })));
                      }
                    }}
                  />
                  {samePlanAllRooms && (
                    <Field label="Rate plan">
                      <SelectField
                        value={ratePlan}
                        onChange={(event) => {
                          setRatePlan(event.target.value);
                          setRequirements((previous) => previous.map((room) => ({ ...room, ratePlan: event.target.value })));
                        }}
                      >
                        {RATE_PLANS.map((plan) => <option key={plan} value={plan}>{plan}</option>)}
                      </SelectField>
                    </Field>
                  )}
                  <Field label="Room">
                    <SelectField
                      value={requirements[0]?.roomTypeId ?? roomTypes[0]?.id ?? ""}
                      onChange={(e) => {
                        const nextType = roomTypes.find((type) => type.id === e.target.value);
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
                    >
                      {roomTypes.map((type) => <option key={type.id} value={type.id}>{type.name}</option>)}
                    </SelectField>
                  </Field>
                  {samePlanAllRooms && sharedMealPlans.length > 0 && (
                    <Field label="Meal plan">
                      <SelectField
                        value={bookingMealPlan}
                        onChange={(event) => {
                          setMealPlan(event.target.value);
                          setRequirements((previous) => previous.map((room) => ({ ...room, mealPlan: event.target.value })));
                        }}
                      >
                        {sharedMealPlans.map((code) => <option key={code} value={code}>{mealPlans.nameOf(code)}</option>)}
                      </SelectField>
                    </Field>
                  )}
                  <Field label="No. of rooms">
                    <SelectField
                      value={requirements.length}
                      onChange={(e) => {
                        const count = parseInt(e.target.value);
                        if (count < requirements.length) handleRemoveRooms(requirements.slice(count).map((room) => room.id));
                        for (let room = requirements.length + 1; room <= count; room++) handleAddRoom(room);
                      }}
                    >
                      <option value="1">1</option>
                      <option value="2">2</option>
                      <option value="3">3</option>
                    </SelectField>
                  </Field>
                </div>
              </Card>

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
                onRemoveRoom={(id) => handleRemoveRooms([id])}
                onUpdateRoom={(id, updates) => {
                  handleUpdateRequirement(id, updates);
                  if (updates.billingRoute === "To Company")
                    setBillingPreferences((previous) => ({
                      ...previous,
                      billToCompany: true,
                    }));
                }}
              />

              <Card className="flex flex-col gap-3">
                <CardTitle title="3. Guest reservation card" action={<Badge tone="neutral">Primary resident</Badge>} />

                {primaryGuestId && (
                  <div className="pms-panel flex items-center gap-2 !py-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-body font-semibold text-ink">{guestName}</p>
                      <p className="tnum truncate text-label text-ink-secondary">
                        {[guestContact, guestEmail].filter(Boolean).join(" · ") || "No contact details"}
                      </p>
                    </div>
                    <IconButton
                      variant="plain"
                      onClick={() => setGuestSearchOpen((open) => !open)}
                      aria-label="Add a guest"
                      aria-expanded={guestSearchOpen}
                      title="Add a guest"
                    >
                      <Lucide.Plus size={16} />
                    </IconButton>
                    <IconButton variant="plain" onClick={clearGuest} aria-label="Remove guest" title="Remove guest">
                      <Lucide.X size={16} />
                    </IconButton>
                  </div>
                )}

                {additionalGuests.map((guest) => (
                  <div key={guest.id} className="pms-panel flex items-center gap-2 !py-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-body font-semibold text-ink">{guest.name}</p>
                      <p className="tnum truncate text-label text-ink-secondary">
                        {[guest.phone, guest.email].filter(Boolean).join(" · ") || "No contact details"}
                      </p>
                    </div>
                    <IconButton variant="plain" onClick={() => removeAdditionalGuest(guest.id)} aria-label={`Remove ${guest.name}`} title="Remove guest">
                      <Lucide.X size={16} />
                    </IconButton>
                  </div>
                ))}

                {(!primaryGuestId || guestSearchOpen) && (
                  <div className="flex flex-col gap-2">
                    <Field label="Find guest">
                      <TextField
                        icon={<Lucide.Search size={16} aria-hidden="true" />}
                        type="search"
                        value={guestQuery}
                        onChange={(e) => setGuestQuery(e.target.value)}
                        placeholder="Name or phone number"
                      />
                    </Field>

                    {trimmedGuestQuery && (
                      <ul className="flex flex-col divide-y divide-hairline overflow-hidden rounded-control border border-hairline">
                        {guestSearchError ? (
                          <li role="alert" className="px-3 py-2 text-label text-danger-text">
                            Could not search guests: {guestSearchError}
                          </li>
                        ) : availableGuestMatches.length > 0 ? (
                          availableGuestMatches.map((guest) => (
                            <li key={guest.id}>
                              <Button variant="bare" onClick={() => selectGuest(guest)} className="block w-full cursor-pointer px-3 py-2 text-left hover:bg-subtle">
                                <span className="block truncate text-body font-medium text-ink">{guest.name}</span>
                                <span className="tnum block truncate text-label text-ink-secondary">
                                  {[guest.phone, guest.email].filter(Boolean).join(" · ") || "No contact details"}
                                </span>
                              </Button>
                            </li>
                          ))
                        ) : !guestSearchSettled ? (
                          <li className="px-3 py-2 text-label text-ink-secondary">Searching guests…</li>
                        ) : (
                          <li className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                            <span className="min-w-0 break-words text-label text-ink-secondary">No guest matches “{trimmedGuestQuery}”</span>
                            <Button onClick={() => setGuestModalOpen(true)}>
                              <Lucide.UserPlus size={16} aria-hidden="true" /> Add as new guest
                            </Button>
                          </li>
                        )}
                      </ul>
                    )}
                  </div>
                )}

                <Field label="Front desk and stay notes">
                  <TextArea
                    rows={2}
                    value={specialRequests}
                    onChange={(e) => setSpecialRequests(e.target.value)}
                    placeholder="Preferences, arrival notes or housekeeping requests"
                  />
                </Field>
              </Card>

              <Card className="flex flex-col gap-3">
                <CardTitle
                  title="4. Payments and master folio summary"
                  action={<Button onClick={openPayment}><Lucide.Banknote size={16} aria-hidden="true" /> Collect payment</Button>}
                />

                <div className="grid grid-cols-1 gap-3 @2xl:grid-cols-2 @2xl:items-start">
                  <div className="flex min-w-0 flex-col gap-3">
                    <BillingRoutingFields
                      preferences={billingPreferences}
                      totalsByRoute={totalsByRoute}
                      onChange={(updates) => setBillingPreferences((previous) => ({ ...previous, ...updates }))}
                    />

                    {paymentsList.length > 0 ? (
                      <div className="pms-panel pms-panel-sunken">
                        <h3 className="mb-2 text-label font-semibold text-ink">Recorded transactions</h3>
                        <ul className="flex flex-col gap-2">
                          {paymentsList.map((p) => (
                            <li key={p.id} className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="text-body font-medium text-ink">{p.method}</p>
                                <p className="tnum break-words text-label text-ink-secondary">{[p.ref, p.time].filter(Boolean).join(" · ")}</p>
                              </div>
                              <span className="tnum flex-none text-body font-medium text-success-text">{formatINR(p.amount)}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}

                    <Checkbox
                      label="Pay at hotel"
                      checked={paymentNotes.includes(PAY_AT_HOTEL)}
                      onChange={(e) => {
                        const rest = paymentNotes.replace(PAY_AT_HOTEL, "").replace(/^[\s,]+/, "");
                        setPaymentNotes(e.target.checked ? [PAY_AT_HOTEL, rest].filter(Boolean).join(", ") : rest);
                      }}
                    />

                    <Field label="Payment and accounting notes">
                      <TextField value={paymentNotes} onChange={(e) => setPaymentNotes(e.target.value)} placeholder="Card held, transfer expected" />
                    </Field>
                  </div>

                  <dl className="pms-panel flex flex-col gap-2">
                    <Line label={`Room charges (${plural(requirements.length, "room")}, ${plural(nightsCount, "night")})`}>{formatINR(roomCharges)}</Line>
                    <Line label={`Outlet and POS add-ons (${posAddons.length})`}>{formatINR(addonSubtotal)}</Line>
                    <div className="flex items-center justify-between gap-2 text-body text-ink-secondary">
                      <dt><label htmlFor="booking-discount">Discount applied</label></dt>
                      <dd>
                        <NumberInput
                          id="booking-discount"
                          blankZero
                          value={discountAmount}
                          onChange={setDiscountAmount}
                          placeholder="0"
                          icon={<span aria-hidden="true">₹</span>}
                          className="w-28 text-right"
                        />
                      </dd>
                    </div>
                    <div className="flex flex-col gap-2 border-t border-hairline pt-2">
                      <Line label="Sub-total" strong>{formatINR(subTotal)}</Line>
                      <Line label={`Goods and services tax (GST ${taxRatesLabel})`}>{formatINR(taxAmount)}</Line>
                      <Line label="Payments received"><span className={totalPaid > 0 ? "text-success-text" : ""}>{formatINR(totalPaid)}</span></Line>
                    </div>
                    <div className="flex items-baseline justify-between gap-2 border-t border-hairline pt-2 font-semibold text-ink">
                      <dt className="text-body">Net payable at hotel</dt>
                      <dd className="tnum text-disp2">{formatINR(outstanding)}</dd>
                    </div>
                  </dl>
                </div>
              </Card>
            </div>
          )}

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


        {/* Right: tasks and activity */}
        <div className="flex min-w-0 flex-col gap-2 lg:max-[1279px]:col-start-1 lg:max-[1279px]:row-start-2 xl:col-start-3 xl:row-start-1 xl:sticky xl:top-2 xl:self-start">
          <Card className="flex flex-col gap-3" inert={viewOnly}>
            <CardTitle
              title="Checklist and tasks"
              action={<span className="tnum text-label text-ink-secondary">{tasks.filter((t) => t.done).length} of {tasks.length} done</span>}
            />

            {tasks.length > 0 ? (
              <ul className="flex flex-col gap-2">
                {tasks.map((task) => (
                  <li key={task.id}>
                    <Checkbox label={task.text} checked={task.done} onChange={() => handleToggleTask(task.id)} className={task.done ? "line-through opacity-70" : ""} />
                  </li>
                ))}
              </ul>
            ) : null}

            <div className="flex items-center gap-2">
              <TextField
                aria-label="New task"
                value={newTaskInput}
                onChange={(e) => setNewTaskInput(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleAddTask()}
                placeholder="New front desk task"
                className="min-w-0 flex-1"
              />
              <IconButton aria-label="Add front desk task" title="Add front desk task" onClick={handleAddTask}>
                <Lucide.Plus size={16} />
              </IconButton>
            </div>
          </Card>

          {/* Not locked while viewing: it only shows things, and its filter must work. */}
          <GuestActivityLog guestId={primaryGuestId} booking={editRow ? { id: editRow.id, code: editRow.bookingCode, status: bookingStatus } : undefined} />
        </div>
      </div>

      {viewOnly ? (
        <div className="sticky bottom-3 z-30 mx-auto w-full max-w-4xl">
          <div className="pms-dock">
            <BookingTotal rooms={requirements.length} nights={nightsCount} total={amountDue} />
            <div className="ml-auto flex items-center gap-2">
              <Button onClick={() => leave("/reservations")} className="cursor-pointer">
                Back to reservations
              </Button>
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
                <Button variant="primary" onClick={() => go({ view: "new-reservation", focusId: editRow.id })} className="cursor-pointer">
                  <Lucide.Pencil size={16} aria-hidden="true" /> Edit booking
                </Button>
              ) : null}
            </div>
          </div>
        </div>
      ) : (
      <div className="sticky bottom-3 z-30 mx-auto w-full max-w-4xl">
        <div className="pms-dock">
          <BookingTotal rooms={requirements.length} nights={nightsCount} total={amountDue} />

          <div className="ml-auto flex w-full items-center justify-end gap-2 md:w-auto max-md:[&_svg]:hidden max-md:[&>button]:flex-1 max-md:[&>button]:justify-center max-md:[&>button]:whitespace-nowrap max-md:[&>button]:px-2">
            <Button
              onClick={() => back("/reservations")}
             
            >
              Cancel
            </Button>
            {!isEdit && (
              <Button onClick={openPayment}>
                <Lucide.Banknote size={16} aria-hidden="true" /> Save and pay
              </Button>
            )}
            <Button variant="primary"
              disabled={savingReservation}
              onClick={() => void handleConfirmReservation(true)}
             
            >
              {savingReservation ? (
                <Lucide.LoaderCircle size={16} className="animate-spin" />
              ) : (
                <Lucide.CheckCircle2 size={16} />
              )}
              <span className="md:hidden">{savingReservation ? "Saving…" : isEdit ? "Save" : "Confirm"}</span>
              <span className="hidden md:inline">{savingReservation ? "Saving…" : isEdit ? "Save changes" : "Confirm and email"}</span>
            </Button>
          </div>
        </div>
      </div>
      )}

      <Modal
        open={collectModalOpen}
        onClose={() => setCollectModalOpen(false)}
        title="Collect folio payment"
        subtitle="Record advance or settle the outstanding bill"
        footer={
          <>
            <Button onClick={() => setCollectModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" onClick={handleRecordPayment}>
              Confirm payment
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <Field label="Payment amount">
            <TextField
              icon={<span aria-hidden="true">₹</span>}
              type="number"
              inputMode="decimal"
              value={collectAmount}
              onChange={(e) => setCollectAmount(e.target.value)}
            />
          </Field>
          <Field label="Payment mode">
            <div className="grid grid-cols-2 gap-2">
              {(["UPI / QR", "Credit Card", "Debit Card", "Cash"] as const).map((method) => (
                <Button
                  key={method}
                  variant="bare"
                  onClick={() => setCollectMethod(method)}
                  aria-pressed={collectMethod === method}
                  className={`pms-choice font-medium text-ink ${collectMethod === method ? "is-on" : ""}`}
                >
                  {method}
                </Button>
              ))}
            </div>
          </Field>
          <Field label="Transaction or slip reference">
            <TextField value={collectRef} onChange={(e) => setCollectRef(e.target.value)} placeholder="UPI or approval number" />
          </Field>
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
