if (typeof chrome !== 'undefined' && chrome.runtime) {
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.type === 'SHOW_TOAST') {
      if (window.VocabToastRenderer) {
        window.VocabToastRenderer.renderToast(message.item, message.settings || {});
        sendResponse({ status: 'success' });
      } else {
        sendResponse({ status: 'error', reason: 'Renderer not initialized' });
      }
    }
    return true;
  });
}
