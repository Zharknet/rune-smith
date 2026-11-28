function profileCooldown(button, key) {
  const label = button.textContent;
  const storageKey = 'runesmith-profile-cooldown-' + key;
  let until = 0;
  try { until = Number(sessionStorage.getItem(storageKey)) || 0; } catch {}
  function update() {
    const seconds = Math.max(0, Math.ceil((until - Date.now()) / 1000));
    button.disabled = seconds > 0;
    button.textContent = seconds ? label + ' (' + seconds + 's)' : label;
  }
  update();
  setInterval(update, 1000);
  return () => {
    if (Date.now() < until) return false;
    until = Date.now() + 200000;
    try { sessionStorage.setItem(storageKey, String(until)); } catch {}
    update();
    return true;
  };
}
