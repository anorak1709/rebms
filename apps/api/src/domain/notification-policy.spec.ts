import type { NotificationPreference } from '@rebms/shared';
import { describe, expect, it } from 'vitest';
import { isSettablePreference, resolveChannels } from './notification-policy';

const pref = (
  channel: NotificationPreference['channel'],
  enabled: boolean,
  event: NotificationPreference['event'] = 'LEAD_ASSIGNED',
): NotificationPreference => ({ event, channel, enabled });

describe('resolveChannels', () => {
  it('always includes the in-app channel', () => {
    expect(resolveChannels('LEAD_ASSIGNED', [])).toContain('IN_APP');
    expect(resolveChannels('LEAD_ASSIGNED', [pref('EMAIL', false)])).toContain('IN_APP');
  });

  it('enables email and disables sms when no preference is set', () => {
    expect(resolveChannels('LEAD_ASSIGNED', [])).toEqual(['IN_APP', 'EMAIL']);
  });

  it('honours an explicit opt-out of email', () => {
    expect(resolveChannels('LEAD_ASSIGNED', [pref('EMAIL', false)])).toEqual(['IN_APP']);
  });

  it('honours an explicit opt-in to sms', () => {
    expect(resolveChannels('LEAD_ASSIGNED', [pref('SMS', true)])).toEqual([
      'IN_APP',
      'EMAIL',
      'SMS',
    ]);
  });

  it('applies a preference only to the event it names', () => {
    const preferences = [pref('EMAIL', false, 'VISIT_REMINDER')];
    expect(resolveChannels('VISIT_REMINDER', preferences)).toEqual(['IN_APP']);
    expect(resolveChannels('LEAD_ASSIGNED', preferences)).toEqual(['IN_APP', 'EMAIL']);
  });

  it('cannot be made to drop the in-app channel', () => {
    const preferences = [pref('IN_APP' as never, false)];
    expect(resolveChannels('LEAD_ASSIGNED', preferences)).toContain('IN_APP');
  });
});

describe('isSettablePreference', () => {
  it('rejects a preference targeting the in-app channel', () => {
    expect(isSettablePreference(pref('IN_APP' as never, false))).toBe(false);
  });

  it('accepts email and sms preferences', () => {
    expect(isSettablePreference(pref('EMAIL', false))).toBe(true);
    expect(isSettablePreference(pref('SMS', true))).toBe(true);
  });
});
