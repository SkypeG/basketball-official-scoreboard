import { formatGameClock } from '../hooks/useGameTimer';
import { periodLabel } from '../store/gameStore';
import type { Language, PlayEvent, TeamNames } from '../store/gameStore';
import { t } from './i18n';

export function describeEvent(
  event: PlayEvent,
  teamNames: TeamNames,
  language: Language,
): string {
  const team = event.team ? teamNames[event.team] : '';

  switch (event.type) {
    case 'score': {
      const points = event.points ?? 0;
      const signed = points > 0 ? `+${points}` : `${points}`;
      return t('eventScore', language, { team, points: signed });
    }
    case 'foul':
      return t('eventFoul', language, { team, value: event.value ?? 0 });
    case 'timeout':
      return t('eventTimeout', language, { team, value: event.value ?? 0 });
    case 'period':
      return t(
        event.detail === 'previous' ? 'eventPeriodPrevious' : 'eventPeriodNext',
        language,
        { period: periodLabel(event.period) },
      );
    default:
      return '';
  }
}

export function formatEventClock(seconds: number): string {
  return formatGameClock(seconds);
}
