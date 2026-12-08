(() => {
  'use strict';

  const configKey = 'memoryTrial68:config';
  const xpKey = 'memoryTrial68:xp';
  const intervalDays = Object.freeze([1,3,7,14,30,60,90]);
  const defaults = Object.freeze({days:Object.freeze([0,3,7]),intervals:intervalDays});
  const levels = Object.freeze([
    {id:'stable',label:'記憶定着',factor:1},
    {id:'recommended',label:'復習推奨',factor:1.5},
    {id:'warning',label:'忘却注意',factor:2},
    {id:'danger',label:'忘却危険',factor:3}
  ]);
  const DAY = 86_400_000;
  const derivedStates = new WeakMap();
  const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  const integer = n => Number.isSafeInteger(n) && n >= 0;
  const timestamp = n => integer(n) && n > 0 && n < 8.64e15;

  function dayIndex(value) {
    const date = new Date(value);
    return Date.UTC(date.getFullYear(),date.getMonth(),date.getDate()) / DAY;
  }

  function nextDay(value,days) {
    const date = new Date(value);
    date.setHours(0,0,0,0);
    date.setDate(date.getDate()+days);
    return date.getTime();
  }

  function ordered(values,count,minimum) {
    return Array.isArray(values) && values.length===count &&
      values.every((value,i)=>integer(value) && value>=minimum && value<Math.floor((8.64e15-Date.now())/DAY)-1 && (!i || value>values[i-1]));
  }

  function validateConfig(value) {
    const config = Array.isArray(value) ? {days:value,intervals:intervalDays} : value;
    if (!object(config) || !ordered(config.days,3,0)) throw Error('忘却段階の日数を0以上の整数で、復習推奨・忘却注意・忘却危険の順に指定してください。');
    if (!ordered(config.intervals,7,1)) throw Error('復習間隔を1日以上の整数で、連続正解1回目から順に長くなるよう指定してください。');
    return config;
  }

  function tier(record,now,config = defaults) {
    if (!record) return null;
    const elapsed = dayIndex(now)-dayIndex(record.nextReview);
    return levels[config.days.reduce((match,days,i)=>elapsed>=days ? i+1 : match,0)];
  }

  function due(record,now) {
    return Boolean(record && dayIndex(now)>=dayIndex(record.nextReview));
  }

  function advance(previous,correct,when,intervals = intervalDays) {
    const now = previous ? Math.max(previous.lastAnswered,when) : when;
    if (!correct || !previous) {
      return {lastAnswered:now,streak:correct ? 1 : 0,nextReview:nextDay(now,correct ? intervals[0] : 1)};
    }
    if (!due(previous,now) || dayIndex(now)===dayIndex(previous.lastAnswered)) {
      return {lastAnswered:now,streak:previous.streak,nextReview:previous.nextReview};
    }
    const streak = previous.streak+1;
    return {lastAnswered:now,streak,nextReview:nextDay(now,intervals[Math.min(streak,7)-1])};
  }

  function state(question) {
    if (question.memoryTrial68) return question.memoryTrial68;
    if (derivedStates.has(question)) return derivedStates.get(question);
    const dated = (Array.isArray(question.history) ? question.history : []).filter(record=>
      typeof record?.correct === 'boolean' && timestamp(record.date)).sort((a,b)=>a.date-b.date);
    let derived = null;
    for (const record of dated) derived = advance(derived,record.correct,record.date);
    const known = derived && (!timestamp(question.lastAnswered) || question.lastAnswered <= derived.lastAnswered);
    const result = known ? {...derived,appliedCycle:null,history:[]} : null;
    derivedStates.set(question,result);
    return result;
  }

  function score(question,{correct,now,trial,base,beforeXp,config = defaults}) {
    const previous = state(question);
    const level = tier(previous,now,config);
    const cycle = previous?.nextReview ?? null;
    const factor = level && due(previous,now) && previous.appliedCycle !== cycle ? level.factor : 1;
    const adjusted = Math.sign(base)*Math.round(Math.abs(base)*factor);
    const afterXp = Math.min(Number.MAX_SAFE_INTEGER,Math.max(0,beforeXp+adjusted));
    const evolved = advance(previous,correct,now,config.intervals);
    const event = {
      date:evolved.lastAnswered,correct,trial,factor,delta:afterXp-beforeXp,beforeXp,afterXp,
      from:level?.id ?? null,to:tier(evolved,now,config).id
    };
    const history = previous?.history ?? [];
    const memory = {
      ...evolved,
      appliedCycle:factor>1 ? cycle : previous?.appliedCycle ?? null,
      history:trial || due(previous,now) ? [...history,event] : history
    };
    return {event,memory,beforeXp,afterXp};
  }

  const known = new Set(levels.map(level=>level.id));
  function validEvent(event) {
    return object(event) && timestamp(event.date) && typeof event.correct === 'boolean' &&
      typeof event.trial === 'boolean' && [1,1.5,2,3].includes(event.factor) &&
      integer(event.beforeXp) && integer(event.afterXp) && event.delta === event.afterXp-event.beforeXp && (event.from === null || known.has(event.from)) && known.has(event.to);
  }

  function validateMemory(value) {
    if (!object(value) || !integer(value.streak) || !timestamp(value.lastAnswered) || !timestamp(value.nextReview) ||
        (value.appliedCycle !== null && !timestamp(value.appliedCycle)) ||
        !Array.isArray(value.history) || !value.history.every(validEvent)) {
      throw Error('記憶の試練の問題記録が正しくありません。');
    }
    return value;
  }

  function validSession(value,index) {
    return object(value) && integer(value.startXp) && typeof value.retry === 'boolean' &&
      Array.isArray(value.events) && value.events.length === index &&
      value.events.every(event=>validEvent(event) && event.trial);
  }

  globalThis.MemoryCore68 = {configKey,xpKey,intervalDays,defaults,levels,validateConfig,tier,due,state,score,validateMemory,validSession,dayIndex};
})();
