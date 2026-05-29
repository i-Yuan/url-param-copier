const $ = (id) => document.getElementById(id);
const filterInput = $('filter');
const paramsEl = $('params');
const statusEl = $('status');
const paramCountEl = $('paramCount');
const shortcutKeyEl = $('shortcutKey');
const clipContent = $('clipContent');
const applyBar = $('applyBar');
const applyBtn = $('applyBtn');
const cancelBtn = $('cancelBtn');

let allParams = [];
let lastParam = '';
let selected = new Set();
let clipboardText = '';
let currentTab = null;

async function getCurrentTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

function setStatus(msg, ok = true, autoClose = false) {
  statusEl.textContent = msg;
  statusEl.className = 'show ' + (ok ? 'ok' : 'err');
  if (autoClose) setTimeout(() => window.close(), 380);
}

async function readClipboard() {
  try {
    const text = await navigator.clipboard.readText();
    clipboardText = text || '';
    if (!text) {
      clipContent.innerHTML = '<span class="clip-empty">（剪贴板为空，请先复制要写入的内容）</span>';
    } else {
      clipContent.textContent = text;
      clipContent.title = text;
    }
  } catch (e) {
    clipboardText = '';
    clipContent.innerHTML = '<span class="clip-empty">读取失败：' + (e?.message || '权限受限') + '</span>';
  }
  updateApplyBar();
  render();
}

function updateApplyBar() {
  const n = selected.size;
  applyBar.classList.toggle('show', n > 0);
  applyBtn.disabled = !clipboardText;
  applyBtn.textContent = `替换 ${n} 个参数并跳转`;
}

async function doReplace(names) {
  if (!currentTab?.url) return;
  if (!clipboardText) {
    setStatus('剪贴板为空，无法替换', false);
    return;
  }
  let url;
  try {
    url = new URL(currentTab.url);
  } catch {
    setStatus('当前 URL 无法解析', false);
    return;
  }
  const arr = Array.isArray(names) ? names : [names];
  for (const n of arr) url.searchParams.set(n, clipboardText);

  await chrome.storage.local.set({
    lastParam: arr[0],
    lastReplacedSet: arr,
  });

  try {
    await chrome.tabs.update(currentTab.id, { url: url.toString() });
    setStatus(`✓ 已替换 ${arr.length} 个参数并跳转`, true, true);
  } catch (e) {
    setStatus('跳转失败：' + (e?.message || ''), false);
  }
}

function render() {
  const q = filterInput.value.trim().toLowerCase();
  paramsEl.innerHTML = '';

  let list = allParams.slice();
  if (q) list = list.filter(([n, v]) => n.toLowerCase().includes(q) || v.toLowerCase().includes(q));

  list.sort((a, b) => {
    if (a[0] === lastParam) return -1;
    if (b[0] === lastParam) return 1;
    return 0;
  });

  paramCountEl.textContent = allParams.length === 0
    ? '当前页面无 URL 参数'
    : `共 ${allParams.length} 个${q ? `，匹配 ${list.length}` : ''}${selected.size ? ` · 已选 ${selected.size}` : ''}`;

  if (list.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty';
    if (allParams.length === 0) {
      empty.innerHTML = `<div class="empty-icon">🔍</div>当前页面 URL 没有查询参数<div class="hint-text">URL 中需要包含 ?key=value 形式的参数</div>`;
    } else if (q) {
      empty.innerHTML = `<div class="empty-icon">∅</div>没有匹配 "<b>${q}</b>"`;
    }
    paramsEl.appendChild(empty);
    return;
  }

  for (const [name, value] of list) {
    const row = document.createElement('div');
    row.className = 'param';
    if (name === lastParam) row.classList.add('last');
    if (selected.has(name)) row.classList.add('selected');

    const cb = document.createElement('span');
    cb.className = 'checkbox';
    cb.textContent = selected.has(name) ? '✓' : '';
    cb.title = '勾选以批量替换';
    cb.addEventListener('click', (e) => {
      e.stopPropagation();
      if (selected.has(name)) selected.delete(name);
      else selected.add(name);
      updateApplyBar();
      render();
    });

    const info = document.createElement('div');
    info.className = 'info';

    const line1 = document.createElement('div');
    line1.className = 'info-line';
    const nameEl = document.createElement('span');
    nameEl.className = 'name';
    nameEl.textContent = name;
    nameEl.title = name;
    line1.appendChild(nameEl);

    const newSpan = document.createElement('span');
    newSpan.className = 'new-value' + (clipboardText ? '' : ' empty');
    newSpan.textContent = clipboardText
      ? (clipboardText.length > 32 ? clipboardText.slice(0, 32) + '…' : clipboardText)
      : '剪贴板为空';
    newSpan.title = clipboardText;

    const arrow = document.createElement('span');
    arrow.className = 'arrow';
    arrow.textContent = '→';
    line1.appendChild(arrow);
    line1.appendChild(newSpan);

    const line2 = document.createElement('div');
    line2.className = 'info-line';
    const oldVal = document.createElement('span');
    oldVal.className = 'old-value';
    oldVal.textContent = value || '(空)';
    oldVal.title = value;
    line2.appendChild(oldVal);

    info.appendChild(line1);
    info.appendChild(line2);

    const quickBtn = document.createElement('button');
    quickBtn.className = 'quick-btn';
    quickBtn.textContent = '替换';
    quickBtn.disabled = !clipboardText;
    quickBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      doReplace(name);
    });

    row.addEventListener('click', () => {
      if (selected.size > 0) {
        if (selected.has(name)) selected.delete(name);
        else selected.add(name);
        updateApplyBar();
        render();
      } else {
        doReplace(name);
      }
    });

    row.appendChild(cb);
    row.appendChild(info);
    row.appendChild(quickBtn);
    paramsEl.appendChild(row);
  }
}

filterInput.addEventListener('input', render);

filterInput.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter') return;
  const q = filterInput.value.trim();
  if (!q) {
    if (selected.size > 0) doReplace([...selected]);
    return;
  }
  const exact = allParams.find(([n]) => n === q);
  if (exact) return doReplace(exact[0]);
  const fuzzy = allParams.find(([n]) => n.toLowerCase().includes(q.toLowerCase()));
  if (fuzzy) doReplace(fuzzy[0]);
  else setStatus(`未找到参数 "${q}"`, false);
});

function openHelp() {
  chrome.tabs.create({ url: chrome.runtime.getURL('help.html') });
}
$('helpBtn').addEventListener('click', openHelp);
$('openHelp').addEventListener('click', openHelp);

$('refreshClip').addEventListener('click', readClipboard);
applyBtn.addEventListener('click', () => doReplace([...selected]));
cancelBtn.addEventListener('click', () => {
  selected.clear();
  updateApplyBar();
  render();
});

(async () => {
  const isMac = /Mac/i.test(navigator.platform) || /Mac/i.test(navigator.userAgent);
  shortcutKeyEl.textContent = isMac ? '⌘⇧U' : 'Ctrl+Shift+U';

  currentTab = await getCurrentTab();
  try {
    const u = new URL(currentTab.url);
    allParams = Array.from(u.searchParams.entries());
  } catch {
    allParams = [];
  }

  const stored = await chrome.storage.local.get(['lastParam', 'lastReplacedSet']);
  lastParam = stored.lastParam || '';
  if (Array.isArray(stored.lastReplacedSet)) {
    for (const n of stored.lastReplacedSet) {
      if (allParams.some(([pn]) => pn === n)) selected.add(n);
    }
  }

  await readClipboard();
})();
