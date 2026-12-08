(() => {
  'use strict';

  const {$,getItems,getDB,refresh,startMemoryTrial68,levelFor} = window.heroV30Bridge;
  const {configKey,xpKey,intervalDays,defaults,levels,validateConfig,tier,due,state} = window.MemoryCore68;
  const settings = window.heroSettings46;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('heroMemory68') : null;
  let configured = defaults;
  let midnightTimer, notice, noticeTimer;
  let shownQuestion, showingTrial;
  const label = id => levels.find(level=>level.id===id)?.label ?? '記録なし';
  const sign = value => value > 0 ? '+'+value : String(value);

  function el(tag,cls = '',text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function button(text,action,kind = 'btn') {
    const node = el('button',kind,text);
    node.type = 'button';
    node.onclick = action;
    return node;
  }

  function section(id,title) {
    const node = el('section','card memoryCard68');
    node.id = id;
    if (title) node.append(el('h2','',title));
    return node;
  }

  const study = section('memoryStudy68');
  study.setAttribute('aria-label','記憶の試練');
  const banner = el('div','memoryBanner68');
  const artwork = el('img');
  artwork.src = './art/memory-trial.webp';
  artwork.alt = '記憶の試練';
  artwork.width = 882;
  artwork.height = 438;
  artwork.decoding = 'async';
  artwork.loading = 'lazy';
  const glow = el('span','memoryGlow68');
  const ring = el('span','memoryRing68');
  const dust = el('span','memoryDust68');
  for (const layer of [glow,ring,dust]) layer.setAttribute('aria-hidden','true');
  banner.append(artwork,glow,ring,dust);
  const studyCounts = el('div','memoryCounts68');
  const start = button('記憶の試練に挑戦する',()=>open(start),'btn memoryAction68');
  study.append(banner,studyCounts,el('p','memoryMax68','EXP・減点　最大3倍'),start);
  $('studyActions66').after(study);

  const home = section('memoryHome68','記憶の試練');
  const homeCounts = el('p');
  const homeStart = button('記憶の試練へ',()=>open(homeStart),'btn memoryAction68');
  home.append(homeCounts,homeStart);
  $('home').append(home);

  const analysis = section('memoryAnalysis68','記憶状態の分析');
  const analysisCounts = el('div','memoryAnalysisCounts68');
  const reviewList = el('div');
  const experienceList = el('div');
  analysis.append(el('p','memoryNote68','学習履歴と復習予定から推定した記憶状態です。'),analysisCounts,
    el('h3','','復習履歴'),reviewList,el('h3','','記憶の試練のEXP履歴'),experienceList);
  $('analysis26').append(analysis);

  const management = section('memorySettings68','記憶の試練の設定');
  const note = el('p','memoryNote68','次回復習予定日の当日を0日とし、そこから何日経過したかで判定します。');
  const fields = el('div','memorySettingFields68');
  const inputs = levels.slice(1).map(level=>{
    const field = el('label');
    const control = el('input');
    control.type = 'number';
    control.inputMode = 'numeric';
    control.min = '0';
    control.step = '1';
    control.setAttribute('aria-label',level.label+'の日数');
    field.append(el('span','',level.label),control);
    fields.append(field);
    return control;
  });
  const response = el('p');
  response.setAttribute('role','status');
  const intervals = el('details');
  const intervalFields = el('div','memorySettingFields68');
  const intervalInputs = intervalDays.map((days,index)=>{
    const field = el('label');
    const control = el('input');
    control.type = 'number';
    control.inputMode = 'numeric';
    control.min = '1';
    control.step = '1';
    const name = (index+1)+(index===6 ? '回以上' : '回');
    control.setAttribute('aria-label','連続正解'+name+'の復習間隔');
    field.append(el('span','',name),control);
    intervalFields.append(field);
    return control;
  });
  intervals.append(el('summary','','連続正解時の復習間隔（日）'),intervalFields,el('p','memoryNote68','変更は今後決まる復習予定に適用します。不正解後は翌日です。'));
  const save = button('復習設定を保存',()=>saveConfig({
    days:inputs.map(input=>input.valueAsNumber),
    intervals:intervalInputs.map(input=>input.valueAsNumber)
  }),'btn memoryAction68');
  const reset = button('標準設定に戻す',()=>saveConfig(defaults),'btn');
  management.append(note,fields,intervals,save,reset,response);
  $('settings').append(management);

  const status = el('span','memoryStatus68');
  status.id = 'memoryStatus68';
  status.hidden = true;
  $('questionSubject').after(status);

  const report = el('section','memoryReport68');
  report.hidden = true;
  report.setAttribute('aria-label','記憶の試練の結果');
  $('resultXp').parentElement.after(report);

  function read() {
    return new Promise((resolve,reject)=>{
      const tx = getDB().transaction('memory68','readonly');
      const store = tx.objectStore('memory68');
      const config = store.get(configKey);
      const xp = store.get(xpKey);
      tx.oncomplete = ()=>{
        try { resolve({config:validateConfig(config.result ?? defaults),xp:xp.result ?? null}); }
        catch (error) { reject(error); }
      };
      tx.onabort = ()=>reject(tx.error);
    });
  }

  function apply(values, updateForm) {
    configured = values.config;
    settings.setStudyXp68(values.xp);
    if (updateForm) {
      inputs.forEach((input,i)=>{input.value=configured.days[i];});
      intervalInputs.forEach((input,i)=>{input.value=configured.intervals[i];});
    }
  }

  async function load() {
    apply(await read(),true);
    scheduleRender();
  }

  async function saveConfig(values) {
    if (save.disabled) return;
    save.disabled = reset.disabled = true;
    response.textContent = '';
    try {
      const next = validateConfig(values);
      await new Promise((resolve,reject)=>{
        const tx = getDB().transaction('memory68','readwrite');
        tx.objectStore('memory68').put(next,configKey);
        tx.oncomplete = resolve;
        tx.onabort = ()=>reject(tx.error);
      });
      apply(await read(),true);
      render();
      if (shownQuestion) question(shownQuestion,showingTrial);
      response.textContent = '復習設定を保存しました。';
      notify();
    } catch (error) {
      response.textContent = error.message || '設定を保存できませんでした。';
    } finally { save.disabled = reset.disabled = false; }
  }

  function summarize(now = Date.now()) {
    const stats = {counts:[0,0,0,0],unknown:0,unlearned:0,due:[],timeline:[]};
    for (const item of getItems()) {
      const memory = state(item);
      if (!memory) {
        if (item.attempts || item.lastAnswered || item.history?.length) stats.unknown++;
        else stats.unlearned++;
        continue;
      }
      const level = tier(memory,now,configured);
      stats.counts[levels.indexOf(level)]++;
      if (due(memory,now)) stats.due.push({item,memory,level});
      for (const entry of memory.history) stats.timeline.push({item,entry});
    }
    return stats;
  }

  function countsView(parent,stats,index = 1) {
    parent.replaceChildren();
    for (let i=index; i<levels.length; i++) {
      const level = levels[i];
      const group = el('div','memoryCount68');
      group.dataset.tier = level.id;
      group.append(el('span','',level.label),el('strong','',stats.counts[i]+'問'));
      parent.append(group);
    }
  }

  function timeline(parent,events) {
    if (!events.length) {
      parent.replaceChildren(el('p','memoryNote68','履歴はまだありません。'));
      return;
    }
    const list = el('ul','memoryTimeline68');
    const older = el('ul','memoryTimeline68');
    for (const [{item,entry},i] of events.map((event,i)=>[event,i])) {
      const name = [item.subject || item.setName,item.number].filter(Boolean).join(' ');
      const date = new Date(entry.date).toLocaleString('ja-JP');
      const text = `${date}　${name}　${entry.correct ? '正解' : '不正解'}　${sign(entry.delta)} EXP（×${entry.factor}）`;
      (i<10 ? list : older).append(el('li','',text));
    }
    parent.replaceChildren(list);
    if (older.children.length) {
      const details = el('details');
      details.append(el('summary','','それ以前の履歴'),older);
      parent.append(details);
    }
  }

  function render() {
    const active = document.querySelector('.tab.active')?.id;
    if (!['home','study','analysis26'].includes(active)) return;
    const stats = summarize();
    if (active === 'home') {
      homeCounts.textContent = `復習対象 ${stats.due.length}問 ／ 忘却危険 ${stats.counts[3]}問`;
    } else if (active === 'study') {
      countsView(studyCounts,stats);
    } else {
      const total = stats.counts.reduce((sum,count)=>sum+count,0);
      analysisCounts.replaceChildren();
      for (const [i,level] of levels.entries()) {
        const count = stats.counts[i];
        const row = el('div','memoryAnalysisRow68');
        row.dataset.tier = level.id;
        const percent = total ? Math.round(count/total*100) : 0;
        const progress = el('progress');
        progress.max = total || 1;
        progress.value = count;
        progress.setAttribute('aria-label',`${level.label} ${percent}%`);
        row.append(el('span','',`${level.label}　${count}問（${percent}%）`),progress);
        analysisCounts.append(row);
      }
      analysisCounts.append(el('p','memoryNote68',`未学習 ${stats.unlearned}問 ／ 予定を算出できる履歴がない問題 ${stats.unknown}問`));
      const events = stats.timeline.sort((a,b)=>b.entry.date-a.entry.date);
      timeline(reviewList,events);
      timeline(experienceList,events.filter(({entry})=>entry.trial));
    }
  }

  function scheduleRender() {
    clearTimeout(midnightTimer);
    const now = new Date();
    const next = new Date(now);
    next.setHours(24,0,0,0);
    midnightTimer = setTimeout(()=>{
      render();
      if (shownQuestion) question(shownQuestion,showingTrial);
      scheduleRender();
    },next.getTime()-now.getTime()+100);
  }

  function open(origin) {
    if (document.querySelector('.memoryDialog68[open]')) return;
    render();
    const initial = summarize();
    const dialog = el('dialog','memoryDialog68');
    const title = el('h2','','記憶の試練');
    title.id = 'memoryDialogTitle68';
    dialog.setAttribute('aria-labelledby',title.id);
    const stats = el('div','memoryCounts68 memoryCountsAll68');
    countsView(stats,initial,0);
    const dueCounts = el('p','',`復習対象 ${initial.due.length}問`);
    const rates = el('ul','memoryRates68');
    for (const level of levels) rates.append(el('li','',`${level.label}：獲得×${level.factor} ／ 減点×${level.factor}`));
    const begin = button('挑戦開始',()=>{
      const active = summarize();
      const ids = active.due.sort((a,b)=>b.level.factor-a.level.factor || a.memory.nextReview-b.memory.nextReview || a.item.id-b.item.id)
        .map(({item})=>item.id);
      if (ids.length === 0) {
        dueCounts.textContent = '現在、復習対象はありません。';
        begin.disabled = true;
        return;
      }
      banner.animate && !reduced.matches && banner.animate([{transform:'scale(1)'},{transform:'scale(1.035)',filter:'brightness(1.18)'},{transform:'scale(1)'}],{duration:220,easing:'ease-out'});
      dialog.returnValue = 'trial';
      dialog.close('trial');
      startMemoryTrial68(ids);
    },'btn memoryAction68');
    begin.disabled = initial.due.length === 0;
    const cancel = button('戻る',()=>dialog.close());
    dialog.append(title,dueCounts,stats,rates,el('p','memoryRisk68','復習周期の初回だけ、正解時の獲得EXPと不正解時の減点が大きくなります。EXPが減るとレベルが下がることがあります。'),begin,cancel);
    dialog.addEventListener('close',()=>{
      dialog.remove();
      if (dialog.returnValue !== 'trial') origin.focus({preventScroll:true});
    },{once:true});
    if (!reduced.matches) origin.animate?.([{transform:'scale(1)'},{transform:'scale(1.04)',filter:'brightness(1.2)'},{transform:'scale(1)'}],{duration:180});
    document.body.append(dialog);
    dialog.showModal();
    cancel.focus();
  }

  function question(item,trial) {
    shownQuestion = item;
    showingTrial = trial;
    const record = state(item);
    const now = Date.now();
    const level = tier(record,now,configured);
    status.hidden = !trial && (!record || !due(record,now));
    if (status.hidden) return;
    const factor = record?.appliedCycle === record?.nextReview ? 1 : level?.factor || 1;
    status.dataset.tier = level?.id || 'stable';
    status.textContent = `${trial ? '記憶の試練　' : ''}${level?.label || '未学習'}・EXP／減点 ×${factor}`;
  }

  function feedback(event,before,after) {
    clearTimeout(noticeTimer);
    notice?.remove();
    notice = el('aside','memoryFeedback68');
    notice.dataset.result = event.correct ? 'revive' : 'break';
    notice.setAttribute('role','status');
    const previous = levelFor(before);
    const next = levelFor(after);
    if (next < previous) notice.dataset.down = 'true';
    const heading = el('strong','',event.correct ? '記憶復活！' : '記憶崩壊…');
    const factor = el('span','',`${event.correct ? '忘却克服ボーナス' : '忘却ペナルティ'} ×${event.factor}`);
    const announced = el('span','sr48',`${sign(event.delta)} EXP。${next < previous ? `レベルダウン。レベル ${previous} から ${next}。` : ''}`);
    const count = el('b','','0 EXP');
    count.setAttribute('aria-hidden','true');
    notice.append(heading,factor,announced,count);
    if (next !== previous) notice.append(el('span','memoryLevel68',`${next < previous ? 'レベルダウン' : 'レベルアップ'}　Lv.${previous} → Lv.${next}`));
    const particles = el('div','memoryParticles68');
    particles.setAttribute('aria-hidden','true');
    for (let i=0; i<10; i++) {
      const particle = el('i');
      particle.style.setProperty('--angle',(i*137.51)+'deg');
      particle.style.setProperty('--land',(40+i*9%55)+'px');
      particles.append(particle);
    }
    notice.append(particles);
    document.body.append(notice);
    if (reduced.matches) count.textContent = sign(event.delta)+' EXP';
    else {
      const start = performance.now();
      const grow = now=>{
        if (!count.isConnected) return;
        const fraction = Math.min(1,(now-start)/420);
        count.textContent = sign(Math.round(event.delta*fraction))+' EXP';
        if (fraction<1) requestAnimationFrame(grow);
      };
      requestAnimationFrame(grow);
    }
    noticeTimer = setTimeout(()=>notice?.remove(), next < previous ? 2400 : 1400);
  }

  function result(trial,outcomes) {
    report.hidden = !trial;
    report.replaceChildren();
    if (!trial) return;
    const win = outcomes.filter(value=>value==='correct').length;
    const lost = outcomes.length-win;
    let earned = 0;
    let deducted = 0;
    const movement = new Map();
    for (const event of trial.events) {
      if (event.delta >= 0) earned += event.delta; else deducted -= event.delta;
      const name = `${label(event.from)} → ${label(event.to)}`;
      movement.set(name,(movement.get(name) || 0)+1);
    }
    const perfect = win === outcomes.length && outcomes.length > 0 && !trial.retry;
    report.dataset.perfect = String(perfect);
    report.append(el('h3','',perfect ? '記憶の試練 完全制覇' : '記憶の試練の結果'),
      el('p','',`${outcomes.length}問 ／ 正解 ${win} ／ 不正解 ${lost} ／ 正答率 ${Math.round(win/outcomes.length*100)}%`),
      el('p','',`獲得 +${earned} EXP ／ 減少 −${deducted} EXP ／ 合計 ${sign(earned-deducted)} EXP`),
      el('p','',`レベル Lv.${levelFor(trial.startXp)} → Lv.${levelFor(trial.events.at(-1)?.afterXp ?? trial.startXp)}`),
      el('h4','','記憶状態の変化'));
    for (const [name,count] of movement) report.append(el('p','',`${name}　${count}問`));
  }

  function notify() {
    render();
    channel?.postMessage('updated');
  }

  if (channel) channel.onmessage = async ()=>{
    if (!getDB()) return;
    try {
      const values = await read();
      apply(values,JSON.stringify(configured) !== JSON.stringify(values.config));
      await refresh();
      if (shownQuestion) question(getItems().find(item=>item.id===shownQuestion.id) ?? shownQuestion,showingTrial);
    } catch (error) { console.warn(error); }
  };
  let visible = false;
  function updateMotion() { banner.toggleAttribute('data-playing',visible && !document.hidden && !reduced.matches); }
  new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;updateMotion();}).observe(banner);
  document.addEventListener('visibilitychange',()=>{
    updateMotion();
    if (!document.hidden) {render();scheduleRender();}
  });
  reduced.addEventListener('change',updateMotion);

  window.MemoryTrial68 = {load,render,question,result,feedback,notify};
})();
