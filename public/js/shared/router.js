(() => {
  let tftScript;
  function loadTft() {
    if (tftScript) return;
    tftScript = document.createElement('script');
    tftScript.src = 'js/tft/tft.js?v=20261128-cooldown';
    tftScript.onerror = () => {
      tftScript.remove();
      tftScript = null;
      document.querySelector('#tftStatus').textContent = 'Unable to load TFT Explorer. Switch views to retry.';
    };
    document.body.append(tftScript);
  }
  function render() {
    const tft = location.hash === '#/tft';
    document.querySelector('#draftView').hidden = tft;
    document.querySelector('#tftView').hidden = !tft;
    document.body.classList.toggle('tft-page', tft);
    for (const link of document.querySelectorAll('[data-view]')) {
      const active = link.dataset.view === (tft ? 'tft' : 'draft');
      link.classList.toggle('active', active);
      if (active) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
    document.title = 'Runesmith · ' + (tft ? 'TFT Explorer' : 'Draft Advisor');
    if (tft) loadTft();
    document.querySelector('#rune-description')?.setAttribute('hidden', '');
    window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', render);
  render();
})();
