import type { PropertyStatus } from '@rebms/shared';
import { STATUS_LABELS, STATUS_TONES } from '../lib/properties';
import { StatusChip } from './ui';

export function StatusBadge({ status }: { status: PropertyStatus }) {
  return <StatusChip label={STATUS_LABELS[status]} tone={STATUS_TONES[status]} />;
}
