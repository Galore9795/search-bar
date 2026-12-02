'use strict';

const api = window.prism;
const el = id => document.getElementById(id);
const input = el('query');
const body = el('body');
const panel = el('prism');
const deck = el('expanded');
const material = new GlassMaterial(el('composer'), deck);
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const curve = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const spring = curve('--spring');
const springSoft = curve('--spring-soft');
const easeOut = curve('--ease-out');
const easeIn = curve('--ease-in');
const initial = { provider: 'codex', hasKey: false, keyring: false };
const presets = [
  { label: '查项目进度', detail: '已完成、在推进、还卡在哪里', text: '根据引用资料做一份项目进度速览。列出最近已确认的进展、当前在做的事、阻塞和下一步。每项关键结论标注附件名。' },
  { label: '汇总 Agent 产出', detail: '各自交付了什么，哪里还需要对齐', text: '按 Agent 汇总引用资料里的最新产出和交付物。标注证据来源，指出结论冲突或重复工作，并列出需要进一步对齐的事项。' },
  { label: '整理待办与交接', detail: '下一步、负责人和原始出处', text: '把引用资料整理成简短的待办与交接。按紧急程度列出可执行的下一步，有明确记录时写负责人和验收标准，附上对应资料名。' },
];
let state = { expanded: false, mode: 'chat', view: '', settings: initial, project: null, attachments: [], history: [], contentSearch: false };
let actions = [];
let selected = -1;
let searching;
let projectRequest = 0;
let previewRequest = 0;
let searchRequest = 0;
let answerId = 0;
let lastSize = '';
let deckMotion = [];
let deckLeaving = false;
let heightMotion = null;
let bodyMotion = null;
let viewKey = '';
let instant = false;
let revealRequest = 0;
let panelMoving = true;
let morphBackdropHeight = 0;

function node(tag, className = '', value = '') {
  const item = document.createElement(tag);
  if (className) item.className = className;
  if (value) item.textContent = value;
  return item;
}

function icon(name, className = '') {
  const glyph = node('i', className);
  glyph.dataset.lucide = name;
  glyph.setAttribute('aria-hidden', 'true');
  return glyph;
}

function button(label, glyph, click, className = 'action') {
  const item = node('button', className);
  item.type = 'button';
  if (glyph) item.append(icon(glyph));
  if (label) item.append(node('span', '', label));
  item.addEventListener('click', () => Promise.resolve().then(click).catch(report));
  return item;
}

function row(title, detail, click, tag = '') {
  const item = button('', '', click, 'row');
  const text = node('span', 'row-label');
  text.append(node('span', 'row-title', title));
  if (detail) text.append(node('span', 'row-detail', detail));
  item.append(text);
  if (tag) item.append(node('span', 'row-tag', tag));
  actions.push(item);
  return item;
}

function heading(label, tool) {
  const wrap = node('div', 'section-head');
  wrap.append(node('h2', '', label));
  if (tool) wrap.append(tool);
  return wrap;
}

function report(error) {
  state.notice = error?.message?.replace(/^Error invoking remote method '[^']+': (Error: )?/, '') || '操作失败，请重试。';
  render();
}

function focusInput() { input.focus({ preventScroll: true }); }

function select(index) {
  selected = index;
  for (let i = 0; i < actions.length; i++) actions[i].dataset.active = String(i === index);
  if (index >= 0) {
    actions[index]?.scrollIntoView({ block: 'nearest' });
    el('announcement').textContent = actions[index]?.querySelector('.row-title')?.textContent || '';
  }
}

function resize(force = false) {
  // Mid-morph frames keep the geometry sent when the height transition started.
  if (heightMotion && !force) return;
  const height = panel.offsetHeight;
  const geometry = material.measure();
  // GNOME draws untransformed bounds. Moving cards use the cached backdrop.
  const deckMoving = deckMotion.length > 0 || morphBackdropHeight > 0;
  const stableCount = panelMoving ? 0 : deckMoving ? 1 : geometry.length;
  const signature = JSON.stringify([height, state.expanded, geometry, stableCount, morphBackdropHeight]);
  if (lastSize !== signature) {
    lastSize = signature;
    const backdrop = morphBackdropHeight && geometry[1]
      ? [geometry[0], { ...geometry[1], height: Math.max(geometry[1].height, morphBackdropHeight) }]
      : geometry;
    material.setGeometry(backdrop, geometry.slice(0, stableCount));
    void api.resize(height, state.expanded, geometry, stableCount);
  }
}

const moving = () => !instant && !reducedMotion.matches;

function look(item) {
  const style = getComputedStyle(item);
  return { opacity: style.opacity, transform: style.transform };
}

function stopDeckMotion() {
  for (const animation of deckMotion) animation.cancel();
  deckMotion = [];
}

function stopHeightMotion() {
  if (!heightMotion) return;
  heightMotion.cancel();
  heightMotion = null;
  morphBackdropHeight = 0;
  deck.classList.remove('is-resizing');
  lastSize = '';
}

// Returns true when the deck had to be brought in.
function showDeck() {
  if (!deck.hidden && !deckLeaving) return false;
  // Reverse an exit from wherever it got to.
  const from = deckLeaving ? look(deck) : { opacity: '0', transform: 'translateY(-14px) scale(.96)' };
  stopDeckMotion();
  deckLeaving = false;
  deck.classList.remove('is-leaving');
  deck.hidden = false;
  if (moving()) {
    deckMotion = [
      deck.animate([{ opacity: from.opacity }, { opacity: 1 }], { duration: 210, easing: easeOut }),
      deck.animate([{ transform: from.transform }, { transform: 'none' }], { duration: 520, easing: spring }),
    ];
    const position = deckMotion[1];
    position.onfinish = () => {
      if (deckMotion[1] !== position) return;
      deckMotion = [];
      resize();
    };
  }
  return true;
}

function hideDeck() {
  if (deck.hidden || (deckLeaving && moving())) return;
  stopHeightMotion();
  if (!moving()) {
    stopDeckMotion();
    deckLeaving = false;
    deck.classList.remove('is-leaving');
    deck.hidden = true;
    return;
  }
  const from = look(deck);
  stopDeckMotion();
  deckLeaving = true;
  deck.classList.add('is-leaving');
  const exit = deck.animate([from, { opacity: 0, transform: 'translateY(-10px) scale(.97)' }], { duration: 150, easing: easeIn, fill: 'forwards' });
  deckMotion = [exit];
  exit.onfinish = () => {
    if (!deckLeaving || deckMotion[0] !== exit) return;
    deckLeaving = false;
    deck.classList.remove('is-leaving');
    deck.hidden = true;
    stopDeckMotion();
    resize();
  };
}

// Glide the deck from its previous height to the freshly rendered one. The native window
// already has room for the tallest deck, so only CSS layout moves.
function morphHeight(from) {
  const to = deck.offsetHeight;
  if (!moving() || !from || Math.abs(to - from) < 2) return;
  deck.classList.add('is-resizing');
  morphBackdropHeight = Math.max(from, to);
  resize();
  // While a search is running, hold a shrinking deck briefly so results don't pump on every key.
  const hold = to < from && state.searchPending ? 180 : 0;
  const duration = state.busy ? 180 : 400;
  const easing = state.busy ? easeOut : springSoft;
  const motion = deck.animate([{ height: `${from}px` }, { height: `${to}px` }], { duration, delay: hold, easing, fill: 'backwards' });
  heightMotion = motion;
  motion.onfinish = () => {
    if (heightMotion !== motion) return;
    stopHeightMotion();
    resize();
  };
}

function setExpanded(value) {
  state.expanded = value;
  if (!value) state.view = '';
  state.notice = '';
  selected = -1;
  render();
  focusInput();
}

function setMode(mode) {
  state.mode = mode;
  if (mode === 'files') state.draftPreset = false;
  state.view = '';
  state.notice = '';
  state.results = null;
  selected = -1;
  setExpanded(true);
  scheduleSearch();
}

function setQuery(value) {
  input.value = value;
  state.results = null;
  selected = -1;
  render();
  scheduleSearch();
}

function showView(view) {
  selected = -1;
  state.notice = '';
  state.expanded = true;
  state.view = view;
  render();
}

function address(value) {
  try {
    // A bare domain works as an action without treating a normal query as a URL.
    const candidate = /^(?:[\w-]+\.)+(?:com|net|org|edu|gov|dev|app|ai|io|[a-z]{2})(?::\d+)?(?:[/#?][^\s]*)?$/i.test(value) ? `https://${value}` : value;
    const url = new URL(candidate);
    return ['https:', 'http:'].includes(url.protocol) ? url.href : null;
  } catch { return null; }
}

function scheduleSearch() {
  clearTimeout(searching);
  const request = ++searchRequest;
  const query = input.value.trim();
  if (!query || query.length > 240 || state.view || (state.mode === 'chat' && (state.draftPreset || state.history.length))) return;
  state.searchPending = true;
  const mode = state.mode === 'files' && state.contentSearch ? 'content' : 'name';
  const projectPath = state.project?.path;
  searching = setTimeout(async () => {
    try {
      const results = await api.search(query, mode, projectPath);
      if (searchRequest !== request) return;
      state.results = results;
      state.searchPending = false;
      state.arrived = true;
      render();
      state.arrived = false;
    } catch (error) {
      if (searchRequest !== request) return;
      state.searchPending = false;
      report(error);
    }
  }, mode === 'content' ? 230 : 120);
}

async function configureProject(presetIndex = null) {
  if (presetIndex !== null) state.pendingPreset = presetIndex;
  if (state.project && presetIndex !== null) return loadProject(state.project, presetIndex);
  showView('projects');
  state.projects = await api.projects();
  render();
}

async function loadProject(project, presetIndex = state.pendingPreset) {
  const request = ++projectRequest;
  state.project = project;
  state.context = null;
  state.pendingPreset = null;
  state.results = null;
  showView('sources');
  const result = await api['project-context'](project.path);
  if (request !== projectRequest || state.project?.path !== project.path) return;
  state.context = result;
  if (state.view !== 'sources') return;
  if (presetIndex != null && state.context) {
    const { docs, agents, commits } = state.context;
    const status = docs.find(item => ['项目状态', '当前进度'].includes(item.name));
    const events = docs.find(item => item.name === '协作动态');
    const handoffs = docs.filter(item => item.name.includes('交接'));
    const agentsLatest = agents.map(agent => agent.files.find(item => item.readable)).filter(Boolean);
    const previous = docs.find(item => item.name === '项目说明');
    const chosen = presetIndex === 1 ? [status, events, ...agentsLatest] : [status, events, ...handoffs.slice(0, 2), ...agentsLatest.slice(0, 3)];
    if (presetIndex === 2) chosen.unshift(docs.find(item => item.name === '待办'));
    if (!chosen.some(Boolean)) chosen.push(previous);
    for (const item of chosen.filter(Boolean)) attach(item);
    state.commits = commits;
    state.draftPreset = true;
    state.mode = 'chat';
    state.view = '';
    setQuery(presets[presetIndex].text);
    input.setSelectionRange(0, 0);
    focusInput();
  } else render();
}

function attach(item) {
  if (!item.readable || state.attachments.some(existing => existing.path === item.path)) return;
  if (state.attachments.length >= 8) {
    state.notice = '一次最多引用 8 个文件。';
    return;
  }
  state.attachments.push(item);
}

function toggleAttach(item) {
  if (state.attachments.some(existing => existing.path === item.path)) state.attachments = state.attachments.filter(existing => existing.path !== item.path);
  else attach(item);
  render();
}

async function preview(item, previous = state.view) {
  if (item.kind === 'folder') return api.open('file', item.path);
  const request = ++previewRequest;
  state.preview = { item, previous, loading: item.readable, value: null };
  showView('preview');
  const value = item.readable ? await api.read(item.path) : null;
  if (request !== previewRequest) return;
  state.preview.value = value;
  state.preview.loading = false;
  if (state.view === 'preview') render();
}

function reference(item, removable) {
  const pill = node('div', 'reference');
  const link = button(item.agent ? `${item.agent} / ${item.name}` : item.name, '', () => preview(item), 'small-action');
  link.title = item.detail;
  pill.append(link);
  if (removable) {
    const remove = button('', 'x', () => toggleAttach(item), 'icon-button');
    remove.setAttribute('aria-label', `移除引用 ${item.name}`);
    pill.append(remove);
  }
  return pill;
}

function contextBar(items, remove) {
  const wrap = node('div', 'context-bar');
  if (remove) wrap.append(node('span', 'row-detail', '随问题发送'));
  for (const item of items) wrap.append(reference(item, remove));
  return wrap;
}

function renderProjects() {
  const add = button('添加目录', '', async () => {
    const directory = await api['pick-folder']();
    state.projects = await api.projects();
    const project = state.projects.find(item => item.path === directory);
    if (project) await loadProject(project);
    else render();
  }, 'small-action');
  body.append(heading('选择项目来源', add));
  const choices = node('div', 'rows');
  for (const project of state.projects || []) choices.append(row(project.name, project.path, () => loadProject(project)));
  if (!state.projects) choices.append(node('p', 'notice', '正在读取项目目录…'));
  body.append(choices);
}

function renderSources() {
  const controls = node('div', 'actions');
  controls.append(button('换项目', '', () => configureProject(), 'small-action'));
  controls.append(button('返回对话', '', () => { state.view = ''; state.mode = 'chat'; render(); focusInput(); }, 'small-action'));
  body.append(heading(state.project?.name || '项目来源', controls));
  if (!state.context) { body.append(node('p', 'notice', '正在读取本地来源…')); return; }
  if (!state.context.docs.length && !state.context.agents.some(agent => agent.files.length)) body.append(node('p', 'empty', '这个目录里暂未发现状态文档或 Agent 产出。你也可以在「文件」里选取引用。'));
  const sourceList = (title, items) => {
    if (!items.length) return;
    const group = node('div', 'source-items');
    group.append(heading(title));
    for (const item of items) {
      const line = node('div', 'source-item');
      line.append(row(item.name, item.detail, () => preview(item, 'sources')));
      if (item.readable) {
        const attached = state.attachments.some(existing => existing.path === item.path);
        const toggle = button(attached ? '已引用' : '引用', '', () => toggleAttach(item), 'small-action');
        toggle.setAttribute('aria-pressed', String(attached));
        toggle.setAttribute('aria-label', `${attached ? '取消引用' : '引用'} ${item.name}`);
        line.append(toggle);
      }
      group.append(line);
    }
    body.append(group);
  };
  sourceList('状态与交接', state.context.docs);
  for (const agent of state.context.agents) {
    sourceList(agent.name, agent.files);
    if (!agent.files.length) {
      body.append(heading(agent.name), node('p', 'notice', agent.activity || '这个 Agent 的目录暂时没有产出。'));
    }
  }
  if (state.context.commits.length) {
    body.append(heading('最近 Git 提交', button(state.commits?.length ? '已引用' : '引用', '', () => {
      state.commits = state.commits?.length ? [] : [...state.context.commits];
      render();
    }, 'small-action')), node('pre', 'preview', state.context.commits.join('\n')));
  }
  const footer = node('div', 'actions');
  footer.append(button('添加 Agent 目录', '', async () => {
    if (await api['pick-folder'](state.project.path)) await loadProject(state.project, null);
  }, 'small-action'));
  footer.append(button('取消项目筛选', '', () => {
    state.project = null; state.context = null; state.view = ''; state.commits = []; render(); scheduleSearch(); focusInput();
  }, 'small-action'));
  body.append(footer);
}

function renderPreview() {
  const { item, value, loading, previous } = state.preview;
  body.append(heading(item.name, button('返回', '', () => { showView(previous); focusInput(); }, 'small-action')));
  if (item.detail) body.append(node('p', 'notice', item.detail));
  const links = node('div', 'actions');
  links.append(button('打开原文件', '', () => api.open('file', item.path)), button('所在目录', '', () => api.open('reveal', item.path)), button('复制路径', '', async () => { await api.copy(item.path); el('announcement').textContent = '已复制路径'; }));
  if (item.readable) {
    const attached = state.attachments.some(file => file.path === item.path);
    links.append(button(attached ? '返回对话' : '引用到对话', '', () => {
      attach(item);
      if (state.mode === 'files') input.value = '';
      state.mode = 'chat';
      state.view = '';
      state.results = null;
      selected = -1;
      render();
      focusInput();
    }, 'action primary'));
  }
  body.append(links);
  if (value) body.append(node('pre', 'preview', value.content || '（空文件）'));
  if (value?.clipped) body.append(node('p', 'notice', '此处显示节选，可打开原文。'));
  if (loading) body.append(node('p', 'notice', '正在读取文件…'));
  if (!loading && !value) body.append(node('p', 'notice', '使用默认应用打开此文件。'));
}

function renderSettings() {
  body.append(heading('模型设置', button('返回', '', () => { showView(''); focusInput(); }, 'small-action')));
  const options = node('div', 'rows');
  const saveProvider = async provider => {
    state.settings = await api['save-settings'](provider, '');
    if (provider === 'codex' || state.settings.hasKey) { showView(''); focusInput(); }
    else { render(); el('api-key')?.focus(); }
  };
  options.append(row('Codex · Luna', 'GPT-6 Luna Max · Fast 1.5×', () => saveProvider('codex'), state.settings.provider === 'codex' ? '当前' : ''));
  options.append(row('DeepSeek · Flash', state.settings.hasKey ? '已配置 API Key' : '需要 API Key', () => saveProvider('deepseek'), state.settings.provider === 'deepseek' ? '当前' : ''));
  body.append(options);
  if (state.settings.provider !== 'deepseek') return;
  const fields = node('div', 'fields');
  const label = node('label', 'field', 'DeepSeek API Key');
  const key = node('input');
  key.id = 'api-key'; key.type = 'password'; key.autocomplete = 'off'; key.maxLength = 500;
  key.placeholder = state.settings.hasKey ? '输入新密钥以替换' : '输入 API Key';
  label.append(key);
  const saveKey = async () => {
    if (!key.value.trim()) return;
    state.settings = await api['save-settings']('deepseek', key.value);
    showView(''); focusInput();
  };
  key.addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); void saveKey().catch(report); } });
  const actions = node('div', 'actions');
  actions.append(button('保存密钥', '', saveKey, 'action primary'));
  fields.append(label, node('span', 'row-detail', state.settings.keyring ? '密钥保存到本机加密存储。' : '桌面密钥环不可用，密钥仅在本次运行中使用。'), actions);
  body.append(fields);
}

async function openNotes() {
  showView('notes');
  if (state.noteDraft == null) state.noteDraft = await api.notes();
  if (state.view === 'notes') render();
}

function renderNotes() {
  body.append(heading('本机记事本', button('返回', '', () => { showView(''); focusInput(); }, 'small-action')));
  if (state.noteDraft == null) { body.append(node('p', 'notice', '正在读取记事本…')); return; }
  const fields = node('div', 'fields');
  const editor = node('textarea', 'notes-editor');
  editor.setAttribute('aria-label', '记事本内容');
  editor.placeholder = '记下要留存的内容…';
  editor.value = state.noteDraft;
  editor.addEventListener('input', () => { state.noteDraft = editor.value; state.notesDirty = true; });
  const save = async () => {
    await api['save-notes'](state.noteDraft, false);
    state.notesDirty = false;
    saved.textContent = '已保存到本机';
    el('announcement').textContent = saved.textContent;
  };
  editor.addEventListener('keydown', event => {
    if (event.ctrlKey && event.key.toLowerCase() === 's') { event.preventDefault(); void save().catch(report); }
  });
  const controls = node('div', 'actions');
  const saved = node('span', 'row-detail');
  controls.append(button('保存', '', save, 'action primary'), saved);
  fields.append(editor, controls);
  body.append(fields);
}

function renderResults(query) {
  const { files, apps } = state.results || { files: [], apps: [] };
  const url = address(query);
  if (url) {
    const links = node('div', 'rows');
    links.append(row('打开链接', url, () => api.open('web', url), '网页'));
    body.append(links);
  }
  if (state.mode === 'files') {
    const toggle = button(state.contentSearch ? '按内容' : '按文件名', '', () => {
      state.contentSearch = !state.contentSearch;
      state.results = null;
      selected = -1;
      render(); scheduleSearch(); focusInput();
    }, 'small-action');
    body.append(heading('本地文件', toggle));
  } else if (files.length || apps.length) body.append(heading('本地结果'));
  const list = node('div', state.arrived ? 'rows arrive' : 'rows');
  for (const item of files.slice(0, state.mode === 'files' ? 16 : 5)) list.append(row(item.name, item.detail, () => preview(item), state.mode === 'chat' ? '文件' : ''));
  if (state.mode === 'chat') {
    for (const item of apps.slice(0, 3)) list.append(row(item.name, item.generic || '', () => api.open('app', item.id), '应用'));
  }
  body.append(list);
  if (state.mode === 'files' && !files.length) {
    let feedback = '输入名称，搜索文档、桌面和下载目录。';
    if (query) feedback = state.searchPending ? '正在搜索本地文件…' : '没有匹配的文件。';
    if (!query && state.contentSearch) feedback = '输入一段文字，搜索文件内容。';
    body.append(node('p', 'empty', feedback));
  }
}

function renderConversation() {
  for (const turn of state.history) {
    const wrap = node('article', `turn ${turn.role}`);
    wrap.append(node('p', 'turn-label', turn.role === 'user' ? '你' : turn.provider));
    const message = node('div', 'message');
    if (turn.role === 'user') message.textContent = turn.content;
    else if (turn.content) message.innerHTML = DOMPurify.sanitize(marked.parse(turn.content), { ALLOWED_TAGS: ['a', 'p', 'br', 'strong', 'b', 'em', 'i', 'ol', 'ul', 'li', 'code', 'pre', 'blockquote', 'h1', 'h2', 'h3', 'h4', 'table', 'thead', 'tbody', 'tr', 'td', 'th', 'hr'], ALLOWED_ATTR: ['href'] });
    else message.textContent = turn.pending ? '正在生成…' : '';
    wrap.append(message);
    if (turn.error) wrap.append(node('p', 'notice error', turn.error));
    if (turn.refs?.length) wrap.append(contextBar(turn.refs, false));
    if (turn.role === 'assistant') {
      if (turn.pending) wrap.append(button('停止', '', () => api.stop(), 'small-action'));
      else if (turn.content) {
        const controls = node('div', 'actions');
        controls.append(button('复制', '', async () => { await api.copy(turn.content); el('announcement').textContent = '已复制回复'; }, 'small-action'));
        controls.append(button(turn.saved ? '已记下' : '记一笔', '', async () => {
          if (turn.saved) return openNotes();
          const entry = `## ${new Date().toLocaleString('zh-CN')}\n\n${turn.content}`;
          await api['save-notes'](entry, true);
          state.noteDraft = state.notesDirty ? `${state.noteDraft.trimEnd()}\n\n${entry}`.trimStart() : null;
          turn.saved = true;
          el('announcement').textContent = '已写入本机记事本';
          render();
        }, 'small-action'));
        wrap.append(controls);
      }
    }
    body.append(wrap);
  }
}

function renderChat() {
  if (state.history.length) renderConversation();
  if (state.attachments.length) body.append(contextBar(state.attachments, true));
  if (state.commits?.length) body.append(node('p', 'notice', `随问题发送 ${state.commits.length} 条 Git 提交`));
  const query = input.value.trim();
  if (state.draftPreset) return;
  if (query && !state.history.length) {
    const group = node('div', 'rows');
    group.append(row('直接提问', query, send, '对话'));
    body.append(group);
    renderResults(query);
  } else if (query && address(query)) renderResults(query);
  else if (!state.history.length) {
    body.append(heading('提示词'));
    const group = node('div', 'rows');
    presets.forEach((preset, index) => group.append(row(preset.label, preset.detail, () => configureProject(index))));
    body.append(group);
  }
}

function render(scroll = false) {
  // Measure before anything changes: an in-flight morph is part of the current height.
  const from = deck.hidden || deckLeaving ? 0 : deck.offsetHeight;
  stopHeightMotion();
  const oldScroll = body.scrollTop;
  actions = [];
  panel.classList.toggle('is-expanded', state.expanded);
  const appeared = state.expanded && showDeck();
  if (!state.expanded) hideDeck();
  el('expand').setAttribute('aria-expanded', String(state.expanded));
  el('expand').setAttribute('aria-label', state.expanded ? '收起搜索栏' : '展开搜索栏');
  el('clear').hidden = !input.value;
  el('send').hidden = !(state.expanded && state.mode === 'chat' && input.value.trim() && !state.view && !state.busy);
  el('new').hidden = !state.history.length || state.busy;
  el('chat').setAttribute('aria-pressed', String(state.mode === 'chat'));
  el('files').setAttribute('aria-pressed', String(state.mode === 'files'));
  el('scope-name').textContent = state.project?.name || '项目来源';
  el('scope').classList.toggle('is-selected', Boolean(state.project));
  el('scope').setAttribute('aria-expanded', String(state.view === 'projects' || state.view === 'sources'));
  el('model-name').textContent = state.settings.provider === 'deepseek' ? 'DeepSeek · Flash' : 'Codex · Luna';
  el('model-detail').textContent = state.settings.provider === 'deepseek' ? '' : 'Max · 1.5×';
  input.placeholder = state.mode === 'files' && state.expanded ? '搜索本地文件…' : state.expanded && state.history.length ? '继续提问…' : '搜索文件，或问点什么…';
  if (state.expanded) {
    body.replaceChildren();
    if (state.notice) body.append(node('p', 'notice error', state.notice));
    if (state.view === 'settings') renderSettings();
    else if (state.view === 'notes') renderNotes();
    else if (state.view === 'projects') renderProjects();
    else if (state.view === 'sources') renderSources();
    else if (state.view === 'preview') renderPreview();
    else if (state.mode === 'files') renderResults(input.value.trim());
    else renderChat();
    // Static icons are drawn once at startup; recreating them would restart their transitions.
    lucide.createIcons({ root: body });
    body.scrollTop = scroll ? body.scrollHeight : oldScroll;
    if (actions.length && selected >= 0) select(Math.min(selected, actions.length - 1));
  }
  if (state.expanded && !appeared) {
    const key = `${state.mode}|${state.view}`;
    if (key !== viewKey && moving()) {
      bodyMotion?.cancel();
      bodyMotion = body.animate([{ opacity: 0, transform: 'translateY(4px)' }, { opacity: 1, transform: 'none' }], { duration: 220, easing: easeOut });
    }
    morphHeight(from);
  }
  resize();
  viewKey = `${state.mode}|${state.view}`;
}

async function send() {
  const text = input.value.trim();
  if (!text || state.busy) return;
  if (state.settings.provider === 'deepseek' && !state.settings.hasKey) {
    showView('settings');
    el('api-key')?.focus();
    return;
  }
  const id = ++answerId;
  const refs = [...state.attachments];
  const commits = state.commits;
  const user = { role: 'user', content: text, refs };
  const assistant = { role: 'assistant', content: '', provider: el('model-name').textContent, pending: true, id };
  state.history.push(user, assistant);
  state.busy = true;
  state.notice = '';
  state.attachments = [];
  state.commits = [];
  state.draftPreset = false;
  state.view = '';
  input.value = '';
  selected = -1;
  render(true);
  focusInput();
  try {
    const answer = await api.ask({ id, message: text, attachments: refs.map(item => item.path), commits });
    if (answer === null) assistant.error = '已停止生成。';
    else assistant.content = answer;
  } catch (error) {
    assistant.error = error.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '');
    if (!input.value) {
      input.value = text;
      state.attachments = [...refs];
      state.commits = commits;
    }
  } finally {
    assistant.pending = false;
    state.busy = false;
    render(true);
  }
}

function collapseOrHide() {
  if (state.view === 'preview') { showView(state.preview.previous); focusInput(); }
  else if (state.view) { showView(''); focusInput(); }
  else if (state.expanded) setExpanded(false);
  else void api.hide();
}

el('composer').addEventListener('submit', event => {
  event.preventDefault();
  if (!state.expanded) { setExpanded(true); scheduleSearch(); }
  if (selected >= 0) actions[selected]?.click();
  else if (state.view || state.mode === 'files') actions[0]?.click();
  else if (input.value.trim()) void send().catch(report);
  else actions[0]?.click();
});
input.addEventListener('input', () => {
  state.view = '';
  state.notice = '';
  state.results = null;
  state.searchPending = Boolean(input.value.trim());
  selected = -1;
  if (!input.value) state.draftPreset = false;
  if (!state.expanded) setExpanded(true);
  else render();
  scheduleSearch();
});
document.addEventListener('keydown', event => {
  if (event.isComposing || event.keyCode === 229) return;
  if (event.key === 'Escape') { event.preventDefault(); collapseOrHide(); }
  if (document.activeElement !== input) return;
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault();
    if (!state.expanded) { setExpanded(true); scheduleSearch(); }
    if (actions.length) select(selected < 0 ? (event.key === 'ArrowDown' ? 0 : actions.length - 1) : (selected + (event.key === 'ArrowDown' ? 1 : -1) + actions.length) % actions.length);
  }
});
document.body.addEventListener('pointerdown', event => { if (!state.expanded && !panel.contains(event.target)) void api.hide(); });
el('expand').onclick = () => { setExpanded(!state.expanded); if (state.expanded) scheduleSearch(); };
el('clear').onclick = () => { state.draftPreset = false; setQuery(''); focusInput(); };
el('chat').onclick = () => setMode('chat');
el('files').onclick = () => setMode('files');
el('scope').onclick = () => {
  if (state.view === 'projects' || state.view === 'sources') { showView(''); focusInput(); return; }
  void (state.project ? loadProject(state.project, null) : configureProject()).catch(report);
};
el('model').onclick = el('settings').onclick = () => showView(state.view === 'settings' ? '' : 'settings');
el('notes').onclick = () => {
  if (state.view === 'notes') showView('');
  else void openNotes().catch(report);
};
el('new').onclick = async () => {
  await api['reset-chat']();
  state.history = []; state.attachments = []; state.commits = []; state.draftPreset = false;
  input.value = '';
  setMode('chat');
};
body.addEventListener('click', event => {
  const link = event.target.closest('a[href]');
  if (!link) return;
  event.preventDefault();
  const raw = link.getAttribute('href');
  const source = [...state.attachments, ...state.history.flatMap(turn => turn.refs || [])].find(item => (
    raw === item.path || raw === item.detail || raw === item.name || raw === `file://${item.path}`
  ));
  if (source) void preview(source).catch(report);
  else if (address(raw)) void api.open('web', address(raw)).catch(report);
});
let backdropReady = Promise.resolve();
api.onSummon((height, backdrop) => {
  revealRequest++;
  panelMoving = true;
  panel.classList.add('is-away');
  document.documentElement.style.setProperty('--height-cap', `${height}px`);
  backdropReady = material.setBackdrop(backdrop);
  // The panel is invisible here, so reset without playing the collapse.
  instant = true;
  try { setExpanded(false); } finally { instant = false; }
  viewKey = '';
  lastSize = '';
  resize();
  focusInput();
});
api.onBackdrop(backdrop => {
  material.updateBackdrop(backdrop);
});
api.onLiveBlur(cards => {
  material.setLiveBlur(cards);
});
api.onReveal(async () => {
  const request = ++revealRequest;
  // Wait briefly for the glass so the bar doesn't change material mid-entrance.
  await Promise.race([backdropReady, new Promise(resolve => setTimeout(resolve, 90))]);
  if (request !== revealRequest) return;
  focusInput();
  // Two frames: the first presents the transparent state in the newly mapped window.
  requestAnimationFrame(() => requestAnimationFrame(() => {
    if (request !== revealRequest) return;
    panel.classList.remove('is-away');
    void Promise.allSettled(panel.getAnimations().map(animation => animation.finished)).then(() => {
      if (request !== revealRequest) return;
      panelMoving = false;
      resize(true);
    });
  }));
});
api.onDismiss(() => {
  revealRequest++;
  panelMoving = true;
  panel.classList.add('is-away');
  resize(true);
});
api.onAnswer((id, answer) => {
  const current = state.history.at(-1);
  if (current?.id !== id || !current.pending) return;
  current.content = answer;
  if (state.mode === 'chat' && !state.view) render(body.scrollHeight - body.scrollTop - body.clientHeight < 48);
});
new ResizeObserver(() => resize()).observe(panel);
lucide.createIcons();
void api.settings().then(settings => { state.settings = settings; render(); }).catch(report);
render();
