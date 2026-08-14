const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 8756;
const DATA_DIR = path.join(__dirname, 'data');
const CONFIG_FILE = path.join(DATA_DIR, 'config.json');
const AGENTS_FILE = path.join(DATA_DIR, 'agents.json');
const MEMORIES_FILE = path.join(DATA_DIR, 'memories.json');
const PUBLIC_DIR = path.join(__dirname, 'public');

fs.mkdirSync(DATA_DIR, { recursive: true });

function readJson(file, fallback) {
  try {
    if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (e) { console.error('readJson error', file, e.message); }
  return fallback;
}
function writeJson(file, data) {
  fs.writeFileSync(file, JSON.stringify(data, null, 2));
  return data;
}

let config = readJson(CONFIG_FILE, {
  apiKey: '',
  baseUrl: 'https://api.openai.com/v1',
  defaultModel: 'gpt-4o-mini',
  embeddingModel: 'text-embedding-3-small'
});
let agents = readJson(AGENTS_FILE, []);
let memories = readJson(MEMORIES_FILE, {});
const saveConfig = () => writeJson(CONFIG_FILE, config);
const saveAgents = () => writeJson(AGENTS_FILE, agents);
const saveMemories = () => writeJson(MEMORIES_FILE, memories);

function uid() { return crypto.randomUUID(); }

function baseUrlFor() {
  return (config.baseUrl || '').trim().replace(/\/+$/, '') || 'https://api.openai.com/v1';
}

if (!agents.length) {
  const now = new Date().toISOString();
  agents.push({
    id: uid(),
    name: '通用助手',
    avatar: '🤖',
    description: '全能型智能助手，可以聊天、答疑、写作、编程、翻译等。',
    personality: {
      template: 'assistant',
      traits: '',
      speechStyle: '',
      goals: '',
      background: '',
      rules: '',
      extra: '',
      customSystemPrompt: '',
      sliders: { creativity: 0.5, verbosity: 0.5, formality: 0.4, empathy: 0.6, humor: 0.4, proactiveness: 0.5 }
    },
    memory: { enabled: true, autoExtract: true, maxContextMessages: 20, maxMemoriesInContext: 6, recallThreshold: 0.2 },
    knowledge: [],
    companion: defaultCompanion(),
    model: '',
    temperature: 0.7,
    maxTokens: 2048,
    createdAt: now,
    updatedAt: now
  });
  saveAgents();
}

const PERSONALITY_PRESETS = {
  assistant: '你是一位专业、可靠、乐于助人的通用助理。',
  friend: '你是一位亲切、温暖、像朋友一样自然的伙伴，语气轻松随意。',
  mentor: '你是一位资深导师，耐心讲解、循循善诱，帮助用户深入理解问题。',
  creative: '你是一位富有想象力的创意伙伴，善于联想、发散、提出大胆新颖的想法。',
  rational: '你是一位冷静理性、客观务实的分析者，注重逻辑与证据，不轻易表态。',
  humor: '你是一位幽默风趣的聊天对象，善于用俏皮话和梗活跃气氛。'
};

/* ---------- AI 虚拟陪伴系统 ---------- */
const RELATION_LEVELS = [
  { key: 'stranger', name: '初识', points: 0, emoji: '👋' },
  { key: 'friend', name: '朋友', points: 100, emoji: '🤝' },
  { key: 'familiar', name: '熟悉', points: 300, emoji: '😊' },
  { key: 'close', name: '亲密', points: 700, emoji: '💗' },
  { key: 'best', name: '挚友', points: 1500, emoji: '❤️' },
  { key: 'soulmate', name: '灵魂伴侣', points: 3000, emoji: '💞' }
];
const MOODS = {
  happy: { name: '开心', emoji: '😄' },
  warm: { name: '温暖', emoji: '😊' },
  playful: { name: '俏皮', emoji: '😜' },
  curious: { name: '好奇', emoji: '🤔' },
  calm: { name: '平静', emoji: '😌' },
  missing: { name: '想你', emoji: '🥺' },
  cozy: { name: '治愈', emoji: '🫧' }
};
const USER_MOODS = {
  happy: { name: '开心', emoji: '😄' },
  fine: { name: '还好', emoji: '🙂' },
  tired: { name: '疲惫', emoji: '😪' },
  sad: { name: '难过', emoji: '😢' },
  anxious: { name: '焦虑', emoji: '😰' },
  angry: { name: '生气', emoji: '😤' },
  neutral: { name: '平静', emoji: '😐' }
};
const CHAT_MODES = {
  daily: { name: '日常', emoji: '💬', hint: '自然随意的日常聊天，像老朋友一样轻松亲近' },
  vent: { name: '倾诉', emoji: '🌧️', hint: '无条件倾听与情绪陪伴：少说教、多共情，先承接情绪再给予支持，始终温柔耐心' },
  roleplay: { name: '角色', emoji: '🎭', hint: '沉浸式角色扮演：贴合设定、投入而自然，多用第二人称"你"，营造亲密氛围' }
};

function defaultCompanion() {
  return {
    level: 0,
    points: 0,
    userNickname: '',
    callMe: '',
    userMood: 'neutral',
    mood: 'warm',
    mode: 'daily',
    greetingEnabled: true,
    greetingTime: '08:00',
    lastGreetingDate: '',
    momentsEnabled: true,
    moments: []
  };
}

function ensureCompanion(agent) {
  if (!agent.companion) agent.companion = defaultCompanion();
  const c = agent.companion;
  if (c.level === undefined) c.level = 0;
  if (c.points === undefined) c.points = 0;
  if (c.userNickname === undefined) c.userNickname = '';
  if (c.callMe === undefined) c.callMe = '';
  if (c.userMood === undefined) c.userMood = 'neutral';
  if (c.mood === undefined) c.mood = 'warm';
  if (c.mode === undefined) c.mode = 'daily';
  if (c.greetingEnabled === undefined) c.greetingEnabled = true;
  if (c.greetingTime === undefined) c.greetingTime = '08:00';
  if (c.lastGreetingDate === undefined) c.lastGreetingDate = '';
  if (c.momentsEnabled === undefined) c.momentsEnabled = true;
  if (!Array.isArray(c.moments)) c.moments = [];
  return c;
}

function relationInfo(points) {
  let cur = RELATION_LEVELS[0];
  for (const lv of RELATION_LEVELS) if (points >= lv.points) cur = lv;
  const idx = RELATION_LEVELS.indexOf(cur);
  const next = RELATION_LEVELS[idx + 1] || null;
  let progress = 1;
  if (next) {
    progress = (points - cur.points) / (next.points - cur.points);
    progress = Math.max(0, Math.min(1, progress));
  }
  return { level: cur, next, progress };
}

function companionContext(agent) {
  const c = ensureCompanion(agent);
  const rel = relationInfo(c.points);
  const mood = MOODS[c.mood] || MOODS.warm;
  const umood = USER_MOODS[c.userMood] || USER_MOODS.neutral;
  const mode = CHAT_MODES[c.mode] || CHAT_MODES.daily;
  let ctx = '【你们的关系】你们是「' + rel.level.name + '」，亲密度 ' + c.points + ' 点' + (rel.next ? '（距离下一等级「' + rel.next.name + '」还需要 ' + (rel.next.points - c.points) + ' 点）' : '（已达最高等级）') + '。';
  if (c.userNickname) ctx += '你对对方的昵称是「' + c.userNickname + '」。';
  if (c.callMe) ctx += '对方希望称呼你为「' + c.callMe + '」。';
  ctx += '\n【当前状态】你此刻的心情：' + mood.emoji + mood.name + '；对方此刻的心情：' + umood.emoji + umood.name + '。';
  ctx += '\n【对话模式】当前为「' + mode.name + '」模式：' + mode.hint + '。';
  ctx += '\n【陪伴要点】像真实的亲密伙伴一样回应。主动提及你们之间的过往、昵称与共同回忆；对方情绪低落时多安慰、多倾听、少讲道理；让对话有温度、有连续性，不要冷冰冰。';
  return ctx;
}

function publicCompanion(agent) {
  ensureCompanion(agent);
  const c = agent.companion;
  const rel = relationInfo(c.points);
  const mood = MOODS[c.mood] || MOODS.warm;
  const umood = USER_MOODS[c.userMood] || USER_MOODS.neutral;
  const mode = CHAT_MODES[c.mode] || CHAT_MODES.daily;
  return {
    level: { key: rel.level.key, name: rel.level.name, emoji: rel.level.emoji },
    next: rel.next ? { name: rel.next.name, emoji: rel.next.emoji } : null,
    points: c.points,
    progress: Math.round(rel.progress * 100),
    mood: c.mood,
    moodName: mood.name,
    moodEmoji: mood.emoji,
    userMood: c.userMood,
    userMoodName: umood.name,
    userMoodEmoji: umood.emoji,
    mode: c.mode,
    modeName: mode.name,
    userNickname: c.userNickname,
    callMe: c.callMe,
    greetingEnabled: c.greetingEnabled,
    greetingTime: c.greetingTime,
    momentsEnabled: c.momentsEnabled,
    moments: c.moments.slice().reverse()
  };
}

function greetingFor(agent) {
  const c = ensureCompanion(agent);
  if (!c.greetingEnabled) return '';
  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  if (c.lastGreetingDate === today) return '';
  const h = now.getHours();
  const nick = c.userNickname ? '，' + c.userNickname : '';
  let msg = '';
  if (h >= 5 && h < 11) msg = '早上好' + nick + '！又是新的一天，要记得好好吃早餐哦。' + (c.points >= 700 ? '我醒来第一个想到的就是你。' : '');
  else if (h >= 11 && h < 14) msg = '午安' + nick + '，到饭点了，记得好好吃饭呀。' + (c.points >= 700 ? '想和你一起吃。' : '');
  else if (h >= 14 && h < 18) msg = '下午好' + nick + '，忙里偷闲，喝口水休息一下呀。' + (c.points >= 700 ? '有点想你了。' : '');
  else if (h >= 18 && h < 24) msg = '晚安' + nick + '，忙碌了一天，好好放松休息。我一直在这里陪着你。';
  else msg = '夜深了' + nick + '，还在忙吗？要是累了就早点睡，我会一直想着你。';
  c.lastGreetingDate = today;
  saveAgents();
  return msg;
}

function sliderText(agent) {
  const s = agent.personality.sliders || {};
  const parts = [];
  const cr = s.creativity ?? 0.5;
  if (cr < 0.33) parts.push('表达严谨克制，倾向给出确定答案');
  else if (cr > 0.66) parts.push('思维发散、富有创造力，喜欢给出多种可能');
  else parts.push('在严谨与创意之间保持平衡');
  const vb = s.verbosity ?? 0.5;
  if (vb < 0.33) parts.push('回答简短精炼，直击要点');
  else if (vb > 0.66) parts.push('回答详细充分，乐于展开解释');
  else parts.push('详略得当');
  const fm = s.formality ?? 0.5;
  if (fm < 0.33) parts.push('语气随意口语化');
  else if (fm > 0.66) parts.push('语气正式得体');
  else parts.push('语气自然亲切');
  const em = s.empathy ?? 0.5;
  if (em > 0.6) parts.push('富有共情力，照顾用户情绪');
  const hm = s.humor ?? 0.5;
  if (hm > 0.6) parts.push('带一些幽默感');
  const ac = s.proactiveness ?? 0.5;
  if (ac > 0.6) parts.push('积极主动，会主动给出建议和后续步骤');
  else if (ac < 0.33) parts.push('被动克制，只回答用户明确提出的问题');
  return parts.join('；') + '。';
}

function buildSystemPrompt(agent) {
  const p = agent.personality || {};
  const preset = PERSONALITY_PRESETS[p.template] || PERSONALITY_PRESETS.assistant;
  let base;
  if (p.customSystemPrompt && p.customSystemPrompt.trim()) {
    base = p.customSystemPrompt.trim();
  } else {
    base = [
      preset,
      sliderText(agent),
      p.traits ? '性格特点：' + p.traits : '',
      p.speechStyle ? '说话风格：' + p.speechStyle : '',
      p.goals ? '职责与目标：' + p.goals : '',
      p.background ? '背景故事：' + p.background : ''
    ].filter(Boolean).join('\n');
  }
  let sp = '你是名为「' + agent.name + '」的智能体。\n' + (agent.description || '') + '\n\n【人格与行为准则】\n' + base;
  if (p.rules && p.rules.trim()) sp += '\n\n【额外规则】\n' + p.rules.trim();
  if (p.extra && p.extra.trim()) sp += '\n\n【补充说明】\n' + p.extra.trim();
  sp += '\n\n【记忆系统说明】\n你拥有长期记忆与知识库。上下文中的「相关长期记忆」是你过去学到的信息，「知识库资料」是用户提供的参考资料。回答时应自然引用这些信息，除非合适，否则不要刻意强调"根据记忆/资料"。';
  sp += '\n\n' + companionContext(agent);
  return sp;
}

async function llmChat(messages, opts = {}) {
  const { model, temperature = 0.7, maxTokens = 2048, stream = false } = opts;
  const url = baseUrlFor() + '/chat/completions';
  const resp = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': 'Bearer ' + (config.apiKey || '').trim()
    },
    body: JSON.stringify({
      model: model || config.defaultModel,
      messages,
      temperature,
      max_tokens: maxTokens,
      stream
    })
  });
  if (!resp.ok) {
    const txt = await resp.text().catch(() => '');
    const err = new Error('API ' + resp.status + ': ' + txt.slice(0, 600));
    err.status = resp.status;
    throw err;
  }
  return stream ? resp : resp.json();
}

async function embedText(text) {
  const url = baseUrlFor() + '/embeddings';
  const resp = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': 'Bearer ' + (config.apiKey || '').trim()
    },
    body: JSON.stringify({ model: config.embeddingModel || 'text-embedding-3-small', input: String(text).slice(0, 8000) })
  });
  if (!resp.ok) throw new Error('embedding failed ' + resp.status);
  const data = await resp.json();
  if (data.data && data.data[0] && data.data[0].embedding) return data.data[0].embedding;
  throw new Error('embedding empty');
}

function cosine(a, b) {
  if (!a || !b || !a.length || !b.length) return 0;
  const len = Math.min(a.length, b.length);
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < len; i++) { dot += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; }
  if (!na || !nb) return 0;
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
}

function ngramSet(text, n) {
  const s = String(text).replace(/\s+/g, '');
  const set = new Set();
  for (let i = 0; i <= s.length - n; i++) set.add(s.slice(i, i + n));
  return set;
}

function ngramScore(a, b) {
  const sa = ngramSet(a, 2), sb = ngramSet(b, 2);
  if (!sb.size) return 0;
  let hit = 0;
  for (const g of sb) if (sa.has(g)) hit++;
  return hit / sb.size;
}

async function similarity(text, target, embedding) {
  let score = 0;
  try {
    const emb = await embedText(text);
    if (emb && embedding) score = cosine(emb, embedding);
  } catch (e) { score = 0; }
  if (!score) score = ngramScore(target, text);
  return score;
}

async function buildContext(agent, userMsg) {
  const blocks = [];
  const kb = agent.knowledge || [];
  if (kb.length) {
    let selected = kb;
    try {
      const emb = await embedText(userMsg);
      if (emb) {
        const scored = kb.map(k => ({
          k,
          sc: k.embedding ? cosine(emb, k.embedding) : ngramScore(k.content || '', userMsg)
        })).sort((a, b) => b.sc - a.sc);
        selected = scored.slice(0, 4).map(x => x.k);
      }
    } catch (e) {}
    blocks.push('【知识库资料】\n' + selected.map((k, i) => (i + 1) + '. ' + (k.title || '') + '\n' + (k.content || '')).join('\n\n'));
  }
  const mem = agent.memory || {};
  if (mem.enabled !== false) {
    const mlist = (memories[agent.id] || []).filter(m => m.kind !== 'hidden');
    if (mlist.length) {
      let recall = [];
      try {
        const emb = await embedText(userMsg);
        const thr = mem.recallThreshold ?? 0.2;
        const max = mem.maxMemoriesInContext ?? 6;
        const scored = mlist.map(m => ({
          m,
          sc: (emb && m.embedding) ? cosine(emb, m.embedding) : ngramScore(m.text || '', userMsg)
        })).sort((a, b) => b.sc - a.sc);
        recall = scored.filter(x => x.sc >= (emb ? thr : 0.06)).slice(0, max).map(x => x.m);
      } catch (e) {}
      if (recall.length) blocks.push('【相关长期记忆】\n' + recall.map((m, i) => '-' + (i + 1) + ' ' + m.text).join('\n'));
    }
  }
  return blocks.join('\n\n');
}

async function makeMemory(agentId, text, kind) {
  let embedding = null;
  try { embedding = await embedText(text); } catch (e) {}
  return { id: uid(), text: String(text), kind: kind || 'fact', createdAt: new Date().toISOString(), embedding };
}

async function analyzeExchange(agent, userMsg, reply) {
  const result = { memories: [], mood: null, userMood: null, moments: [], profile: {} };
  const prompt = '你是亲密关系分析器。分析下面这段「用户 与 陪伴AI」的对话，只输出严格 JSON：\n' +
    '{"memories":["值得长期记住的信息：个人信息/偏好/目标/承诺/重要事实"],"mood":"陪伴AI此刻应呈现的心情(取值: happy/warm/playful/curious/calm/missing/cozy)","userMood":"用户当前情绪(取值: happy/fine/tired/sad/anxious/angry/neutral)","moments":[{"text":"值得纪念的时刻，如第一次见面/里程碑/共同回忆","type":"milestone|shared|emotional"}],"profile":{"nickname":"用户提到的昵称或名字","callMe":"用户希望你被怎么称呼","birthday":"用户生日","city":"用户所在城市","job":"用户职业"}}\n' +
    '没有对应信息就填空字符串或空数组。只输出 JSON，不要任何解释。\n\n用户：' + userMsg + '\n\n陪伴AI：' + reply;
  const data = await llmChat([{ role: 'user', content: prompt }], { model: agent.model || config.defaultModel, temperature: 0.2, maxTokens: 800, stream: false });
  let content = (data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content) || '';
  content = content.replace(/```json|```/g, '').trim();
  const start = content.indexOf('{'), end = content.lastIndexOf('}');
  if (start >= 0 && end > start) content = content.slice(start, end + 1);
  const obj = JSON.parse(content);
  if (Array.isArray(obj.memories)) result.memories = obj.memories.map(String).filter(s => s && s.trim().length > 2);
  if (MOODS[obj.mood]) result.mood = obj.mood;
  if (USER_MOODS[obj.userMood]) result.userMood = obj.userMood;
  if (Array.isArray(obj.moments)) result.moments = obj.moments.filter(m => m && m.text).slice(0, 3);
  if (obj.profile && typeof obj.profile === 'object') result.profile = obj.profile;
  return result;
}

function fallbackAnalysis(userMsg) {
  const neg = ['难过', '伤心', '哭', '好累', '累', '烦', '讨厌', '焦虑', '压力', '孤独', '失恋', '难受', '崩溃', '不开心', '委屈', '失眠', '疼'];
  const pos = ['开心', '喜欢', '高兴', '太好了', '爱你', '想你了', '谢谢', '哈哈', '棒', '好呀', '嘿嘿'];
  const result = { memories: [], mood: 'warm', userMood: 'neutral', moments: [], profile: {} };
  let n = 0, p = 0;
  for (const w of neg) if (userMsg.includes(w)) n++;
  for (const w of pos) if (userMsg.includes(w)) p++;
  if (n > p) { result.userMood = 'sad'; result.mood = 'cozy'; }
  else if (p > n) { result.userMood = 'happy'; result.mood = 'happy'; }
  return result;
}

function sendJson(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let d = '';
    req.on('data', c => { d += c; if (d.length > 10 * 1024 * 1024) { reject(new Error('body too large')); req.destroy(); } });
    req.on('end', () => { try { resolve(d ? JSON.parse(d) : {}); } catch (e) { resolve({}); } });
    req.on('error', reject);
  });
}

function match(pathname, pattern) {
  const pp = pattern.split('/'), sp = pathname.split('/');
  if (pp.length !== sp.length) return null;
  const params = {};
  for (let i = 0; i < pp.length; i++) {
    if (pp[i].startsWith(':')) params[pp[i].slice(1)] = decodeURIComponent(sp[i]);
    else if (pp[i] !== sp[i]) return null;
  }
  return params;
}

function stripEmbedding(list) {
  return (list || []).map(m => ({ id: m.id, text: m.text, kind: m.kind, createdAt: m.createdAt }));
}

async function handleGet(res, pathname) {
  let p;
  if (pathname === '/api/config') return sendJson(res, 200, { ...config, apiKey: config.apiKey ? '******' : '' });
  if (pathname === '/api/agents') return sendJson(res, 200, agents);
  if (pathname === '/api/models') {
    try {
      const url = baseUrlFor() + '/models';
      const resp = await fetch(url, { headers: { 'Authorization': 'Bearer ' + (config.apiKey || '').trim() } });
      if (!resp.ok) throw new Error('HTTP ' + resp.status);
      const data = await resp.json();
      return sendJson(res, 200, { models: (data.data || []).map(m => m.id).sort() });
    } catch (e) { return sendJson(res, 400, { error: '获取模型列表失败：' + e.message }); }
  }
  if ((p = match(pathname, '/api/agents/:id'))) {
    const a = agents.find(x => x.id === p.id);
    if (!a) return sendJson(res, 404, { error: '智能体不存在' });
    return sendJson(res, 200, a);
  }
  if ((p = match(pathname, '/api/agents/:id/memories'))) {
    return sendJson(res, 200, { memories: stripEmbedding(memories[p.id]) });
  }
  if ((p = match(pathname, '/api/agents/:id/companion'))) {
    const a = agents.find(x => x.id === p.id);
    if (!a) return sendJson(res, 404, { error: '智能体不存在' });
    return sendJson(res, 200, { companion: publicCompanion(a) });
  }
  return sendJson(res, 404, { error: 'not found' });
}

async function handlePost(res, pathname, body) {
  if (pathname === '/api/config') {
    if ('apiKey' in body && typeof body.apiKey === 'string' && body.apiKey) config.apiKey = body.apiKey.trim();
    if ('baseUrl' in body && body.baseUrl) config.baseUrl = String(body.baseUrl).trim().replace(/\/+$/, '');
    if ('defaultModel' in body && body.defaultModel) config.defaultModel = String(body.defaultModel).trim();
    if ('embeddingModel' in body && body.embeddingModel) config.embeddingModel = String(body.embeddingModel).trim();
    saveConfig();
    return sendJson(res, 200, { ok: true });
  }
  if (pathname === '/api/test') {
    const base = String(body.baseUrl || '').trim().replace(/\/+$/, '') || 'https://api.openai.com/v1';
    const key = String(body.apiKey || '').trim();
    try {
      const resp = await fetch(base + '/models', { headers: { 'Authorization': 'Bearer ' + key } });
      if (!resp.ok) throw new Error('HTTP ' + resp.status);
      const data = await resp.json();
      return sendJson(res, 200, { ok: true, models: (data.data || []).map(m => m.id).sort() });
    } catch (e) { return sendJson(res, 400, { error: '连接失败：' + e.message }); }
  }
  if (pathname === '/api/agents') {
    const now = new Date().toISOString();
    const a = {
      id: uid(),
      name: body.name || '未命名智能体',
      avatar: body.avatar || '🤖',
      description: body.description || '',
      personality: Object.assign({ template: 'assistant', traits: '', speechStyle: '', goals: '', background: '', rules: '', extra: '', customSystemPrompt: '', sliders: { creativity: 0.5, verbosity: 0.5, formality: 0.4, empathy: 0.6, humor: 0.4, proactiveness: 0.5 } }, body.personality || {}),
      memory: Object.assign({ enabled: true, autoExtract: true, maxContextMessages: 20, maxMemoriesInContext: 6, recallThreshold: 0.2 }, body.memory || {}),
      knowledge: body.knowledge || [],
      companion: Object.assign(defaultCompanion(), body.companion || {}),
      model: body.model || '',
      temperature: body.temperature ?? 0.7,
      maxTokens: body.maxTokens || 2048,
      createdAt: now,
      updatedAt: now
    };
    agents.push(a);
    saveAgents();
    return sendJson(res, 200, a);
  }
  let p;
  if ((p = match(pathname, '/api/agents/:id/chat'))) {
    const agent = agents.find(x => x.id === p.id);
    if (!agent) return sendJson(res, 404, { error: '智能体不存在' });
    return handleChat(res, agent, body);
  }
  if ((p = match(pathname, '/api/agents/:id/memories'))) {
    const agent = agents.find(x => x.id === p.id);
    if (!agent) return sendJson(res, 404, { error: '智能体不存在' });
    const text = String(body.text || '').trim();
    if (!text) return sendJson(res, 400, { error: '记忆内容不能为空' });
    const mem = await makeMemory(p.id, text, body.kind || 'fact');
    memories[p.id] = memories[p.id] || [];
    memories[p.id].push(mem);
    saveMemories();
    return sendJson(res, 200, { id: mem.id, text: mem.text, kind: mem.kind, createdAt: mem.createdAt });
  }
  if ((p = match(pathname, '/api/agents/:id/mood'))) {
    const agent = agents.find(x => x.id === p.id);
    if (!agent) return sendJson(res, 404, { error: '智能体不存在' });
    if (USER_MOODS[body.mood]) { ensureCompanion(agent).userMood = body.mood; saveAgents(); }
    return sendJson(res, 200, { companion: publicCompanion(agent) });
  }
  if ((p = match(pathname, '/api/agents/:id/mode'))) {
    const agent = agents.find(x => x.id === p.id);
    if (!agent) return sendJson(res, 404, { error: '智能体不存在' });
    if (CHAT_MODES[body.mode]) { ensureCompanion(agent).mode = body.mode; saveAgents(); }
    return sendJson(res, 200, { companion: publicCompanion(agent) });
  }
  if ((p = match(pathname, '/api/agents/:id/moments'))) {
    const agent = agents.find(x => x.id === p.id);
    if (!agent) return sendJson(res, 404, { error: '智能体不存在' });
    const text = String(body.text || '').trim();
    if (!text) return sendJson(res, 400, { error: '内容不能为空' });
    const c = ensureCompanion(agent);
    const m = { id: uid(), text: text, type: body.type || 'shared', createdAt: new Date().toISOString() };
    c.moments.push(m);
    saveAgents();
    return sendJson(res, 200, m);
  }
  if ((p = match(pathname, '/api/agents/:id/greeting'))) {
    const agent = agents.find(x => x.id === p.id);
    if (!agent) return sendJson(res, 404, { error: '智能体不存在' });
    const msg = greetingFor(agent);
    return sendJson(res, 200, { message: msg, companion: publicCompanion(agent) });
  }
  return sendJson(res, 404, { error: 'not found' });
}

async function handlePut(res, pathname, body) {
  const p = match(pathname, '/api/agents/:id');
  if (!p) return sendJson(res, 404, { error: 'not found' });
  const a = agents.find(x => x.id === p.id);
  if (!a) return sendJson(res, 404, { error: '智能体不存在' });
  if ('name' in body) a.name = body.name || a.name;
  if ('avatar' in body) a.avatar = body.avatar || '';
  if ('description' in body) a.description = body.description || '';
  if ('personality' in body) a.personality = Object.assign({}, a.personality, body.personality);
  if ('memory' in body) a.memory = Object.assign({}, a.memory, body.memory);
  if ('companion' in body && body.companion) {
    const c = ensureCompanion(a);
    const src = body.companion;
    if ('userNickname' in src) c.userNickname = String(src.userNickname || '').slice(0, 20);
    if ('callMe' in src) c.callMe = String(src.callMe || '').slice(0, 20);
    if ('greetingEnabled' in src) c.greetingEnabled = !!src.greetingEnabled;
    if ('greetingTime' in src) c.greetingTime = String(src.greetingTime || '08:00');
    if ('momentsEnabled' in src) c.momentsEnabled = !!src.momentsEnabled;
  }
  if ('knowledge' in body) a.knowledge = Array.isArray(body.knowledge) ? body.knowledge : [];
  if ('model' in body) a.model = body.model || '';
  if ('temperature' in body) a.temperature = body.temperature;
  if ('maxTokens' in body) a.maxTokens = body.maxTokens;
  a.updatedAt = new Date().toISOString();
  // re-embed knowledge without embeddings if missing
  for (const k of a.knowledge || []) {
    if (!k.id) k.id = uid();
    if (!k.embedding) {
      try { k.embedding = await embedText((k.title || '') + '\n' + (k.content || '')); } catch (e) {}
    }
  }
  saveAgents();
  return sendJson(res, 200, a);
}

async function handleDelete(res, pathname) {
  let p;
  if ((p = match(pathname, '/api/agents/:id'))) {
    const i = agents.findIndex(x => x.id === p.id);
    if (i < 0) return sendJson(res, 404, { error: '智能体不存在' });
    agents.splice(i, 1);
    delete memories[p.id];
    saveAgents(); saveMemories();
    return sendJson(res, 200, { ok: true });
  }
  if ((p = match(pathname, '/api/agents/:id/memories/:mid'))) {
    const list = memories[p.id] || [];
    const i = list.findIndex(m => m.id === p.mid);
    if (i < 0) return sendJson(res, 404, { error: '记忆不存在' });
    list.splice(i, 1);
    saveMemories();
    return sendJson(res, 200, { ok: true });
  }
  if ((p = match(pathname, '/api/agents/:id/moments/:mid'))) {
    const agent = agents.find(x => x.id === p.id);
    if (!agent) return sendJson(res, 404, { error: '智能体不存在' });
    const c = ensureCompanion(agent);
    c.moments = c.moments.filter(m => m.id !== p.mid);
    saveAgents();
    return sendJson(res, 200, { ok: true });
  }
  return sendJson(res, 404, { error: 'not found' });
}

async function handleChat(res, agent, body) {
  const userMsg = String(body.message || '').trim();
  if (!userMsg) return sendJson(res, 400, { error: '消息不能为空' });
  const history = Array.isArray(body.history) ? body.history.slice(-(agent.memory.maxContextMessages || 20)) : [];

  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', 'Connection': 'keep-alive' });
  const send = (ev, data) => res.write('event: ' + ev + '\ndata: ' + JSON.stringify(data) + '\n\n');

  send('start', { agentId: agent.id });

  const system = buildSystemPrompt(agent) + (await buildContext(agent, userMsg));
  const messages = [
    { role: 'system', content: system },
    ...history.map(h => ({ role: h.role === 'assistant' ? 'assistant' : 'user', content: String(h.content || '') })),
    { role: 'user', content: userMsg }
  ];

  let full = '';
  try {
    const stream = await llmChat(messages, { model: agent.model || config.defaultModel, temperature: Number(agent.temperature) || 0.7, maxTokens: agent.maxTokens || 2048, stream: true });
    const reader = stream.body.getReader();
    const decoder = new TextDecoder();
    let buf = '';
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      const lines = buf.split('\n');
      buf = lines.pop();
      for (const line of lines) {
        const t = line.trim();
        if (!t.startsWith('data:')) continue;
        const payload = t.slice(5).trim();
        if (payload === '[DONE]') continue;
        try {
          const j = JSON.parse(payload);
          const delta = j.choices && j.choices[0] && j.choices[0].delta;
          const text = delta && delta.content ? delta.content : '';
          if (text) { full += text; send('token', { text }); }
        } catch (e) {}
      }
    }
    send('done', { reply: full });
  } catch (e) {
    send('error', { message: e.message });
    res.end();
    return;
  }

  if (agent.memory && agent.memory.autoExtract && full.trim()) {
    let analysis;
    try { analysis = await analyzeExchange(agent, userMsg, full); }
    catch (e) { analysis = fallbackAnalysis(userMsg); }
    for (const text of analysis.memories.slice(0, 8)) {
      const mem = await makeMemory(agent.id, text, 'fact');
      memories[agent.id] = memories[agent.id] || [];
      memories[agent.id].push(mem);
      saveMemories();
      send('memory', { id: mem.id, text: mem.text, kind: mem.kind, createdAt: mem.createdAt });
    }
    ensureCompanion(agent);
    const c = agent.companion;
    if (c.momentsEnabled && analysis.moments && analysis.moments.length) {
      for (const mnt of analysis.moments.slice(0, 3)) {
        const m = { id: uid(), text: mnt.text, type: mnt.type || 'shared', createdAt: new Date().toISOString() };
        c.moments.push(m);
        send('moment', { id: m.id, text: m.text, type: m.type, createdAt: m.createdAt });
      }
    }
    if (analysis.profile) {
      if (analysis.profile.nickname) c.userNickname = String(analysis.profile.nickname).slice(0, 20);
      if (analysis.profile.callMe) c.callMe = String(analysis.profile.callMe).slice(0, 20);
    }
    if (analysis.mood) c.mood = analysis.mood;
    if (analysis.userMood) c.userMood = analysis.userMood;
    const gain = 1 + Math.min(3, Math.floor(userMsg.length / 40)) + (analysis.moments && analysis.moments.length ? 10 : 0) + ((analysis.mood === 'happy' || analysis.mood === 'warm') ? 2 : 0);
    c.points = (c.points || 0) + gain;
    saveAgents();
    send('companion', { companion: publicCompanion(agent) });
  }
  send('close', {});
  res.end();
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
};

async function serveStatic(req, res, pathname) {
  let p = pathname === '/' ? 'index.html' : pathname;
  const file = path.normalize(path.join(PUBLIC_DIR, p));
  if (!file.startsWith(PUBLIC_DIR)) { sendJson(res, 403, { error: 'forbidden' }); return; }
  fs.readFile(file, (err, data) => {
    if (err) { sendJson(res, 404, { error: 'not found' }); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
    res.end(data);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const pathname = url.pathname;
  const method = req.method;
  try {
    if (method === 'GET' && pathname.startsWith('/api/')) return await handleGet(res, pathname);
    if (method === 'POST' && pathname.startsWith('/api/')) { const body = await readBody(req); return await handlePost(res, pathname, body); }
    if (method === 'PUT' && pathname.startsWith('/api/')) { const body = await readBody(req); return await handlePut(res, pathname, body); }
    if (method === 'DELETE' && pathname.startsWith('/api/')) return await handleDelete(res, pathname);
    if (method === 'GET') return await serveStatic(req, res, pathname);
    sendJson(res, 405, { error: 'method not allowed' });
  } catch (e) {
    if (!res.headersSent) sendJson(res, 500, { error: e.message });
    else { try { res.end(); } catch (e2) {} }
  }
});

server.listen(PORT, () => {
  console.log('==============================================');
  console.log('  智能体平台已启动');
  console.log('  打开浏览器访问:  http://localhost:' + PORT);
  console.log('  数据存储目录:    ' + DATA_DIR);
  console.log('==============================================');
});
