import { Line } from '../front-desk/DeskParts';

/** What the Rooms page knows about a room: its row in the rooms table and its category's details. */
export interface RoomInfo {
  number: string;
  /** The room category's name. */
  type: string;
  floor: number;
  maxOccupancy: number | null;
  bedSetup: string | null;
}

/** The drawer's title already names the room, its category and floor; this holds the rest. */
export function RoomDetail({ room }: { room: RoomInfo }) {
  return (
    <dl className="flex flex-col gap-1.5">
      <Line label="Category">{room.type}</Line>
      <Line label="Floor">{room.floor}</Line>
      {room.maxOccupancy !== null ? <Line label="Most guests">{room.maxOccupancy}</Line> : null}
      {room.bedSetup ? <Line label="Beds">{room.bedSetup}</Line> : null}
    </dl>
  );
}
