import { useState } from 'react';
import * as Lucide from 'lucide-react';
import { CardSkeleton } from '../../../shared/components/feedback/Skeleton';
import { Field } from '../../../shared/components/ui/controls';
import { Badge, Card, CardTitle, TableContainer } from '../../../shared/components/ui/display';
import { EmptyNote } from '../../../shared/components/ui/ops';
import { Modal } from '../../../shared/components/ui/overlays';
import { Button, IconButton, SelectField, TextArea, TextField } from '../../../shared/components/ui/primitives';
import { displayError } from '../../../shared/services/errors';
import { useApiResource } from '../../../shared/services/useApiResource';
import { TEMPLATE_STATUSES, whatsappApi } from '../../../shared/services/whatsappApi';
import type { TemplateStatus, WhatsappTemplate } from '../../../shared/services/whatsappApi';
import { toast } from '../../../shared/utils/toast';
import type { BadgeTone } from '../../../shared/utils/status';
import { Table, TableBody, TableCell, TableHeader, TableHeaderCell, TableRow } from '../../../shared/components/ui/table';

const STATUS_TONE: Record<TemplateStatus, BadgeTone> = { DRAFT: 'neutral', SUBMITTED: 'info', APPROVED: 'success', REJECTED: 'danger' };
const STATUS_LABEL: Record<TemplateStatus, string> = { DRAFT: 'Draft', SUBMITTED: 'Submitted', APPROVED: 'Approved', REJECTED: 'Rejected' };

/** Add or edit one template. Which property it belongs to is chosen when it is added and never changes. */
function TemplateDialog({ propertyId, propertyName, template, onClose, onSaved }: { propertyId: string; propertyName: string; template: WhatsappTemplate | null; onClose: () => void; onSaved: () => void }) {
  const [forThisProperty, setForThisProperty] = useState(template ? template.scope === 'property' : true);
  const [event, setEvent] = useState(template?.event ?? '');
  const [language, setLanguage] = useState(template?.language ?? 'en_US');
  const [name, setName] = useState(template?.name ?? '');
  const [body, setBody] = useState(template?.body ?? '');
  const [providerTemplateId, setProviderTemplateId] = useState(template?.providerTemplateId ?? '');
  const [status, setStatus] = useState<TemplateStatus>(template?.status ?? 'DRAFT');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const fields = { event: event.trim(), language: language.trim(), name: name.trim(), body, providerTemplateId: providerTemplateId.trim() || null, status };
      if (template) await whatsappApi.updateTemplate(template.id, fields);
      else await whatsappApi.createTemplate({ ...fields, propertyId: forThisProperty ? propertyId : null });
      toast(template ? 'Template updated' : 'Template added', { detail: `${fields.event} · ${fields.language}`, tone: 'success' });
      onSaved();
    } catch (cause) {
      setError(displayError(cause));
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      wide
      onClose={onClose}
      title={template ? 'Edit template' : 'Add a template'}
      subtitle="Checked against WhatsApp's template rules when you save"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button variant="primary" onClick={() => void save()} disabled={saving} icon={saving ? <Lucide.Loader2 size={16} className="animate-spin" /> : undefined}>
            {saving ? 'Saving…' : template ? 'Save changes' : 'Add template'}
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-x-2 gap-y-2 py-2 sm:grid-cols-2">
        {template ? (
          <p className="text-label text-ink-secondary sm:col-span-2">{template.scope === 'platform' ? 'A platform default: every property starts from it.' : `This property's own template, replacing the default for ${propertyName}.`}</p>
        ) : (
          <Field label="Applies to" className="sm:col-span-2">
            <SelectField value={forThisProperty ? 'property' : 'platform'} onChange={(e) => setForThisProperty(e.target.value === 'property')} disabled={saving}>
              <option value="property">{propertyName} only</option>
              <option value="platform">Every property (platform default)</option>
            </SelectField>
          </Field>
        )}
        <Field label="Event" required hint="What sends it, like booking-confirmed">
          <TextField value={event} maxLength={40} autoComplete="off" onChange={(e) => setEvent(e.target.value)} disabled={saving} />
        </Field>
        <Field label="Language" required hint="Like en or en_US">
          <TextField value={language} maxLength={10} autoComplete="off" onChange={(e) => setLanguage(e.target.value)} disabled={saving} />
        </Field>
        <Field label="Template name at WhatsApp" required hint="Lowercase letters, digits and underscores">
          <TextField value={name} maxLength={512} autoComplete="off" onChange={(e) => setName(e.target.value)} disabled={saving} />
        </Field>
        <Field label="Approval status">
          <SelectField value={status} onChange={(e) => setStatus(e.target.value as TemplateStatus)} disabled={saving}>
            {TEMPLATE_STATUSES.map((item) => (
              <option key={item} value={item}>
                {STATUS_LABEL[item]}
              </option>
            ))}
          </SelectField>
        </Field>
        <Field label="Message text" required hint="Use {{1}}, {{2}} for guest details. It cannot start or end with one" className="sm:col-span-2">
          <TextArea rows={5} value={body} maxLength={2000} onChange={(e) => setBody(e.target.value)} disabled={saving} />
          <span className="mt-1 block text-right text-label text-ink-secondary">{body.length} / 1024</span>
        </Field>
        <Field label="WhatsApp's template id" hint="Once WhatsApp has approved it" className="sm:col-span-2">
          <TextField value={providerTemplateId} maxLength={100} autoComplete="off" onChange={(e) => setProviderTemplateId(e.target.value)} disabled={saving} />
        </Field>
        {error ? (
          <p role="alert" className="pms-notice pms-notice-danger sm:col-span-2">
            {error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}

/** The platform's default templates and this property's own. */
export function WhatsAppTemplates({ propertyId, propertyName }: { propertyId: string; propertyName: string }) {
  const templates = useApiResource(() => whatsappApi.templates(propertyId), [propertyId]);
  const [dialog, setDialog] = useState<{ template: WhatsappTemplate | null } | null>(null);
  const list = templates.data;

  return (
    <Card>
      <CardTitle
        title="Message templates"
        subtitle="Each event has a platform default; a property can use its own instead"
        action={
          <Button variant="secondary" onClick={() => setDialog({ template: null })} icon={<Lucide.Plus size={16} />}>
            Add template
          </Button>
        }
      />
      {!list && templates.loading ? (
        <CardSkeleton lines={4} label="Loading templates" />
      ) : templates.error && !list ? (
        <div role="alert" className="flex flex-col items-start gap-2 py-2 text-body text-danger-text">
          <span>Could not load the templates: {templates.error}</span>
          <Button variant="secondary" onClick={templates.refresh} icon={<Lucide.RefreshCw size={16} />}>
            Try again
          </Button>
        </div>
      ) : list && list.length === 0 ? (
        <EmptyNote>No templates yet. Add one for each message you want to send</EmptyNote>
      ) : list ? (
        <TableContainer busy={templates.loading}>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHeaderCell>Event</TableHeaderCell>
                  <TableHeaderCell>Language</TableHeaderCell>
                  <TableHeaderCell>Applies to</TableHeaderCell>
                  <TableHeaderCell>Status</TableHeaderCell>
                  <TableHeaderCell className="text-right">Action</TableHeaderCell>
                </TableRow>
              </TableHeader>
              <TableBody>
                {list.map((template) => (
                  <TableRow key={template.id}>
                    <TableCell>
                      <span className="block font-medium text-ink">{template.event}</span>
                      <span className="block text-label text-ink-secondary">{template.name}</span>
                    </TableCell>
                    <TableCell className="text-ink-secondary">{template.language}</TableCell>
                    <TableCell>
                      <Badge tone={template.scope === 'property' ? 'info' : 'neutral'}>
                        {template.scope === 'property' ? propertyName : 'Every property'}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge tone={STATUS_TONE[template.status]}>
                        {STATUS_LABEL[template.status]}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <IconButton title={`Edit ${template.event}`} aria-label={`Edit ${template.event} (${template.language})`} onClick={() => setDialog({ template })}>
                        <Lucide.Pencil size={16} />
                      </IconButton>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
      ) : null}

      {dialog ? (
        <TemplateDialog
          propertyId={propertyId}
          propertyName={propertyName}
          template={dialog.template}
          onClose={() => setDialog(null)}
          onSaved={() => {
            setDialog(null);
            templates.refresh();
          }}
        />
      ) : null}
    </Card>
  );
}
