import type { ReactNode } from 'react';

/** A room number, drawn as the tag on its key. Several rooms of one booking go in one tag. */
export function RoomTag({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <span className={`pms-room-tag ${className}`}>{children}</span>;
}
