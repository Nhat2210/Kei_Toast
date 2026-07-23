(function () {
  let shadowRoot = null;
  let toastContainer = null;
  let autoDismissTimer = null;

  const TOAST_CSS = `
    @import url('https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;500;600&family=Noto+Sans+JP:wght@500;700&display=swap');
    :host {
      all: initial;
      font-family: 'Noto Sans JP', 'Be Vietnam Pro', -apple-system, BlinkMacSystemFont, sans-serif;
      z-index: 2147483647;
      position: fixed;
      pointer-events: none;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    .vt-toast-container {
      position: fixed;
      display: flex;
      flex-direction: column;
      gap: 8px;
      max-width: 320px;
      width: calc(100vw - 32px);
      pointer-events: auto;
      z-index: 2147483647;
      font-family: 'Noto Sans JP', 'Be Vietnam Pro', -apple-system, BlinkMacSystemFont, sans-serif;
    }
    .vt-toast-container.top-right { top: 16px; right: 16px; }
    .vt-toast-container.top-left { top: 16px; left: 16px; }
    .vt-toast-container.bottom-right { bottom: 16px; right: 16px; }
    .vt-toast-container.bottom-left { bottom: 16px; left: 16px; }

    .vt-toast-card {
      position: relative;
      background: #09090b !important;
      border: 1px solid #27272a !important;
      border-radius: 8px !important;
      padding: 12px 14px !important;
      color: #fafafa !important;
      box-shadow: 0 4px 16px rgba(0, 0, 0, 0.4), 0 0 0 1px rgba(255, 255, 255, 0.05) !important;
      overflow: hidden !important;
      animation: sonner-slide-in 0.2s cubic-bezier(0.16, 1, 0.3, 1) forwards;
      transition: transform 0.15s ease, opacity 0.15s ease;
    }
    .vt-toast-card.vt-closing {
      animation: sonner-slide-out 0.15s cubic-bezier(0.16, 1, 0.3, 1) forwards;
    }
    @keyframes sonner-slide-in {
      from { opacity: 0; transform: translateY(-6px) scale(0.98); }
      to { opacity: 1; transform: translateY(0) scale(1); }
    }
    @keyframes sonner-slide-out {
      from { opacity: 1; transform: translateY(0) scale(1); }
      to { opacity: 0; transform: translateY(-4px) scale(0.98); }
    }

    .vt-header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px; }
    .vt-badges { display: flex; align-items: center; gap: 4px; }
    .vt-chip {
      background: #18181b;
      border: 1px solid #27272a;
      color: #71717a;
      font-size: 10px;
      font-weight: 400;
      padding: 1px 5px;
      border-radius: 4px;
    }
    
    .vt-header-actions { display: flex; align-items: center; gap: 8px; }
    
    .vt-close-btn {
      background: transparent;
      border: none;
      color: #71717a;
      font-size: 14px;
      cursor: pointer;
      padding: 1px 4px;
      border-radius: 4px;
      display: flex;
      align-items: center;
      justify-content: center;
      transition: color 0.15s ease;
      line-height: 1;
    }
    .vt-close-btn:hover { color: #fafafa; }
    
    .vt-sound-btn {
      background: #18181b;
      border: 1px solid #27272a;
      color: #a1a1aa;
      border-radius: 4px;
      padding: 2px 6px;
      font-size: 10px;
      font-weight: 500;
      cursor: pointer;
      transition: all 0.15s ease;
      display: flex;
      align-items: center;
      gap: 4px;
    }
    .vt-sound-btn:hover { background: #27272a; color: #ffffff; border-color: #3f3f46; }

    .vt-body { display: flex; flex-direction: column; gap: 6px; margin-bottom: 16px; }
    .vt-term-row { display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap; }

    .vt-meaning { font-size: 13px; font-weight: 400; color: #e4e4e7; line-height: 1.4; font-family: 'Be Vietnam Pro', sans-serif; }
    .vt-example {
      font-size: 11px;
      color: #a1a1aa;
      background: #141417;
      border-left: 2px solid #3f3f46;
      padding: 5px 8px;
      border-radius: 4px;
      margin-top: 4px;
      font-family: 'Noto Sans JP', 'Be Vietnam Pro', sans-serif;
    }

    .vt-actions { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
    
    .vt-action-btn {
      padding: 8px 12px;
      border-radius: 6px;
      font-size: 12px;
      font-weight: 500;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      transition: all 0.15s ease;
      font-family: 'Be Vietnam Pro', sans-serif;
    }
    
    /* Nút phụ: Chưa nhớ (Ghost button) */
    .vt-action-btn.forgot {
      background: transparent;
      border: 1px solid #3f3f46;
      color: #a1a1aa;
    }
    .vt-action-btn.forgot:hover {
      background: rgba(63, 63, 70, 0.4);
      border-color: #52525b;
      color: #e4e4e7;
    }
    
    /* Nút chính: Đã nhớ (Accent/Primary) */
    .vt-action-btn.know {
      background: rgba(16, 185, 129, 0.15);
      border: 1px solid rgba(16, 185, 129, 0.4);
      color: #34d399;
    }
    .vt-action-btn.know:hover {
      background: rgba(16, 185, 129, 0.25);
      border-color: rgba(16, 185, 129, 0.6);
      color: #10b981;
    }

    .vt-progress-line {
      position: absolute;
      bottom: 0;
      left: 0;
      height: 2px;
      background: #fafafa;
      width: 100%;
      transform-origin: left;
    }
  `;

  function initShadowDOM() {
    const parent = document.body || document.documentElement;
    if (!parent) return;

    let hostElement = document.getElementById('vocab-toast-root');
    if (!hostElement) {
      hostElement = document.createElement('div');
      hostElement.id = 'vocab-toast-root';
      hostElement.style.cssText = 'position: fixed; z-index: 2147483647; top: 0; left: 0; width: 100vw; height: 100vh; pointer-events: none; border: none; padding: 0; margin: 0;';
      parent.appendChild(hostElement);
    }

    if (!shadowRoot) {
      try {
        shadowRoot = hostElement.shadowRoot || hostElement.attachShadow({ mode: 'open' });
      } catch (e) {
        shadowRoot = hostElement.shadowRoot;
      }
    }

    if (shadowRoot && !shadowRoot.querySelector('#vt-inline-style')) {
      const styleNode = document.createElement('style');
      styleNode.id = 'vt-inline-style';
      styleNode.textContent = TOAST_CSS;
      shadowRoot.appendChild(styleNode);
    }

    if (shadowRoot) {
      toastContainer = shadowRoot.querySelector('.vt-toast-container');
      if (!toastContainer) {
        toastContainer = document.createElement('div');
        toastContainer.className = 'vt-toast-container top-right';
        shadowRoot.appendChild(toastContainer);
      }
    }
  }

  function playAudio(text) {
    if ('speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        if (/[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff]/.test(text)) {
          utterance.lang = 'ja-JP';
        } else {
          utterance.lang = 'en-US';
        }
        utterance.rate = 0.85;
        window.speechSynthesis.speak(utterance);
      } catch (err) {}
    }
  }

  function renderToast(vocabItem, settings) {
    initShadowDOM();
    if (!toastContainer) return;

    const position = (settings && settings.position) || 'top-right';
    toastContainer.className = `vt-toast-container ${position}`;

    toastContainer.innerHTML = '';
    if (autoDismissTimer) clearTimeout(autoDismissTimer);

    const autoDismissMs = ((settings && settings.autoDismissSeconds) || 5) * 1000;

    const card = document.createElement('div');
    card.className = 'vt-toast-card';

    const lessonTag = vocabItem.lesson ? `<span class="vt-chip">${escapeHtml(vocabItem.lesson)}</span>` : '';
    const kanjiText = vocabItem.kanji || '';
    const kanaText = vocabItem.kana || vocabItem.term || '';
    const romajiText = vocabItem.romaji || vocabItem.ipa || '';

    const displayTerm = kanjiText ? kanjiText : kanaText;
    const displayReading = kanjiText ? `${kanaText} ${romajiText ? '(' + romajiText + ')' : ''}` : romajiText;

    card.innerHTML = `
      <div class="vt-header">
        <div class="vt-badges">
          ${lessonTag}
        </div>
        <div class="vt-header-actions">
          <button class="vt-sound-btn" title="Phát âm">🔊 Phát âm</button>
          <button class="vt-close-btn" title="Đóng">&times;</button>
        </div>
      </div>

      <div class="vt-body">
        <div class="vt-term-row">
          <span class="vt-term">${escapeHtml(displayTerm)}</span>
          ${displayReading ? `<span class="vt-ipa">${escapeHtml(displayReading)}</span>` : ''}
        </div>
        <div class="vt-meaning">${escapeHtml(vocabItem.meaning)}</div>
        ${vocabItem.example ? `<div class="vt-example">${escapeHtml(vocabItem.example)}</div>` : ''}
      </div>

      <div class="vt-actions">
        <button class="vt-action-btn forgot" data-action="forgot">Chưa nhớ</button>
        <button class="vt-action-btn know" data-action="know">Đã nhớ</button>
      </div>

      <div class="vt-progress-line" style="animation: sonner-progress ${autoDismissMs}ms linear forwards;"></div>
    `;

    let animStyle = shadowRoot.querySelector('#vt-anim-style');
    if (!animStyle) {
      animStyle = document.createElement('style');
      animStyle.id = 'vt-anim-style';
      shadowRoot.appendChild(animStyle);
    }
    animStyle.textContent = `
      @keyframes sonner-progress {
        from { transform: scaleX(1); }
        to { transform: scaleX(0); }
      }
    `;

    toastContainer.appendChild(card);

    playAudio(displayTerm);

    card.querySelector('.vt-close-btn').onclick = (e) => {
      e.stopPropagation();
      closeCard(card);
    };
    
    card.querySelector('.vt-sound-btn').onclick = (e) => {
      e.stopPropagation();
      playAudio(displayTerm);
    };

    const actionBtns = card.querySelectorAll('.vt-action-btn');
    actionBtns.forEach(btn => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const action = e.currentTarget.getAttribute('data-action');
        handleFeedback(vocabItem.id, action);
        closeCard(card);
      };
    });

    autoDismissTimer = setTimeout(() => {
      closeCard(card);
    }, autoDismissMs);
  }

  function closeCard(card) {
    if (!card || !card.parentNode) return;
    card.classList.add('vt-closing');
    setTimeout(() => {
      if (card.parentNode) card.parentNode.removeChild(card);
    }, 180);
  }

  function handleFeedback(vocabId, action) {
    if (typeof chrome !== 'undefined' && chrome.runtime) {
      chrome.runtime.sendMessage({
        type: 'RECORD_FEEDBACK',
        vocabId: vocabId,
        result: action
      });
    }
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

  window.VocabToastRenderer = {
    renderToast,
    closeCurrent: () => {
      if (toastContainer) toastContainer.innerHTML = '';
    }
  };
})();
