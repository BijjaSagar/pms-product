import { useRef } from 'react';
import type { ClipboardEvent, KeyboardEvent } from 'react';
import { TextField } from './primitives';

const GROUPS = 4;
const SIZE = 4;
const KEY_LENGTH = GROUPS * SIZE;

/** Letters and digits only, upper case, at most the 16 characters of a key. */
const cleanKey = (raw: string): string => raw.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, KEY_LENGTH);

/**
 * Four boxes of four characters for an activation key. Typing moves on by itself, Backspace steps back, and pasting the
 * whole key (with or without hyphens) fills every box. `value` is the characters typed so far, without separators.
 */
export function ActivationKeyInput({
  value,
  onChange,
  invalid,
  disabled,
  describedBy,
}: {
  value: string;
  onChange: (value: string) => void;
  invalid?: boolean;
  disabled?: boolean;
  describedBy?: string;
}) {
  const boxes = useRef<Array<HTMLInputElement | null>>([]);
  const focus = (index: number) => boxes.current[Math.max(0, Math.min(GROUPS - 1, index))]?.focus();
  const groupValue = (index: number) => value.slice(index * SIZE, index * SIZE + SIZE);

  const setGroup = (index: number, typed: string) => {
    const cleaned = cleanKey(typed).slice(0, SIZE);
    // Boxes before this one always hold four characters, so the value stays one run with no gaps.
    onChange(value.slice(0, index * SIZE) + cleaned + value.slice((index + 1) * SIZE));
    if (cleaned.length === SIZE) focus(index + 1);
  };

  const onPaste = (event: ClipboardEvent<HTMLInputElement>) => {
    const pasted = cleanKey(event.clipboardData.getData('text'));
    if (!pasted) return;
    event.preventDefault();
    onChange(pasted);
    focus(Math.min(GROUPS - 1, Math.floor(pasted.length / SIZE)));
  };

  const onKeyDown = (index: number, event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Backspace' && groupValue(index) === '') focus(index - 1);
    if (event.key === 'ArrowLeft' && event.currentTarget.selectionStart === 0) focus(index - 1);
    if (event.key === 'ArrowRight' && event.currentTarget.selectionStart === groupValue(index).length) focus(index + 1);
  };

  return (
    <div role="group" aria-label="Activation key, four groups of four characters" className="flex items-center gap-2">
      {Array.from({ length: GROUPS }, (_, index) => (
        <div key={index} className="flex items-center gap-2">
          <TextField
            ref={(node) => {
              boxes.current[index] = node;
            }}
            aria-label={`Activation key, group ${index + 1} of ${GROUPS}`}
            aria-invalid={invalid ? true : undefined}
            aria-describedby={describedBy}
            className="w-[5.5rem] text-center font-mono font-medium uppercase tracking-[0.16em]"
            value={groupValue(index)}
            onChange={(event) => setGroup(index, event.target.value)}
            onPaste={onPaste}
            onKeyDown={(event) => onKeyDown(index, event)}
            maxLength={SIZE}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            disabled={disabled}
            autoFocus={index === 0}
          />
          {index < GROUPS - 1 ? (
            <span aria-hidden="true" className="text-ink-secondary">
              –
            </span>
          ) : null}
        </div>
      ))}
    </div>
  );
}
