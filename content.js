// LocalMind Content Script
// Handles communication between the page context and the extension

// Check for pending context text when popup opens
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'GET_SELECTION') {
    sendResponse({ text: window.getSelection()?.toString() || '' });
  }
});

// Listen for text selection to enable context menu
document.addEventListener('mouseup', () => {
  const selected = window.getSelection()?.toString().trim();
  if (selected) {
    chrome.runtime.sendMessage({
      type: 'TEXT_SELECTED',
      text: selected,
    }).catch(() => {
      // Background may not be listening — ignore
    });
  }
});
