const isMac = /Mac/i.test(navigator.platform) || /Mac/i.test(navigator.userAgent);
const shortcutEl = document.getElementById('shortcut');
const toggles = document.querySelectorAll('.platform-toggle span');

function setOS(os) {
  shortcutEl.textContent = os === 'mac' ? '⌘ + ⇧ + U' : 'Ctrl + Shift + U';
  toggles.forEach(t => t.classList.toggle('active', t.dataset.os === os));
}

toggles.forEach(t => t.addEventListener('click', () => setOS(t.dataset.os)));
setOS(isMac ? 'mac' : 'win');
