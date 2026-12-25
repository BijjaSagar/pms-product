import { Button } from '../../../shared/components/ui/primitives';
import { useState } from 'react';
import * as Lucide from 'lucide-react';
import type { NavTarget } from '../../../shared/config/navigation';
import { toast } from '../../../shared/utils/toast';
import { Modal } from '../../../shared/components/ui/overlays';
import { PageHeader } from '../../../shared/components/layout/PageHeader';
import { SummaryStrip } from '../../../shared/components/ui/SummaryStrip';
import { Card, CardTitle, Badge, TableContainer } from '../../../shared/components/ui/display';
import type { Tone } from '../../../shared/theme/tone';
import { Table, TableBody, TableCell, TableHeader, TableHeaderCell, TableRow } from '../../../shared/components/ui/table';

interface NightAuditProps {
  go?: (t: NavTarget) => void;
}

const AUDIT_STEPS = [
  { title: 'Pre-audit checks', hint: 'Review status and resolve issues' },
  { title: 'Post charges', hint: 'Apply room and service charges' },
  { title: 'Settle and verify', hint: 'Check payments and balances' },
  { title: 'Close day', hint: 'Lock date and roll over' },
];

const AUDIT_SUMMARY: { label: string; value: string; tone?: string }[] = [
  { label: 'Total rooms', value: '100' },
  { label: 'Occupied rooms', value: '68 (68%)' },
  { label: 'Arrivals', value: '12' },
  { label: 'Departures', value: '8' },
  { label: 'In-house guests', value: '124' },
  { label: 'Room revenue', value: '₹3,40,000' },
  { label: 'Other revenue', value: '₹45,200' },
  { label: 'Total revenue', value: '₹3,85,200', tone: 'font-semibold text-ink' },
  { label: 'Total payments', value: '₹3,72,500', tone: 'font-semibold text-success-text' },
  { label: 'Outstanding balance', value: '₹12,700', tone: 'font-semibold text-danger-text' },
];

interface ChecklistItem {
  tone: Tone;
  title: string;
  hint: string;
  count?: number;
  action?: string;
  open?: () => void;
}

export function NightAudit({ go }: NightAuditProps) {
  // Modal states
  const [wizardOpen, setWizardOpen] = useState(false);
  const [auditStep, setAuditStep] = useState<1 | 2 | 3 | 4>(1);
  const [isProcessing, setIsProcessing] = useState(false);
  const [logsModalOpen, setLogsModalOpen] = useState(false);
  const [openFoliosModalOpen, setOpenFoliosModalOpen] = useState(false);
  const [pendingPaymentsModalOpen, setPendingPaymentsModalOpen] = useState(false);
  const [unpostedChargesModalOpen, setUnpostedChargesModalOpen] = useState(false);
  const [auditCompleted, setAuditCompleted] = useState(false);

  // Business date
  const [currentBusinessDate, setCurrentBusinessDate] = useState('Tuesday, 14 Oct 2026');

  // Simulated audit run
  const handleStartAudit = () => {
    setAuditStep(1);
    setAuditCompleted(false);
    setWizardOpen(true);
  };

  const handleNextStep = () => {
    setIsProcessing(true);
    setTimeout(() => {
      setIsProcessing(false);
      if (auditStep === 1) {
        setAuditStep(2);
        toast('Pre-audit checks verified successfully', { tone: 'info' });
      } else if (auditStep === 2) {
        setAuditStep(3);
        toast('Room & service charges posted to 68 rooms', { tone: 'success' });
      } else if (auditStep === 3) {
        setAuditStep(4);
        toast('Ledgers & balances settled', { tone: 'info' });
      } else if (auditStep === 4) {
        setAuditCompleted(true);
        setCurrentBusinessDate('Wednesday, 15 Oct 2026');
        toast('Night Audit Complete! Rolled over to 15 Oct 2026', { tone: 'success' });
      }
    }, 700);
  };

  return (
    <div className="pms-page">
      {/* ================= 1. HEADER SECTION ================= */}
      <PageHeader
        title="Night audit"
        subtitle="Close the day, post room charges, settle accounts and roll over to the next day"
        action={<>
          <Button variant="secondary"
            type="button"
            onClick={() => setLogsModalOpen(true)}
            className="flex items-center gap-2 border-border bg-surface text-ink"
          >
            <Lucide.ScrollText size={16} className="text-ink-secondary" />
            <span>Audit logs</span>
          </Button>

          <Button variant="secondary"
            type="button"
            onClick={() => go?.({ view: 'reports' })}
            className="flex items-center gap-2 border-border bg-surface text-ink"
          >
            <span>View reports</span>
          </Button>
        </>}
      />

      <Card>
        <ol className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {AUDIT_STEPS.map(({ title, hint }, index) => (
            <li key={title} className="flex items-center gap-2" aria-current={index === 0 ? 'step' : undefined}>
              <span className={`tnum flex h-8 w-8 flex-none items-center justify-center rounded-full text-body font-semibold ${index === 0 ? 'bg-primary text-primary-foreground' : 'border border-border text-ink-secondary'}`}>{index + 1}</span>
              <span className="min-w-0">
                <span className="block text-body font-medium text-ink">{title}</span>
                <span className="block text-label text-ink-secondary">{hint}</span>
              </span>
            </li>
          ))}
        </ol>
      </Card>

      <SummaryStrip
        label="The day in numbers"
        items={[
          { label: 'Occupied rooms', value: '68', hint: '68 of 100 (68%)', tone: 'primary' },
          { label: 'Expected arrivals', value: '12', hint: '2 walk-ins', tone: 'neutral' },
          { label: 'Expected departures', value: '8', hint: '1 early check-out', tone: 'neutral' },
          { label: 'In-house guests', value: '2', hint: '124 total guests', tone: 'neutral' },
          { label: 'Pending issues', value: '3', hint: 'See the checklist below', tone: 'danger' },
        ]}
      />

      <div className="grid grid-cols-1 items-start gap-3 lg:grid-cols-12">
        <Card className="lg:col-span-8">
          <CardTitle
            title="Pre-audit checklist"
            subtitle="Review and resolve every item before you go on with the audit"
            badge={<Badge tone="danger">3 items pending</Badge>}
          />
          <ul className="pms-rows">
            {([
              { tone: 'danger', title: 'Open folios', hint: '3 in-house guests have open folios with balance', count: 3, action: 'View guests', open: () => setOpenFoliosModalOpen(true) },
              { tone: 'danger', title: 'Pending payments', hint: '2 bookings with pending payments', count: 2, action: 'View bookings', open: () => setPendingPaymentsModalOpen(true) },
              { tone: 'warning', title: 'Unposted charges', hint: '5 manual charges pending to post', count: 5, action: 'Review charges', open: () => setUnpostedChargesModalOpen(true) },
              { tone: 'success', title: 'Room status updated', hint: 'All room statuses are up to date' },
              { tone: 'success', title: 'No pending check-outs', hint: 'All due check-outs processed' },
              { tone: 'success', title: 'Housekeeping status', hint: 'Room status and housekeeping sync complete' },
            ] as ChecklistItem[]).map(({ tone, title, hint, count, action, open }) => (
              <li key={title} className="flex items-center justify-between gap-2">
                <div className="pms-pair">
                  <p className="text-body font-medium text-ink">{title}</p>
                  <p className="text-label text-ink-secondary">{hint}</p>
                </div>
                <div className="flex flex-none items-center gap-2">
                  <Badge tone={tone}>{count ? `${count} open` : 'Completed'}</Badge>
                  {open ? <Button variant="secondary" type="button" onClick={open}>{action}</Button> : null}
                </div>
              </li>
            ))}
          </ul>
        </Card>

        <Card className="lg:col-span-4">
          <CardTitle title="Audit summary" subtitle={`End-of-day totals for ${currentBusinessDate}`} />
          <dl className="flex flex-col gap-1 text-body">
            {AUDIT_SUMMARY.map(({ label, value, tone }) => (
              <div key={label} className="flex items-baseline justify-between gap-2">
                <dt className="text-ink-secondary">{label}</dt>
                <dd className={`tnum ${tone ?? 'font-medium text-ink'}`}>{value}</dd>
              </div>
            ))}
          </dl>
          <Button variant="primary" type="button" onClick={handleStartAudit} className="mt-2 w-full">Start night audit</Button>
        </Card>
      </div>

      {/* ================= 5. BOTTOM 3 DATA TABLES SECTION ================= */}
      <div className="grid grid-cols-1 items-start gap-3 xl:grid-cols-2 2xl:grid-cols-3 max-2xl:[&>*:last-child]:xl:col-span-2">
        {/* Table 1: In-House Guests with Balance */}
        <Card>
          <CardTitle title="In-house guests with balance" action={<Button variant="secondary"
                type="button"
                onClick={() => setOpenFoliosModalOpen(true)}
              >
                View all (3)
              </Button>} />
          <TableContainer><Table className="[&_td]:whitespace-nowrap">
                <TableHeader>
                  <TableRow>
                    <TableHeaderCell>Guest name</TableHeaderCell>
                    <TableHeaderCell>Room</TableHeaderCell>
                    <TableHeaderCell className="text-right">Balance (₹)</TableHeaderCell>
                    <TableHeaderCell className="text-right">Status</TableHeaderCell>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  <TableRow>
                    <TableCell className="font-medium text-ink">Rahul Mehta</TableCell>
                    <TableCell className="text-ink-secondary">205</TableCell>
                    <TableCell className="tnum text-right font-medium text-ink">2,500.00</TableCell>
                    <TableCell className="text-right">
                      <Badge tone="danger">Open</Badge>
                    </TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell className="font-medium text-ink">Sarah Wilson</TableCell>
                    <TableCell className="text-ink-secondary">312</TableCell>
                    <TableCell className="tnum text-right font-medium text-ink">1,200.00</TableCell>
                    <TableCell className="text-right">
                      <Badge tone="danger">Open</Badge>
                    </TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell className="font-medium text-ink">Amit Kumar</TableCell>
                    <TableCell className="text-ink-secondary">418</TableCell>
                    <TableCell className="tnum text-right font-medium text-ink">3,000.00</TableCell>
                    <TableCell className="text-right">
                      <Badge tone="danger">Open</Badge>
                    </TableCell>
                  </TableRow>
                </TableBody>
              </Table></TableContainer>
        </Card>

        {/* Table 2: Pending Payments */}
        <Card>
          <CardTitle title="Pending payments" action={<Button variant="secondary"
                type="button"
                onClick={() => setPendingPaymentsModalOpen(true)}
              >
                View all (2)
              </Button>} />
          <TableContainer><Table className="[&_td]:whitespace-nowrap">
                <TableHeader>
                  <TableRow>
                    <TableHeaderCell>Booking ID</TableHeaderCell>
                    <TableHeaderCell>Guest name</TableHeaderCell>
                    <TableHeaderCell className="text-right">Amount (₹)</TableHeaderCell>
                    <TableHeaderCell className="text-right">Due date</TableHeaderCell>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  <TableRow>
                    <TableCell className="font-semibold text-ink">BK123456</TableCell>
                    <TableCell className="text-ink-secondary">John Smith</TableCell>
                    <TableCell className="tnum text-right font-medium text-ink">5,000.00</TableCell>
                    <TableCell className="text-right text-ink-secondary">14 Oct 2026</TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell className="font-semibold text-ink">BK123789</TableCell>
                    <TableCell className="text-ink-secondary">Priya Sharma</TableCell>
                    <TableCell className="tnum text-right font-medium text-ink">7,500.00</TableCell>
                    <TableCell className="text-right text-ink-secondary">14 Oct 2026</TableCell>
                  </TableRow>
                </TableBody>
              </Table></TableContainer>
        </Card>

        {/* Table 3: Recent Audit History */}
        <Card>
          <CardTitle title="Recent audit history" action={<Button variant="secondary"
                type="button"
                onClick={() => setLogsModalOpen(true)}
              >
                View all
              </Button>} />
          <TableContainer><Table className="[&_td]:whitespace-nowrap">
                <TableHeader>
                  <TableRow>
                    <TableHeaderCell>Date</TableHeaderCell>
                    <TableHeaderCell>Status</TableHeaderCell>
                    <TableHeaderCell className="text-right">Total revenue (₹)</TableHeaderCell>
                    <TableHeaderCell className="text-right">User</TableHeaderCell>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  <TableRow>
                    <TableCell className="font-medium text-ink">13 Oct 2026</TableCell>
                    <TableCell>
                      <Badge tone="success">Completed</Badge>
                    </TableCell>
                    <TableCell className="tnum text-right font-medium text-ink">3,72,800</TableCell>
                    <TableCell className="text-right text-ink-secondary">Admin</TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell className="font-medium text-ink">12 Oct 2026</TableCell>
                    <TableCell>
                      <Badge tone="success">Completed</Badge>
                    </TableCell>
                    <TableCell className="tnum text-right font-medium text-ink">3,68,500</TableCell>
                    <TableCell className="text-right text-ink-secondary">Admin</TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell className="font-medium text-ink">11 Oct 2026</TableCell>
                    <TableCell>
                      <Badge tone="success">Completed</Badge>
                    </TableCell>
                    <TableCell className="tnum text-right font-medium text-ink">3,55,200</TableCell>
                    <TableCell className="text-right text-ink-secondary">Manager</TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell className="font-medium text-ink">10 Oct 2026</TableCell>
                    <TableCell>
                      <Badge tone="success">Completed</Badge>
                    </TableCell>
                    <TableCell className="tnum text-right font-medium text-ink">3,61,400</TableCell>
                    <TableCell className="text-right text-ink-secondary">Admin</TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell className="font-medium text-ink">9 Oct 2026</TableCell>
                    <TableCell>
                      <Badge tone="success">Completed</Badge>
                    </TableCell>
                    <TableCell className="tnum text-right font-medium text-ink">3,48,900</TableCell>
                    <TableCell className="text-right text-ink-secondary">Manager</TableCell>
                  </TableRow>
                </TableBody>
              </Table></TableContainer>
        </Card>
      </div>

      {/* ================= 6. INTERACTIVE NIGHT AUDIT RUN WIZARD MODAL ================= */}
      <Modal
        open={wizardOpen}
        onClose={() => setWizardOpen(false)}
        title="Night audit day close wizard"
        subtitle={`Audit date: ${currentBusinessDate}`}
        footer={
          <div className="flex w-full flex-wrap items-center justify-end gap-2">
            <Button variant="secondary"
              type="button"
              onClick={() => setWizardOpen(false)}
            >
              {auditCompleted ? 'Close' : 'Cancel'}
            </Button>

            {!auditCompleted ? (
              <Button variant="primary"
                type="button"
                onClick={handleNextStep}
                disabled={isProcessing}
                className="flex items-center gap-2"
              >
                {isProcessing ? (
                  <>
                    <Lucide.Loader2 size={16} className="animate-spin" />
                    <span>Working…</span>
                  </>
                ) : auditStep === 1 ? (
                  <>
                    <span>Confirm checks</span>
                  </>
                ) : auditStep === 2 ? (
                  <>
                    <span>Post all room &amp; extra charges</span>
                  </>
                ) : auditStep === 3 ? (
                  <>
                    <span>Verify ledgers &amp; trial balance</span>
                  </>
                ) : (
                  <>
                    <span>Finalize close day &amp; roll over date</span>
                  </>
                )}
              </Button>
            ) : (
              <Button variant="primary"
                type="button"
                onClick={() => setWizardOpen(false)}
              >
                Done
              </Button>
            )}
          </div>
        }
      >
        <div className="flex flex-col gap-2 py-2 text-label">
          {!auditCompleted ? (
            <>
              {/* Step tracker in modal */}
              <div className="pms-panel pms-panel-sunken flex items-center justify-between">
                {[
                  { step: 1, label: 'Pre-audit' },
                  { step: 2, label: 'Post charges' },
                  { step: 3, label: 'Settle ledgers' },
                  { step: 4, label: 'Date rollover' },
                ].map((s) => (
                  <div key={s.step} className="flex items-center gap-2">
                    <span
                      className={`w-6 h-6 rounded-full flex items-center justify-center font-semibold text-label ${
                        auditStep === s.step
                          ? 'bg-primary text-primary-foreground'
                          : auditStep > s.step
                          ? 'bg-success-bg text-success-text'
                          : 'bg-ink/5 text-ink-secondary'
                      }`}
                    >
                      {auditStep > s.step ? '✓' : s.step}
                    </span>
                    <span className={`font-medium ${auditStep === s.step ? 'text-ink' : 'text-ink-secondary'}`}>
                      {s.label}
                    </span>
                  </div>
                ))}
              </div>

              {auditStep === 1 && (
                <div className="pms-panel flex flex-col gap-2">
                  <h4 className="font-semibold text-body text-ink">Step 1: Checks before closing</h4>
                  <p className="text-ink-secondary leading-relaxed">
                    Checking departures, arrivals, in-house guest folios, and housekeeping room synchronization.
                  </p>
                  <div className="mt-1 flex flex-col gap-2 text-label">
                    <div className="flex justify-between items-center py-1 border-b border-hairline">
                      <span>Expected departures processed</span>
                      <span className="font-semibold text-success-text">8 / 8 (Completed)</span>
                    </div>
                    <div className="flex justify-between items-center py-1 border-b border-hairline">
                      <span>Occupied rooms cleaned &amp; inspected</span>
                      <span className="font-semibold text-success-text">100% Up to date</span>
                    </div>
                    <div className="flex justify-between items-center py-1">
                      <span>Open folios with a pending balance</span>
                      <span className="font-semibold text-warning-text">3 guests (Carried over to next business day)</span>
                    </div>
                  </div>
                </div>
              )}

              {auditStep === 2 && (
                <div className="pms-panel flex flex-col gap-2">
                  <h4 className="font-semibold text-body text-ink">Step 2: Post room and recurring charges</h4>
                  <p className="text-ink-secondary leading-relaxed">
                    Automated posting engine will apply room tariff, GST, and daily recurring package charges across all 68 occupied guest rooms.
                  </p>
                  <div className="p-2 rounded-control bg-info-bg/70 border border-info-border/50 mt-1">
                    <p className="font-semibold text-info-text">Estimated room postings: ₹3,40,000</p>
                    <p className="text-label text-info-text mt-0.5">68 active guest rooms × average nightly rate</p>
                  </div>
                </div>
              )}

              {auditStep === 3 && (
                <div className="pms-panel flex flex-col gap-2">
                  <h4 className="font-semibold text-body text-ink">Step 3: Settle and check the ledgers</h4>
                  <p className="text-ink-secondary leading-relaxed">
                    Balancing the Guest Ledger, City Ledger, and Deposit Ledger against payments captured today.
                  </p>
                  <div className="grid grid-cols-2 gap-3 mt-1">
                    <div className="pms-panel pms-panel-sunken">
                      <span className="text-ink-secondary text-label block">Payments reconciled</span>
                      <span className="font-semibold text-ink font-mono text-body">₹3,72,500</span>
                    </div>
                    <div className="pms-panel pms-panel-sunken">
                      <span className="text-ink-secondary text-label block">Ledger variance</span>
                      <span className="font-semibold text-success-text font-mono text-body">₹0.00 (Balanced)</span>
                    </div>
                  </div>
                </div>
              )}

              {auditStep === 4 && (
                <div className="pms-panel flex flex-col gap-2">
                  <h4 className="font-semibold text-body text-ink">Step 4: Move to the next business date</h4>
                  <p className="text-ink-secondary leading-relaxed">
                    Final lock of financial transactions for <strong>14 Oct 2026</strong>. System will advance the PMS operating date to <strong>Wednesday, 15 Oct 2026</strong>.
                  </p>
                  <div className="pms-notice pms-notice-warning mt-1">
                    <p className="font-semibold text-warning-text">Notice:</p>
                    <p className="text-label text-warning-text mt-0.5">
                      Once confirmed, the current business date will close permanently and post-audit reports will be generated.
                    </p>
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="py-4 flex flex-col items-center justify-center text-center gap-2">
              <div className="w-14 h-14 rounded-full bg-success-bg text-success-text flex items-center justify-center">
                <Lucide.CheckCircle2 size={32} />
              </div>
              <h3 className="font-semibold text-body text-ink">Night audit completed</h3>
              <p className="text-ink-secondary max-w-sm text-label leading-relaxed">
                The business day has been successfully closed. All room charges have posted, ledger accounts are balanced, and the system business date has advanced to <strong>Wednesday, 15 Oct 2026</strong>.
              </p>
            </div>
          )}
        </div>
      </Modal>

      {/* ================= 7. AUDIT LOGS MODAL ================= */}
      <Modal
        open={logsModalOpen}
        onClose={() => setLogsModalOpen(false)}
        title="Night audit execution logs"
        subtitle="Historical run logs, automated charges & system rollover timestamps"
        footer={
          <Button variant="secondary"
            type="button"
            onClick={() => setLogsModalOpen(false)}
          >
            Close
          </Button>
        }
      >
        <div className="flex flex-col gap-2 py-2 text-label">
          {[
            { time: '14 Oct 2026, 11:45 PM', action: 'Daily flash report & pre-audit check snapshot generated', user: 'System', status: 'Success' },
            { time: '13 Oct 2026, 11:58 PM', action: 'Day closed: Business date rolled from 13 Oct to 14 Oct', user: 'Admin (Karan)', status: 'Success' },
            { time: '13 Oct 2026, 11:55 PM', action: '68 room tariff charges & 12% GST auto-posted to in-house folios', user: 'Admin (Karan)', status: 'Success' },
            { time: '13 Oct 2026, 11:50 PM', action: 'Audit verification: ₹3,72,800 total payments balanced', user: 'Admin (Karan)', status: 'Success' },
            { time: '12 Oct 2026, 11:59 PM', action: 'Day closed: Business date rolled from 12 Oct to 13 Oct', user: 'Admin (Karan)', status: 'Success' },
            { time: '11 Oct 2026, 11:58 PM', action: 'Day closed: Business date rolled from 11 Oct to 12 Oct', user: 'Manager (Sunita)', status: 'Success' },
          ].map((log, i) => (
            <div key={i} className="pms-panel pms-panel-sunken flex items-start justify-between gap-2">
              <div>
                <p className="font-semibold text-ink">{log.action}</p>
                <p className="text-label text-ink-secondary mt-0.5">By {log.user} · {log.time}</p>
              </div>
              <Badge tone="success">{log.status}</Badge>
            </div>
          ))}
        </div>
      </Modal>

      {/* ================= 8. OPEN FOLIOS MODAL ================= */}
      <Modal
        open={openFoliosModalOpen}
        onClose={() => setOpenFoliosModalOpen(false)}
        title="Open folios with a pending balance"
        subtitle="In-house guests with outstanding balances prior to night audit"
        footer={
          <div className="flex justify-between items-center w-full">
            <Button variant="secondary"
              type="button"
              onClick={() => {
                setOpenFoliosModalOpen(false);
                go?.({ view: 'folios' });
              }}
            >
              Open folios and billing
            </Button>
            <Button variant="primary"
              type="button"
              onClick={() => setOpenFoliosModalOpen(false)}
            >
              Done
            </Button>
          </div>
        }
      >
        <div className="flex flex-col gap-2 py-2 text-label">
          {[
            { name: 'Rahul Mehta', room: '205', balance: '₹2,500.00', checkOut: 'Tomorrow, 15 Oct' },
            { name: 'Sarah Wilson', room: '312', balance: '₹1,200.00', checkOut: '16 Oct 2026' },
            { name: 'Amit Kumar', room: '418', balance: '₹3,000.00', checkOut: '17 Oct 2026' },
          ].map((item, i) => (
            <div key={i} className="pms-panel pms-panel-sunken flex items-center justify-between gap-2">
              <div>
                <p className="font-semibold text-ink">{item.name} (Room {item.room})</p>
                <p className="text-label text-ink-secondary">Due checkout: {item.checkOut}</p>
              </div>
              <span className="font-mono font-semibold text-danger-text text-body">{item.balance}</span>
            </div>
          ))}
        </div>
      </Modal>

      {/* ================= 9. PENDING PAYMENTS MODAL ================= */}
      <Modal
        open={pendingPaymentsModalOpen}
        onClose={() => setPendingPaymentsModalOpen(false)}
        title="Pending payments checklist"
        subtitle="Unsettled pre-authorizations and pending transactions"
        footer={
          <Button variant="primary"
            type="button"
            onClick={() => setPendingPaymentsModalOpen(false)}
          >
            Close
          </Button>
        }
      >
        <div className="flex flex-col gap-2 py-2 text-label">
          {[
            { id: 'BK123456', guest: 'John Smith', amount: '₹5,000.00', reason: 'Online Gateway Pre-Auth awaiting card capture' },
            { id: 'BK123789', guest: 'Priya Sharma', amount: '₹7,500.00', reason: 'Corporate direct bill awaiting company voucher' },
          ].map((item, i) => (
            <div key={i} className="pms-panel pms-panel-sunken flex items-center justify-between gap-2">
              <div>
                <p className="font-semibold text-ink">{item.id} • {item.guest}</p>
                <p className="text-label text-ink-secondary">{item.reason}</p>
              </div>
              <span className="font-mono font-semibold text-ink text-body">{item.amount}</span>
            </div>
          ))}
        </div>
      </Modal>

      {/* ================= 10. UNPOSTED CHARGES MODAL ================= */}
      <Modal
        open={unpostedChargesModalOpen}
        onClose={() => setUnpostedChargesModalOpen(false)}
        title="Unposted manual charges"
        subtitle="5 incidentals and restaurant tickets pending posting"
        footer={
          <div className="flex justify-between items-center w-full">
            <Button variant="primary"
              type="button"
              onClick={() => {
                setUnpostedChargesModalOpen(false);
                toast('All 5 manual charges auto-posted', { tone: 'success' });
              }}
            >
              Post all 5 charges
            </Button>
            <Button variant="secondary"
              type="button"
              onClick={() => setUnpostedChargesModalOpen(false)}
            >
              Close
            </Button>
          </div>
        }
      >
        <div className="flex flex-col gap-2 py-2 text-label">
          {[
            { room: '201', desc: 'In-Room Dining (Dinner for 2)', amount: '₹1,450.00' },
            { room: '304', desc: 'Laundry Express Service', amount: '₹680.00' },
            { room: '105', desc: 'Minibar Beverages', amount: '₹340.00' },
            { room: '412', desc: 'Airport Pickup Cab', amount: '₹1,800.00' },
            { room: '501', desc: 'Spa Ayurvedic Therapy', amount: '₹2,500.00' },
          ].map((c, i) => (
            <div key={i} className="pms-panel pms-panel-sunken flex items-center justify-between gap-2">
              <div>
                <p className="font-semibold text-ink">Room {c.room} • {c.desc}</p>
              </div>
              <span className="font-mono font-semibold text-ink text-body">{c.amount}</span>
            </div>
          ))}
        </div>
      </Modal>
    </div>
  );
}
