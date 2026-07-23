export const ImportParser = {
  detectColumnMapping(sampleRow) {
    if (!sampleRow || typeof sampleRow !== 'object') {
      return { kana: '', kanji: '', romaji: '', meaning: '', example: '', lesson: '' };
    }

    const keys = Object.keys(sampleRow);
    const mapping = { kana: '', kanji: '', romaji: '', meaning: '', example: '', lesson: '' };

    keys.forEach(key => {
      const lower = key.toLowerCase().trim();
      if (!mapping.kana && (lower.includes('hiragana') || lower.includes('katakana') || lower.includes('kana') || lower.includes('từ vựng'))) {
        mapping.kana = key;
      } else if (!mapping.kanji && (lower.includes('kanji') || lower.includes('hán tự') || lower.includes('hanzi'))) {
        mapping.kanji = key;
      } else if (!mapping.romaji && (lower.includes('romaji') || lower.includes('phát âm') || lower.includes('ipa'))) {
        mapping.romaji = key;
      } else if (!mapping.meaning && (lower.includes('nghĩa') || lower.includes('meaning') || lower.includes('dịch'))) {
        mapping.meaning = key;
      } else if (!mapping.example && (lower.includes('ví dụ') || lower.includes('example') || lower.includes('câu'))) {
        mapping.example = key;
      } else if (!mapping.lesson && (lower.includes('bài') || lower.includes('lesson') || lower.includes('unit'))) {
        mapping.lesson = key;
      }
    });

    if (!mapping.kana && keys[0]) mapping.kana = keys[0];
    if (!mapping.meaning && keys[1]) mapping.meaning = keys[1];

    return mapping;
  },

  async parseFile(file) {
    const filename = file.name.toLowerCase();

    if (filename.endsWith('.json')) {
      const text = await file.text();
      let parsed = JSON.parse(text);
      if (!Array.isArray(parsed)) {
        if (parsed.vocab_items && Array.isArray(parsed.vocab_items)) {
          parsed = parsed.vocab_items;
        } else {
          throw new Error('File JSON không đúng cấu trúc danh sách từ vựng.');
        }
      }
      const headers = parsed.length > 0 ? Object.keys(parsed[0]) : [];
      const detectedMapping = this.detectColumnMapping(parsed[0] || {});
      return { rawRows: parsed, headers, detectedMapping, format: 'json' };
    }

    if (filename.endsWith('.csv') || filename.endsWith('.txt')) {
      const text = await file.text();
      if (typeof window.Papa === 'undefined') {
        throw new Error('Thư viện PapaParse chưa được tải.');
      }
      const res = window.Papa.parse(text, { header: true, skipEmptyLines: true });
      const rawRows = res.data || [];
      const headers = res.meta.fields || (rawRows.length > 0 ? Object.keys(rawRows[0]) : []);
      const detectedMapping = this.detectColumnMapping(rawRows[0] || {});
      return { rawRows, headers, detectedMapping, format: 'csv' };
    }

    if (filename.endsWith('.xlsx') || filename.endsWith('.xls')) {
      const arrayBuffer = await file.arrayBuffer();
      if (typeof window.XLSX === 'undefined') {
        throw new Error('Thư viện XLSX chưa được tải.');
      }
      const workbook = window.XLSX.read(arrayBuffer, { type: 'array' });
      const firstSheetName = workbook.SheetNames[0];
      const sheet = workbook.Sheets[firstSheetName];
      const rawRows = window.XLSX.utils.sheet_to_json(sheet);
      const headers = rawRows.length > 0 ? Object.keys(rawRows[0]) : [];
      const detectedMapping = this.detectColumnMapping(rawRows[0] || {});
      return { rawRows, headers, detectedMapping, format: 'xlsx' };
    }

    throw new Error('Định dạng file không được hỗ trợ. Vui lòng chọn file CSV, JSON hoặc Excel (.xlsx).');
  },

  mapRowsToVocabList(rawRows, mapping, defaultLesson = 'Bài 1') {
    return rawRows.map(row => {
      const kanaVal = row[mapping.kana] !== undefined ? String(row[mapping.kana]).trim() : '';
      const kanjiVal = row[mapping.kanji] !== undefined ? String(row[mapping.kanji]).trim() : '';
      const romajiVal = row[mapping.romaji] !== undefined ? String(row[mapping.romaji]).trim() : '';
      const meaningVal = row[mapping.meaning] !== undefined ? String(row[mapping.meaning]).trim() : '';
      const exampleVal = row[mapping.example] !== undefined ? String(row[mapping.example]).trim() : '';
      const lessonVal = (mapping.lesson && row[mapping.lesson] !== undefined) ? String(row[mapping.lesson]).trim() : defaultLesson;

      const termVal = kanjiVal || kanaVal;

      return {
        term: termVal,
        kanji: kanjiVal,
        kana: kanaVal,
        romaji: romajiVal,
        ipa: kanaVal,
        meaning: meaningVal,
        example: exampleVal,
        lesson: lessonVal,
        tags: [lessonVal],
        box: 1
      };
    }).filter(item => (item.kana.length > 0 || item.kanji.length > 0) && item.meaning.length > 0);
  },

  exportToJSON(vocabList) {
    const cleanList = vocabList.map(v => ({
      kana: v.kana || v.term || '',
      kanji: v.kanji || '',
      romaji: v.romaji || v.ipa || '',
      meaning: v.meaning,
      example: v.example || '',
      lesson: v.lesson || 'Bài 1',
      box: v.box || 1
    }));
    const jsonStr = JSON.stringify(cleanList, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    return URL.createObjectURL(blob);
  },

  exportToCSV(vocabList) {
    const cleanList = vocabList.map(v => ({
      "Hiragana/Katakana": v.kana || v.term || '',
      "Kanji (Hán tự)": v.kanji || '',
      "Romaji": v.romaji || v.ipa || '',
      "Nghĩa tiếng Việt": v.meaning,
      "Ví dụ câu": v.example || '',
      "Bài học": v.lesson || 'Bài 1',
      "Leitner Box": v.box || 1
    }));

    let csvStr = '';
    if (typeof window.Papa !== 'undefined') {
      csvStr = window.Papa.unparse(cleanList);
    } else {
      const headers = ["Hiragana/Katakana", "Kanji (Hán tự)", "Romaji", "Nghĩa tiếng Việt", "Ví dụ câu", "Bài học", "Leitner Box"];
      const lines = [headers.join(',')];
      cleanList.forEach(item => {
        lines.push(headers.map(h => `"${String(item[h] || '').replace(/"/g, '""')}"`).join(','));
      });
      csvStr = lines.join('\r\n');
    }

    const blob = new Blob(['\ufeff' + csvStr], { type: 'text/csv;charset=utf-8;' });
    return URL.createObjectURL(blob);
  }
};
