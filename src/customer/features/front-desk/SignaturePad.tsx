import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { Modal } from '../../../shared/components/ui/overlays';
import { Button } from '../../../shared/components/ui/primitives';
import type { Booking } from '../../../shared/services/deskApi';
import { Line } from './DeskParts';
import { roomText, rupees, stayText } from './deskText';

const [WIDTH, HEIGHT] = [640, 200];

/** The registration card on the screen: what the guest agrees to, and a field to sign in. */
export function SignaturePad({ row, guests, busy, onSign, onClose }: { row: Booking; guests: string[]; busy: boolean; onSign: (png: string) => void; onClose: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [length, setLength] = useState(0);
  const last = useRef<{ x: number; y: number } | null>(null);
  const blank = () => {
    const pen = canvas.current!.getContext('2d')!;
    // Always black on white, as on paper: the picture is printed later.
    pen.fillStyle = 'white';
    pen.fillRect(0, 0, WIDTH, HEIGHT);
  };
  useEffect(blank, []);
  const point = (event: PointerEvent<HTMLCanvasElement>) => {
    const area = event.currentTarget.getBoundingClientRect();
    return { x: ((event.clientX - area.left) / area.width) * WIDTH, y: ((event.clientY - area.top) / area.height) * HEIGHT };
  };
  const draw = (event: PointerEvent<HTMLCanvasElement>) => {
    const from = last.current;
    if (!from) return;
    const to = point(event);
    const pen = event.currentTarget.getContext('2d')!;
    pen.strokeStyle = 'black';
    pen.lineWidth = 3;
    pen.lineCap = 'round';
    pen.beginPath();
    pen.moveTo(from.x, from.y);
    pen.lineTo(to.x, to.y);
    pen.stroke();
    last.current = to;
    setLength((value) => value + Math.hypot(to.x - from.x, to.y - from.y));
  };
  return (
    <Modal
      open wide onClose={busy ? () => undefined : onClose} title="Registration card" subtitle={row.bookingCode}
      footer={
        <>
          <Button variant="secondary" type="button" disabled={busy} onClick={onClose}>Cancel</Button>
          <Button variant="secondary" type="button" disabled={busy || length === 0} onClick={() => { blank(); setLength(0); }}>Clear</Button>
          <Button variant="primary" type="button" disabled={busy || length < 60} onClick={() => onSign(canvas.current!.toDataURL('image/png'))}>{busy ? 'Saving…' : 'Save signature'}</Button>
        </>
      }
    >
      <div className="flex flex-col gap-2">
        <dl className="flex flex-col gap-2">
          <Line label="Guests">{guests.join(', ')}</Line>
          <Line label="Stay">{stayText(row)}</Line>
          <Line label="Room">{roomText(row).main} · {roomText(row).type}</Line>
          <Line label="Total with GST">{rupees(row.totalAmount)}</Line>
        </dl>
        {row.terms ? <p className="text-label text-ink-secondary">Cancellation: {row.terms.late} Not arriving: {row.terms.noShow}</p> : null}
        <p className="text-body text-ink">My details are correct, and I follow the rules of the hotel.</p>
        <canvas
          ref={canvas} width={WIDTH} height={HEIGHT} aria-label="Sign here" className="w-full touch-none rounded-control border border-dashed border-border cursor-crosshair"
          onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); last.current = point(event); }}
          onPointerMove={draw} onPointerUp={() => { last.current = null; }} onPointerCancel={() => { last.current = null; }}
        />
        <p className="text-label text-ink-secondary">Sign in the field above with a finger, a pen or the mouse.</p>
      </div>
    </Modal>
  );
}
