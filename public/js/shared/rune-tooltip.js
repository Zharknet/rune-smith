(() => {
  const tip = document.createElement('div');
  tip.id = 'rune-description';
  tip.setAttribute('role', 'tooltip');
  tip.hidden = true;
  document.body.append(tip);
  let anchor;

  function addLine(tag, value) {
    if (!value) return;
    const node = document.createElement(tag);
    node.textContent = value;
    tip.append(node);
  }

  function addItemDescription(description) {
    // Parse in an inert template and copy only text and our own presentation nodes.
    const template = document.createElement('template');
    template.innerHTML = String(description || '');
    const paragraph = document.createElement('p');
    function appendText(source, destination) {
      for (const child of source.childNodes) {
        if (child.nodeType === Node.TEXT_NODE) {
          destination.append(document.createTextNode(child.textContent));
        } else if (child.nodeType === Node.ELEMENT_NODE) {
          const tag = child.localName;
          if (['script', 'style', 'iframe', 'object'].includes(tag)) continue;
          if (tag === 'br') destination.append(document.createElement('br'));
          else if (tag === 'passive' || tag === 'active') {
            const name = document.createElement('span');
            name.className = 'item-effect-name';
            name.textContent = child.textContent;
            destination.append(name);
          } else appendText(child, destination);
        }
      }
    }
    appendText(template.content, paragraph);
    tip.append(paragraph);
  }

  function renderCard(button) {
    tip.replaceChildren();
    const item = button.dataset.itemId && window.runesmithAssets?.items?.find(
      entry => String(entry.id) === button.dataset.itemId
    );
    if (item) {
      addLine('strong', item.name);
      addItemDescription(item.description);
      if (Number.isFinite(item.gold?.total)) {
        const combine = item.gold.base === item.gold.total ? '' : ' (' + item.gold.base + ')';
        addLine('footer', 'Cost: ' + item.gold.total + combine);
      }
      return;
    }
    const text = button.dataset.tooltip;
    const parts = /^(.*?)(?: · |: )([\s\S]+)$/.exec(text);
    addLine('strong', parts ? parts[1] : text);
    if (parts) addLine('p', parts[2]);
  }

  function close() {
    anchor?.removeAttribute('aria-describedby');
    tip.hidden = true;
    anchor = null;
  }

  function show(event) {
    const button = event.target.closest('[data-tooltip], [title]');
    if (!button || button === anchor) return;
    close();
    anchor = button;
    button.dataset.tooltip ||= button.title;
    button.removeAttribute('title');
    button.setAttribute('aria-describedby', tip.id);
    renderCard(button);
    tip.hidden = false;
    const rect = button.getBoundingClientRect();
    tip.style.left = Math.max(8, Math.min(rect.left, innerWidth - tip.offsetWidth - 8)) + 'px';
    const above = rect.top - tip.offsetHeight - 5;
    tip.style.top = (above >= 8 ? above : Math.max(8, Math.min(rect.bottom + 5, innerHeight - tip.offsetHeight - 8))) + 'px';
  }

  for (const type of ['focusin', 'pointerover', 'click']) document.addEventListener(type, show);
  document.addEventListener('pointerover', event => {
    if (!anchor?.contains(event.target) && !tip.contains(event.target) && anchor !== document.activeElement) close();
  });
  document.addEventListener('focusout', event => { if (event.target === anchor) close(); });
  document.addEventListener('keydown', event => { if (event.key === 'Escape') close(); });
  window.addEventListener('resize', close);
  window.addEventListener('scroll', event => { if (event.target !== tip) close(); }, true);
})();
