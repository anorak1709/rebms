import type { PropertyStatus } from '@rebms/shared';
import { STATUS_LABELS, STATUS_STYLES } from '../lib/properties';

export function StatusBadge({ status }: { status: PropertyStatus }) {
  return (
    <span
      className={`whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${STATUS_STYLES[status]}`}
    >
      {STATUS_LABELS[status]}
    </span>
  );
}
