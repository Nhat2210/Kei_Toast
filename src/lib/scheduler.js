export const ALARM_NAME = 'vocab_toast_alarm';

export const Scheduler = {
  async setupAlarm(frequencyMinutes = 15) {
    const mins = parseFloat(frequencyMinutes) || 15;

    if (typeof chrome !== 'undefined' && chrome.alarms) {
      await chrome.alarms.clear(ALARM_NAME);
      const period = Math.max(0.1, mins);

      chrome.alarms.create(ALARM_NAME, {
        delayInMinutes: period,
        periodInMinutes: period
      });
    }
  },

  isWithinActiveHours(activeHours) {
    if (!activeHours || !activeHours.start || !activeHours.end) return true;

    const now = new Date();
    const currentMins = now.getHours() * 60 + now.getMinutes();

    const [startH, startM] = activeHours.start.split(':').map(Number);
    const [endH, endM] = activeHours.end.split(':').map(Number);

    const startMins = startH * 60 + (startM || 0);
    const endMins = endH * 60 + (endM || 0);

    if (startMins <= endMins) {
      return currentMins >= startMins && currentMins <= endMins;
    } else {
      return currentMins >= startMins || currentMins <= endMins;
    }
  },

  isSnoozed(snoozeUntil) {
    if (!snoozeUntil) return false;
    return Date.now() < snoozeUntil;
  }
};
