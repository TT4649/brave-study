(() => {
  const settings = document.getElementById('settings');
  const panel = document.createElement('details');
  panel.className = 'card assetStatus69';
  const title = document.createElement('summary');
  title.textContent = '更新診断・画像の保存状況';
  const status = document.createElement('p');
  status.setAttribute('role', 'status');
  const files = document.createElement('ul');
  const check = document.createElement('button');
  check.type = 'button';
  check.className = 'btn';
  check.textContent = 'キャッシュを確認';
  panel.append(title, status, check, files);
  settings.append(panel);

  function refresh() {
    if (check.disabled) return;
    files.replaceChildren();
    const worker = navigator.serviceWorker?.controller;
    if (!worker) {
      status.textContent = 'この開き方ではService Workerのキャッシュを確認できません。';
      return;
    }
    check.disabled = true;
    status.textContent = '画像のキャッシュを確認しています…';
    const request = new MessageChannel();
    function complete(available) {
      clearTimeout(timer);
      request.port1.close();
      check.disabled = false;
      if (!Array.isArray(available)) {
        status.textContent = '画像のキャッシュ状況を取得できませんでした。';
        return;
      }
      const missing = available.filter(file => !file.cached).length;
      status.textContent = missing
        ? `${missing}件の画像が未保存です。必要に応じて下のパスを確認してください。`
        : '同梱画像はすべてオフライン用に保存されています。';
      for (const {path, cached} of available) {
        const item = document.createElement('li');
        const name = document.createElement('code');
        name.textContent = path;
        item.append(name, cached ? ' — 保存済み' : ' — 未保存');
        files.append(item);
      }
    }
    const timer = setTimeout(() => complete(null), 2000);
    request.port1.onmessage = event => complete(event.data);
    try { worker.postMessage('asset-status70', [request.port2]); }
    catch { complete(null); }
  }

  check.addEventListener('click', refresh);
  panel.addEventListener('toggle', () => { if (panel.open) refresh(); });
})();
