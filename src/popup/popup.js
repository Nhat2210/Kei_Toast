import { Storage } from '../lib/storage.js';

document.addEventListener('DOMContentLoaded', async () => {
  await renderDashboard();
  initEvents();
});

function getAllLessons(vocabList) {
  const lessons = new Set();
  vocabList.forEach(item => {
    if (item.lesson) lessons.add(String(item.lesson).trim());
  });
  return Array.from(lessons).sort((a, b) => {
    const numA = parseInt(a.replace(/\D/g, '')) || 0;
    const numB = parseInt(b.replace(/\D/g, '')) || 0;
    if (numA !== numB) return numA - numB;
    return a.localeCompare(b);
  });
}

async function renderDashboard() {
  const vocabList = await Storage.getVocabList();
  const stats = await Storage.getStats();
  const settings = await Storage.getSettings();

  const selectedLesson = settings.selectedLesson || 'ALL';

  // Render Lesson Selector options
  const toastLessonSelect = document.getElementById('toastLessonSelect');
  if (toastLessonSelect) {
    const lessons = getAllLessons(vocabList);
    toastLessonSelect.innerHTML = `<option value="ALL">Tất cả bài (${vocabList.length})</option>`;
    lessons.forEach(lesson => {
      const count = vocabList.filter(v => v.lesson === lesson).length;
      const opt = document.createElement('option');
      opt.value = lesson;
      opt.textContent = `${lesson} (${count})`;
      if (selectedLesson === lesson) opt.selected = true;
      toastLessonSelect.appendChild(opt);
    });
    if (selectedLesson === 'ALL') toastLessonSelect.value = 'ALL';
  }

  let activeVocabList = vocabList;
  if (selectedLesson !== 'ALL') {
    activeVocabList = vocabList.filter(v => v.lesson === selectedLesson);
  }

  document.getElementById('totalWords').textContent = activeVocabList.length;

  const mastered = activeVocabList.filter(v => (v.box || 1) === 5).length;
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
    statusText.textContent = selectedLesson !== 'ALL' ? `Đang bật (${selectedLesson})` : 'Đang bật';
    statusContainer.className = 'status-indicator';
  }

  const boxCounts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  activeVocabList.forEach(v => {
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

  const toastLessonSelect = document.getElementById('toastLessonSelect');
  if (toastLessonSelect) {
    toastLessonSelect.onchange = async (e) => {
      await Storage.saveSettings({ selectedLesson: e.target.value });
      notifyServiceWorkerSettings();
      await renderDashboard();
    };
  }

  const triggerBtn = document.getElementById('triggerNowBtn');
  triggerBtn.onclick = async () => {
    triggerBtn.disabled = true;
    triggerBtn.textContent = 'Đang phát...';

    if (typeof chrome !== 'undefined' && chrome.runtime) {
      chrome.runtime.sendMessage({ type: 'TRIGGER_NOW' }, (res) => {
        if (res && !res.success && res.reason) {
          triggerBtn.textContent = res.reason;
        } else {
          triggerBtn.textContent = 'Đã phát thông báo';
        }
        setTimeout(() => {
          triggerBtn.disabled = false;
          triggerBtn.textContent = 'Học ngay một từ';
        }, 1500);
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
