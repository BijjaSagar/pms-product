import { useState } from 'react';
import type { ReactNode } from 'react';
import * as Lucide from 'lucide-react';
import { SettingsHeader, UnsavedBar } from '../../../shared/components/layout/SettingsLayout';
import { Field, Switch } from '../../../shared/components/ui/controls';
import { Badge, Card, CardTitle } from '../../../shared/components/ui/display';
import { Button, SelectField, TextField } from '../../../shared/components/ui/primitives';
import { displayError } from '../../../shared/services/errors';
import { whatsappApi } from '../../../shared/services/whatsappApi';
import type { WhatsappConnection } from '../../../shared/services/whatsappApi';
import { toast } from '../../../shared/utils/toast';
import { WhatsAppTemplates } from './WhatsAppTemplates';

/** Which saved version of a platform setting is in force. */
export function VersionBadge({ version }: { version: number | null }) {
  return version === null ? <Badge tone="neutral">Never saved</Badge> : <Badge tone="info">Version {version}</Badge>;
}

/**
 * The connection form and its save bar. It is re-keyed by the saved version, so it starts fresh from what the server
 * now holds. `aside` sits next to the form on wide screens; the save bar is pinned to the end of the screen
 * (`order-last` in the screen's column), like every other settings screen.
 */
function ConnectionSection({ propertyId, connection, onSaved, aside }: { propertyId: string; connection: WhatsappConnection; onSaved: () => void; aside: ReactNode }) {
  const [provider, setProvider] = useState(connection.provider);
  const [businessAccountId, setBusinessAccountId] = useState(connection.businessAccountId ?? '');
  const [phoneNumberId, setPhoneNumberId] = useState(connection.phoneNumberId ?? '');
  const [enabled, setEnabled] = useState(connection.enabled);
  const [token, setToken] = useState('');
  const [replacing, setReplacing] = useState(false);
  const [removeToken, setRemoveToken] = useState(false);
  const [saving, setSaving] = useState(false);

  const tokenSet = connection.token === 'set';
  const dirty =
    provider !== connection.provider ||
    businessAccountId !== (connection.businessAccountId ?? '') ||
    phoneNumberId !== (connection.phoneNumberId ?? '') ||
    enabled !== connection.enabled ||
    token.trim() !== '' ||
    removeToken;

  const discard = () => {
    setProvider(connection.provider);
    setBusinessAccountId(connection.businessAccountId ?? '');
    setPhoneNumberId(connection.phoneNumberId ?? '');
    setEnabled(connection.enabled);
    setToken('');
    setReplacing(false);
    setRemoveToken(false);
  };

  const save = async () => {
    setSaving(true);
    try {
      await whatsappApi.save(propertyId, {
        provider,
        businessAccountId: businessAccountId.trim() || null,
        phoneNumberId: phoneNumberId.trim() || null,
        enabled,
        ...(token.trim() ? { token: token.trim() } : removeToken ? { token: null } : {}),
      });
      toast('WhatsApp saved', { detail: enabled ? 'Messages are switched on for this property.' : 'Messages are switched off for this property.', tone: 'success' });
      onSaved();
    } catch (cause) {
      toast('Could not save WhatsApp', { detail: displayError(cause), tone: 'danger' });
      setSaving(false);
    }
  };

  return (
    <>
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] xl:items-start">
        <Card>
          <CardTitle icon={Lucide.MessageCircle} title="Connection" subtitle="The sender this property's guest messages go out from." />
          <div className="grid grid-cols-1 gap-x-4 gap-y-3.5 sm:grid-cols-2">
            <Field label="Provider">
              <SelectField value={provider} onChange={(e) => setProvider(e.target.value)} disabled={saving}>
                {connection.providers.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </SelectField>
            </Field>
            <Field label="Business account id" hint="The WhatsApp Business account number.">
              <TextField value={businessAccountId} inputMode="numeric" autoComplete="off" maxLength={30} onChange={(e) => setBusinessAccountId(e.target.value)} disabled={saving} />
            </Field>
            <Field label="Phone number id" hint="The id of the sending number, not the number itself.">
              <TextField value={phoneNumberId} inputMode="numeric" autoComplete="off" maxLength={30} onChange={(e) => setPhoneNumberId(e.target.value)} disabled={saving} />
            </Field>
            <Field label="Access token" hint={tokenSet && !removeToken ? 'A token is set. It is kept sealed and is never shown again.' : 'Kept sealed on the server and never shown again.'}>
              {removeToken ? (
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="warning" dot>Token will be removed</Badge>
                  <Button variant="secondary" onClick={() => setRemoveToken(false)} disabled={saving}>
                    Keep it
                  </Button>
                </div>
              ) : tokenSet && !replacing ? (
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="success" dot>Token is set</Badge>
                  <Button variant="secondary" onClick={() => setReplacing(true)} disabled={saving}>
                    Replace
                  </Button>
                  <Button variant="secondary" onClick={() => setRemoveToken(true)} disabled={saving}>
                    Remove
                  </Button>
                </div>
              ) : (
                <div className="flex min-w-0 items-center gap-2">
                  <TextField
                    type="password"
                    autoComplete="new-password"
                    autoFocus={replacing}
                    value={token}
                    maxLength={1000}
                    placeholder="Paste the access token"
                    onChange={(e) => setToken(e.target.value)}
                    disabled={saving}
                    className="min-w-0 flex-1"
                  />
                  {replacing ? (
                    <Button
                      variant="secondary"
                      onClick={() => {
                        setReplacing(false);
                        setToken('');
                      }}
                      disabled={saving}
                    >
                      Cancel
                    </Button>
                  ) : null}
                </div>
              )}
            </Field>
            <div className="flex min-h-[44px] items-center justify-between gap-3 rounded-xl border border-border p-3 sm:col-span-2">
              <span className="min-w-0">
                <span className="block text-body font-semibold leading-snug text-ink">Send WhatsApp messages</span>
                <span className="mt-0.5 block text-label text-ink-secondary">Needs the business account id, phone number id and access token.</span>
              </span>
              <Switch label="Send WhatsApp messages" checked={enabled} onChange={setEnabled} disabled={saving} />
            </div>
          </div>
        </Card>
        {aside}
      </div>
      <UnsavedBar dirty={dirty} saving={saving} onSave={() => void save()} onDiscard={discard} saveLabel="Save Connection" className="order-last" />
    </>
  );
}

/** Sends one message with the saved connection, so it can be checked without exposing the token. */
function TestCard({ propertyId, connection }: { propertyId: string; connection: WhatsappConnection }) {
  const [to, setTo] = useState('');
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const ready = connection.phoneNumberId !== null && connection.token === 'set';

  const send = async () => {
    setSending(true);
    setResult(null);
    try {
      const sent = await whatsappApi.test(propertyId, to.trim());
      setResult({ ok: true, text: `Sent to ${sent.to}.` });
    } catch (cause) {
      setResult({ ok: false, text: displayError(cause) });
    } finally {
      setSending(false);
    }
  };

  return (
    <Card>
      <CardTitle icon={Lucide.Send} title="Test Message" subtitle="Uses the saved connection and WhatsApp's standard hello_world template." />
      <div className="flex flex-col gap-3">
        <Field label="Send to" hint="With the country code, like +919800000000.">
          <TextField type="tel" value={to} autoComplete="off" placeholder="+919800000000" onChange={(e) => setTo(e.target.value)} disabled={!ready || sending} />
        </Field>
        <Button
          variant="primary"
          className="w-full sm:w-auto sm:self-start"
          onClick={() => void send()}
          disabled={!ready || sending || to.trim() === ''}
          icon={sending ? <Lucide.Loader2 size={14} className="animate-spin" /> : <Lucide.Send size={14} />}
        >
          {sending ? 'Sending…' : 'Send Test'}
        </Button>
        {!ready ? (
          <p role="note" className="flex items-start gap-2.5 rounded-xl border border-info-border bg-info-bg p-3 text-label text-info-text">
            <Lucide.Info size={15} className="mt-px flex-none" aria-hidden="true" />
            <span>Save the phone number id and the access token first.</span>
          </p>
        ) : null}
        {result ? (
          <p role={result.ok ? 'status' : 'alert'} className={`rounded-xl border p-3 text-label ${result.ok ? 'border-success-border bg-success-bg text-success-text' : 'border-danger-border bg-danger-bg text-danger-text'}`}>
            {result.text}
          </p>
        ) : null}
      </div>
    </Card>
  );
}

/** A property's WhatsApp settings: the connection, a way to test it, and its message templates. */
export function WhatsAppPanel({ propertyId, propertyName, connection, onSaved }: { propertyId: string; propertyName: string; connection: WhatsappConnection; onSaved: () => void }) {
  return (
    <div className="flex flex-col gap-5">
      <SettingsHeader
        title="WhatsApp"
        description="The sender of this property's guest messages, a test send, and the message templates. Every change you save is kept as a new version."
        action={
          <>
            <Badge tone={connection.enabled ? 'success' : 'neutral'} dot>
              {connection.enabled ? 'Messages on' : 'Messages off'}
            </Badge>
            <VersionBadge version={connection.version} />
          </>
        }
      />
      <ConnectionSection
        key={connection.version ?? 'new'}
        propertyId={propertyId}
        connection={connection}
        onSaved={onSaved}
        aside={<TestCard propertyId={propertyId} connection={connection} />}
      />
      <WhatsAppTemplates propertyId={propertyId} propertyName={propertyName} />
    </div>
  );
}
