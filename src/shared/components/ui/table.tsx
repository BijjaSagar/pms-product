import { Table as AstryxTable } from '@astryxdesign/core/Table';
import type { HTMLAttributes, Ref } from 'react';

/** The parts of a table. They take the same props as the elements they stand for. */
export {
  TableBody,
  TableCell,
  TableFooter,
  TableHeader,
  TableHeaderCell,
  TableRow,
} from '@astryxdesign/core/Table';

/** A list table, as dense as every other. Compose it from the parts above; `min-w-*` sets where it starts to scroll. */
export function Table({ className = '', ...rest }: Omit<HTMLAttributes<HTMLTableElement>, 'title'> & { ref?: Ref<HTMLTableElement> }) {
  return <AstryxTable {...rest} density="compact" className={`pms-table ${className}`} />;
}
