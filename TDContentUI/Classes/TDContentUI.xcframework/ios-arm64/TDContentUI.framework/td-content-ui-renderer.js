// Shared template renderer adapted from td-content-ui-android for WKWebView.
/* Only this bundled script runs in the template WebView. */
(() => {
  'use strict';
  const cardFrame = document.getElementById('card-frame');
  const cardHost = document.getElementById('card-host');
  const stage = document.getElementById('stage');
  const shadow = cardHost.attachShadow({ mode: 'open' });
  const landscape = window.matchMedia('(orientation: landscape)');
  const minimumLandscapeScale = 0.85;
  const cardSelector = '[data-inapp-container],[role="dialog"],.card';
  const rootSelector = '[data-td-html-root]';
  // Match selector tokens without rewriting quoted attribute values or escaped identifiers.
  const selectorTokens = /"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\\.|:root(?![\w\u0080-\uFFFF\\-])/gi;
  const tags = new Set(('article section div header footer main aside figure figcaption h1 h2 h3 h4 h5 h6 p span ' +
    'strong b em i small s sub sup br hr blockquote pre code ul ol li dl dt dd table caption ' +
    'thead tbody tfoot tr th td img button a').split(' '));
  const attributes = new Set(('class id style title dir lang alt width height colspan rowspan ' +
    'aria-label aria-labelledby aria-describedby aria-hidden aria-disabled role disabled hidden ' +
    'data-inapp-container data-inapp-button data-inapp-buttons data-inapp-carousel data-inapp-slide').split(' '));
  // Keep the fallback's intrinsic aspect ratio while the shared PNG is painted by CSS.
  const fallback = 'data:image/svg+xml,' + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360"></svg>');
  const imagePlaceholder = 'data:image/png;base64,@@TD_IMAGE_PLACEHOLDER@@';
  const imageSources = new WeakMap();
  const imageLoading = 'data-td-image-loading';
  const imageFallback = 'data-td-image-fallback';
  const knownControls = new WeakMap();
  let imageCount = 0;

  function force(node, styles) {
    for (const name of Object.keys(styles)) node.style.setProperty(name, styles[name], 'important');
  }

  function copyAttributes(source, target) {
    for (const attr of source.attributes) {
      if (attributes.has(attr.name) || /^data-(?!inapp-|td-)/.test(attr.name)) {
        target.setAttribute(attr.name, attr.value);
      }
    }
  }

  function scopeRootSelectors(rules) {
    for (const rule of rules) {
      if (rule instanceof CSSStyleRule) {
        const selector = rule.selectorText.replace(selectorTokens, token =>
          token.toLowerCase() === ':root' ? rootSelector : token);
        if (selector !== rule.selectorText) rule.selectorText = selector;
      }
      if (rule.cssRules) scopeRootSelectors(rule.cssRules);
    }
  }

  function mountCard(card, parent) {
    let branch = card;
    for (let ancestor = parent; ancestor; ancestor = ancestor.parentElement) {
      const tag = ancestor.localName;
      const wrapper = document.createElement(tag === 'html' || tag === 'body' || tags.has(tag) ? tag : 'div');
      copyAttributes(ancestor, wrapper);
      if (tag === 'html') wrapper.setAttribute('data-td-html-root', '');
      // Keep the selector and inheritance context without adding boxes to the modal layout.
      force(wrapper, { display: 'contents' });
      wrapper.appendChild(branch);
      branch = wrapper;
    }
    shadow.appendChild(branch);
  }

  function showImageFallback(image) {
    image.removeAttribute(imageLoading);
    image.setAttribute(imageFallback, '');
    image.src = fallback;
  }

  function imageSource(node, copy, settings) {
    try {
      const source = new URL(node.getAttribute('src') || '');
      if (imageCount < 8 && /^(https?):$/.test(source.protocol) && !source.username && !source.password) {
        imageCount++;
        imageSources.set(copy, source.href);
        copy.addEventListener('load', () => copy.removeAttribute(imageLoading), { once: true });
        copy.addEventListener('error', () => showImageFallback(copy), { once: true });
        copy.src = settings.imagePath + '?src=' + encodeURIComponent(source.href);
        return;
      }
    } catch (error) {
      // Invalid and relative sources use the same placeholder as failed downloads.
    }
    showImageFallback(copy);
  }

  function cloneContent(node, controls, settings) {
    if (node.nodeType === Node.TEXT_NODE) return document.createTextNode(node.nodeValue);
    if (node.nodeType !== Node.ELEMENT_NODE) return document.createDocumentFragment();
    const tag = node.localName;
    if (node.namespaceURI !== 'http://www.w3.org/1999/xhtml' ||
        ['template', 'style', 'script', 'noscript'].includes(tag) ||
        node.hasAttribute('data-inapp-close')) return document.createDocumentFragment();

    const control = controls.get(node);
    const copy = control ? document.createElement('button')
      : tags.has(tag) ? document.createElement(tag) : document.createDocumentFragment();
    if (copy.nodeType === Node.ELEMENT_NODE) {
      copyAttributes(node, copy);
      if (control) {
        copy.type = 'button';
        knownControls.set(copy, control);
        copy.setAttribute('data-inapp-control', control.type);
      }
      if (tag === 'img' && !control) imageSource(node, copy, settings);
    }
    for (const item of node.childNodes) copy.appendChild(cloneContent(item, controls, settings));
    return copy;
  }

  function closeButton(settings) {
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('data-inapp-close', '');
    button.setAttribute('aria-label', settings.closeLabel);
    knownControls.set(button, { type: 'close' });
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 16 16');
    svg.setAttribute('width', '16');
    svg.setAttribute('height', '16');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS(svg.namespaceURI, 'path');
    path.setAttribute('d', 'M4 4l8 8m0-8-8 8');
    path.setAttribute('stroke', 'currentColor');
    path.setAttribute('stroke-width', '1.6');
    path.setAttribute('stroke-linecap', 'round');
    svg.appendChild(path);
    button.appendChild(svg);
    const inset = settings.closeInset + 'px';
    force(button, { position: 'absolute', top: inset, right: inset, width: '24px',
      height: '24px', display: 'grid', 'place-items': 'center', padding: '0', margin: '0', border: '0',
      'border-radius': '50%', color: settings.closeColor, background: settings.closeBackground, 'z-index': '1' });
    return button;
  }

  function selectSlide(carousel, delta) {
    const slides = Array.from(carousel.querySelectorAll('[data-inapp-slide]'))
      .filter(slide => slide.closest('[data-inapp-carousel]') === carousel);
    if (!slides.length) return;
    const active = Math.max(0, slides.findIndex(slide => !slide.hidden));
    const next = (active + delta + slides.length) % slides.length;
    slides.forEach((slide, index) => { slide.hidden = index !== next; });
  }

  function fitCard() {
    const stageStyle = getComputedStyle(stage);
    const available = window.innerHeight - parseFloat(stageStyle.paddingTop) - parseFloat(stageStyle.paddingBottom);
    // The computed height stays in layout pixels even when the card is scaled.
    const scale = available / parseFloat(getComputedStyle(cardHost).height);
    if (!landscape.matches || !(scale >= minimumLandscapeScale && scale < 1)) {
      // Keep taller templates at their authored size so their content remains readable and scrollable.
      cardFrame.removeAttribute('data-fitted');
      cardFrame.style.removeProperty('height');
      return;
    }
    cardFrame.style.height = available + 'px';
    cardFrame.style.setProperty('--td-scale', scale);
    cardFrame.setAttribute('data-fitted', '');
  }

  function render(settings, send) {
    const source = new DOMParser().parseFromString(settings.html, 'text/html');
    // Discard creative scripts while the document is still detached from the renderer.
    for (const script of source.querySelectorAll('script')) script.remove();
    if (source.querySelector('iframe,frame,frameset,object,embed,base,link,form,meta[http-equiv]') ||
        Array.from(source.querySelectorAll('*')).some(element =>
          Array.from(element.attributes).some(attribute => /^on/i.test(attribute.name)))) {
      send({ type: 'error', unsafe: true });
      return;
    }
    const declaredCard = source.body.matches(cardSelector) ? source.body : source.body.querySelector(cardSelector);
    const original = declaredCard || source.body;
    const controls = new Map();
    for (const control of original.querySelectorAll('[data-inapp-control]')) {
      const type = control.getAttribute('data-inapp-control');
      if (['next', 'previous', 'prev'].includes(type) && control.closest('[data-inapp-carousel]')) {
        controls.set(control, { type });
      }
    }
    for (const css of source.querySelectorAll('style')) {
      const style = document.createElement('style');
      style.textContent = css.textContent;
      style.media = css.media;
      shadow.appendChild(style);
      if (style.sheet) scopeRootSelectors(style.sheet.cssRules);
    }
    const invariants = document.createElement('style');
    const feedbackControls = ['data-inapp-close', 'data-inapp-control']
      .map(attribute => `button[${attribute}]`);
    const pressedControls = feedbackControls.map(selector => `${selector}:enabled:not([aria-disabled="true"]):active`)
      .join(', ');
    invariants.textContent = `
      :host { font-family: sans-serif; line-height: 1.5; }
      button { font: inherit; cursor: pointer; }
      img { max-width: 100%; }
      img[${imageLoading}], img[${imageFallback}] {
        background: #e8ebfd url("${imagePlaceholder}") center / 40px 40px no-repeat !important;
      }
      img[${imageLoading}~="width"] { min-width: 40px !important; }
      img[${imageLoading}~="height"] { min-height: 40px !important; }
      [data-inapp-slide][hidden] { display: none !important; }
      ${feedbackControls.join(', ')} { -webkit-tap-highlight-color: transparent !important; }
      ${pressedControls} { filter: brightness(.86) !important; }
      @media (prefers-reduced-motion: no-preference) {
        ${pressedControls} { scale: .96 !important; }
      }
    `;
    shadow.appendChild(invariants);
    const tag = original.localName;
    const card = document.createElement(declaredCard && (tags.has(tag) || tag === 'body') ? tag : 'article');
    if (declaredCard) copyAttributes(original, card);
    card.setAttribute('data-inapp-container', '');
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-modal', 'true');
    document.addEventListener('td-content-image-loading', ({ detail }) => {
      if (detail.token !== settings.token) return;
      for (const image of card.querySelectorAll('img')) {
        if (imageSources.get(image) !== detail.source || image.complete) continue;
        const dimensions = [];
        if (!image.offsetWidth) dimensions.push('width');
        if (!image.offsetHeight) dimensions.push('height');
        image.setAttribute(imageLoading, dimensions.join(' '));
      }
    });
    for (const child of original.childNodes) card.appendChild(cloneContent(child, controls, settings));
    // 圆角只裁切创意内容，宿主还需要显示右上角的关闭按钮。
    force(card, { position: 'relative', inset: 'auto', transform: 'none', margin: '0', display: 'block',
      width: '100%', height: 'auto', 'max-width': 'none', 'max-height': 'none',
      'box-sizing': 'border-box', 'overflow-wrap': 'anywhere', 'border-radius': settings.radius + 'px',
      'background-color': settings.background, overflow: 'hidden' });
    cardFrame.style.setProperty('--td-portrait', settings.portrait + '%');
    cardFrame.style.setProperty('--td-landscape', settings.landscape + '%');
    for (const carousel of card.querySelectorAll('[data-inapp-carousel]')) selectSlide(carousel, 0);
    mountCard(card, declaredCard ? original.parentElement : original);
    // Anchor the close control to the visible frame even when creative margins collapse.
    if (settings.showClose) {
      const close = closeButton(settings);
      close.id = 'td-content-close-' + settings.token;
      card.setAttribute('aria-owns', close.id);
      shadow.appendChild(close);
    }
    if (settings.embedded) {
      force(stage, { 'min-height': '0', padding: '0' });
      force(cardFrame, { width: '100%', margin: '0' });
      const reportSize = () => send({ type: 'size', height: cardHost.offsetHeight });
      if (typeof ResizeObserver === 'function') new ResizeObserver(reportSize).observe(cardHost);
      else {
        window.addEventListener('load', reportSize, true);
        window.addEventListener('resize', reportSize);
        shadow.addEventListener('click', () => requestAnimationFrame(reportSize));
      }
      reportSize();
    } else {
      fitCard();
      window.addEventListener('resize', fitCard);
      if (typeof ResizeObserver === 'function') new ResizeObserver(fitCard).observe(cardHost);
    }
    shadow.addEventListener('click', event => {
      if (!event.isTrusted || !(event.target instanceof Element)) return;
      const button = event.target.closest('button');
      const control = button && knownControls.get(button);
      if (!control || button.disabled || button.getAttribute('aria-disabled') === 'true') return;
      event.preventDefault();
      if (control.type === 'close') send({ type: 'close' });
      else {
        const carousel = button.closest('[data-inapp-carousel]');
        if (carousel) selectSlide(carousel, control.type === 'next' ? 1 : -1);
      }
    });
    stage.addEventListener('click', event => {
      if (event.isTrusted && event.target === stage && settings.overlayClose) send({ type: 'overlay' });
    });
    // Native code confirms the visible frame after revealing the WebView.
    send({ type: 'prepared' });
  }

  const settings = JSON.parse(document.getElementById('td-content-config').textContent);
  const send = data => window.webkit.messageHandlers.TDContentUi.postMessage(Object.assign({ token: settings.token }, data));
  try { render(settings, send); }
  catch (error) { send({ type: 'error' }); }
})();
