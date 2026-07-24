import { Storage } from '../lib/storage.js';
import { ImportParser } from '../lib/import-parser.js';
import { LEITNER_INTERVALS_MS } from '../lib/spaced-repetition.js';

let currentVocabList = [];
let pendingParsedFile = null;
let activeLesson = '';

document.addEventListener('DOMContentLoaded', async () => {
  initTabs();
  await loadVocabData();
  await loadSettingsData();
  initVocabEvents();
  initImportEvents();
  initSettingsEvents();
});

function initTabs() {
  const navItems = document.querySelectorAll('.nav-item');
  const tabContents = document.querySelectorAll('.tab-content');

  navItems.forEach(item => {
    item.addEventListener('click', () => {
      const targetTab = item.getAttribute('data-tab');
      navItems.forEach(n => n.classList.remove('active'));
      tabContents.forEach(c => c.classList.remove('active'));
      item.classList.add('active');
      document.getElementById(targetTab).classList.add('active');
    });
  });
}

async function loadVocabData() {
  currentVocabList = await Storage.getVocabList();
  renderLessonSelect();
  renderProgressBar();
  renderVocabTable();
}

function getStatusFromBox(box) {
  const b = box || 1;
  if (b <= 1) return { label: 'Mới', cls: 'new' };
  if (b <= 3) return { label: 'Đang học', cls: 'learning' };
  return { label: 'Đã thuộc', cls: 'mastered' };
}

function getFilterStatus(filterVal) {
  if (filterVal === 'new') return [1];
  if (filterVal === 'learning') return [2, 3];
  if (filterVal === 'mastered') return [4, 5];
  return null;
}

function getAllLessons() {
  const lessons = new Set();
  currentVocabList.forEach(item => {
    if (item.lesson) lessons.add(item.lesson);
  });
  return Array.from(lessons).sort((a, b) => {
    const numA = parseInt(a.replace(/\D/g, '')) || 0;
    const numB = parseInt(b.replace(/\D/g, '')) || 0;
    return numA - numB;
  });
}

function renderLessonSelect() {
  const select = document.getElementById('lessonSelect');
  const lessons = getAllLessons();

  select.innerHTML = '<option value="">Tất cả bài học</option>';
  lessons.forEach(lesson => {
    const total = currentVocabList.filter(v => v.lesson === lesson).length;
    const mastered = currentVocabList.filter(v => v.lesson === lesson && (v.box || 1) >= 4).length;
    const opt = document.createElement('option');
    opt.value = lesson;
    opt.textContent = `${lesson}  —  ${mastered}/${total} đã thuộc`;
    if (activeLesson === lesson) opt.selected = true;
    select.appendChild(opt);
  });

  select.onchange = () => {
    activeLesson = select.value;
    renderProgressBar();
    renderVocabTable();
  };
}

function renderProgressBar() {
  const container = document.getElementById('lessonProgressBar');
  let filtered = currentVocabList;
  let title = 'Tất cả bài học';

  if (activeLesson) {
    filtered = currentVocabList.filter(v => v.lesson === activeLesson);
    title = activeLesson;
  }

  const total = filtered.length;
  const mastered = filtered.filter(v => (v.box || 1) >= 4).length;
  const learning = filtered.filter(v => { const b = v.box || 1; return b >= 2 && b <= 3; }).length;
  const newCount = total - mastered - learning;
  const pct = total > 0 ? Math.round((mastered / total) * 100) : 0;

  container.innerHTML = `
    <div class="progress-info">
      <span class="progress-title">${escapeHtml(title)} — ${total} từ</span>
      <span class="progress-stats">${mastered} đã thuộc · ${learning} đang học · ${newCount} mới — ${pct}%</span>
    </div>
    <div class="progress-track">
      <div class="progress-fill" style="width: ${pct}%;"></div>
    </div>
  `;
}

function renderVocabTable() {
  const tbody = document.getElementById('vocabTableBody');
  const searchVal = document.getElementById('searchInput').value.toLowerCase().trim();
  const filterBoxVal = document.getElementById('filterBox').value;
  const allowedBoxes = getFilterStatus(filterBoxVal);

  let filtered = currentVocabList;

  if (activeLesson) {
    filtered = filtered.filter(v => v.lesson === activeLesson);
  }

  filtered = filtered.filter(item => {
    const kana = (item.kana || item.term || '').toLowerCase();
    const kanji = (item.kanji || '').toLowerCase();
    const romaji = (item.romaji || item.ipa || '').toLowerCase();
    const meaning = (item.meaning || '').toLowerCase();

    if (searchVal && !kana.includes(searchVal) && !kanji.includes(searchVal) && !romaji.includes(searchVal) && !meaning.includes(searchVal)) return false;
    if (allowedBoxes && !allowedBoxes.includes(item.box || 1)) return false;

    return true;
  });

  tbody.innerHTML = '';

  if (filtered.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="7" style="text-align: center; color: var(--text-muted); padding: 32px;">
          Chưa có từ vựng nào.
        </td>
      </tr>
    `;
    return;
  }

  filtered.forEach((item, idx) => {
    const tr = document.createElement('tr');
    const kanaText = item.kana || item.term || '';
    const kanjiText = item.kanji || '';
    const romajiText = item.romaji || item.ipa || '';
    const status = getStatusFromBox(item.box);
    const currentBox = item.box || 1;

    tr.innerHTML = `
      <td style="color: var(--text-muted); text-align: center;">${idx + 1}</td>
      <td style="font-family: 'Noto Sans JP', sans-serif; font-weight: 600;">${escapeHtml(kanaText)}</td>
      <td style="font-family: 'Noto Sans JP', sans-serif; font-weight: 700; color: #ffffff;">${escapeHtml(kanjiText) || '<span style="color: var(--text-muted);">—</span>'}</td>
      <td style="font-family: monospace; color: var(--text-secondary);">${escapeHtml(romajiText)}</td>
      <td>${escapeHtml(item.meaning)}</td>
      <td>
        <select class="status-select ${status.cls}" title="Đổi trạng thái học">
          <option value="1" ${currentBox === 1 ? 'selected' : ''}>Mới (B1)</option>
          <option value="2" ${currentBox === 2 ? 'selected' : ''}>Đang học (B2)</option>
          <option value="3" ${currentBox === 3 ? 'selected' : ''}>Đang học (B3)</option>
          <option value="4" ${currentBox === 4 ? 'selected' : ''}>Đang học (B4)</option>
          <option value="5" ${currentBox === 5 ? 'selected' : ''}>Đã thuộc (B5)</option>
        </select>
      </td>
      <td>
        <div class="action-btns">
          <button class="btn-icon-action edit" data-id="${item.id}">Sửa</button>
          <button class="btn-icon-action delete" data-id="${item.id}">Xóa</button>
        </div>
      </td>
    `;

    tr.querySelector('.status-select').onchange = async (e) => {
      const newBox = parseInt(e.target.value, 10);
      const nextReview = Date.now() + (LEITNER_INTERVALS_MS[newBox] || LEITNER_INTERVALS_MS[1]);
      await Storage.updateVocab(item.id, { box: newBox, nextReview });
      await loadVocabData();
    };

    tr.querySelector('.btn-icon-action.edit').onclick = () => openEditModal(item);
    tr.querySelector('.btn-icon-action.delete').onclick = async () => {
      if (confirm(`Xóa "${kanaText}"?`)) {
        await Storage.deleteVocab(item.id);
        await loadVocabData();
      }
    };

    tbody.appendChild(tr);
  });
}

function initVocabEvents() {
  document.getElementById('searchInput').addEventListener('input', renderVocabTable);
  document.getElementById('filterBox').addEventListener('change', renderVocabTable);

  const setLessonToastBtn = document.getElementById('setLessonToastBtn');
  if (setLessonToastBtn) {
    setLessonToastBtn.onclick = async () => {
      const selectedLesson = activeLesson || 'ALL';
      await Storage.saveSettings({ selectedLesson });
      if (typeof chrome !== 'undefined' && chrome.runtime) {
        chrome.runtime.sendMessage({ type: 'SETTINGS_UPDATED' });
      }
      await loadSettingsData();
      alert(`Đã đặt "${selectedLesson === 'ALL' ? 'Tất cả bài học' : selectedLesson}" làm bài hiển thị thông báo Toast!`);
    };
  }

  const modal = document.getElementById('vocabModal');
  document.getElementById('addNewWordBtn').onclick = () => openAddModal();
  document.getElementById('closeVocabModal').onclick = () => modal.classList.remove('open');
  document.getElementById('cancelVocabModal').onclick = () => modal.classList.remove('open');

  document.getElementById('vocabForm').onsubmit = async (e) => {
    e.preventDefault();
    const id = document.getElementById('editVocabId').value;
    const kana = document.getElementById('inputKana').value;
    const kanji = document.getElementById('inputKanji').value;
    const romaji = document.getElementById('inputRomaji').value;
    const meaning = document.getElementById('inputMeaning').value;
    const example = document.getElementById('inputExample').value;
    const lesson = document.getElementById('inputLesson').value || 'Bài 1';
    const box = parseInt(document.getElementById('inputBox').value, 10) || 1;
    const nextReview = Date.now() + (LEITNER_INTERVALS_MS[box] || LEITNER_INTERVALS_MS[1]);
    const term = kanji || kana;

    if (id) {
      await Storage.updateVocab(id, { term, kana, kanji, romaji, ipa: kana, meaning, example, lesson, tags: [lesson], box, nextReview });
    } else {
      await Storage.addVocab({ term, kana, kanji, romaji, ipa: kana, meaning, example, lesson, tags: [lesson], box, nextReview });
    }

    modal.classList.remove('open');
    await loadVocabData();
  };
}

function openAddModal() {
  document.getElementById('modalTitle').textContent = 'Thêm từ vựng';
  document.getElementById('editVocabId').value = '';
  document.getElementById('vocabForm').reset();
  document.getElementById('inputLesson').value = activeLesson || 'Bài 1';
  document.getElementById('inputBox').value = '1';
  document.getElementById('vocabModal').classList.add('open');
}

function openEditModal(item) {
  document.getElementById('modalTitle').textContent = 'Chỉnh sửa';
  document.getElementById('editVocabId').value = item.id;
  document.getElementById('inputKana').value = item.kana || item.term || '';
  document.getElementById('inputKanji').value = item.kanji || '';
  document.getElementById('inputRomaji').value = item.romaji || item.ipa || '';
  document.getElementById('inputMeaning').value = item.meaning || '';
  document.getElementById('inputExample').value = item.example || '';
  document.getElementById('inputLesson').value = item.lesson || 'Bài 1';
  document.getElementById('inputBox').value = String(item.box || 1);
  document.getElementById('vocabModal').classList.add('open');
}

function initImportEvents() {
  document.getElementById('jsonImportBtn').onclick = async () => {
    const jsonText = document.getElementById('jsonPasteInput').value.trim();
    const lesson = document.getElementById('importLessonName').value.trim() || 'Bài 1';

    if (!jsonText) {
      alert('Vui lòng dán JSON vào ô trước khi bấm Import.');
      return;
    }

    let parsed;
    try {
      parsed = JSON.parse(jsonText);
    } catch (e) {
      alert('JSON không hợp lệ. Kiểm tra lại format.');
      return;
    }

    if (!Array.isArray(parsed)) {
      alert('JSON phải là một mảng [...] chứa các đối tượng từ vựng.');
      return;
    }

    const items = parsed.map(row => {
      const kana = String(row.Kana || row.kana || row.term || '').trim();
      const kanji = String(row.Kanji || row.kanji || '').trim();
      const romaji = String(row.Romaji || row.romaji || row.ipa || '').trim();
      const meaning = String(row['Nghĩa'] || row.meaning || row.Meaning || '').trim();
      const example = String(row['Ví dụ'] || row.example || row.Example || '').trim();

      return { kana, kanji, romaji, meaning, example, lesson, tags: [lesson], box: 1 };
    }).filter(item => item.kana.length > 0 && item.meaning.length > 0);

    if (items.length === 0) {
      alert('Không tìm thấy từ vựng hợp lệ (cần ít nhất Kana và Nghĩa).');
      return;
    }

    await Storage.bulkAddVocab(items);
    alert(`Import thành công ${items.length} từ vào "${lesson}"!`);
    document.getElementById('jsonPasteInput').value = '';
    await loadVocabData();
  };

  const dropZone = document.getElementById('dropZone');
  const fileInput = document.getElementById('fileInput');

  ['dragenter', 'dragover'].forEach(eventName => {
    dropZone.addEventListener(eventName, (e) => {
      e.preventDefault();
      dropZone.classList.add('dragover');
    });
  });

  ['dragleave', 'drop'].forEach(eventName => {
    dropZone.addEventListener(eventName, (e) => {
      e.preventDefault();
      dropZone.classList.remove('dragover');
    });
  });

  dropZone.addEventListener('drop', (e) => {
    const files = e.dataTransfer.files;
    if (files && files.length > 0) handleSelectedFile(files[0]);
  });

  fileInput.addEventListener('change', (e) => {
    if (e.target.files && e.target.files.length > 0) handleSelectedFile(e.target.files[0]);
  });

  document.getElementById('closeMappingModal').onclick = closeMappingModal;
  document.getElementById('cancelMappingBtn').onclick = closeMappingModal;
  document.getElementById('confirmImportBtn').onclick = confirmImport;

  document.getElementById('exportCsvBtn').onclick = () => {
    const url = ImportParser.exportToCSV(currentVocabList);
    downloadFile(url, 'vocab-toast-backup.csv');
  };

  document.getElementById('exportJsonBtn').onclick = () => {
    const url = ImportParser.exportToJSON(currentVocabList);
    downloadFile(url, 'vocab-toast-backup.json');
  };
}

async function handleSelectedFile(file) {
  try {
    const parsed = await ImportParser.parseFile(file);
    if (!parsed.rawRows || parsed.rawRows.length === 0) {
      alert('File rỗng hoặc không đọc được.');
      return;
    }
    pendingParsedFile = parsed;
    showMappingModal(parsed);
  } catch (err) {
    alert('Lỗi: ' + err.message);
  }
}

function showMappingModal(parsed) {
  const { headers, detectedMapping, rawRows } = parsed;

  const fields = ['Kana', 'Kanji', 'Romaji', 'Meaning', 'Example', 'Lesson'];
  fields.forEach(field => {
    const select = document.getElementById(`map${field}`);
    if (select) {
      select.innerHTML = '<option value="">-- Không chọn --</option>';
      headers.forEach(h => {
        const opt = document.createElement('option');
        opt.value = h;
        opt.textContent = h;
        if (detectedMapping[field.toLowerCase()] === h) opt.selected = true;
        select.appendChild(opt);
      });
    }
  });

  const previewHead = document.getElementById('previewTableHead');
  const previewBody = document.getElementById('previewTableBody');

  previewHead.innerHTML = headers.map(h => `<th>${escapeHtml(h)}</th>`).join('');
  previewBody.innerHTML = '';

  rawRows.slice(0, 3).forEach(row => {
    const tr = document.createElement('tr');
    tr.innerHTML = headers.map(h => `<td>${escapeHtml(row[h] !== undefined ? row[h] : '')}</td>`).join('');
    previewBody.appendChild(tr);
  });

  document.getElementById('mappingModal').classList.add('open');
}

function closeMappingModal() {
  document.getElementById('mappingModal').classList.remove('open');
  pendingParsedFile = null;
}

async function confirmImport() {
  if (!pendingParsedFile) return;

  const defaultLesson = document.getElementById('importDefaultLesson').value.trim() || 'Bài 1';

  const mapping = {
    kana: document.getElementById('mapKana').value,
    kanji: document.getElementById('mapKanji').value,
    romaji: document.getElementById('mapRomaji').value,
    meaning: document.getElementById('mapMeaning').value,
    example: document.getElementById('mapExample').value,
    lesson: document.getElementById('mapLesson').value
  };

  if (!mapping.kana || !mapping.meaning) {
    alert('Vui lòng chọn ít nhất cột Kana và Nghĩa.');
    return;
  }

  const items = ImportParser.mapRowsToVocabList(pendingParsedFile.rawRows, mapping, defaultLesson);
  if (items.length === 0) {
    alert('Không tìm thấy dòng hợp lệ.');
    return;
  }

  await Storage.bulkAddVocab(items);
  alert(`Import thành công ${items.length} từ vào "${defaultLesson}"!`);

  closeMappingModal();
  await loadVocabData();
}

function downloadFile(url, filename) {
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

async function loadSettingsData() {
  const settings = await Storage.getSettings();
  document.getElementById('frequencySelect').value = String(settings.frequencyMinutes || 15);
  document.getElementById('activeStart').value = (settings.activeHours && settings.activeHours.start) || '08:00';
  document.getElementById('activeEnd').value = (settings.activeHours && settings.activeHours.end) || '22:00';
  document.getElementById('positionSelect').value = settings.position || 'top-right';
  const autoDismiss = settings.autoDismissSeconds || 5;
  document.getElementById('autoDismissRange').value = autoDismiss;
  document.getElementById('autoDismissVal').textContent = `${autoDismiss}s`;

  const settingsLessonSelect = document.getElementById('settingsLessonSelect');
  if (settingsLessonSelect) {
    const currentVal = settings.selectedLesson || 'ALL';
    const lessons = getAllLessons();
    settingsLessonSelect.innerHTML = `<option value="ALL">Tất cả bài học (${currentVocabList.length} từ)</option>`;
    lessons.forEach(lesson => {
      const count = currentVocabList.filter(v => v.lesson === lesson).length;
      const opt = document.createElement('option');
      opt.value = lesson;
      opt.textContent = `${lesson} (${count} từ)`;
      if (currentVal === lesson) opt.selected = true;
      settingsLessonSelect.appendChild(opt);
    });
    if (currentVal === 'ALL') settingsLessonSelect.value = 'ALL';
  }
}

function initSettingsEvents() {
  document.getElementById('autoDismissRange').addEventListener('input', (e) => {
    document.getElementById('autoDismissVal').textContent = `${e.target.value}s`;
  });

  document.getElementById('settingsForm').onsubmit = async (e) => {
    e.preventDefault();
    const frequencyMinutes = parseFloat(document.getElementById('frequencySelect').value);
    const start = document.getElementById('activeStart').value;
    const end = document.getElementById('activeEnd').value;
    const position = document.getElementById('positionSelect').value;
    const autoDismissSeconds = parseInt(document.getElementById('autoDismissRange').value, 10);
    const selectedLesson = document.getElementById('settingsLessonSelect').value;

    await Storage.saveSettings({ frequencyMinutes, activeHours: { start, end }, position, autoDismissSeconds, selectedLesson });

    if (typeof chrome !== 'undefined' && chrome.runtime) {
      chrome.runtime.sendMessage({ type: 'SETTINGS_UPDATED' });
    }

    alert('Đã lưu cài đặt!');
  };
}

function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
