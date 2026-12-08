(() => {
  const {getItems, imageValueToBlob} = window.heroV30Bridge;

  function bindZoom(frame, image) {
    let scale = 1;
    let x = 0;
    let y = 0;
    let gesture;
    let lastTap;
    let lastTouchEnd = -Infinity;
    let mouseDrag;

    function draw() {
      const maxX = Math.max(0, (image.clientWidth * scale - frame.clientWidth) / 2);
      const maxY = Math.max(0, (image.clientHeight * scale - frame.clientHeight) / 2);
      x = Math.max(-maxX, Math.min(maxX, x));
      y = Math.max(-maxY, Math.min(maxY, y));
      image.style.transform = `translate(${x}px, ${y}px) scale(${scale})`;
      frame.toggleAttribute('data-zoomed', scale > 1);
      frame.setAttribute('aria-pressed', String(scale > 1));
    }

    function point(touch) {
      const rect = frame.getBoundingClientRect();
      return {x: touch.clientX - rect.left - rect.width / 2, y: touch.clientY - rect.top - rect.height / 2};
    }

    function zoom(base, nextScale, center) {
      scale = nextScale <= 1.02 ? 1 : Math.min(5, nextScale);
      x = center.x - (base.center.x - base.x) * scale / base.scale;
      y = center.y - (base.center.y - base.y) * scale / base.scale;
      if (scale === 1) x = y = 0;
      draw();
    }

    function toggle(center) {
      if (image.naturalWidth) zoom({scale, x, y, center}, scale > 1 ? 1 : 2.5, center);
    }

    function touchState(touches) {
      const a = point(touches[0]);
      if (touches.length < 2) return {center: a, distance: 0};
      const b = point(touches[1]);
      return {
        center: {x: (a.x + b.x) / 2, y: (a.y + b.y) / 2},
        distance: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y))
      };
    }

    function beginTouch(touches) {
      gesture = {...touchState(touches), scale, x, y, moved: touches.length > 1};
    }

    frame.addEventListener('touchstart', event => {
      if (event.targetTouches.length > 1) lastTap = null;
      beginTouch(event.targetTouches);
    }, {passive: true});
    frame.addEventListener('touchmove', event => {
      if (!gesture || !event.targetTouches.length) return;
      const {center, distance} = touchState(event.targetTouches);
      const dx = center.x - gesture.center.x;
      const dy = center.y - gesture.center.y;
      if (Math.hypot(dx, dy) > 10) gesture.moved = true;
      if (distance && gesture.distance) {
        if (event.cancelable) event.preventDefault();
        zoom(gesture, gesture.scale * distance / gesture.distance, center);
      } else if (scale > 1) {
        if (event.cancelable) event.preventDefault();
        x = gesture.x + dx;
        y = gesture.y + dy;
        draw();
      }
    }, {passive: false});
    frame.addEventListener('touchend', event => {
      lastTouchEnd = performance.now();
      const previous = gesture;
      if (event.targetTouches.length) {
        beginTouch(event.targetTouches);
        gesture.moved = true;
        return;
      }
      gesture = null;
      const tap = point(event.changedTouches[0]);
      if (!previous || previous.moved || Math.hypot(tap.x - previous.center.x, tap.y - previous.center.y) > 10) {
        lastTap = null;
        return;
      }
      if (lastTap && lastTouchEnd - lastTap.time <= 330 && Math.hypot(tap.x - lastTap.x, tap.y - lastTap.y) <= 28) {
        if (event.cancelable) event.preventDefault();
        toggle(tap);
        lastTap = null;
      } else {
        lastTap = {...tap, time: lastTouchEnd};
      }
    }, {passive: false});
    frame.addEventListener('touchcancel', () => {
      gesture = null;
      lastTap = null;
      lastTouchEnd = performance.now();
    });

    frame.addEventListener('dblclick', event => {
      if (performance.now() - lastTouchEnd > 450) toggle(point(event));
    });
    frame.addEventListener('keydown', event => {
      if ((event.key === 'Enter' || event.key === ' ') && !event.repeat) {
        event.preventDefault();
        toggle({x: 0, y: 0});
      }
    });
    frame.addEventListener('pointerdown', event => {
      if (event.pointerType !== 'mouse' || event.button !== 0 || scale === 1) return;
      mouseDrag = {x, y, clientX: event.clientX, clientY: event.clientY};
      frame.setPointerCapture(event.pointerId);
    });
    frame.addEventListener('pointermove', event => {
      if (!mouseDrag || event.pointerType !== 'mouse') return;
      x = mouseDrag.x + event.clientX - mouseDrag.clientX;
      y = mouseDrag.y + event.clientY - mouseDrag.clientY;
      draw();
    });
    frame.addEventListener('lostpointercapture', () => { mouseDrag = null; });
    return draw;
  }

  window.heroImageZoom64 = bindZoom;

  function openViewer(question, row, trigger) {
    if (document.querySelector('#questionViewer64')) return;
    const tab = row.closest('.tab');
    const listTop = tab.scrollTop;
    const listLeft = tab.scrollLeft;
    const urls = [];
    const redraw = new Map();
    const onResize = new ResizeObserver(entries => {
      for (const entry of entries) {
        if (entry.target.clientHeight) redraw.get(entry.target)?.();
      }
    });
    const dialog = document.createElement('dialog');
    dialog.id = 'questionViewer64';
    dialog.setAttribute('aria-labelledby', 'viewerTitle64');
    dialog.innerHTML = `
      <div class="viewerHeader64">
        <h2 id="viewerTitle64"></h2>
        <button type="button" class="viewerClose64" aria-label="閉じる" autofocus>×</button>
      </div>
      <div class="viewerFilters64" role="group" aria-label="表示内容">
        <button type="button" data-filter="both" aria-pressed="true" aria-controls="viewerBody64">両方</button>
        <button type="button" data-filter="question" aria-pressed="false" aria-controls="viewerBody64">問題</button>
        <button type="button" data-filter="answer" aria-pressed="false" aria-controls="viewerBody64">答え・解説</button>
      </div>
      <div class="viewerBody64" id="viewerBody64" tabindex="0" role="region" aria-label="問題の詳細"></div>
      <div class="viewerFooter64"><button type="button">一覧に戻る</button></div>`;
    dialog.querySelector('h2').textContent = row.querySelector('.viewerTitle64').textContent;
    const body = dialog.querySelector('.viewerBody64');

    function addSection(key, title) {
      const section = document.createElement('section');
      section.dataset.side = key;
      const heading = document.createElement('h3');
      heading.textContent = title;
      section.append(heading);
      const text = question[key + 'Text'];
      const hasText = typeof text === 'string' && Boolean(text.trim());
      if (hasText) {
        const paragraph = document.createElement('p');
        paragraph.className = 'viewerText64';
        paragraph.textContent = text;
        section.append(paragraph);
      }
      // Text registrations store a generated thumbnail as the primary image.
      const extras = question[key + 'Extras'];
      const values = hasText ? [] : [question[key]];
      if (Array.isArray(extras)) values.push(...extras);
      values.forEach((value, index) => {
        if (!value) return;
        const label = `${title} ${index + 1}枚目`;
        const failed = () => {
          const message = document.createElement('p');
          message.textContent = `${label}を表示できません。`;
          return message;
        };
        let blob;
        try { blob = imageValueToBlob(value); } catch {}
        if (!blob?.size) {
          section.append(failed());
          return;
        }
        const frame = document.createElement('div');
        frame.className = 'viewerImage64';
        frame.tabIndex = 0;
        frame.setAttribute('role', 'button');
        frame.setAttribute('aria-label', `${label}の拡大・縮小`);
        frame.setAttribute('aria-pressed', 'false');
        const image = new Image();
        image.alt = label;
        image.decoding = 'async';
        image.loading = 'lazy';
        frame.append(image);
        const draw = bindZoom(frame, image);
        redraw.set(frame, draw);
        onResize.observe(frame);
        image.addEventListener('load', draw, {once: true});
        image.addEventListener('error', () => {
          onResize.unobserve(frame);
          redraw.delete(frame);
          frame.replaceWith(failed());
        }, {once: true});
        const url = URL.createObjectURL(blob);
        urls.push(url);
        image.src = url;
        section.append(frame);
      });
      if (section.children.length === 1) {
        const empty = document.createElement('p');
        empty.textContent = `${title}がありません。`;
        section.append(empty);
      }
      body.append(section);
    }

    addSection('question', '問題');
    addSection('answer', '答え・解説');
    const filters = dialog.querySelectorAll('[data-filter]');
    for (const button of filters) {
      button.addEventListener('click', () => {
        const side = button.dataset.filter;
        if (button.getAttribute('aria-pressed') === 'true') return;
        for (const filter of filters) filter.setAttribute('aria-pressed', String(filter === button));
        for (const section of body.children) section.hidden = side !== 'both' && section.dataset.side !== side;
        body.scrollTop = 0;
      });
    }
    dialog.querySelector('.viewerClose64').onclick = () => dialog.close();
    dialog.querySelector('.viewerFooter64 button').onclick = () => dialog.close();
    dialog.addEventListener('close', () => {
      onResize.disconnect();
      dialog.remove();
      urls.forEach(url => URL.revokeObjectURL(url));
      const focus = trigger || row.querySelector('.viewerTitle64');
      if (focus?.isConnected) focus.focus({preventScroll: true});
      tab.scrollTo(listLeft, listTop);
    }, {once: true});
    document.body.append(dialog);
    dialog.showModal();
  }

  for (const id of ['allList', 'favoriteList', 'wrongList', 'historyList']) {
    const list = document.getElementById(id);
    list.addEventListener('click', event => {
      if (list.classList.contains('selecting45')) return;
      const button = event.target.closest('button');
      if (button && !button.hasAttribute('data-view64')) return;
      const row = event.target.closest('[data-view-id]');
      if (!row) return;
      const question = getItems().find(item => String(item.id) === row.dataset.viewId);
      if (question) openViewer(question, row, button);
    });
  }
})();
