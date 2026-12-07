(() => {
  'use strict';
  const baselineKey = 'restoreSettings46';
  const allowed = [
    'heroXp', 'heroCalendar', 'todaySession', 'heroBonds', 'heroTitles', 'heroTaxonomy',
    'heroTaxonomy434', 'heroDark26', 'heroTimerHidden34', 'heroLastSubject34',
    'heroResume26', 'heroSource42', 'heroBooks42', 'heroBookOrder434',
    'heroRP42', 'heroRPDay42', 'heroRewards43'
  ];
  const own = (value, key) => Object.prototype.hasOwnProperty.call(value, key);
  const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  const integer = value => Number.isSafeInteger(value) && value >= 0;
  const finite = value => typeof value === 'number' && Number.isFinite(value);
  const strings = value => Array.isArray(value) && value.every(entry => typeof entry === 'string');
  const ordinal = value => Number.isSafeInteger(value) && value > 0;
  const fail = message => { throw new Error(message); };
  let baseline = null;
  const ready = [];
  function physicalKey(key) { return baseline ? 'hero46:' + baseline.id + ':' + key : key; }
  function read(key) {
    const raw = localStorage.getItem(physicalKey(key));
    if (!baseline) return raw;
    if (raw !== null) return JSON.parse(raw);
    return own(baseline.settings, key) ? baseline.settings[key] : null;
  }
  const settings = {
    getItem: read,
    setItem(key, value) {
      localStorage.setItem(physicalKey(key), baseline ? JSON.stringify(String(value)) : String(value));
    },
    removeItem(key) {
      if (baseline) localStorage.setItem(physicalKey(key), 'null');
      else localStorage.removeItem(key);
    },
    snapshot() {
      const result = {};
      for (const key of allowed) {
        const value = read(key);
        if (value !== null) result[key] = value;
      }
      return result;
    },
    async load(db) {
      baseline = await new Promise((resolve, reject) => {
        const transaction = db.transaction('meta', 'readonly');
        const request = transaction.objectStore('meta').get(baselineKey);
        transaction.oncomplete = () => resolve(request.result?.value ?? null);
        transaction.onabort = () => reject(transaction.error);
      });
      for (const callback of ready.splice(0)) callback();
    },
    onLoad(callback) { ready.push(callback); }
  };
  window.heroSettings46 = settings;

  function isCheckpoint(value, ids) {
    return object(value) && value.schema === 46 && Array.isArray(value.ids) &&
      value.ids.length > 0 && value.ids.every(id => ids.has(id)) &&
      new Set(value.ids).size === value.ids.length &&
      integer(value.index) && value.index < value.ids.length &&
      Array.isArray(value.results) && value.results.length === value.index &&
      value.results.every(result => result === 'correct' || result === 'wrong') &&
      Array.isArray(value.times) && value.times.length <= value.ids.length &&
      value.times.every(ms => ms === null || finite(ms) && ms >= 0) && finite(value.xp);
  }
  const stringsByKey = value => object(value) && Object.values(value).every(strings);
  const source = value => object(value) && ['book', 'year', 'month', 'page'].every(key =>
    !own(value, key) || typeof value[key] === 'string' || finite(value[key]));
  const calendar = value => object(value) && Object.entries(value).every(([date, entry]) =>
    /^\d{4}-\d{2}-\d{2}$/.test(date) && object(entry) && integer(entry.n) &&
    integer(entry.c) && entry.c <= entry.n && finite(entry.ms) && entry.ms >= 0);
  const resultValues = value => Array.isArray(value) && value.every(result => result === 'correct' || result === 'wrong');
  const daily = value => object(value) && typeof value.day === 'string' &&
    Array.isArray(value.ids) && value.ids.every(ordinal) && integer(value.n) && integer(value.c) &&
    value.c <= value.n && integer(value.chain);
  const validation = {
    heroCalendar: calendar,
    todaySession: value => value === null || object(value) && typeof value.date === 'string' && resultValues(value.results),
    heroBonds: value => object(value) && Object.values(value).every(integer),
    heroTitles: strings,
    heroTaxonomy: value => object(value) && strings(value.subjects) && stringsByKey(value.topics),
    heroTaxonomy434: value => object(value) && (!own(value, 'subjects') || strings(value.subjects)) &&
      (!own(value, 'topics') || stringsByKey(value.topics)),
    heroLastSubject34: value => object(value) && ['subject', 'topic'].every(key => !own(value, key) || typeof value[key] === 'string'),
    heroSource42: source,
    heroBooks42: strings,
    heroBookOrder434: strings,
    heroRPDay42: daily,
    heroRewards43: value => daily(value) && integer(value.rp) &&
      (!own(value, 'continued') || value.continued === 0 || typeof value.continued === 'string') &&
      (!own(value, 'lastReward') || typeof value.lastReward === 'string')
  };
  function normalizeSettings(payload, version, ids, warnings) {
    const old = {
      heroXp: payload.xp, heroCalendar: payload.calendar, todaySession: payload.today,
      heroBonds: payload.bonds, heroTitles: payload.titles, heroTaxonomy: payload.taxonomy
    };
    const input = payload.settings ?? old;
    if (!object(input)) fail('設定データの形式が正しくありません。');
    const result = {};
    for (const key of allowed) {
      if (!own(input, key) || input[key] === undefined) continue;
      const raw = input[key];
      if (key === 'heroXp' || key === 'heroRP42') {
        if ((typeof raw !== 'string' && typeof raw !== 'number') || String(raw).trim() === '' || !integer(Number(raw))) fail(key + ' の値が正しくありません。');
        result[key] = String(Number(raw));
        continue;
      }
      if (key === 'heroDark26' || key === 'heroTimerHidden34') {
        if (raw !== '0' && raw !== '1') fail(key + ' の値が正しくありません。');
        result[key] = raw;
        continue;
      }
      let value;
      try { value = typeof raw === 'string' ? JSON.parse(raw) : raw; }
      catch { if (key !== 'heroResume26') fail(key + ' の形式が正しくありません。'); }
      if (key === 'heroResume26') {
        if (version !== 46 || !isCheckpoint(value, ids)) {
          warnings.push('中断記録は問題との対応を確認できないため復元しません。');
          continue;
        }
      } else if (!validation[key](value)) fail(key + ' の形式が正しくありません。');
      result[key] = JSON.stringify(value);
    }
    return result;
  }

  async function hash(text) {
    if (!crypto.subtle) fail('バックアップの確認にはHTTPSで開いたブラウザが必要です。');
    const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return Array.from(new Uint8Array(bytes), value => value.toString(16).padStart(2, '0')).join('');
  }
  async function decodeImage(value, label) {
    if (typeof value !== 'string' || !/^data:image\/(?:png|jpe?g|gif|webp|bmp|avif|heic|heif);base64,[A-Za-z0-9+/]+={0,2}$/i.test(value)) {
      fail(label + 'の画像形式が正しくありません。');
    }
    const blob = await (await fetch(value)).blob();
    try {
      if (!blob.size) fail('空の画像');
      const url = URL.createObjectURL(blob);
      try {
        const image = new Image();
        image.src = url;
        await image.decode();
        if (!image.naturalWidth || !image.naturalHeight) fail('空の画像');
      } finally { URL.revokeObjectURL(url); }
    } catch { fail(label + 'の画像を開けません。'); }
    return blob;
  }
  async function decodeImages(values, label) {
    if (values === undefined) return [];
    if (!Array.isArray(values)) fail(label + 'の形式が正しくありません。');
    const images = [];
    for (const value of values) images.push(await decodeImage(value, label));
    return images;
  }
  async function parse(file) {
    let payload;
    try { payload = JSON.parse(await file.text()); }
    catch { fail('バックアップをJSONとして読み込めません。'); }
    if (Array.isArray(payload)) payload = { items: payload };
    if (!object(payload) || !Array.isArray(payload.items)) fail('問題一覧がありません。');
    const { checksum, ...content } = payload;
    const version = payload.version;
    if (version !== undefined && ![3, 26, 46].includes(version)) fail('対応していないバックアップの版です。');
    const fingerprint = await hash(JSON.stringify(content));
    if (version === 46 && checksum !== fingerprint) fail('バックアップの照合値が一致しません。ファイルが破損している可能性があります。');

    const seen = new Set();
    const live = new Set();
    const items = [];
    for (const [index, row] of payload.items.entries()) {
      const label = '第' + (index + 1) + '件';
      if (!object(row)) fail(label + 'の形式が正しくありません。');
      if (own(row, 'id')) {
        if (!ordinal(row.id) || seen.has(row.id)) fail(label + 'の問題IDが不正または重複しています。');
        seen.add(row.id);
        if (!row.deleted) live.add(row.id);
      }
      if (own(row, 'format') && !['qa', 'five'].includes(row.format)) fail(label + 'の問題形式に対応していません。');
      for (const key of ['attempts','correct','wrong','created','deleted','streak','due','lastAnswered']) {
        if (own(row, key) && row[key] !== null && !integer(row[key])) fail(label + 'の学習記録が正しくありません。');
      }
      for (const key of ['subject','setName','topic','number','questionText','answerText']) {
        if (own(row, key) && row[key] !== null && typeof row[key] !== 'string' &&
          !(key === 'number' && integer(row[key]))) fail(label + 'の文字項目が正しくありません。');
      }
      if (own(row, 'history') && (!Array.isArray(row.history) || !row.history.every(record => object(record) && typeof record.correct === 'boolean'))) {
        fail(label + 'の解答履歴が正しくありません。');
      }
      if (row.source42 != null && !source(row.source42)) fail(label + 'の出典が正しくありません。');
      items.push({
        ...row,
        question: await decodeImage(row.question, label + 'の問題'),
        answer: await decodeImage(row.answer, label + 'の答え'),
        questionExtras: await decodeImages(row.questionExtras, label + 'の追加問題画像'),
        answerExtras: await decodeImages(row.answerExtras, label + 'の追加解説画像')
      });
    }
    const memos = payload.memos ?? [];
    if (!Array.isArray(memos)) fail('メモ一覧の形式が正しくありません。');
    const memoIds = new Set();
    for (const memo of memos) {
      if (!object(memo) || !ordinal(memo.id) || memoIds.has(memo.id) ||
        ['title','text','subject'].some(key => own(memo, key) && typeof memo[key] !== 'string')) {
        fail('メモの形式が正しくありません。');
      }
      memoIds.add(memo.id);
      await decodeImages(memo.photos, 'メモ画像');
    }
    const warnings = [];
    const restoredSettings = normalizeSettings(payload, version, live, warnings);
    const ocr = payload.ocr ?? {};
    if (!object(ocr) || Object.values(ocr).some(value => typeof value !== 'string')) fail('画像検索の索引が正しくありません。');
    return { fingerprint, items, memos, settings: restoredSettings, warnings,
      ocr: Object.fromEntries(Object.entries(ocr).filter(([id]) => live.has(Number(id)))) };
  }

  function restore(db, backup, replace) {
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(['questions', 'meta'], 'readwrite');
      const questions = transaction.objectStore('questions');
      const meta = transaction.objectStore('meta');
      const receipt = 'restore46:' + (replace ? 'replace:' : 'add:') + backup.fingerprint;
      let result, failure;
      transaction.oncomplete = () => resolve(result);
      transaction.onabort = () => reject(failure || transaction.error || new Error('保存が中止されました。'));
      const lookup = meta.get(receipt);
      lookup.onsuccess = () => {
        if (lookup.result) { result = { duplicate: true }; return; }
        const current = meta.get('memos26');
        current.onsuccess = () => {
          try {
            if (replace) { questions.clear(); meta.clear(); }
            // Write explicit IDs first so auto-assigned legacy IDs cannot collide.
            if (replace) for (const row of backup.items) if (own(row, 'id')) questions.add(row);
            for (const row of backup.items) {
              if (replace && own(row, 'id')) continue;
              const copy = { ...row };
              delete copy.id;
              questions.add(copy);
            }
            const prior = replace ? [] : current.result?.value ?? [];
            const memoIds = new Set(prior.map(memo => memo.id));
            const incoming = backup.memos.filter(memo => !memoIds.has(memo.id));
            if (incoming.length || replace) meta.put({ key: 'memos26', value: prior.concat(incoming) });
            if (replace) {
              meta.put({ key: baselineKey, value: { id: Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-'), settings: backup.settings } });
              meta.put({ key: 'ocr41', value: backup.ocr });
            }
            meta.put({ key: receipt, value: true });
            if (replace) meta.put({ key: 'restore46:add:' + backup.fingerprint, value: true });
            result = { duplicate: false, count: backup.items.length, notes: incoming.length, skippedNotes: backup.memos.length - incoming.length };
          } catch (error) { failure = error; transaction.abort(); }
        };
      };
    });
  }
  window.heroRestore46 = {
    parse, restore, isCheckpoint,
    async seal(content) {
      return { ...content, checksum: await hash(JSON.stringify(content)) };
    }
  };
})();
