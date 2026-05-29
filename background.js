chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason === 'install') {
    chrome.tabs.create({ url: chrome.runtime.getURL('help.html') });
  }
});

chrome.commands.onCommand.addListener(async (command) => {
  if (command !== 'replace-last-param') return;

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || !tab.url) return;

  const { lastParam, lastReplacedSet } = await chrome.storage.local.get(['lastParam', 'lastReplacedSet']);
  const targets = (Array.isArray(lastReplacedSet) && lastReplacedSet.length)
    ? lastReplacedSet
    : (lastParam ? [lastParam] : []);

  if (targets.length === 0) {
    notify('还没有"上次参数"', '请先打开插件做一次替换');
    return;
  }

  let url;
  try { url = new URL(tab.url); } catch {
    notify('URL 解析失败', tab.url);
    return;
  }

  const present = targets.filter(n => url.searchParams.has(n));
  if (present.length === 0) {
    notify('未找到参数', `当前 URL 中没有 ${targets.join(', ')}`);
    return;
  }

  let clipText = '';
  try {
    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: async () => {
        try { return await navigator.clipboard.readText(); } catch { return ''; }
      },
    });
    clipText = result || '';
  } catch (e) {
    notify('读取剪贴板失败', String(e?.message || e));
    return;
  }

  if (!clipText) {
    notify('剪贴板为空', '请先复制要写入的内容');
    return;
  }

  for (const n of present) url.searchParams.set(n, clipText);

  try {
    await chrome.tabs.update(tab.id, { url: url.toString() });
    const shown = clipText.length > 32 ? clipText.slice(0, 32) + '…' : clipText;
    notify('✓ 已替换并跳转', `${present.join(', ')} = ${shown}`);
  } catch (e) {
    notify('跳转失败', String(e?.message || e));
  }
});

function notify(title, message) {
  chrome.notifications.create({
    type: 'basic',
    iconUrl: 'icons/icon128.png',
    title,
    message,
  });
}
