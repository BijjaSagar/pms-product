import { Children, Fragment, isValidElement } from 'react';
import type { ReactNode } from 'react';

/** The text of a label when it is only text, or null when it holds elements. */
export function plainText(node: ReactNode): string | null {
  let text = '';
  for (const part of Children.toArray(node)) {
    if (typeof part === 'string' || typeof part === 'number') text += part;
    else if (isValidElement<{ children?: ReactNode }>(part) && part.type === Fragment) {
      const inner = plainText(part.props.children);
      if (inner === null) return null;
      text += inner;
    } else return null;
  }
  return text;
}

/** Classes that place a control go to its outer box; the ones that style it go to its frame. */
export function splitClasses(className: string) {
  const outer: string[] = [];
  const frame: string[] = [];
  for (const name of className.split(/\s+/).filter(Boolean)) {
    const bare = name.slice(name.lastIndexOf(':') + 1).replace('!', '');
    (/^-?(w-|min-w|max-w|flex|grow|shrink|basis|order|col-|row-|self-|justify-self|m[lrtbxy]?-|hidden|block|sticky|absolute|relative)/.test(bare) ? outer : frame).push(name);
  }
  // Full width unless the caller sets its own.
  if (!outer.some((name) => /(^|[:!])w-/.test(name))) outer.push('w-full');
  return { outer: outer.join(' '), frame: frame.join(' ') };
}
