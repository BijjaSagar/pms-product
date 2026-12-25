import { Button, SelectField, TextField } from '../../../../shared/components/ui/primitives';
import * as Lucide from 'lucide-react';
import { ROOM_TYPES } from '../../../../shared/mocks/channelManager';
import type { Channel, RateMapping } from '../../../../shared/types/channelManager';
import { Table, TableBody, TableCell, TableHeader, TableHeaderCell, TableRow } from '../../../../shared/components/ui/table';
import { Card, CardTitle, TableContainer } from '../../../../shared/components/ui/display';
import { EmptyNote } from '../../../../shared/components/ui/ops';

interface Props {
  mappings: RateMapping[];
  channels: Channel[];
  onChange: (id: string, field: keyof RateMapping, value: string) => void;
  onAdd: () => void;
  onSave: () => void;
}

const RATE_PLANS = ['Best Available Rate', 'Room Only', 'Breakfast Included', 'Half Board', 'Advance Purchase', 'Member Discount', 'Corporate Rate'];

export function MappingPanel({ mappings, channels, onChange, onAdd, onSave }: Props) {
  return (
    <Card role="region" aria-label="Room & rate mapping">
      <CardTitle title="Room & rate mapping" subtitle="Match internal inventory and rate plans to each channel’s product codes"
        action={<><div className="flex gap-2"><Button variant="secondary" type="button" onClick={onAdd} ><Lucide.Plus size={16} /> Add mapping</Button><Button variant="primary" type="button" onClick={onSave} ><Lucide.Upload size={16} /> Save mappings</Button></div></>}
      />
      <TableContainer>
        <Table className="min-w-[850px]">
          <TableHeader><TableRow><TableHeaderCell>Channel</TableHeaderCell><TableHeaderCell>Room type</TableHeaderCell><TableHeaderCell>Rate plan</TableHeaderCell><TableHeaderCell>External code</TableHeaderCell><TableHeaderCell>Status</TableHeaderCell><TableHeaderCell className="text-right">Action</TableHeaderCell></TableRow></TableHeader>
          <TableBody>
            {mappings.map((mapping) => {
              return (
                <TableRow key={mapping.id}>
                  <TableCell><SelectField value={mapping.channelId} onChange={(event) => onChange(mapping.id, 'channelId', event.target.value)} aria-label={`Channel for mapping ${mapping.id}`} className="min-w-[140px]">{channels.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</SelectField></TableCell>
                  <TableCell><SelectField value={mapping.roomType} onChange={(event) => onChange(mapping.id, 'roomType', event.target.value)} aria-label={`Room type for mapping ${mapping.id}`} className="min-w-[130px]">{ROOM_TYPES.map((roomType) => <option key={roomType}>{roomType}</option>)}</SelectField></TableCell>
                  <TableCell><SelectField value={mapping.ratePlan} onChange={(event) => onChange(mapping.id, 'ratePlan', event.target.value)} aria-label={`Rate plan for mapping ${mapping.id}`} className="min-w-[170px]">{RATE_PLANS.map((plan) => <option key={plan}>{plan}</option>)}</SelectField></TableCell>
                  <TableCell><TextField value={mapping.externalCode} onChange={(event) => onChange(mapping.id, 'externalCode', event.target.value)} aria-label={`External code for mapping ${mapping.id}`} className="min-w-[150px] font-mono" /></TableCell>
                  <TableCell><span className={`inline-flex items-center gap-2 text-label font-medium ${mapping.status === 'Mapped' ? 'text-success-text' : 'text-warning-text'}`}><span className={`h-1.5 w-1.5 rounded-full ${mapping.status === 'Mapped' ? 'bg-success-text' : 'bg-warning-text'}`} />{mapping.status}</span></TableCell>
                  <TableCell className="text-right"><Button variant="secondary" type="button" onClick={() => onChange(mapping.id, 'status', mapping.status === 'Mapped' ? 'Needs review' : 'Mapped')}>{mapping.status === 'Mapped' ? 'Review' : 'Mark mapped'}</Button></TableCell>
                </TableRow>
              );
            })}
            {mappings.length === 0 && <TableRow><TableCell colSpan={6}><EmptyNote>No mappings configured</EmptyNote></TableCell></TableRow>}
          </TableBody>
        </Table>
      </TableContainer>
      <div className="pms-card-foot flex items-start gap-2"><Lucide.Info size={16} className="mt-0.5 flex-none" /><span>Mapping changes are a local demo and do not update external channel services.</span></div>
    </Card>
  );
}
