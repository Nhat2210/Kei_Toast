import { Storage } from '../lib/storage.js';
import { SpacedRepetition } from '../lib/spaced-repetition.js';
import { Scheduler, ALARM_NAME } from '../lib/scheduler.js';

async function syncScheduler() {
  const settings = await Storage.getSettings();
  await Scheduler.setupAlarm(settings.frequencyMinutes);
}

chrome.runtime.onInstalled.addListener(async () => {
  await Storage.getSettings();
  await Storage.getVocabList();
  await syncScheduler();
});

chrome.runtime.onStartup.addListener(async () => {
  await syncScheduler();
});

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === ALARM_NAME) {
    await triggerToastNotification();
  }
});

chrome.tabs.onActivated.addListener(async () => {
  const settings = await Storage.getSettings();
  if (settings.enabled && !Scheduler.isSnoozed(settings.snoozeUntil)) {
    await triggerToastNotification();
  }
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'TRIGGER_NOW') {
    triggerToastNotification(true).then((res) => sendResponse(res));
    return true;
  }

  if (message.type === 'RECORD_FEEDBACK') {
    handleFeedback(message.vocabId, message.result).then((updated) => sendResponse({ status: 'ok', item: updated }));
    return true;
  }

  if (message.type === 'SETTINGS_UPDATED') {
    syncScheduler().then(() => sendResponse({ status: 'ok' }));
    return true;
  }
});

async function triggerToastNotification(forceImmediate = false) {
  const settings = await Storage.getSettings();

  if (!forceImmediate) {
    if (!settings.enabled) return { success: false, reason: 'Tiện ích đang bị tắt' };
    if (Scheduler.isSnoozed(settings.snoozeUntil)) return { success: false, reason: 'Đang trong giờ tạm dừng' };
    if (!Scheduler.isWithinActiveHours(settings.activeHours)) return { success: false, reason: 'Ngoài khung giờ hoạt động' };
  }

  const vocabList = await Storage.getVocabList();
  if (!vocabList || vocabList.length === 0) {
    return { success: false, reason: 'Kho từ vựng đang rỗng' };
  }

  const targetItem = SpacedRepetition.getNextReviewItem(vocabList, settings.selectedLesson);
  if (!targetItem) {
    return { success: false, reason: 'Không tìm thấy từ vựng thuộc bài đã chọn' };
  }

  const tabs = await chrome.tabs.query({ active: true });
  let activeTab = tabs.find(t => t.lastFocused) || tabs.find(t => t.url && !t.url.startsWith('chrome-extension://')) || tabs[0];

  if (!activeTab || !activeTab.id) {
    showNativeNotification(targetItem);
    return { success: true, item: targetItem, method: 'native' };
  }

  const isRestrictedSystemPage = activeTab.url && (
    activeTab.url.startsWith('chrome://') ||
    activeTab.url.startsWith('edge://') ||
    activeTab.url.startsWith('about:')
  );

  if (isRestrictedSystemPage) {
    showNativeNotification(targetItem);
    return { success: true, item: targetItem, method: 'native' };
  }

  try {
    await chrome.tabs.sendMessage(activeTab.id, {
      type: 'SHOW_TOAST',
      item: targetItem,
      settings: settings
    });
    return { success: true, item: targetItem, method: 'shadow_dom' };
  } catch (err) {
    try {
      await chrome.scripting.executeScript({
        target: { tabId: activeTab.id },
        files: ['src/content/toast-renderer.js', 'src/content/content-script.js']
      });

      await new Promise(resolve => setTimeout(resolve, 80));

      await chrome.tabs.sendMessage(activeTab.id, {
        type: 'SHOW_TOAST',
        item: targetItem,
        settings: settings
      });
      return { success: true, item: targetItem, method: 'shadow_dom' };
    } catch (injErr) {
      showNativeNotification(targetItem);
      return { success: true, item: targetItem, method: 'native' };
    }
  }
}

function showNativeNotification(targetItem) {
  if (typeof chrome !== 'undefined' && chrome.notifications) {
    const notifId = 'vt_notif_' + Date.now();
    chrome.notifications.create(notifId, {
      type: 'basic',
      iconUrl: chrome.runtime.getURL('icons/icon128.png'),
      title: `nhatcutes1tg: ${targetItem.term} ${targetItem.ipa || ''}`,
      message: `Nghĩa: ${targetItem.meaning}\n${targetItem.example ? 'Ví dụ: "' + targetItem.example + '"' : ''}`,
      priority: 2
    });
  }
}

async function handleFeedback(vocabId, result) {
  const vocabList = await Storage.getVocabList();
  const item = vocabList.find(v => v.id === vocabId);

  if (!item) return null;

  const updates = SpacedRepetition.processReviewResult(item, result);
  const updatedItem = await Storage.updateVocab(vocabId, updates);
  await Storage.recordReview();

  return updatedItem;
}
