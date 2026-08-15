import { ArrowRight, Ban, Check, Repeat2 } from 'lucide-react';
import { formatTimeInZone } from '../../lib/calendar';
import { cn, getTargetName } from '../../lib/utils';
import { STATUS_LABELS, type LessonOccurrence } from '../../types/domain';

export function LessonPill({ occurrence, timeZone, compact = false, onClick }: { occurrence: LessonOccurrence; timeZone: string; compact?: boolean; onClick: () => void }) {
  const StatusIcon = occurrence.status === 'completed' ? Check : occurrence.status === 'cancelled' ? Ban : occurrence.status === 'rescheduled' ? ArrowRight : null;
  return (
    <button
      type="button"
      className={cn('lesson-pill', `status-${occurrence.status}`, compact && 'compact')}
      style={{ '--lesson-color': occurrence.color } as React.CSSProperties}
      onClick={(event) => { event.stopPropagation(); onClick(); }}
      aria-label={`${formatTimeInZone(occurrence.startAt, timeZone)}, ${getTargetName(occurrence.series)}, ${STATUS_LABELS[occurrence.status]}`}
    >
      <span className="lesson-time">{formatTimeInZone(occurrence.startAt, timeZone)}</span>
      <span className="lesson-name">{getTargetName(occurrence.series)}</span>
      {occurrence.series.recurrence_kind === 'weekly' && <Repeat2 size={compact ? 11 : 12} aria-hidden="true" />}
      {StatusIcon && <StatusIcon size={compact ? 11 : 12} aria-hidden="true" />}
    </button>
  );
}
