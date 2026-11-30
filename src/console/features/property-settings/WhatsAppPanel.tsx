import { useState } from 'react';
import * as Lucide from 'lucide-react';
import { Field, Switch } from '../../../shared/components/ui/controls';
import { Badge, Card, CardTitle } from '../../../shared/components/ui/display';
import { Button, SelectField, TextField } from '../../../shared/components/ui/primitives';
import { displayError } from '../../../shared/services/errors';
import { whatsappApi } from '../../../shared/services/whatsappApi';
import type { WhatsappConnection } from '../../../shared/services/whatsappApi';
import { toast } from '../../../shared/utils/toast';
import { WhatsAppTemplates } from './WhatsAppTemplates';

const versionBadge = (version: number | null) =>
  version === null ? <Badge tone="neutral" size="sm">Never saved</Badge> : <Badge tone="info" size="sm">Version {version}</Badge>;

/** The connection form. It is re-keyed by the saved version, so it starts fresh from what the server now holds. */
function ConnectionCard({ propertyId, connection, onSaved }: { propertyId: string; connection: WhatsappConnection; onSaved: () => void }) {
  const [provider, setProvider] = useState(connection.provider);
  const [businessAccountId, setBusinessAccountId] = useState(connection.businessAccountId ?? '');
  const [phoneNumberId, setPhoneNumberId] = useState(connection.phoneNumberId ?? '');
  const [enabled, setEnabled] = useState(connection.enabled);
  const [token, setToken] = useState('');
  const [replacing, setReplacing] = useState(false);
  const [removeToken, setRemoveToken] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const tokenSet = connection.token === 'set';
  const dirty =
    provider !== connection.provider ||
    businessAccountId !== (connection.businessAccountId ?? '') ||
    phoneNumberId !== (connection.phoneNumberId ?? '') ||
    enabled !== connection.enabled ||
    token.trim() !== '' ||
    removeToken;

  const save = async () => {
    setSaving(true);
    setError(null);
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
      setError(displayError(cause));
      setSaving(false);
    }
  };

  return (
    <Card>
      <CardTitle
        title="WhatsApp connection"
        subtitle="The sender this property's guest messages go out from."
        icon={Lucide.MessageCircle}
        badge={versionBadge(connection.version)}
      />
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
            <div className="flex items-center gap-2">
              <TextField
                type="password"
                autoComplete="new-password"
                autoFocus={replacing}
                value={token}
                maxLength={1000}
                placeholder="Paste the access token"
                onChange={(e) => setToken(e.target.value)}
                disabled={saving}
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
        <div className="flex items-center justify-between gap-3 rounded-xl border border-border p-3 sm:col-span-2">
          <span>
            <span className="block text-body font-semibold text-ink">Send WhatsApp messages</span>
            <span className="block text-label text-ink-secondary">Needs the business account id, phone number id and access token.</span>
          </span>
          <Switch label="Send WhatsApp messages" checked={enabled} onChange={setEnabled} disabled={saving} />
        </div>
        {error ? (
          <p role="alert" className="rounded-xl border border-danger-border bg-danger-bg p-3 text-label text-danger-text sm:col-span-2">
            {error}
          </p>
        ) : null}
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-divider pt-3">
        <p className="text-label text-ink-secondary">Every change you save is kept as a new version.</p>
        <Button variant="primary" disabled={!dirty || saving} onClick={() => void save()} icon={saving ? <Lucide.Loader2 size={14} className="animate-spin" /> : <Lucide.Check size={14} />}>
          {saving ? 'Saving…' : 'Save connection'}
        </Button>
      </div>
    </Card>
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
      <CardTitle title="Send a test message" subtitle="Uses the saved connection and WhatsApp's standard hello_world template." icon={Lucide.Send} />
      <div className="flex flex-wrap items-end gap-3">
        <Field label="Send to" hint="With the country code, like +919800000000." className="min-w-[240px] flex-1">
          <TextField type="tel" value={to} autoComplete="off" placeholder="+919800000000" onChange={(e) => setTo(e.target.value)} disabled={!ready || sending} />
        </Field>
        <Button variant="primary" onClick={() => void send()} disabled={!ready || sending || to.trim() === ''} icon={sending ? <Lucide.Loader2 size={14} className="animate-spin" /> : <Lucide.Send size={14} />}>
          {sending ? 'Sending…' : 'Send test'}
        </Button>
      </div>
      {!ready ? <p className="mt-3 text-label text-ink-secondary">Save the phone number id and the access token first.</p> : null}
      {result ? (
        <p role={result.ok ? 'status' : 'alert'} className={`mt-3 rounded-xl border p-3 text-label ${result.ok ? 'border-success-border bg-success-bg text-success-text' : 'border-danger-border bg-danger-bg text-danger-text'}`}>
          {result.text}
        </p>
      ) : null}
    </Card>
  );
}

/** A property's WhatsApp settings: the connection, a way to test it, and its message templates. */
export function WhatsAppPanel({ propertyId, propertyName, connection, onSaved }: { propertyId: string; propertyName: string; connection: WhatsappConnection; onSaved: () => void }) {
  return (
    <div className="flex flex-col gap-4">
      <ConnectionCard key={connection.version ?? 'new'} propertyId={propertyId} connection={connection} onSaved={onSaved} />
      <TestCard propertyId={propertyId} connection={connection} />
      <WhatsAppTemplates propertyId={propertyId} propertyName={propertyName} />
    </div>
  );
}
