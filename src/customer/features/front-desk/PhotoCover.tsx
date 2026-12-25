import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { Modal } from '../../../shared/components/ui/overlays';
import { Button } from '../../../shared/components/ui/primitives';
import { StepNotice } from '../reservations/StayStepParts';

const LONGEST = 1600;
const MAX_BYTES = 1_400_000;
interface Box { x: number; y: number; w: number; h: number }

const toJpeg = (canvas: HTMLCanvasElement, quality: number) => new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', quality));

/** Makes an ID photo small enough to keep, and lets the desk black out a number that must not be kept. */
export function PhotoCover({ file, mustCover, onUse, onClose }: { file: File; mustCover: boolean; onUse: (photo: Blob) => void; onClose: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const [picture, setPicture] = useState<ImageBitmap | null>(null);
  const [boxes, setBoxes] = useState<Box[]>([]);
  const [drawing, setDrawing] = useState<Box | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let live = true;
    createImageBitmap(file).then((image) => live && setPicture(image), () => live && setError('This file is not a picture that can be read. Take the photo again.'));
    return () => { live = false; };
  }, [file]);

  useEffect(() => {
    const target = canvas.current;
    if (!picture || !target) return;
    const scale = Math.min(1, LONGEST / Math.max(picture.width, picture.height));
    target.width = Math.round(picture.width * scale);
    target.height = Math.round(picture.height * scale);
    const pen = target.getContext('2d')!;
    pen.drawImage(picture, 0, 0, target.width, target.height);
    pen.fillStyle = 'black';
    for (const box of drawing ? [...boxes, drawing] : boxes) pen.fillRect(box.x, box.y, box.w, box.h);
  }, [picture, boxes, drawing]);

  const point = (event: PointerEvent<HTMLCanvasElement>) => {
    const area = event.currentTarget.getBoundingClientRect();
    return { x: ((event.clientX - area.left) / area.width) * event.currentTarget.width, y: ((event.clientY - area.top) / area.height) * event.currentTarget.height };
  };
  const boxTo = (end: { x: number; y: number }): Box => {
    const from = start.current!;
    return { x: Math.min(from.x, end.x), y: Math.min(from.y, end.y), w: Math.abs(end.x - from.x), h: Math.abs(end.y - from.y) };
  };
  const use = async () => {
    for (const quality of [0.85, 0.7, 0.5, 0.35]) {
      const photo = await toJpeg(canvas.current!, quality);
      if (photo && photo.size <= MAX_BYTES) return onUse(photo);
    }
    setError('The photo is too large. Take it again from closer.');
  };

  return (
    <Modal
      open wide onClose={onClose} title={mustCover ? 'Cover the Aadhaar number' : 'Check the photo'}
      footer={
        <>
          <Button variant="secondary" type="button" onClick={onClose}>Cancel</Button>
          {boxes.length > 0 ? <Button variant="secondary" type="button" onClick={() => setBoxes(boxes.slice(0, -1))}>Remove last cover</Button> : null}
          <Button variant="primary" type="button" disabled={!picture || (mustCover && boxes.length === 0)} onClick={() => void use()}>Use this photo</Button>
        </>
      }
    >
      <div className="flex flex-col gap-2">
        <StepNotice tone="info" text={mustCover ? 'Draw over the first 8 digits. Only the last 4 digits of an Aadhaar number may be kept.' : 'All of the ID should be readable. Draw over anything the hotel should not keep.'} />
        {error ? <StepNotice tone="danger" text={error} /> : null}
        <canvas
          ref={canvas} aria-label="Photo of the ID. Drag to cover a part." className="max-h-[55dvh] max-w-full touch-none self-center rounded-control border border-border cursor-crosshair"
          onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); start.current = point(event); }}
          onPointerMove={(event) => { if (start.current) setDrawing(boxTo(point(event))); }}
          onPointerUp={(event) => {
            if (!start.current) return;
            const box = boxTo(point(event));
            start.current = null;
            setDrawing(null);
            if (box.w > 8 && box.h > 8) setBoxes([...boxes, box]);
          }}
          onPointerCancel={() => { start.current = null; setDrawing(null); }}
        />
      </div>
    </Modal>
  );
}
