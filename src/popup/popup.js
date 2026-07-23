import { Storage } from '../lib/storage.js';

document.addEventListener('DOMContentLoaded', async () => {
  await renderDashboard();
  initEvents();
});

async function renderDashboard() {
  const vocabList = await Storage.getVocabList();
  const stats = await Storage.getStats();
  const settings = await Storage.getSettings();

  document.getElementById('totalWords').textContent = vocabList.length;

  const mastered = vocabList.filter(v => (v.box || 1) === 5).length;
  document.getElementById('masteredWords').textContent = mastered;

  document.getElementById('todayReviews').textContent = stats.reviewsToday || 0;

  const toggle = document.getElementById('enableToggle');
  const statusContainer = document.getElementById('statusContainer');
  const statusText = document.getElementById('statusText');

  const isSnoozed = settings.snoozeUntil && Date.now() < settings.snoozeUntil;

  if (!settings.enabled) {
    toggle.checked = false;
    statusText.textContent = 'Đã tắt';
    statusContainer.className = 'status-indicator disabled';
  } else if (isSnoozed) {
    toggle.checked = true;
    const remainingMins = Math.ceil((settings.snoozeUntil - Date.now()) / (60 * 1000));
    statusText.textContent = `Tạm tắt (${remainingMins}p)`;
    statusContainer.className = 'status-indicator disabled';
  } else {
    toggle.checked = true;
    statusText.textContent = 'Đang bật';
    statusContainer.className = 'status-indicator';
  }

  const boxCounts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  vocabList.forEach(v => {
    const box = v.box || 1;
    if (boxCounts[box] !== undefined) boxCounts[box]++;
  });

  const maxCount = Math.max(...Object.values(boxCounts), 1);
  const boxBarsContainer = document.getElementById('boxBars');
  boxBarsContainer.innerHTML = '';

  [1, 2, 3, 4, 5].forEach(boxNum => {
    const count = boxCounts[boxNum];
    const heightPercent = Math.max(16, Math.round((count / maxCount) * 100));

    const col = document.createElement('div');
    col.className = 'box-col';
    col.title = `Box ${boxNum}: ${count} từ`;
    col.innerHTML = `
      <span class="box-col-lbl">B${boxNum}</span>
      <div class="box-col-fill" style="height: ${heightPercent}%;"></div>
    `;
    boxBarsContainer.appendChild(col);
  });
}

function initEvents() {
  document.getElementById('openOptionsBtn').onclick = () => {
    if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.openOptionsPage) {
      chrome.runtime.openOptionsPage();
    } else {
      window.open('../options/options.html', '_blank');
    }
  };

  const triggerBtn = document.getElementById('triggerNowBtn');
  triggerBtn.onclick = async () => {
    triggerBtn.disabled = true;
    triggerBtn.textContent = 'Đang phát...';

    if (typeof chrome !== 'undefined' && chrome.runtime) {
      chrome.runtime.sendMessage({ type: 'TRIGGER_NOW' }, () => {
        triggerBtn.textContent = 'Đã phát thông báo';
        setTimeout(() => {
          triggerBtn.disabled = false;
          triggerBtn.textContent = 'Học ngay một từ';
        }, 1200);
      });
    } else {
      triggerBtn.disabled = false;
      triggerBtn.textContent = 'Học ngay một từ';
    }
  };

  document.getElementById('enableToggle').onchange = async (e) => {
    const isChecked = e.target.checked;
    await Storage.saveSettings({ enabled: isChecked, snoozeUntil: null });
    notifyServiceWorkerSettings();
    await renderDashboard();
  };

  document.getElementById('snooze1h').onclick = async () => {
    const snoozeUntil = Date.now() + (60 * 60 * 1000);
    await Storage.saveSettings({ snoozeUntil, enabled: true });
    notifyServiceWorkerSettings();
    await renderDashboard();
  };

  document.getElementById('snoozeToday').onclick = async () => {
    const endOfDay = new Date();
    endOfDay.setHours(23, 59, 59, 999);
    await Storage.saveSettings({ snoozeUntil: endOfDay.getTime(), enabled: true });
    notifyServiceWorkerSettings();
    await renderDashboard();
  };
}

function notifyServiceWorkerSettings() {
  if (typeof chrome !== 'undefined' && chrome.runtime) {
    chrome.runtime.sendMessage({ type: 'SETTINGS_UPDATED' });
  }
}
