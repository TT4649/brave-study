(() => {
  'use strict';

  const core = window.HeroExam67;
  const {$,getDB,getItems,allSubjects,imageValueToBlob,saveFavorite37,refresh:refreshQuestions} = window.heroV30Bridge;
  const {ranks,stateKey,activeKey} = core;
  const {mount,unmount} = window.AnimatedArt70;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const launch = $('mockExam66');
  const owner = crypto.randomUUID();
  const badge = document.createElement('button');
  badge.type = 'button';
  badge.id = 'examHomeRank67';
  badge.textContent = 'G';
  badge.setAttribute('aria-label','模擬試験ランク G');
  $('avatar').parentElement.append(badge);

  let dialog, header, main, timer, closeButton;
  let view, data, config, urls = [];
  let archiveFilter, paperPosition = 0, paperFilter = 'all', paperRequest = 0;
  let attemptId, processing = false, selectedResult, restoreFocus, heartbeatAt = 0, heartbeatPending = false, nextFinishRetry = 0;
  const dialogEmblems = new Set();
  const examTypes = {
    free:'自由設定模擬試験', practice:'練習試験', promotion:'ランク昇格試験', retake:'過去問の再受験'
  };

  function emblem(rank, inDialog = true) {
    const host = el('span','examEmblem67');
    const image = el('img');
    image.alt = '';
    image.width = image.height = 256;
    image.decoding = 'async';
    const fallback = el('span','examRankText67',ranks[rank]);
    host.append(image,fallback);
    const code = ranks[rank] === '∞' ? 'infinity' : ranks[rank];
    mount(host,image,fallback,'./art/ranks/rank-'+code+'.webp');
    if (inDialog) dialogEmblems.add(host);
    return host;
  }

  const launchArt = el('img');
  launchArt.alt = '';
  launchArt.width = launchArt.height = 512;
  launchArt.decoding = 'async';
  const launchFallback = launch.querySelector('span');
  launch.prepend(launchArt);
  mount(launch,launchArt,launchFallback,'./art/mock-exam.webp');

  function el(tag, cls = '', text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function button(label, work, cls = '') {
    const node = el('button',cls,label);
    node.type = 'button';
    node.onclick = work;
    return node;
  }

  function updateHome() {
    const rank = data.state.rank;
    const attempt = data.active;
    window.paintResume70('exam', attempt && {
      label: [examTypes[attempt.mode], attempt.target == null ? null : ranks[attempt.target]+'ランク'].filter(Boolean).join(' ／ '),
      answered: attempt.questions.filter(question=>question.answer !== null).length,
      total: attempt.questions.length,
      extra: '残り '+timeLabel(remaining(attempt)),
      action: button => open(button, attempt.closedAt == null ? 'resume' : 'self')
    });
    if (badge.dataset.rank === String(rank)) return;
    const old = badge.firstElementChild;
    if (old) unmount(old);
    badge.dataset.rank = rank;
    badge.setAttribute('aria-label','模擬試験ランク ' + ranks[rank]);
    badge.replaceChildren(emblem(rank,false));
  }

  function database(write, run, usePapers = false) {
    return new Promise((resolve,reject) => {
      const tx = getDB().transaction(usePapers ? ['meta',core.paperStore] : ['meta'],write ? 'readwrite' : 'readonly');
      const store = tx.objectStore('meta');
      const requests = [store.get(stateKey),store.get(activeKey)];
      let answer, error;
      tx.oncomplete = () => resolve(answer);
      tx.onabort = () => reject(error || tx.error || new Error('模擬試験データを保存できませんでした。'));
      requests.at(-1).onsuccess = () => {
        try {
          const values = requests.map(request => request.result?.value);
          const records = {state:values[0] || core.fresh(), active:values[1] || null};
          const save = key => store.put({key,value:records[{[stateKey]:'state',[activeKey]:'active'}[key]]});
          answer = run(records,save,() => store.delete(activeKey),usePapers ? tx.objectStore(core.paperStore) : null);
        } catch (exception) { error = exception; tx.abort(); }
      };
    });
  }

  function remaining(attempt,now = Date.now()) {
    return Math.max(0,attempt.remaining - (attempt.pausedAt != null ? 0 : Math.max(0,now-attempt.checkpoint)));
  }

  function checkpoint(attempt,now = Date.now()) {
    now = Math.max(attempt.checkpoint,now);
    attempt.remaining = remaining(attempt,now);
    attempt.checkpoint = now;
  }

  function finish(records, save, remove, id, now) {
    if (!records.active || records.active.id !== id) return records.state.history.find(result => result.id === id);
    const attempt = records.active;
    if (attempt.closedAt == null) {
      checkpoint(attempt,now);
      attempt.closedAt = now;
      attempt.pausedAt = now;
      if (core.pending(attempt)) { save(activeKey); return null; }
    }
    if (core.pending(attempt)) return null;
    const result = core.grade(attempt, records.state, attempt.closedAt);
    Object.assign(records.state,{rank:result.rank,best:result.best,bestAt:result.bestAt,streak:result.streak});
    records.state.history.push(result);
    records.active = null;
    save(stateKey);
    remove();
    return result;
  }

  async function refresh(recover = false) {
    if (!getDB()) return;
    data = await database(recover,(records,save) => {
      const attempt = records.active;
      if (recover && attempt && attempt.owner !== owner && attempt.pausedAt == null && attempt.closedAt == null) {
        attempt.pausedAt = attempt.checkpoint;
        save(activeKey);
      }
      return records;
    });
    updateHome();
    return data;
  }

  async function pause(automatic = false) {
    if (!data?.active || data.active.closedAt != null) return;
    const id = data.active.id;
    const now = Date.now();
    data = await database(true,(records,save,remove) => {
      const attempt = records.active;
      if (attempt?.id === id && attempt.owner === owner && attempt.pausedAt == null && attempt.closedAt == null) {
        checkpoint(attempt,now);
        if (!attempt.remaining) selectedResult = finish(records,save,remove,id,now);
        else {
          attempt.pausedAt = now;
          save(activeKey);
        }
      }
      return records;
    });
    updateHome();
    if (!dialog?.open) return;
    if (automatic) {
      if (data.active?.closedAt != null) display('hub');
      else if (data.active?.id === id) display('resume');
      else if (selectedResult) showFinished();
    } else if (data.active?.closedAt != null) display('self');
    else if (data.active?.id === id) display('resume');
    else if (selectedResult) showFinished();
  }

  window.HeroExamRuntime67 = {
    refresh:async () => {
      try {
        await refresh(true);
        if (data?.active && !dialog) await open(null,data.active.closedAt != null ? 'hub' : 'resume');
      } catch (error) { console.error(error); }
    },
    snapshot:() => backup()
  };

  function report(error) {
    if (!main) return;
    let line = main.querySelector('.examError67');
    if (!line) {
      line = el('p','examError67');
      line.setAttribute('role','alert');
      main.prepend(line);
    }
    line.textContent = error.message || '操作に失敗しました。もう一度お試しください。';
    line.scrollIntoView({block:'nearest'});
  }

  async function action(run) {
    if (processing) return;
    processing = true;
    try { await run(); }
    catch (error) { nextFinishRetry = Date.now()+3000; report(error); }
    finally { processing = false; }
  }

  function cleanup() {
    dialogEmblems.forEach(unmount);
    dialogEmblems.clear();
    for (const url of urls) URL.revokeObjectURL(url);
    urls = [];
    clearInterval(timer);
    timer = null;
  }

  function close() {
    dialog.close();
  }

  async function open(from, screen) {
    if (dialog || processing) return;
    restoreFocus = from;
    dialog = el('dialog','examDialog67');
    dialog.setAttribute('aria-labelledby','examHeading67');
    header = el('header','examHeader67');
    main = el('div','examBody67');
    dialog.append(header,main);
    document.body.append(dialog);
    dialog.addEventListener('cancel', event => {
      event.preventDefault();
      if (processing) return;
      if (['exam','review','finish'].includes(view)) action(()=>pause());
      else if (view === 'self') display('hub');
      else close();
    });
    dialog.addEventListener('close', () => {
      cleanup();
      dialog.remove();
      dialog = header = main = view = null;
      restoreFocus?.focus({preventScroll:true});
    },{once:true});
    dialog.showModal();
    main.append(el('p','','読み込み中…'));
    await action(async () => { await refresh(); display(screen); });
  }

  function display(screen, title, stage) {
    cleanup();
    view = screen;
    paperRequest++;
    main.replaceChildren();
    main.scrollTop = 0;
    const heading = el('h2','',title || ({
      hub:'模擬試験', rank:'ランク昇格試験', free:'自由設定模擬試験', settings:'模擬試験設定',
      exam:'模擬試験中', review:'解答一覧・見直し', finish:'試験終了の確認',
      result:'試験結果', history:'模擬試験の履歴', details:'模擬試験ランク', wrong:'間違えた問題の復習',
      self:'試験終了・自己採点', effect:'ランク変動', resume:'中断中の試験', abandon:'試験放棄の確認',
      archive:'過去問', paper:'過去問の詳細'
    })[screen]);
    heading.id = 'examHeading67';
    closeButton = button('閉じる',() => {
      if (processing) return;
      if (['exam','review','finish'].includes(view)) action(()=>pause());
      else if (view === 'self') display('hub');
      else close();
    });
    header.replaceChildren(heading,closeButton);
    if (screen === 'hub' || screen === 'rank' || screen === 'free') {
      const gear = button('⚙',() => display('settings'));
      gear.setAttribute('aria-label','模擬試験設定');
      header.insertBefore(gear,closeButton);
    }
    const render = {
      hub,rank:rankList,free:() => showSetup(stage),settings,exam:() => questionScreen(false),
      review:() => questionScreen(true),finish:finishScreen,result:showResult,history,
      details:rankDetails,wrong:showWrong,self:selfCheck,effect:showEffect,resume:resumeScreen,abandon:abandonScreen,archive,paper:pastPaper
    }[screen];
    render();
  }

  function back(to = 'hub') { return button('戻る',() => display(to)); }
  function heading(text) { return el('h3','',text); }
  function card() { return el('section','examCard67'); }
  function showClock() {
    const node = el('strong','examClock67');
    node.id = 'examClock67';
    node.setAttribute('aria-label','残り時間');
    main.append(node);
    timer = setInterval(updateClock,250);
    updateClock();
  }

  function timeLabel(milliseconds) {
    const seconds = Math.max(0,Math.ceil(milliseconds/1000));
    const minutes = Math.floor(seconds/60);
    return `${minutes}:${String(seconds%60).padStart(2,'0')}`;
  }

  function updateClock() {
    const node = $('examClock67');
    if (!data?.active || !node) return;
    const attempt = data.active;
    const rest = remaining(attempt);
    node.textContent = '残り ' + timeLabel(rest);
    if (processing || attempt.pausedAt != null || attempt.closedAt != null) return;
    if (!rest) { if (!document.hidden && Date.now() >= nextFinishRetry) endAttempt(); return; }
    const now = Date.now();
    if (now-heartbeatAt >= 2500 && !heartbeatPending && !document.hidden) {
      heartbeatAt = now;
      heartbeatPending = true;
      database(true,(records,save) => {
        if (records.active?.id === attempt.id && records.active.owner === owner && records.active.pausedAt == null &&
          records.active.closedAt == null) {
          checkpoint(records.active,now);
          save(activeKey);
        }
      }).catch(console.error).finally(()=>{ heartbeatPending=false; });
    }
  }

  function resumeScreen() {
    const current = data.active;
    if (!current) { display('hub'); return; }
    attemptId = current.id;
    if (current.closedAt != null) { display('self'); return; }
    const type = examTypes[current.mode];
    const answered = current.questions.filter(q=>q.answer !== null).length;
    main.append(heading(type),el('p','',current.target == null ? '挑戦中のランク：対象外' : '挑戦中のランク：'+ranks[current.target]),
      el('p','',`解答済み ${answered} / ${current.questions.length}問`),
      el('p','','残り時間 '+timeLabel(remaining(current))),
      el('p','','中断日時 '+new Date(current.pausedAt ?? current.checkpoint).toLocaleString('ja-JP')),
      button('試験を再開する',() => action(async () => {
        data = await database(true,(records,save) => {
          const attempt = records.active;
          if (attempt?.id !== attemptId || attempt.closedAt != null) throw Error('試験の状態が変わりました。開き直してください。');
          checkpoint(attempt);
          attempt.owner = owner;
          attempt.pausedAt = null;
          save(activeKey);
          return records;
        });
        display('exam');
      }),'examPrimary67'),
      button('後で再開する',close),button('試験を放棄する',() => display('abandon'),'examDanger67'));
  }

  function abandonScreen() {
    main.append(el('p','','未解答を0点として採点し、受験履歴に残します。ランク試験には通常の降格条件が適用されます。'),
      button('放棄して採点',() => endAttempt(true),'examDanger67'),back('resume'));
  }

  function requirement(rank, streak) {
    if (rank === ranks.length - 1) return '最高位 ∞ ／ 50問の維持試験では16問以下で降格';
    const {count,passing,consecutive} = core.rule(rank);
    return `次は ${ranks[rank+1]}。全${count}問中 ${passing}問正解（${passing*2}点）。連続達成 ${streak} / ${consecutive}回`;
  }

  function hub() {
    main.append(el('p','',`現在のランク ${ranks[data.state.rank]}`));
    if (data.active) {
      const label = data.active.closedAt != null ? '自己採点を再開' :
        `試験を再開（第${data.active.index+1}問 / 全${data.active.questions.length}問）`;
      main.append(button(label,() => action(async () => {
        const id = data.active.id;
        await refresh();
        if (data.active?.id === id) { attemptId = id; display(data.active.closedAt == null ? 'exam' : 'self'); }
        else {
          selectedResult = data.state.history.find(result => result.id === id);
          if (selectedResult) showFinished(); else display('hub');
        }
      }),'examPrimary67'));
    }
    main.append(button('ランク昇格試験',() => display('rank'),'examPrimary67'),
      button('自由設定模擬試験',() => display('free'),'examPrimary67'),
      button('受験履歴',() => display('history')));
  }

  function rankList() {
    const {rank,best,streak} = data.state;
    main.append(el('p','',requirement(rank,streak)));
    for (let index = ranks.length-1; index >= 0; index--) {
      const row = card();
      row.classList.add('examRankRow67');
      const status = index === rank ? '現在のランク' :
        index > rank + 1 ? (index <= best ? 'クリア済み・ロック' : '未解放・ロック') :
        index < rank ? 'クリア済み・練習' : '挑戦可能' + (index <= best ? '・クリア済み' : '');
      row.dataset.status = index === rank ? 'current' : index > rank + 1 ? 'locked' : index < rank ? 'practice' : 'next';
      const details = el('div');
      details.append(heading(ranks[index]),el('p','',status));
      row.append(emblem(index),details);
      const stage = core.course(rank,index);
      if (stage) {
        const name = stage.mode === 'practice' ? '練習試験' : stage.target === rank ? '維持試験' : '昇格試験';
        row.append(button({練習試験:'練習',維持試験:'維持試験',昇格試験:'挑戦'}[name],() => {
          display('free',`${ranks[index]}ランク ${name}`,stage);
        }));
      }
      main.append(row);
    }
    main.append(back());
  }

  function rankDetails() {
    const {rank,best,bestAt,streak,history:records} = data.state;
    const node = card();
    node.classList.add('examIdentity67');
    node.append(emblem(rank),heading(`現在 ${ranks[rank]} ／ 最高 ${ranks[best]}`),
      el('p','',requirement(rank,streak)),el('p','',`連続満点達成回数 ${streak}回`));
    node.append(el('p','',`最高到達日：${bestAt == null ? '初期ランク' : new Date(bestAt).toLocaleDateString('ja-JP')}`),
      el('p','',`昇格 ${records.filter(result=>result.rank > result.previousRank).length}回 ／ 降格 ${records.filter(result=>result.rank < result.previousRank).length}回`));
    main.append(node);
    const recent = records.at(-1);
    if (recent) main.append(button(`前回の成績 ${recent.correct*2} / ${recent.questions.length*2}点`,() => {
      selectedResult = recent;
      display('result');
    }));
    main.append(button('模擬試験の履歴',() => display('history')),button('模擬試験へ',() => display('hub')));
  }

  function numberInput(value,min = 1,max) {
    const field = el('input');
    field.type = 'number';
    field.inputMode = 'numeric';
    field.min = min;
    if (max !== undefined) field.max = max;
    field.step = 1;
    field.value = value;
    return field;
  }

  function select(options,value) {
    const field = el('select');
    for (const [id,label] of options) field.add(new Option(label,id));
    field.value = value;
    return field;
  }

  function field(labelText,input) {
    const label = el('label','examField67');
    input.setAttribute('aria-label',labelText);
    label.append(el('span','',labelText),input);
    return label;
  }

  function presetInput(label, choices, value) {
    const group = el('div','examFieldPair67');
    const predefined = select([...choices.map(n => [String(n),`${n}${label}`]),['custom','任意入力']],
      choices.includes(value) ? String(value) : 'custom');
    const input = numberInput(value);
    input.hidden = predefined.value !== 'custom';
    predefined.addEventListener('change',() => {input.hidden = predefined.value !== 'custom';});
    group.append(field(label === '問' ? '問題数' : label === '分' ? '制限時間' : '合格ライン',predefined),field('任意入力（'+label+'）',input));
    input.parentElement.hidden = input.hidden;
    predefined.addEventListener('change',() => {input.parentElement.hidden = input.hidden;});
    return {group, value:() => Number(predefined.value === 'custom' ? input.value : predefined.value)};
  }

  function settings() {
    const presets = data.state.presets;
    main.append(heading('自由設定の保存一覧'));
    if (!presets.length) main.append(el('p','','保存した設定はありません。'));
    for (const preset of presets) {
      const row = card();
      row.append(heading(preset.name),el('p','',`${preset.config.count}問・${preset.config.minutes}分・合格 ${preset.config.pass}点`),
        button('開く',() => { config = preset.config; display('free'); }),
        button('削除',() => action(async () => {
          if (!confirm('この設定を削除しますか？')) return;
          data = await database(true,(records,save) => {
            records.state.presets = records.state.presets.filter(entry => entry.name !== preset.name);
            save(stateKey);
            return records;
          });
          display('settings');
        })));
      main.append(row);
    }
    main.append(button('新しい自由設定',() => { config = null; display('free'); }),back());
  }

  function showSetup(stage) {
    main.replaceChildren();
    if (stage) {
      const fixed = core.fixedConfig(stage);
      main.append(el('p','examFixed67',`固定条件　5択・${stage.count}問・${stage.passing}問正解（${stage.passing*2}点）・連続 ${stage.consecutive}回`));
      main.append(el('p','',`制限時間 ${core.rankedMinutes(stage.count)}分`));
      const available = core.pool(getItems(),'five');
      for (const [subject,count] of fixed.quota) main.append(el('p','',`${subject}：${count}問 ／ 登録 ${available.get(subject)?.length ?? 0}問`));
      main.append(button('試験を開始',() => action(()=>begin(fixed,stage)),'examPrimary67'));
      main.append(back('rank'));
      return;
    }
    const previous = config || {format:'five',count:50,minutes:30,pass:60,quota:[]};
    const form = el('form','examForm67');
    const format = select([['five','5択問題'],['qa','一問一答']],previous.format);
    const count = presetInput('問',[10,20,30,40,50],previous.count);
    const minutes = presetInput('分',[30,60,120],previous.minutes);
    const pass = presetInput('点',[60,80,100],previous.pass);
    const scopes = card();
    const subjects = [...new Set([...allSubjects(),...getItems().map(x=>x.subject || x.setName || 'その他'),...previous.quota.map(x=>x[0])])];
    const inputs = new Map();
    const limit = el('p','');
    limit.setAttribute('role','status');
    scopes.append(heading('科目別の出題数'),limit);
    for (const subject of subjects) {
      const value = previous.quota.find(([name]) => name === subject)?.[1] || 0;
      const input = numberInput(value,0);
      input.setAttribute('aria-label',subject);
      const label = field(subject,input);
      const availability = el('small');
      label.append(availability);
      inputs.set(subject,{input,availability});
      scopes.append(label);
    }
    function values() {
      return {format:format.value,count:count.value(),minutes:minutes.value(),
        pass:pass.value(),
        quota:[...inputs].map(([name,data])=>[name,Number(data.input.value) || 0]).filter(([,value])=>value !== 0)};
    }
    function status() {
      const current = values();
      const grouped = core.pool(getItems(),current.format);
      let shortage = false;
      for (const [subject,{input,availability}] of inputs) {
        const available = grouped.get(subject)?.length || 0;
        availability.textContent = `登録 ${available}問`;
        input.setAttribute('aria-invalid',String(Number(input.value) > available));
        if (Number(input.value) > available) shortage = true;
      }
      const total = current.quota.reduce((sum,[,value])=>sum+value,0);
      const spots = [`科目別の合計 ${total} / ${current.count}問`,`満点 ${current.count*2}点`];
      if (total !== current.count) spots.push('問題数の合計が一致しません。');
      if (shortage) spots.push('登録問題が不足しています。');
      if (current.pass > current.count*2) spots.push('合格ラインが満点を超えています。');
      limit.textContent = spots.join('　');
    }
    form.addEventListener('input',status);
    form.addEventListener('change',status);
    form.append(field('問題形式',format));
    form.append(count.group,pass.group,minutes.group,scopes);
    const name = el('input');
    name.maxLength = 80;
    form.append(field('設定名',name),button('この設定を保存',() => action(async () => {
      if (!name.value.trim()) throw Error('設定名を入力してください。');
      const current = core.formatConfig(values());
      const preset = {name:name.value.trim(),config:current};
      data = await database(true,(records,save) => {
        records.state.presets = records.state.presets.filter(entry=>entry.name !== preset.name).concat(preset);
        save(stateKey);
        return records;
      });
      config = current;
      display('settings');
    })));
    const start = button('試験を開始',() => action(async () => {
      const current = core.formatConfig(values());
      config = current;
      await begin(current);
    }),'examPrimary67');
    form.addEventListener('submit',event=>event.preventDefault());
    main.append(form,start,back());
    status();
  }

  function readPaper(key) {
    return new Promise((resolve,reject) => {
      const request = getDB().transaction(core.paperStore).objectStore(core.paperStore).get(key);
      request.onsuccess = () => resolve(request.result?.value);
      request.onerror = () => reject(request.error);
    });
  }

  async function makePaper(row) {
    const paper = {};
    for (const field of core.textParts) paper[field] = row[field] || '';
    for (const field of core.imageParts) {
      const value = row[field];
      paper[field] = Array.isArray(value) ? value.map(imageValueToBlob).filter(Boolean) :
        field.endsWith('Extras') ? [] : imageValueToBlob(value);
    }
    return {key:await core.mediaKey(paper),value:paper};
  }

  async function begin(current, stage, replay) {
    const existing = new Map(getItems().map(row=>[row.id,row]));
    const questions = replay ? replay.map(row=>({...row, answer:null, skipped:false,self:null})) :
      core.draw(current,core.pool([...existing.values()],current.format));
    const papers = new Map();
    if (!replay) {
      for (const q of questions) {
        const entry = await makePaper(existing.get(q.id));
        papers.set(entry.key,entry);
        q.snapshot = entry.key;
      }
    }
    data = await database(true,(records,save,remove,media) => {
      if (records.active) throw Error('進行中または中断中の試験があります。先にその試験を再開してください。');
      const lesson = stage ? core.course(records.state.rank,stage.target) : {mode:replay ? 'retake' : 'free',target:null};
      if (!lesson || stage && (lesson.count !== current.count || lesson.passing*2 !== current.pass || lesson.mode !== stage.mode)) {
        throw Error('現在のランクが変わりました。ランク選択からやり直してください。');
      }
      for (const entry of papers.values()) {
        const exists = media.count(entry.key);
        exists.onsuccess = () => { if (!exists.result) media.add(entry); };
      }
      const now = Date.now();
      records.active = {id:crypto.randomUUID(),mode:lesson.mode,originRank:records.state.rank,target:lesson.target,
        started:now,checkpoint:now,remaining:current.minutes*60000,owner,pausedAt:null,config:current,questions,index:0};
      save(activeKey);
      return records;
    },true);
    attemptId = data.active.id;
    display('exam');
  }

  function dataURL(blob) {
    if (!blob) return Promise.resolve(null);
    return new Promise((resolve,reject)=>{
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
  }

  async function backup() {
    const stored = await new Promise((resolve,reject)=>{
      const tx = getDB().transaction(['meta',core.paperStore]);
      const meta = tx.objectStore('meta');
      const state = meta.get(stateKey),active = meta.get(activeKey),papers = tx.objectStore(core.paperStore).getAll();
      tx.oncomplete = () => resolve({schema:1,state:state.result?.value || core.fresh(),active:active.result?.value || null,papers:papers.result});
      tx.onabort = () => reject(tx.error);
    });
    if (stored.active) {
      checkpoint(stored.active,Date.now());
      stored.active.pausedAt ??= stored.active.checkpoint;
    }
    for (const {value} of stored.papers) {
      for (const key of core.imageParts) value[key] = Array.isArray(value[key])
        ? await Promise.all(value[key].map(dataURL)) : await dataURL(value[key]);
    }
    return stored;
  }

  function mountPaper(area, question, part, zoomable = false) {
    const token = paperRequest;
    readPaper(question.snapshot).then(row => {
      if (token === paperRequest && area.isConnected) area.replaceChildren(picture(row,part,zoomable));
    }).catch(error => { if (token === paperRequest) report(error); });
  }

  function picture(row, part, zoomable) {
    const answer = part === 'answer';
    const area = el('div','examPhotos67');
    const text = row?.[part+'Text'];
    if (text) area.append(el('p','examText67',text));
    const extra = row?.[part+'Extras'] || [];
    for (const value of text && !zoomable ? extra : [row?.[part],...extra]) {
      let blob;
      try { blob = imageValueToBlob(value); } catch {}
      if (!blob?.size) continue;
      const image = el('img');
      image.alt = answer ? '答え・解説' : '問題写真';
      image.loading = 'lazy';
      image.decoding = 'async';
      image.src = URL.createObjectURL(blob);
      urls.push(image.src);
      if (zoomable) {
        const zoom = button('',() => showPastZoom(image),'examZoomTrigger67');
        zoom.setAttribute('aria-label',image.alt+'を拡大');
        zoom.append(image);
        area.append(zoom);
      } else area.append(image);
    }
    if (!area.children.length) area.append(el('p','','保存されている画像または文章を表示できません。'));
    return area;
  }

  function advance(index) {
    return updateAttempt(attempt=>{attempt.index = index;});
  }

  function updateAttempt(change, screen = view) {
    return action(async () => {
      let completed, different = false;
      data = await database(true,(records,save,remove) => {
        const attempt = records.active;
        const now = Date.now();
        if (attempt?.id === attemptId && attempt.pausedAt != null && attempt.closedAt == null) return records;
        if (attempt?.id !== attemptId || attempt.closedAt != null || !remaining(attempt,now)) {
          completed = finish(records,save,remove,attemptId,now);
          different = !completed && records.active?.id !== attemptId;
          return records;
        }
        if (attempt.owner !== owner) throw Error('別の画面でこの試験が開かれています。');
        change(attempt);
        checkpoint(attempt,now);
        save(activeKey);
        return records;
      });
      updateHome();
      if (completed) { selectedResult = completed; showFinished(); }
      else if (different) display('hub');
      else display(data.active.closedAt != null ? 'self' : data.active.pausedAt != null ? 'resume' : screen);
    });
  }

  function questionScreen(review) {
    if (!data.active || data.active.id !== attemptId) { display('hub'); return; }
    const attempt = data.active;
    const selected = attempt.index;
    const question = attempt.questions[selected];
    showClock();
    if (review) {
      const legend = el('p','','青：解答済み　黄：スキップ済み　灰：未着手');
      const grid = el('div','examNumberGrid67');
      grid.setAttribute('role','group');
      grid.setAttribute('aria-label','問題番号');
      attempt.questions.forEach((row,index) => {
        const b = button(String(index+1),() => advance(index));
        const state = row.answer !== null ? 'answered' : row.skipped ? 'skipped' : 'unseen';
        b.dataset.state = state;
        b.setAttribute('aria-label',`第${index+1}問 ${{answered:'解答済み',skipped:'スキップ済み',unseen:'未着手'}[state]}`);
        b.setAttribute('aria-current',index === selected ? 'true' : 'false');
        grid.append(b);
      });
      main.append(legend,grid);
    }
    const qCard = card();
    const frames = el('div');
    qCard.append(heading(`第${selected+1}問 / 全${attempt.questions.length}問`),el('p','',question.subject),frames);
    main.append(qCard);
    mountPaper(frames,question,'question');
    if (review) {
      main.append(button('この問題の解答へ',() => display('exam'),'examPrimary67'));
      return;
    }
    const consume = answer => updateAttempt(active => {
      active.questions[selected].answer = answer;
      active.questions[selected].skipped = false;
    });
    const symbols = attempt.config.format === 'five' ? ['1','2','3','4','5'] :
      ['○','×'].includes(question.key) ? ['○','×'] : [];
    const controls = el('div','examAnswerGrid67');
    if (symbols.length) {
      for (const value of symbols) {
        const btn = button(value,() => consume(value));
        btn.setAttribute('aria-pressed',String(question.answer === value));
        controls.append(btn);
      }
    } else {
      if (question.key === null) for (const symbol of ['○','×']) {
        const choice = button(symbol,() => consume(symbol));
        choice.setAttribute('aria-pressed',String(question.answer === symbol));
        controls.append(choice);
      }
      const typed = el('input');
      typed.value = question.answer || '';
      typed.maxLength = 500;
      controls.append(field('解答を入力',typed),button('解答を記録',() => {
        if (!typed.value.trim()) { report(Error('解答を入力してください。')); return; }
        consume(core.normalize(typed.value));
      }));
    }
    const move = el('div','examAnswerGrid67');
    const previous = button('前の問題',() => advance(selected-1));
    const next = button('次の問題',() => advance(selected+1));
    previous.disabled = selected<=0;
    next.disabled = selected+1>=attempt.questions.length;
    const skip = button('スキップ',() => updateAttempt(active => {
      if (active.questions[selected].answer === null) active.questions[selected].skipped = true;
      if (selected+1 < active.questions.length) active.index = selected+1;
    }));
    move.append(previous,next,skip);
    main.append(controls,move,button('解答一覧・見直し',() => display('review')),button('中断する',() => action(()=>pause())),button('試験終了',() => display('finish'),'examDanger67'));
  }

  function finishScreen() {
    showClock();
    const unanswered = data.active.questions.filter(q=>q.answer === null).length;
    main.append(el('p','',`未解答は ${unanswered}問です。試験を終了して採点しますか？`),
      button('終了して採点',()=>endAttempt(),'examDanger67'),button('試験へ戻る',() => display('exam')));
  }

  function endAttempt(abandon = false) {
    return action(async () => {
      data = await database(true,(records,save,remove) => {
        if (abandon && records.active?.id === attemptId) records.active.abandoned = true;
        selectedResult = finish(records,save,remove,attemptId,Date.now());
        return records;
      });
      updateHome();
      if (selectedResult) showFinished();
      else display(data.active?.id === attemptId ? 'self' : 'hub');
    });
  }

  function selfCheck() {
    const going = data.active;
    if (!going || going.id !== attemptId || going.closedAt == null) { display('hub'); return; }
    const subjects = going.questions.map((q,index)=>({q,index})).filter(({q})=>q.answer !== null && q.key === null);
    const outstanding = subjects.filter(({q})=>q.self === null).length;
    main.append(el('p','',`自動採点できる問題の採点は完了しました。自己採点が必要な問題は残り ${outstanding} / ${subjects.length}問です。`));
    for (const {q,index} of subjects) {
      const section = el('details','examCard67');
      section.open = q.self === null && index === subjects.find(({q})=>q.self === null)?.index;
      const summary = el('summary','',`第${index+1}問　${q.subject}　${q.self === null ? '未採点' : q.self ? '正解' : '不正解'}`);
      section.append(summary);
      function expose() {
        if (!section.open || section.children.length > 1) return;
        const controls = el('div','examAnswerGrid67');
        for (const [label,value] of [['正解',true],['不正解',false]]) {
          const btn = button(label,() => action(async () => {
            data = await database(true,(records,save) => {
              if (records.active?.id !== attemptId || records.active.closedAt == null) throw Error('この試験の採点は完了しています。');
              records.active.questions[index].self = value;
              save(activeKey);
              return records;
            });
            display('self');
          }));
          btn.setAttribute('aria-pressed',String(q.self === value));
          controls.append(btn);
        }
        const qArea = el('div');
        const aArea = el('div');
        section.append(qArea,el('p','',`入力した解答：${q.answer}`),aArea,controls);
        requestAnimationFrame(()=>{mountPaper(qArea,q,'question');mountPaper(aArea,q,'answer');});
      }
      section.addEventListener('toggle',expose);
      expose();
      main.append(section);
    }
    const finish = button('採点を確定',()=>endAttempt(),'examPrimary67');
    finish.disabled = outstanding > 0;
    main.append(finish,back());
  }

  function showFinished() { display(selectedResult.previousRank === selectedResult.rank ? 'result' : 'effect'); }

  function showResult() {
    const r = selectedResult;
    const total = r.questions.length;
    const score = el('p','examScore67',`${r.correct*2} / ${total*2}点`);
    const status = el('strong',r.passed ? 'examPass67' : 'examFail67',r.passed ? '合格' : '不合格');
    main.append(status,score,el('p','',`合格ライン ${r.config.pass}点 ／ 正答率 ${Math.round(r.correct/total*100)}%`),
      el('p','',`正解 ${r.correct}問 ／ 不正解 ${r.wrong}問 ／ 未解答 ${r.unanswered}問`),
      el('p','',`解答時間 ${timeLabel(r.elapsed)}`));
    const groups = card();
    groups.append(heading('科目別成績'));
    for (const g of r.groups) groups.append(el('p','',`${g.subject}　${g.correct*2} / ${g.count*2}点 ／ 正答率 ${Math.round(g.correct/g.count*100)}%`));
    const change = card();
    const delta = r.rank === r.previousRank ? `ランク ${ranks[r.rank]} を維持` : `${ranks[r.previousRank]} → ${ranks[r.rank]}`;
    change.append(heading('ランク変動'),el('p','',r.mode === 'promotion' ? delta : '練習・自由設定ではランクの変動はありません。'),
      el('p','',`連続満点達成回数 ${r.streak}回`),el('p','',requirement(r.rank,r.streak)));
    main.append(groups,change,button('試験内容を確認する',() => {paperPosition=0;paperFilter='all';display('paper');}),button('間違えた問題を復習',() => display('wrong')),
      button('受験履歴へ',() => display('history')),back());
  }

  function history() {
    const filter = select([['all','すべて'],['up','昇格'],['down','降格'],['free','自由設定'],['practice','練習']],'all');
    const list = el('div','examHistoryList67');
    const records = [...data.state.history].reverse();
    function showMatches() {
      list.replaceChildren();
      const matches = records.filter(result => ({
        all:true, up:result.rank > result.previousRank, down:result.rank < result.previousRank,
        free:result.mode === 'free', practice:result.mode === 'practice'
      })[filter.value]);
      if (!matches.length) list.append(el('p','','該当する受験履歴はありません。'));
      for (const result of matches) {
        const type = {free:'自由設定',practice:'練習',promotion:'ランク試験',retake:'再受験'}[result.mode];
        const date = new Date(result.ended).toLocaleString('ja-JP');
        const movement = result.rank === result.previousRank ? '' : `　${ranks[result.previousRank]} → ${ranks[result.rank]}`;
        list.append(button(`${date}　${type}　${result.correct*2} / ${result.questions.length*2}点${movement}`,() => {
          selectedResult = result;
          display('result');
        },'examHistory67'));
      }
    }
    filter.onchange = showMatches;
    main.append(field('受験履歴の表示',filter),list,back());
    showMatches();
  }

  function showWrong() {
    const wrong = selectedResult.questions.map((question,index)=>({question,index})).filter(({question})=>question.answer === null || (question.key === null ? !question.self : question.answer !== question.key));
    if (!wrong.length) main.append(el('p','','復習対象の問題はありません。'));
    for (const {question,index} of wrong) {
      const disclosure = el('details','examCard67');
      const summary = el('summary','',`第${index+1}問　${question.subject}　${question.answer === null ? '未解答' : '不正解'}`);
      disclosure.append(summary);
      disclosure.addEventListener('toggle',() => {
        if (!disclosure.open || disclosure.children.length > 1) return;
        const qArea = el('div');
        const aArea = el('div');
        disclosure.append(qArea,el('p','',`解答 ${question.answer ?? '未解答'}${question.key === null ? ' ／ 自己採点' : ' ／ 採点用の正解 '+question.key}`),aArea);
        mountPaper(qArea,question,'question');
        mountPaper(aArea,question,'answer');
      });
      main.append(disclosure);
    }
    main.append(back('result'));
  }

  function movement(result) {
    if (result.mode !== 'promotion') return '';
    return result.rank > result.previousRank ? '昇格' : result.rank < result.previousRank ? '降格' : '維持';
  }

  function examName(result) {
    return result.mode === 'promotion' ? `${ranks[result.target]}ランク試験` :
      result.mode === 'practice' ? `${ranks[result.target]}ランク練習試験` :
      result.mode === 'retake' ? '過去問の再受験' : '自由設定模擬試験';
  }

  function archive() {
    const history = [...data.state.history].sort((a,b)=>b.started-a.started);
    const filter = archiveFilter || {};
    const rows = history.flatMap(record=>record.questions);
    const known = getItems();
    const groups = el('div','examArchiveFilters67');
    const all = ['','すべて'];
    const subjects = [...new Set([...allSubjects(),...rows.map(q=>q.subject)])];
    const subject = select([all,...subjects.map(x=>[x,x])],filter.subject || '');
    const topic = select([all], '');
    function topics(initial) {
      const assigned = [...rows,...known].filter(q=>!subject.value || q.subject===subject.value).map(q=>q.topic).filter(Boolean);
      topic.replaceChildren(new Option('すべて',''),...[...new Set(assigned)].map(x=>new Option(x,x)));
      topic.value = initial && assigned.includes(initial) ? initial : '';
    }
    topics(filter.topic);
    const rank = select([all,...ranks.map((x,index)=>[String(index),x])],filter.rank || '');
    const type = select([all,['promotion','ランク試験'],['free','自由設定'],['practice','練習'],['retake','再受験']],filter.type || '');
    const pass = select([all,['true','合格'],['false','不合格']],filter.pass || '');
    const change = select([all,...['昇格','維持','降格'].map(x=>[x,x])],filter.change || '');
    const day = el('input');
    day.type = 'date'; day.value = filter.day || '';
    const date = value => {
      const d = new Date(value);
      return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
    };
    groups.append(field('大科目',subject),field('小科目',topic),field('ランク',rank),field('受験日',day),
      field('試験種類',type),field('合格状況',pass),field('ランク変動',change));
    const entries = el('div','examHistoryList67');
    function fill() {
      archiveFilter = {subject:subject.value,topic:topic.value,rank:rank.value,type:type.value,pass:pass.value,change:change.value,day:day.value};
      const matches = history.filter(row=>(!type.value || row.mode===type.value) &&
        (!pass.value || String(row.passed)===pass.value) && (!day.value || date(row.started)===day.value) &&
        (!rank.value || row.target===Number(rank.value)) && (!change.value || movement(row)===change.value) &&
        ((!subject.value && !topic.value) || row.questions.some(q=>(!subject.value || q.subject===subject.value) && (!topic.value || q.topic===topic.value))));
      entries.replaceChildren();
      if (!matches.length) entries.append(el('p','','該当する過去問はありません。'));
      for (const result of matches) {
        const row = card();
        const total = result.questions.length;
        const percent = Math.round(result.correct / total * 100);
        const progress = el('progress');
        progress.max = total;
        progress.value = result.correct;
        progress.setAttribute('aria-label',`正答率 ${percent}%`);
        row.append(heading(examName(result)),el('p','',new Date(result.started).toLocaleString('ja-JP') + (result.abandoned ? ' ／ 放棄' : '')),
          el('p','',`${total}問　正解 ${result.correct} ／ 不正解 ${result.wrong} ／ 未解答 ${result.unanswered}`),
          el('p','',`${result.correct*2} / ${total*2}点　正答率 ${percent}%　${result.passed ? '合格':'不合格'}`),progress,
          el('p','',`解答時間 ${timeLabel(result.elapsed)}`));
        const moved = movement(result);
        if (moved) {
          const status = el('strong','examMovement67',`${moved}　${ranks[result.previousRank]} → ${ranks[result.rank]}`);
          status.dataset.movement = moved;
          row.append(status);
        }
        row.append(button('試験内容を確認する',() => {
          selectedResult = result;
          paperFilter = 'all';
          paperPosition = 0;
          display('paper');
        },'examPrimary67'));
        entries.append(row);
      }
    }
    groups.onchange = event => {if (event.target === subject) topics('');fill();};
    main.append(groups,entries,back());
    fill();
  }

  function outcome(q) {
    if (q.answer === null) return 'unanswered';
    return (q.key === null ? q.self : q.key === q.answer) ? 'correct' : 'wrong';
  }

  function showPastZoom(source) {
    const zoom = el('dialog','examZoom67');
    zoom.setAttribute('aria-label','画像の拡大');
    const frame = el('div','viewerImage64');
    frame.tabIndex = 0;
    frame.setAttribute('role','button');
    frame.setAttribute('aria-label','拡大・縮小');
    frame.setAttribute('aria-pressed','false');
    const image = el('img');
    image.src = source.src;
    image.alt = source.alt;
    frame.append(image);
    const controls = button('画像を閉じる',() => zoom.close());
    zoom.append(controls,frame);
    const draw = window.heroImageZoom64(frame,image);
    const watcher = new ResizeObserver(draw);
    watcher.observe(frame);
    image.onload = draw;
    zoom.addEventListener('close',() => {watcher.disconnect();zoom.remove();},{once:true});
    document.body.append(zoom);
    zoom.showModal();
  }

  function retake(questions) {
    if (!questions.length) return;
    const original = selectedResult.config;
    const subjects = new Map();
    for (const q of questions) subjects.set(q.subject,(subjects.get(q.subject) || 0)+1);
    const config = {...original,count:questions.length,
      pass:questions.length === original.count ? original.pass : Math.ceil(original.pass*questions.length/original.count),
      quota:[...subjects]};
    return action(()=>begin(config,null,questions));
  }

  function pastPaper() {
    const result = selectedResult;
    const stateLabel = {correct:'正解',wrong:'不正解',unanswered:'未解答'};
    const filter = select([['all','全問題'],['wrong','不正解のみ'],['correct','正解のみ'],['unanswered','未解答のみ']],paperFilter);
    const matched = result.questions.map((q,index)=>({q,index})).filter(({q})=>paperFilter==='all' || outcome(q)===paperFilter);
    if (!matched.some(row=>row.index===paperPosition)) paperPosition = matched[0]?.index ?? -1;
    const grid = el('div','examNumberGrid67 examPastGrid67');
    grid.setAttribute('role','group');
    grid.setAttribute('aria-label','受験時の問題番号');
    for (const {q,index} of matched) {
      const btn = button(String(index+1),() => {paperPosition=index;display('paper');});
      btn.dataset.outcome = outcome(q);
      btn.setAttribute('aria-current',String(index===paperPosition));
      btn.setAttribute('aria-label',`第${index+1}問 ${stateLabel[outcome(q)]}`);
      grid.append(btn);
    }
    filter.onchange = () => {paperFilter=filter.value;display('paper');};
    main.append(heading(examName(result)),field('問題の絞り込み',filter),grid);
    if (paperPosition >= 0) {
      const q = result.questions[paperPosition];
      const metadata = card();
      const pending = el('div');
      const responses = el('div','examPastCompare67');
      responses.append(el('p','','自分の解答：'+(q.answer ?? '未解答')),el('p','','正しい解答：'+(q.key ?? '解答・解説を参照（自己採点）')));
      const solution = el('div');
      const tag = el('strong','',stateLabel[outcome(q)]);
      tag.dataset.outcome = outcome(q);
      const wrongCount = data.state.history.filter(entry=>entry.started<result.started &&
        entry.questions.some(prior=>prior.id===q.id && outcome(prior)==='wrong')).length;
      metadata.append(heading(`第${paperPosition+1}問`),el('p','',`${q.subject} ＞ ${q.topic}`),tag,pending,responses,solution,
        el('p','',`以前の模擬試験での誤答 ${wrongCount}回`));
      const current = getItems().find(row=>row.id===q.id);
      const favorite = button(current?.favorite ? '★ お気に入りを解除' : '☆ お気に入りに登録',() => action(async () => {
        await saveFavorite37(q.id,!current.favorite);
        await refreshQuestions();
        display('paper');
      }));
      favorite.disabled = !current;
      favorite.setAttribute('aria-pressed',String(Boolean(current?.favorite)));
      if (!current) metadata.append(el('p','','元の登録問題はありません。受験時の記録を表示しています。'));
      metadata.append(favorite,button('この問題を復習する',() => retake([q])));
      main.append(metadata);
      mountPaper(pending,q,'question',true);
      mountPaper(solution,q,'answer',true);
    } else main.append(el('p','','この条件に該当する問題はありません。'));
    const wrong = result.questions.filter(q=>outcome(q)==='wrong');
    const unanswered = result.questions.filter(q=>outcome(q)==='unanswered');
    const retryWrong = button('間違えた問題だけ再挑戦',() => retake(wrong));
    const retryOpen = button('未解答の問題だけ再挑戦',() => retake(unanswered));
    retryWrong.disabled = !wrong.length;
    retryOpen.disabled = !unanswered.length;
    main.append(retryWrong,retryOpen,button('当時の試験をそのまま再受験',() => retake(result.questions),'examPrimary67'),back('archive'));
  }

  function showEffect() {
    const r = selectedResult;
    const up = r.rank > r.previousRank;
    const scene = el('div','examEffect67');
    scene.dataset.direction = up ? 'up' : 'down';
    scene.dataset.level = r.rank;
    scene.toggleAttribute('data-paused',document.hidden);
    const sky = el('div','examSky67');
    sky.setAttribute('aria-hidden','true');
    for (const className of ['examRing67','examRing67 examRingOuter67','examWings67','examFlame67','examLightning67']) sky.append(el('i',className));
    for (let i=0;i<(up ? 8+r.rank*2 : 16);i++) {
      const spark = el('i','examParticle67');
      spark.style.setProperty('--angle',i*137.51+'deg');
      spark.style.setProperty('--distance',62+(i*23%135)+'px');
      spark.style.setProperty('--delay',i%5*70+'ms');
      spark.style.setProperty('--fall',i*7%100+'%');
      sky.append(spark);
    }
    const marks = el('div','examEffectMarks67');
    marks.append(emblem(r.previousRank),emblem(r.rank));
    scene.append(sky,heading(up ? 'RANK UP！' : 'RANK DOWN…'),marks,
      el('strong','',`${ranks[r.previousRank]} → ${ranks[r.rank]}`),
      el('p','',up ? (r.rank === 10 ? '最高位 ∞ に到達！' : '新たな高みへ！') : '次の試験で再挑戦できます。'));
    main.append(scene,button('試験結果へ（演出をスキップ）',() => display('result'),'examPrimary67'));
  }

  const past = el('section','card');
  const openPast = button('過去問を確認する',() => open(openPast,'archive'),'btn');
  past.append(heading('過去問'),openPast);
  $('analysis26').append(past);

  launch.addEventListener('click',() => {
    if (!reduced.matches) launch.animate([{filter:'brightness(1.2)'},{filter:'brightness(1)'}],{duration:150});
    open(launch,'hub');
  });
  badge.addEventListener('click',() => open(badge,'details'));
  document.addEventListener('visibilitychange',() => {
    main?.querySelector('.examEffect67')?.toggleAttribute('data-paused',document.hidden);
    if (document.hidden) pause(true).catch(console.error);
    else if (view) updateClock();
  });
  window.addEventListener('pagehide',() => pause(true).catch(console.error));
})();
