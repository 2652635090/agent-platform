(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const state = {
    config: null,
    agents: [],
    currentAgentId: null,
    editing: null,
    isSending: false,
    companion: null,
    terms: null,
    presets: []
  };

  const SLIDER_IDS = [
    ['eCreativity', 'eCreativityV'],
    ['eVerbosity', 'eVerbosityV'],
    ['eFormality', 'eFormalityV'],
    ['eEmpathy', 'eEmpathyV'],
    ['eHumor', 'eHumorV'],
    ['eProact', 'eProactV']
  ];
  const USER_MOODS = [
    ['happy', '开心', '😄'],
    ['fine', '还好', '🙂'],
    ['tired', '疲惫', '😪'],
    ['sad', '难过', '😢'],
    ['anxious', '焦虑', '😰'],
    ['angry', '生气', '😤'],
    ['neutral', '平静', '😐']
  ];
  const MOMENT_TYPES = { milestone: '里程碑', shared: '共同', emotional: '动情' };
  const CONSENT_KEY = 'starco.consent';

  async function api(path, opts) {
    const resp = await fetch(path, opts);
    const ct = resp.headers.get('content-type') || '';
    const data = ct.includes('json') ? await resp.json() : null;
    if (!resp.ok) throw new Error((data && data.error) || ('请求失败 ' + resp.status));
    return data;
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function storeKey(id) { return 'chat_' + id; }

  function getConsent() {
    try { return JSON.parse(localStorage.getItem(CONSENT_KEY)) || null; } catch (e) { return null; }
  }
  function setConsent(c) { localStorage.setItem(CONSENT_KEY, JSON.stringify(c)); }

  /* ---------- init ---------- */
  async function init() {
    bindEvents();
    try { state.config = await api('/api/config'); updateApiStatus(); } catch (e) {}
    try { state.terms = await api('/api/terms'); } catch (e) {}
    try { const d = await api('/api/presets'); state.presets = d.presets || []; renderPresetGrid(); renderPresetSelect(); } catch (e) {}
    const agreed = getConsent();
    if (!agreed) openConsent();
  }

  function enterApp() {
    $('landingView').classList.add('hidden');
    $('appView').classList.remove('hidden');
    (async () => {
      try { state.agents = await api('/api/agents'); } catch (e) {}
      renderAgentList();
      if (state.agents.length) selectAgent(state.agents[0].id);
      else { $('chatView').classList.add('hidden'); $('emptyView').classList.remove('hidden'); }
    })();
  }

  function goHome() {
    $('appView').classList.add('hidden');
    $('landingView').classList.remove('hidden');
  }

  /* ---------- consent ---------- */
  function openConsent() {
    const t = state.terms;
    if (t && t.body && Array.isArray(t.body)) {
      $('consentBody').innerHTML = t.body.map(p => '<p>' + esc(p) + '</p>').join('');
    }
    $('consentTitle').textContent = (t && t.title) || '使用与年龄合规公告';
    document.querySelectorAll('input[name="ageGroup"]').forEach(r => { r.checked = false; });
    $('consentAgree').checked = false;
    $('btnConsentEnter').disabled = true;
    $('consentModal').classList.remove('hidden');
  }

  function closeConsent() {
    $('consentModal').classList.add('hidden');
  }

  function updateConsentEnter() {
    const age = document.querySelector('input[name="ageGroup"]:checked');
    $('btnConsentEnter').disabled = !(age && $('consentAgree').checked);
  }

  async function submitConsent() {
    const age = document.querySelector('input[name="ageGroup"]:checked');
    if (!age || !$('consentAgree').checked) return;
    const record = { version: (state.terms && state.terms.version) || '1.0', ageGroup: age.value, agreedAt: new Date().toISOString() };
    setConsent(record);
    try { await api('/api/consent', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ version: record.version, ageGroup: record.ageGroup }) }); } catch (e) {}
    closeConsent();
    renderComplyStatus();
    enterApp();
  }

  function renderComplyStatus() {
    const el = $('complyStatus');
    if (!el) return;
    const c = getConsent();
    if (c) {
      const group = { adult: '年满18周岁', guardian: '14-18岁 已获监护人同意并监管', 'guardian-adult': '监护人' }[c.ageGroup] || '已确认';
      el.className = 'comply-status';
      el.textContent = '✅ 已确认（' + group + ' · ' + (c.agreedAt || '').slice(0, 10) + '）';
    } else {
      el.className = 'comply-status no';
      el.textContent = '尚未确认年龄与合规公告';
    }
  }

  /* ---------- landing ---------- */
  function renderPresetGrid() {
    const grid = $('presetGrid');
    if (!grid) return;
    grid.innerHTML = '';
    state.presets.forEach(p => {
      const div = document.createElement('div');
      div.className = 'card preset-card';
      div.innerHTML = '<span class="preset-emoji">' + esc(p.emoji) + '</span>' +
        '<div class="preset-name">' + esc(p.name) + '</div>' +
        '<div class="preset-tag">' + esc(p.tagline) + '</div>' +
        '<p>' + esc(p.description) + '</p>' +
        '<button class="btn primary small preset-create" data-id="' + esc(p.id) + '">使用 TA</button>';
      div.querySelector('.preset-create').onclick = () => openNewWithPreset(p.id);
      grid.appendChild(div);
    });
  }

  function renderPresetSelect() {
    const sel = $('ePreset');
    if (!sel) return;
    const cur = sel.value;
    sel.innerHTML = '<option value="">不使用内置人设</option>' +
      state.presets.map(p => '<option value="' + esc(p.id) + '">' + esc(p.emoji) + ' ' + esc(p.name) + ' · ' + esc(p.tagline) + '</option>').join('');
    sel.value = cur;
  }

  /* ---------- bind ---------- */
  function bindEvents() {
    const isMobile = () => window.matchMedia('(max-width: 768px)').matches;
    function openSidebar() { $('sidebar').classList.add('open'); $('sidebarBackdrop').classList.remove('hidden'); }
    function closeSidebar() { $('sidebar').classList.remove('open'); $('sidebarBackdrop').classList.add('hidden'); }
    $('btnMenu').onclick = openSidebar;
    $('sidebarBackdrop').onclick = closeSidebar;
    window.addEventListener('resize', () => { if (!isMobile()) closeSidebar(); });

    // landing / app
    const enterFlow = () => { if (getConsent()) enterApp(); else openConsent(); };
    $('btnLandingEnter').onclick = enterFlow;
    $('btnHeroEnter').onclick = enterFlow;
    $('btnCtaEnter').onclick = enterFlow;
    $('btnDrawerEnter').onclick = enterFlow;
    $('btnBackHome').onclick = goHome;

    // landing mobile nav
    const closeDrawer = () => { $('navDrawer').classList.add('hidden'); $('btnNavMenu').textContent = '☰'; };
    $('btnNavMenu').onclick = () => {
      const open = $('navDrawer').classList.toggle('hidden') === false;
      $('btnNavMenu').textContent = open ? '×' : '☰';
    };
    $('navDrawer').querySelectorAll('a').forEach(a => a.onclick = closeDrawer);

    // consent
    document.querySelectorAll('input[name="ageGroup"]').forEach(r => r.onchange = updateConsentEnter);
    $('consentAgree').onchange = updateConsentEnter;
    $('btnConsentEnter').onclick = submitConsent;
    $('btnConsentExit').onclick = closeConsent;

    // app actions
    $('btnSettings').onclick = openSettings;
    $('btnNewAgent').onclick = () => { openEditor(null); if (isMobile()) closeSidebar(); };
    $('btnEmptyNew').onclick = () => openEditor(null);
    $('btnEditAgent').onclick = () => openEditor(state.agents.find(a => a.id === state.currentAgentId));
    $('btnClearChat').onclick = () => {
      if (confirm('确定清空当前对话记录？')) {
        localStorage.removeItem(storeKey(state.currentAgentId));
        renderMessages([]);
      }
    };
    $('btnSend').onclick = sendMessage;
    $('chatInput').addEventListener('keydown', e => {
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); }
    });
    $('chatInput').addEventListener('input', autoGrow);

    document.querySelectorAll('[data-close]').forEach(b => {
      b.onclick = () => $(b.dataset.close).classList.add('hidden');
    });

    // tabs (editor + settings)
    bindTabs('editorTabs');
    bindTabs('settingsTabs');

    // editor
    $('btnSaveAgent').onclick = saveAgent;
    $('btnDeleteAgent').onclick = deleteAgent;
    $('btnAddMem').onclick = addMemory;
    $('btnAddKb').onclick = addKnowledge;
    $('eUseCustom').onchange = () => { $('eCustom').disabled = !$('eUseCustom').checked; };
    $('ePreset').onchange = applyPreset;
    SLIDER_IDS.forEach(([id, vid]) => {
      $(id).addEventListener('input', () => { $(vid).textContent = $(id).value; });
    });

    // settings
    $('btnTest').onclick = testConnection;
    $('btnSaveSettings').onclick = saveSettings;
    $('btnExport').onclick = exportData;
    $('btnReset').onclick = resetData;
    $('btnReReadTerms').onclick = openConsent;

    // list delegation
    $('memList').addEventListener('click', onMemListClick);
    $('kbList').addEventListener('click', onKbListClick);
    $('eMomentList').addEventListener('click', e => {
      const del = e.target.closest('.del');
      if (!del || !state.editing || !state.editing.id) return;
      if (!confirm('删除这个时刻？')) return;
      api('/api/agents/' + state.editing.id + '/moments/' + del.dataset.id, { method: 'DELETE' })
        .then(async () => {
          state.editing = JSON.parse(JSON.stringify(await api('/api/agents/' + state.editing.id)));
          fillEditor(state.editing);
        })
        .catch(err => alert('删除失败：' + err.message));
    });

    // companion
    $('btnMoments').onclick = openMoments;
    $('btnAddMoment').onclick = addMoment;
    $('momentsList').addEventListener('click', e => {
      const del = e.target.closest('.del');
      if (!del) return;
      if (!confirm('删除这个时刻？')) return;
      api('/api/agents/' + state.currentAgentId + '/moments/' + del.dataset.id, { method: 'DELETE' })
        .then(openMoments)
        .catch(err => alert('删除失败：' + err.message));
    });
    $('modeSwitch').addEventListener('click', e => {
      const b = e.target.closest('.mode-btn');
      if (!b || !state.currentAgentId) return;
      api('/api/agents/' + state.currentAgentId + '/mode', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: b.dataset.mode })
      }).then(d => renderCompanion(d.companion)).catch(err => alert('切换模式失败：' + err.message));
    });
    $('moodChips').addEventListener('click', e => {
      const b = e.target.closest('.mood-chip');
      if (!b || !state.currentAgentId) return;
      api('/api/agents/' + state.currentAgentId + '/mood', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mood: b.dataset.mood })
      }).then(d => renderCompanion(d.companion)).catch(err => alert('设置心情失败：' + err.message));
    });
  }

  function bindTabs(containerId) {
    $(containerId).addEventListener('click', e => {
      const tab = e.target.closest('.tab');
      if (!tab) return;
      document.querySelectorAll('#' + containerId + ' .tab').forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      document.querySelectorAll('#' + containerId + ' ~ .modal-body .tab-pane, .modal-body .tab-pane').forEach(p => p.classList.remove('active'));
      const pane = document.querySelector('.modal-body .tab-pane[data-pane="' + tab.dataset.tab + '"]');
      if (pane) pane.classList.add('active');
    });
  }

  function autoGrow(e) {
    e.target.style.height = 'auto';
    e.target.style.height = Math.min(e.target.scrollHeight, 160) + 'px';
  }

  function updateApiStatus() {
    const el = $('apiStatus');
    if (state.config && state.config.apiKey) {
      el.textContent = 'API 已配置';
      el.className = 'api-status ok';
    } else {
      el.textContent = '未配置 API';
      el.className = 'api-status err';
    }
  }

  /* ---------- agents ---------- */
  function renderAgentList() {
    const ul = $('agentList');
    ul.innerHTML = '';
    state.agents.forEach(a => {
      const li = document.createElement('li');
      li.className = 'agent-item' + (a.id === state.currentAgentId ? ' active' : '');
      li.innerHTML = '<span class="ai-avatar">' + esc(a.avatar || '🤖') + '</span><span class="ai-name">' + esc(a.name) + '</span>';
      li.onclick = () => selectAgent(a.id);
      ul.appendChild(li);
    });
  }

  function selectAgent(id) {
    state.currentAgentId = id;
    const agent = state.agents.find(a => a.id === id);
    if (!agent) return;
    renderAgentList();
    if (window.matchMedia('(max-width: 768px)').matches) {
      $('sidebar').classList.remove('open');
      $('sidebarBackdrop').classList.add('hidden');
    }
    $('chatAvatar').textContent = agent.avatar || '🤖';
    $('chatName').textContent = agent.name;
    $('chatDesc').textContent = agent.description || '';
    $('chatView').classList.remove('hidden');
    $('emptyView').classList.add('hidden');
    const history = loadHistory(id);
    renderMessages(history);
    loadCompanion(id);
  }

  /* ---------- companion ---------- */
  async function loadCompanion(id) {
    try {
      const d = await api('/api/agents/' + id + '/companion');
      renderCompanion(d.companion);
    } catch (e) {}
    checkGreeting(id);
  }

  async function checkGreeting(id) {
    if (!id) id = state.currentAgentId;
    try {
      const d = await api('/api/agents/' + id + '/greeting', { method: 'POST' });
      if (d.companion) renderCompanion(d.companion);
      if (d.message) {
        const history = loadHistory(id);
        history.push({ role: 'assistant', content: d.message });
        localStorage.setItem(storeKey(id), JSON.stringify(history));
        appendMsg('assistant', d.message, false);
      }
    } catch (e) {}
  }

  function renderCompanion(comp) {
    state.companion = comp;
    if (!comp) { $('companionBar').classList.add('hidden'); return; }
    $('companionBar').classList.remove('hidden');
    $('relBadge').textContent = comp.level.emoji + ' ' + comp.level.name;
    $('relBadge').title = '关系等级 · 亲密度 ' + comp.points + ' 点';
    $('relProgressFill').style.width = comp.progress + '%';
    $('relNext').textContent = comp.next ? ('下一级 ' + comp.next.name + ' · 亲密度 ' + comp.points) : ('已满级 · 亲密度 ' + comp.points);
    $('compMood').textContent = comp.moodEmoji;
    $('compMood').title = 'TA 的心情：' + comp.moodName;
    document.querySelectorAll('#modeSwitch .mode-btn').forEach(b => b.classList.toggle('active', b.dataset.mode === comp.mode));
    const chips = $('moodChips');
    chips.innerHTML = '';
    USER_MOODS.forEach(([key, name, emoji]) => {
      const b = document.createElement('button');
      b.className = 'mood-chip' + (key === comp.userMood ? ' active' : '');
      b.textContent = emoji + ' ' + name;
      b.dataset.mood = key;
      b.title = name;
      chips.appendChild(b);
    });
  }

  async function openMoments() {
    try {
      const d = await api('/api/agents/' + state.currentAgentId + '/companion');
      renderCompanion(d.companion);
      renderMoments(d.companion.moments || []);
      $('momentsModal').classList.remove('hidden');
    } catch (e) { alert('打开时刻簿失败：' + e.message); }
  }

  function renderMoments(moments) {
    const ul = $('momentsList');
    ul.innerHTML = '';
    if (!moments.length) {
      ul.innerHTML = '<li class="empty-item">还没有重要时刻，去和 TA 聊聊吧。</li>';
      return;
    }
    moments.forEach(m => {
      const li = document.createElement('li');
      const type = MOMENT_TYPES[m.type] || '共同';
      li.innerHTML = '<span class="moment-tag ' + esc(m.type || 'shared') + '">' + type + '</span>' +
        '<span class="item-text">' + esc(m.text) + '</span>' +
        '<span class="moment-date">' + esc((m.createdAt || '').slice(0, 10)) + '</span>' +
        '<button class="del" data-id="' + m.id + '">×</button>';
      ul.appendChild(li);
    });
  }

  async function addMoment() {
    const text = $('newMoment').value.trim();
    if (!text) return;
    try {
      await api('/api/agents/' + state.currentAgentId + '/moments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, type: 'shared' })
      });
      $('newMoment').value = '';
      openMoments();
    } catch (e) { alert('记录失败：' + e.message); }
  }

  /* ---------- chat ---------- */
  function loadHistory(id) {
    try { return JSON.parse(localStorage.getItem(storeKey(id))) || []; } catch (e) { return []; }
  }
  function saveHistory() {
    const history = [];
    document.querySelectorAll('#messages .msg').forEach(m => {
      const role = m.classList.contains('user') ? 'user' : 'assistant';
      const bubble = m.querySelector('.bubble');
      if (bubble) history.push({ role, content: bubble.textContent });
    });
    localStorage.setItem(storeKey(state.currentAgentId), JSON.stringify(history));
  }

  function renderMessages(history) {
    const box = $('messages');
    box.innerHTML = '';
    history.forEach(m => appendMsg(m.role, m.content, false));
    scrollBottom();
  }

  function appendMsg(role, content, save) {
    const box = $('messages');
    const div = document.createElement('div');
    div.className = 'msg ' + (role === 'user' ? 'user' : 'assistant');
    const avatar = role === 'user' ? '🙂' : (state.agents.find(a => a.id === state.currentAgentId)?.avatar || '🤖');
    div.innerHTML = '<span class="mini-avatar">' + esc(avatar) + '</span><div class="bubble"></div>';
    div.querySelector('.bubble').textContent = content;
    box.appendChild(div);
    scrollBottom();
    if (save) saveHistory();
    return div;
  }

  function scrollBottom() {
    const box = $('messages');
    box.scrollTop = box.scrollHeight;
  }

  function appendPending() {
    const box = $('messages');
    const div = document.createElement('div');
    div.className = 'msg assistant pending';
    div.innerHTML = '<span class="mini-avatar">' + esc(state.agents.find(a => a.id === state.currentAgentId)?.avatar || '🤖') + '</span><div class="bubble">正在思考...</div>';
    box.appendChild(div);
    scrollBottom();
    return div;
  }

  async function sendMessage() {
    if (state.isSending || !state.currentAgentId) return;
    const input = $('chatInput');
    const text = input.value.trim();
    if (!text) return;
    const history = loadHistory(state.currentAgentId);
    appendMsg('user', text, true);
    input.value = '';
    autoGrow({ target: input });

    state.isSending = true;
    $('btnSend').disabled = true;
    $('btnSend').textContent = '...';
    const pending = appendPending();
    let reply = '';
    const memNotes = [];
    let momentCount = 0;

    try {
      const resp = await fetch('/api/agents/' + state.currentAgentId + '/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: text, history })
      });
      if (!resp.ok) {
        const j = await resp.json().catch(() => ({}));
        throw new Error(j.error || ('请求失败 ' + resp.status));
      }
      if (!resp.body) throw new Error('响应无流');

      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      let buf = '';
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const blocks = buf.split('\n\n');
        buf = blocks.pop();
        for (const block of blocks) {
          let ev = 'message', data = '';
          for (const line of block.split('\n')) {
            if (line.startsWith('event:')) ev = line.slice(6).trim();
            else if (line.startsWith('data:')) data += line.slice(5).trim();
          }
          if (!data) continue;
          let obj;
          try { obj = JSON.parse(data); } catch (e) { continue; }
          if (ev === 'token') {
            reply += obj.text;
            pending.querySelector('.bubble').textContent = reply;
            pending.classList.remove('pending');
            scrollBottom();
          } else if (ev === 'memory') {
            memNotes.push(obj.text);
          } else if (ev === 'companion') {
            renderCompanion(obj.companion);
          } else if (ev === 'moment') {
            momentCount++;
          } else if (ev === 'ooc') {
            memNotes.push('🛡️ 防OOC审查完成');
          } else if (ev === 'error') {
            throw new Error(obj.message || '未知错误');
          }
        }
      }
    } catch (e) {
      pending.querySelector('.bubble').textContent = '⚠️ ' + e.message;
    } finally {
      state.isSending = false;
      $('btnSend').disabled = false;
      $('btnSend').textContent = '发送';
    }

    if (!reply) {
      pending.classList.add('pending');
    } else {
      pending.querySelector('.bubble').textContent = reply;
    }
    saveHistory();
    const notes = [];
    if (memNotes.length) notes.push('🧠 记住了 ' + memNotes.length + ' 条');
    if (momentCount) notes.push('📖 记录 ' + momentCount + ' 个时刻');
    if (notes.length) {
      const note = document.createElement('div');
      note.className = 'mem-note';
      note.textContent = notes.join(' · ');
      note.onclick = () => { openEditor(state.agents.find(a => a.id === state.currentAgentId)); goToTab('memory'); };
      $('messages').appendChild(note);
      scrollBottom();
    }
  }

  /* ---------- editor ---------- */
  function goToTab(name) {
    const tab = document.querySelector('#editorTabs .tab[data-tab="' + name + '"]');
    if (tab) tab.click();
  }

  function openNewWithPreset(presetId) {
    openEditor(null);
    const sel = $('ePreset');
    sel.value = presetId;
    applyPreset();
  }

  function openEditor(agent) {
    if (agent) {
      state.editing = JSON.parse(JSON.stringify(agent));
      $('editorTitle').textContent = '编辑陪伴';
      $('btnDeleteAgent').classList.remove('hidden');
    } else {
      state.editing = {
        id: null,
        name: '',
        avatar: '🤖',
        description: '',
        personality: { template: 'assistant', traits: '', speechStyle: '', goals: '', background: '', rules: '', extra: '', customSystemPrompt: '', sliders: { creativity: 0.5, verbosity: 0.5, formality: 0.4, empathy: 0.6, humor: 0.4, proactiveness: 0.5 } },
        memory: { enabled: true, autoExtract: true, maxContextMessages: 20, maxMemoriesInContext: 6, recallThreshold: 0.2 },
        knowledge: [],
        companion: { userNickname: '', callMe: '', greetingEnabled: true, greetingTime: '08:00', momentsEnabled: true, moments: [] },
        persona: { card: {}, antiOOC: { enabled: true, strictness: 'medium', selfCheck: true, checkInterval: 8 } },
        model: '',
        temperature: 0.7,
        maxTokens: 2048
      };
      $('editorTitle').textContent = '新建陪伴';
      $('btnDeleteAgent').classList.add('hidden');
    }
    fillEditor(state.editing);
    $('editorModal').classList.remove('hidden');
    goToTab('basic');
  }

  function applyPreset() {
    const id = $('ePreset').value;
    const p = state.presets.find(x => x.id === id);
    if (!p) return;
    if (state.editing && !state.editing.id) state.editing.presetId = id;
    $('eName').value = p.name;
    $('eAvatar').value = p.avatar || p.emoji;
    $('eDesc').value = p.description || '';
    if (p.personality) {
      $('eTemplate').value = p.personality.template || 'friend';
      const s = p.personality.sliders || {};
      SLIDER_IDS.forEach(([input, label]) => { $(input).value = s[input.slice(1)] ?? 0.5; $(label).textContent = $(input).value; });
      $('eTraits').value = p.personality.traits || '';
      $('eSpeech').value = p.personality.speechStyle || '';
      $('eGoals').value = p.personality.goals || '';
      $('eBackground').value = p.personality.background || '';
      $('eRules').value = p.personality.rules || '';
      $('eExtra').value = p.personality.extra || '';
    }
    if (p.card) {
      $('eCardName').value = p.card.name || '';
      $('eCardNick').value = p.card.nickname || '';
      $('eCardAppearance').value = p.card.appearance || '';
      $('eCardPersonality').value = p.card.personality || '';
      $('eCardSpeech').value = p.card.speech || '';
      $('eCardLikes').value = p.card.likes || '';
      $('eCardDislikes').value = p.card.dislikes || '';
      $('eCardBackground').value = p.card.background || '';
      $('eCardMotto').value = p.card.motto || '';
      $('eCardForbidden').value = (p.card.forbidden || []).join('、');
    }
    goToTab('persona-card');
  }

  function fillEditor(a) {
    $('eName').value = a.name || '';
    $('eAvatar').value = a.avatar || '';
    $('eDesc').value = a.description || '';
    renderPresetSelect();
    const match = state.presets.find(p => p.name === a.name);
    $('ePreset').value = match ? match.id : '';
    const p = a.personality || {};
    $('eTemplate').value = p.template || 'assistant';
    const s = p.sliders || {};
    SLIDER_IDS.forEach(([id, vid]) => { $(id).value = s[id.slice(1)] ?? 0.5; $(vid).textContent = $(id).value; });
    $('eTraits').value = p.traits || '';
    $('eSpeech').value = p.speechStyle || '';
    $('eGoals').value = p.goals || '';
    $('eBackground').value = p.background || '';
    $('eRules').value = p.rules || '';
    $('eExtra').value = p.extra || '';
    $('eUseCustom').checked = !!(p.customSystemPrompt && p.customSystemPrompt.trim());
    $('eCustom').value = p.customSystemPrompt || '';
    $('eCustom').disabled = !$('eUseCustom').checked;
    const pa = a.persona || {};
    const card = pa.card || {};
    const ao = pa.antiOOC || {};
    $('eAntiOOC').checked = ao.enabled !== false;
    $('eStrict').value = ao.strictness || 'medium';
    $('eSelfCheck').checked = ao.selfCheck !== false;
    $('eCheckInterval').value = ao.checkInterval || 8;
    $('eCardName').value = card.name || '';
    $('eCardNick').value = card.nickname || '';
    $('eCardAppearance').value = card.appearance || '';
    $('eCardPersonality').value = card.personality || '';
    $('eCardSpeech').value = card.speech || '';
    $('eCardLikes').value = card.likes || '';
    $('eCardDislikes').value = card.dislikes || '';
    $('eCardBackground').value = card.background || '';
    $('eCardMotto').value = card.motto || '';
    $('eCardForbidden').value = (card.forbidden || []).join('、');
    const m = a.memory || {};
    $('eMemEnabled').checked = m.enabled !== false;
    $('eAutoExtract').checked = m.autoExtract !== false;
    $('eMaxCtx').value = m.maxContextMessages ?? 20;
    $('eMaxRecall').value = m.maxMemoriesInContext ?? 6;
    $('eRecallThr').value = m.recallThreshold ?? 0.2;
    $('eModel').value = a.model || '';
    $('eTemp').value = a.temperature ?? 0.7;
    $('eMaxTokens').value = a.maxTokens || 2048;
    const c = a.companion || {};
    $('eNick').value = c.userNickname || '';
    $('eCallMe').value = c.callMe || '';
    $('eGreeting').checked = c.greetingEnabled !== false;
    $('eMoments').checked = c.momentsEnabled !== false;
    renderEditorMoments(c.moments || []);
    renderMemories();
    renderKnowledge();
    fillModelSuggest('modelSuggest');
  }

  function renderEditorMoments(moments) {
    $('eMomentCount').textContent = moments.length;
    const ul = $('eMomentList');
    ul.innerHTML = '';
    if (!moments.length) return;
    moments.slice().reverse().forEach(m => {
      const li = document.createElement('li');
      const type = MOMENT_TYPES[m.type] || '共同';
      li.innerHTML = '<span class="moment-tag ' + esc(m.type || 'shared') + '">' + type + '</span>' +
        '<span class="item-text">' + esc(m.text) + '</span>' +
        '<button class="del" data-id="' + m.id + '">×</button>';
      ul.appendChild(li);
    });
  }

  function collectEditor() {
    const e = state.editing;
    e.name = $('eName').value.trim() || '未命名陪伴';
    e.avatar = $('eAvatar').value.trim() || '🤖';
    e.description = $('eDesc').value.trim();
    e.personality.template = $('eTemplate').value;
    const s = e.personality.sliders;
    SLIDER_IDS.forEach(([id]) => { s[id.slice(1)] = parseFloat($(id).value); });
    e.personality.traits = $('eTraits').value;
    e.personality.speechStyle = $('eSpeech').value;
    e.personality.goals = $('eGoals').value;
    e.personality.background = $('eBackground').value;
    e.personality.rules = $('eRules').value;
    e.personality.extra = $('eExtra').value;
    e.personality.customSystemPrompt = $('eUseCustom').checked ? $('eCustom').value : '';
    if (!e.persona) e.persona = { card: {}, antiOOC: { enabled: true, strictness: 'medium', selfCheck: true, checkInterval: 8 } };
    if (!e.persona.antiOOC) e.persona.antiOOC = { enabled: true, strictness: 'medium', selfCheck: true, checkInterval: 8 };
    e.persona.antiOOC.enabled = $('eAntiOOC').checked;
    e.persona.antiOOC.strictness = $('eStrict').value;
    e.persona.antiOOC.selfCheck = $('eSelfCheck').checked;
    e.persona.antiOOC.checkInterval = parseInt($('eCheckInterval').value) || 8;
    if (!e.persona.card) e.persona.card = {};
    const card = e.persona.card;
    card.name = $('eCardName').value.trim();
    card.nickname = $('eCardNick').value.trim();
    card.appearance = $('eCardAppearance').value.trim();
    card.personality = $('eCardPersonality').value.trim();
    card.speech = $('eCardSpeech').value.trim();
    card.likes = $('eCardLikes').value.trim();
    card.dislikes = $('eCardDislikes').value.trim();
    card.background = $('eCardBackground').value.trim();
    card.motto = $('eCardMotto').value.trim();
    card.forbidden = $('eCardForbidden').value.split(/[、，,]/).map(x => x.trim()).filter(Boolean);
    e.memory.enabled = $('eMemEnabled').checked;
    e.memory.autoExtract = $('eAutoExtract').checked;
    e.memory.maxContextMessages = parseInt($('eMaxCtx').value) || 20;
    e.memory.maxMemoriesInContext = parseInt($('eMaxRecall').value) || 6;
    e.memory.recallThreshold = parseFloat($('eRecallThr').value) || 0.2;
    e.model = $('eModel').value.trim();
    e.temperature = parseFloat($('eTemp').value) || 0.7;
    e.maxTokens = parseInt($('eMaxTokens').value) || 2048;
    if (!e.companion) e.companion = {};
    e.companion.userNickname = $('eNick').value.trim();
    e.companion.callMe = $('eCallMe').value.trim();
    e.companion.greetingEnabled = $('eGreeting').checked;
    e.companion.momentsEnabled = $('eMoments').checked;
    return e;
  }

  async function saveAgent() {
    const data = collectEditor();
    try {
      let saved;
      if (data.id) {
        saved = await api('/api/agents/' + data.id, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data)
        });
      } else {
        saved = await api('/api/agents', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data)
        });
      }
      state.agents = await api('/api/agents');
      renderAgentList();
      $('editorModal').classList.add('hidden');
      selectAgent(saved.id);
    } catch (e) {
      alert('保存失败：' + e.message);
    }
  }

  async function deleteAgent() {
    if (!state.editing || !state.editing.id) return;
    if (!confirm('确定删除陪伴「' + state.editing.name + '」？其记忆与时刻也会一并删除。')) return;
    try {
      await api('/api/agents/' + state.editing.id, { method: 'DELETE' });
      localStorage.removeItem(storeKey(state.editing.id));
      state.agents = await api('/api/agents');
      $('editorModal').classList.add('hidden');
      if (state.agents.length) selectAgent(state.agents[0].id);
      else { state.currentAgentId = null; $('chatView').classList.add('hidden'); $('emptyView').classList.remove('hidden'); renderAgentList(); }
    } catch (e) {
      alert('删除失败：' + e.message);
    }
  }

  /* ---------- memory ---------- */
  async function renderMemories() {
    $('memList').innerHTML = '';
    if (!state.editing || !state.editing.id) {
      $('memCount').textContent = '（保存后可用）';
      return;
    }
    try {
      const { memories } = await api('/api/agents/' + state.editing.id + '/memories');
      $('memCount').textContent = memories.length ? ('共 ' + memories.length + ' 条') : '';
      memories.forEach(m => {
        const li = document.createElement('li');
        li.innerHTML = '<span class="item-text">' + esc(m.text) + '</span><button class="del" data-id="' + m.id + '">×</button>';
        $('memList').appendChild(li);
      });
    } catch (e) {}
  }

  async function addMemory() {
    const text = $('eNewMem').value.trim();
    if (!text) return;
    try {
      await api('/api/agents/' + state.editing.id + '/memories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text })
      });
      $('eNewMem').value = '';
      renderMemories();
    } catch (e) { alert('添加失败：' + e.message); }
  }

  async function onMemListClick(e) {
    const del = e.target.closest('.del');
    if (!del) return;
    const id = del.dataset.id;
    if (!confirm('删除这条记忆？')) return;
    try {
      await api('/api/agents/' + state.editing.id + '/memories/' + id, { method: 'DELETE' });
      renderMemories();
    } catch (err) { alert('删除失败：' + err.message); }
  }

  /* ---------- knowledge ---------- */
  function renderKnowledge() {
    const ul = $('kbList');
    ul.innerHTML = '';
    (state.editing.knowledge || []).forEach((k, i) => {
      const li = document.createElement('li');
      li.innerHTML = '<span class="item-text"><b>' + esc(k.title || ('资料 ' + (i + 1))) + '</b><br>' + esc((k.content || '').slice(0, 120)) + (k.content && k.content.length > 120 ? '...' : '') + '</span>' +
        '<button class="edit" data-i="' + i + '">编辑</button><button class="del" data-i="' + i + '">×</button>';
      ul.appendChild(li);
    });
  }

  function addKnowledge() {
    const title = $('eNewKbTitle').value.trim();
    const content = $('eNewKbContent').value.trim();
    if (!content) { alert('请输入知识内容'); return; }
    state.editing.knowledge.push({ title, content });
    $('eNewKbTitle').value = '';
    $('eNewKbContent').value = '';
    renderKnowledge();
  }

  function onKbListClick(e) {
    const del = e.target.closest('.del');
    const edit = e.target.closest('.edit');
    if (del) {
      state.editing.knowledge.splice(parseInt(del.dataset.i), 1);
      renderKnowledge();
    } else if (edit) {
      const k = state.editing.knowledge[parseInt(edit.dataset.i)];
      const title = prompt('标题：', k.title);
      if (title === null) return;
      const content = prompt('内容：', k.content);
      if (content === null) return;
      k.title = title;
      k.content = content;
      renderKnowledge();
    }
  }

  /* ---------- settings ---------- */
  async function openSettings() {
    try { state.config = await api('/api/config'); } catch (e) {}
    const c = state.config || {};
    $('sBaseUrl').value = c.baseUrl || 'https://api.openai.com/v1';
    $('sApiKey').value = c.apiKey || '';
    $('sDefaultModel').value = c.defaultModel || '';
    $('sEmbedding').value = c.embeddingModel || '';
    $('testResult').textContent = '';
    renderComplyStatus();
    $('settingsModal').classList.remove('hidden');
    fillModelSuggest('sModelSuggest');
  }

  async function testConnection() {
    const btn = $('btnTest');
    btn.disabled = true;
    $('testResult').textContent = '测试中...';
    try {
      const data = await api('/api/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ baseUrl: $('sBaseUrl').value, apiKey: $('sApiKey').value })
      });
      $('testResult').textContent = '✅ 连接成功，' + (data.models || []).length + ' 个模型';
      fillModelSuggest('sModelSuggest', data.models);
      if (data.models && data.models.length && !$('sDefaultModel').value) {
        const pref = data.models.find(m => /gpt-4o-mini|deepseek-chat|qwen/.test(m));
        $('sDefaultModel').value = pref || data.models[0];
      }
    } catch (e) {
      $('testResult').textContent = '❌ ' + e.message;
    } finally {
      btn.disabled = false;
    }
  }

  async function saveSettings() {
    try {
      await api('/api/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          baseUrl: $('sBaseUrl').value,
          apiKey: $('sApiKey').value,
          defaultModel: $('sDefaultModel').value,
          embeddingModel: $('sEmbedding').value
        })
      });
      state.config = await api('/api/config');
      updateApiStatus();
      $('settingsModal').classList.add('hidden');
    } catch (e) {
      alert('保存失败：' + e.message);
    }
  }

  async function exportData() {
    try {
      const d = await api('/api/export');
      const blob = new Blob([JSON.stringify(d, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'starco-export-' + new Date().toISOString().slice(0, 10) + '.json';
      a.click();
      URL.revokeObjectURL(a.href);
    } catch (e) { alert('导出失败：' + e.message); }
  }

  async function resetData() {
    if (!confirm('确定重置所有数据？将删除所有智能体、记忆、时刻与关系，且不可撤销。')) return;
    if (!confirm('再次确认：真的要清除全部数据吗？')) return;
    try {
      await api('/api/reset', { method: 'POST' });
      location.reload();
    } catch (e) { alert('重置失败：' + e.message); }
  }

  async function fillModelSuggest(listId, models) {
    const el = $(listId);
    if (!el) return;
    el.innerHTML = '';
    let list = models;
    if (!list) {
      try { const d = await api('/api/models'); list = d.models; } catch (e) { return; }
    }
    list.slice(0, 60).forEach(m => {
      const opt = document.createElement('option');
      opt.value = m;
      el.appendChild(opt);
    });
  }

  init();
})();
