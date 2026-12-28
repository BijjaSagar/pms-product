import { TriangleAlert } from "lucide-react";
import { useState } from "react";
import { LocationFields } from "../../../../shared/components/brand/LocationFields";
import { BirthDateField } from "../../../../shared/components/ui/BirthDateField";
import { Field } from "../../../../shared/components/ui/controls";
import { Modal } from "../../../../shared/components/ui/overlays";
import { Button, SelectField, TextField } from "../../../../shared/components/ui/primitives";
import { guestApi } from "../../../../shared/services/guestApi";
import { guestFromApi } from "../../../../shared/services/adapters";
import { displayError } from "../../../../shared/services/errors";
import { toast } from "../../../../shared/utils/toast";
import { inputClass } from "../../../../shared/utils/styling";
import type { Guest } from "../../../../shared/types/index";

const GENDER_OPTIONS = ["Male", "Female", "Other", "Prefer not to say"];

type GuestForm = {
  name: string;
  email: string;
  mobile: string;
  nationality: string;
  dateOfBirth: string;
  gender: string;
  address: string;
  city: string;
  state: string;
  country: string;
};

const EMPTY_FORM: GuestForm = {
  name: "",
  email: "",
  mobile: "",
  nationality: "",
  dateOfBirth: "",
  gender: "",
  address: "",
  city: "",
  state: "",
  country: "",
};

/** Adds a guest to the directory and hands the saved record back to the reservation. */
export function AddGuestModal({
  onClose,
  onCreated,
  initialQuery = "",
}: {
  onClose: () => void;
  onCreated: (guest: Guest) => void;
  /** Search text typed before opening; a phone-like value fills mobile, anything else fills name. */
  initialQuery?: string;
}) {
  const [form, setForm] = useState<GuestForm>(() =>
    /^[\d+\s()-]+$/.test(initialQuery)
      ? { ...EMPTY_FORM, mobile: initialQuery }
      : { ...EMPTY_FORM, name: initialQuery },
  );
  const [saving, setSaving] = useState(false);

  const setField = (key: keyof GuestForm) => (e: { target: { value: string } }) =>
    setForm((previous) => ({ ...previous, [key]: e.target.value }));

  const save = async () => {
    const name = form.name.trim();
    const email = form.email.trim();
    const mobile = form.mobile.trim();
    if (name.length < 2) {
      toast.error("Check the Guest details", { detail: "Name is required." });
      return;
    }
    if (mobile.length < 6) {
      toast.error("Check the Guest details", { detail: "A valid mobile number is required." });
      return;
    }
    if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      toast.error("Check the Guest details", { detail: "Enter a valid email address." });
      return;
    }

    const [firstName, ...rest] = name.split(/\s+/);
    setSaving(true);
    try {
      const created = await guestApi.create({
        firstName,
        lastName: rest.join(" "),
        email: email || null,
        phone: mobile,
        nationality: form.nationality.trim() || null,
        dateOfBirth: form.dateOfBirth || null,
        gender: form.gender || null,
        address: form.address.trim() || null,
        city: form.city.trim() || null,
        state: form.state.trim() || null,
        country: form.country.trim() || null,
      });
      toast.success("Guest added", { detail: `${name} was saved to the Guest directory.` });
      onCreated(guestFromApi(created));
    } catch (error) {
      toast.error("Could not add guest", { detail: displayError(error) });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title="Add a guest"
      subtitle="Saved to the Guest directory and selected for this reservation"
      wide
      footer={
        <div className="flex w-full justify-end gap-2">
          <Button variant="secondary" type="button" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button variant="primary" type="button" onClick={() => void save()} disabled={saving}>
            {saving ? "Saving…" : "Save guest"}
          </Button>
        </div>
      }
    >
      <p className="pms-notice pms-notice-warning mb-3 flex items-start gap-2" role="alert">
        <TriangleAlert size={16} className="mt-0.5 flex-none" aria-hidden="true" />
        <span>Please note that saving the guest details will update the guest record even if the reservation is not updated or saved!</span>
      </p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Field label="Name" required>
            <TextField value={form.name} onChange={setField("name")} placeholder="Jordan Miles" className={inputClass("text-body")} />
          </Field>
        </div>
        <Field label="Email">
          <TextField value={form.email} onChange={setField("email")} placeholder="jordan@mail.com" inputMode="email" className={inputClass("text-body")} />
        </Field>
        <Field label="Mobile" required>
          <TextField value={form.mobile} onChange={setField("mobile")} placeholder="+91 88829 51951" inputMode="tel" className={inputClass("text-body")} />
        </Field>
        <Field label="Nationality">
          <TextField value={form.nationality} onChange={setField("nationality")} placeholder="Indian" className={inputClass("text-body")} />
        </Field>
        <Field label="Date of birth">
          <BirthDateField value={form.dateOfBirth} onChange={(dateOfBirth) => setForm((previous) => ({ ...previous, dateOfBirth }))} />
        </Field>
        <Field label="Gender">
          <SelectField value={form.gender} onChange={setField("gender")} className={inputClass("text-body")}>
            <option value="">Select gender</option>
            {GENDER_OPTIONS.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </SelectField>
        </Field>
        <div className="sm:col-span-2">
          <Field label="Address">
            <TextField value={form.address} onChange={setField("address")} placeholder="Street and house number" className={inputClass("text-body")} />
          </Field>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:col-span-2 sm:grid-cols-3">
          <LocationFields
            field={Field}
            inputClassName={inputClass("text-body")}
            value={form}
            onChange={(patch) => setForm((previous) => ({ ...previous, ...patch }))}
          />
        </div>
      </div>
    </Modal>
  );
}
