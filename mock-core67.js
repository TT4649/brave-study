(() => {
  'use strict';

  const ranks = ['G','F','E','D','C','B','A','S','SS','SSS','∞'];
  const rules = [
    [10,6,1], [10,8,1], [20,15,1], [50,30,1], [50,40,1],
    [50,45,1], [50,50,1], [50,50,2], [50,50,3], [50,50,4]
  ];
  const rankedMinutes = count => ({10:20,20:50,50:120})[count];
  const paperStore = 'examMedia67';
  const stateKey = 'mockExam67:history';
  const activeKey = 'mockExam67:active';
  const fresh = () => ({schema:1, rank:0, best:0, bestAt:null, streak:0, history:[], presets:[]});
  const normalize = text => {
    const value = text.normalize('NFKC').trim().replace(/\s+/g, ' ');
    if (/^[○〇⭕]$/u.test(value)) return '○';
    if (/^[×✕❌]$/u.test(value)) return '×';
    return value;
  };
  const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  const integer = (value, min = 0, max = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(value) && value >= min && value <= max;
  const fail = message => { throw new Error(message); };

  function rule(index) {
    const [count, passing, consecutive] = rules[index];
    return {count, passing, consecutive};
  }

  function course(current, target) {
    if (target === current && current === ranks.length - 1) return {count:50, passing:17, consecutive:1, mode:'promotion', target};
    if (target === current + 1 && target < ranks.length) return {...rule(current), mode:'promotion', target};
    if (target < current && target >= 0) return {...rule(Math.max(0, target - 1)), mode:'practice', target};
    return null;
  }

  function fixedConfig(stage) {
    const half = stage.count / 2;
    return formatConfig({format:'five',count:stage.count,minutes:rankedMinutes(stage.count),
      pass:stage.passing*2,quota:[['刑法',half],['刑事訴訟法',half]]});
  }

  function rankResult(state, correct, count, mode, originRank) {
    let {rank, best, streak} = state;
    if (mode === 'promotion' && originRank === rank) {
      if (rank > 0 && correct <= Math.floor(count / 3)) {
        rank--;
        streak = 0;
      } else if (rank < rules.length) {
        const requirement = rule(rank);
        if (correct >= requirement.passing) {
          if (++streak >= requirement.consecutive) {
            rank++;
            streak = 0;
          }
        } else {
          streak = 0;
        }
      }
      best = Math.max(best, rank);
    }
    return {rank, best, streak};
  }

  function getKey(question) {
    if (question.format === 'five') {
      const stored = String(question.key ?? '');
      return /^[1-5]$/.test(stored) ? stored : null;
    }
    const lead = question.answerText?.normalize('NFKC').trim().match(/^(?:正解\s*[：:]\s*)?([○〇⭕×❌✕])(?=$|\s|[。・（(])/u);
    return lead ? ('○〇⭕'.includes(lead[1]) ? '○' : '×') : null;
  }

  function formatConfig(config) {
    if (!object(config) || !['qa','five'].includes(config.format) ||
      !integer(config.count,1,Number.MAX_SAFE_INTEGER / 2) || !integer(config.minutes,1,1_000_000) ||
      !integer(config.pass,1,config.count * 2) || !Array.isArray(config.quota)) fail('試験の条件を確認してください。');
    const seen = new Set();
    let total = 0;
    for (const entry of config.quota) {
      if (!Array.isArray(entry) || entry.length !== 2 || typeof entry[0] !== 'string' ||
        !entry[0] || seen.has(entry[0]) || !integer(entry[1],1,config.count)) fail('科目別の問題数を確認してください。');
      seen.add(entry[0]);
      total += entry[1];
    }
    if (total !== config.count) fail(`科目別の合計 ${total}問を、設定した ${config.count}問に合わせてください。`);
    return config;
  }

  function shuffle(items, random = Math.random) {
    const result = [...items];
    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [result[i],result[j]] = [result[j],result[i]];
    }
    return result;
  }

  function pool(items, format) {
    const grouped = new Map();
    const seen = new Set();
    for (const row of items) {
      if (row.deleted || seen.has(row.id) || (row.format || 'qa') !== format) continue;
      const key = getKey(row);
      const subject = row.subject || row.setName || 'その他';
      seen.add(row.id);
      if (!grouped.has(subject)) grouped.set(subject, []);
      grouped.get(subject).push({id:row.id, subject, topic:row.topic || 'その他', key, number:String(row.number || '')});
    }
    return grouped;
  }

  function draw(config, grouped, random = Math.random) {
    formatConfig(config);
    const questions = [];
    for (const [subject, quota] of config.quota) {
      const options = grouped.get(subject) || [];
      if (quota > options.length) fail(`${subject}の登録問題が不足しています（必要 ${quota}問・登録 ${options.length}問）。`);
      questions.push(...shuffle(options, random).slice(0, quota));
    }
    return shuffle(questions, random).map(question => ({...question, answer:null, skipped:false, self:null}));
  }

  function pending(attempt) {
    return attempt.questions.some(q => q.key === null && q.answer !== null && q.self === null);
  }

  function grade(attempt, state, now) {
    if (pending(attempt)) fail('未採点の問題があります。');
    const groups = new Map();
    let correct = 0;
    let wrong = 0;
    let unanswered = 0;
    for (const question of attempt.questions) {
      const {subject,key,answer} = question;
      if (!groups.has(subject)) groups.set(subject, {subject, count:0, correct:0});
      const group = groups.get(subject);
      group.count++;
      if (answer === null) unanswered++;
      else if (key === null ? question.self : answer === key) { correct++; group.correct++; }
      else wrong++;
    }
    const count = attempt.questions.length;
    const after = rankResult(state, correct, count, attempt.mode, attempt.originRank);
    const ended = Math.max(attempt.started,now);
    const elapsed = Math.max(0,attempt.config.minutes*60000-attempt.remaining);
    return {...attempt, ended, elapsed,
      correct, wrong, unanswered, passed:correct * 2 >= attempt.config.pass, groups:[...groups.values()],
      previousRank:state.rank, rank:after.rank, streak:after.streak, best:after.best,
      bestAt:after.best > state.best ? ended : state.bestAt};
  }

  const textParts = ['questionText','answerText'];
  const imageParts = ['question','answer','questionExtras','answerExtras'];

  async function mediaKey(row) {
    async function digest(value) {
      const bytes = value instanceof Blob ? await value.arrayBuffer() : new TextEncoder().encode(value);
      return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)),b=>b.toString(16).padStart(2,'0')).join('');
    }
    const media = [];
    for (const field of imageParts) {
      const values = Array.isArray(row[field]) ? row[field] : [row[field]];
      media.push(await Promise.all(values.map(value=>value ? digest(value) : null)));
    }
    return digest(JSON.stringify([...textParts.map(field=>row[field] || ''),media]));
  }

  function validateActive(attempt) {
    if (attempt == null) return;
    if (!object(attempt) || !['free','practice','promotion','retake'].includes(attempt.mode) ||
      typeof attempt.id !== 'string' || !integer(attempt.originRank,0,ranks.length-1) ||
      !integer(attempt.started) || !integer(attempt.checkpoint,attempt.started) ||
      !integer(attempt.pausedAt,attempt.started) ||
      (attempt.closedAt != null && !integer(attempt.closedAt,attempt.started)) || !Array.isArray(attempt.questions)) {
      fail('中断した模擬試験の情報が正しくありません。');
    }
    formatConfig(attempt.config);
    if (attempt.questions.length !== attempt.config.count || !integer(attempt.index,0,attempt.questions.length-1) ||
      !integer(attempt.remaining,0,attempt.config.minutes*60000) || new Set(attempt.questions.map(q=>q.id)).size !== attempt.questions.length ||
      attempt.questions.some(row=>!object(row) || !integer(row.id,1) || typeof row.subject !== 'string' ||
        typeof row.topic !== 'string' || !/^[a-f0-9]{64}$/.test(row.snapshot || '') || typeof row.skipped !== 'boolean' ||
        (row.key !== null && typeof row.key !== 'string') || (row.answer !== null && typeof row.answer !== 'string') ||
        (row.self !== null && typeof row.self !== 'boolean'))) fail('中断した模擬試験の問題情報が正しくありません。');
  }

  function validateBackup(value) {
    if (!object(value) || value.schema !== 1 || !object(value.state)) fail('模擬試験のバックアップ形式が正しくありません。');
    const {state} = value;
    const rank = i => integer(i,0,ranks.length-1);
    const string = v => typeof v === 'string';
    if (!rank(state.rank) || !rank(state.best) || state.best < state.rank ||
      !integer(state.streak,0,3) || (state.rank < rules.length && state.streak >= rule(state.rank).consecutive) ||
      !Array.isArray(state.presets) || !Array.isArray(state.history)) fail('模擬試験のランクまたは履歴が正しくありません。');
    const presetNames = new Set();
    for (const preset of state.presets) {
      if (!object(preset) || !string(preset.name) || !preset.name.trim() || preset.name.length > 80 || presetNames.has(preset.name)) fail('模擬試験の設定名が正しくありません。');
      presetNames.add(preset.name);
      formatConfig(preset.config);
    }
    const ids = new Set();
    let derived = fresh();
    for (const result of state.history) {
      if (!object(result) || !string(result.id) || !result.id || ids.has(result.id) ||
        !['free','promotion','practice','retake'].includes(result.mode) || !rank(result.originRank) ||
        !rank(result.previousRank) || !rank(result.rank) || !rank(result.best) || !integer(result.streak,0,3) ||
        !integer(result.started) || !integer(result.ended,result.started) ||
        !integer(result.remaining) || !integer(result.elapsed) || !Array.isArray(result.questions) || !Array.isArray(result.groups)) fail('模擬試験の成績が正しくありません。');
      ids.add(result.id);
      formatConfig(result.config);
      const questionIds = new Set();
      for (const q of result.questions) {
        if (!object(q) || !integer(q.id,1) || questionIds.has(q.id) || !string(q.subject) || !string(q.topic) || !string(q.number) || !/^[a-f0-9]{64}$/.test(q.snapshot || '') ||
          !(q.key === null || string(q.key)) || !(q.answer === null || string(q.answer)) ||
          !(q.self === null || typeof q.self === 'boolean') || typeof q.skipped !== 'boolean') fail('模擬試験の出題記録が正しくありません。');
        questionIds.add(q.id);
      }
      const ranked = result.mode === 'promotion' || result.mode === 'practice';
      const stage = ranked ? course(derived.rank,result.target) : null;
      if (ranked && (!stage || stage.mode !== result.mode ||
        stage.count !== result.config.count || stage.passing*2 !== result.config.pass)) fail('ランク試験の条件が一致しません。');
      const computed = grade(result,derived,result.ended);
      const subjectCounts = new Map(computed.groups.map(group => [group.subject,group.count]));
      if (subjectCounts.size !== result.config.quota.length ||
        result.config.quota.some(([subject,count]) => subjectCounts.get(subject) !== count) ||
        result.questions.length !== result.config.count || result.remaining > result.config.minutes*60000 ||
        result.originRank !== derived.rank ||
        ['correct','wrong','unanswered','passed','elapsed','previousRank','rank','best','streak','bestAt'].some(key => result[key] !== computed[key]) ||
        JSON.stringify(result.groups) !== JSON.stringify(computed.groups)) fail('模擬試験の得点集計が一致しません。');
      derived = computed;
    }
    if (['rank','best','streak','bestAt'].some(key => state[key] !== derived[key])) fail('受験履歴と現在のランクが一致しません。');
    validateActive(value.active);
    return value;
  }

  globalThis.HeroExam67 = {ranks, rule, course, fixedConfig, rankedMinutes, paperStore, fresh, normalize, getKey, formatConfig, pool, draw, rankResult, grade,
    validateBackup, pending, mediaKey, textParts, imageParts, stateKey, activeKey};
})();
