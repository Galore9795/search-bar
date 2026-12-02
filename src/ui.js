'use strict';

const api = window.prism;
const el = id => document.getElementById(id);
const panel = el('prism');
const card = el('card');
const actionChip = el('action-chip');
const input = el('query');
const body = el('body');
const peekView = el('peek-view');
const peekContent = el('peek-content');
const peekHandle = el('peek-handle');
const cardHeader = el('card-header');
const cardClose = el('card-close');
const dragRegion = el('drag-region');
const headerPill = el('header-pill');
const headerPillText = el('header-pill-text');
const modelLaunch = el('model-launch');
const cardDock = el('card-dock');
const dockRefs = el('dock-refs');
const plusBtn = el('plus');
const plusMenu = el('plus-menu');
const sendBtn = el('send');
const clearBtn = el('clear');
const compactSuffix = el('compact-suffix');
const resizeGrip = el('resize-grip');

const material = new GlassMaterial(card, actionChip);
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const curve = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const spring = curve('--spring');
const springSoft = curve('--spring-soft');
const easeOut = curve('--ease-out');
const initial = { provider: 'codex', hasKey: false, keyring: false };

const presets = [
  { label: '查项目进度', detail: '已完成、在推进、还卡在哪里', text: '根据引用资料做一份项目进度速览。列出最近已确认的进展、当前在做的事、阻塞和下一步。每项关键结论标注附件名。' },
  { label: '汇总 Agent 产出', detail: '各自交付了什么，哪里还需要对齐', text: '按 Agent 汇总引用资料里的最新产出和交付物。标注证据来源，指出结论冲突或重复工作，并列出需要进一步对齐的事项。' },
  { label: '整理待办与交接', detail: '下一步、负责人和原始出处', text: '把引用资料整理成简短的待办与交接。按紧急程度列出可执行的下一步，有明确记录时写负责人和验收标准，附上对应资料名。' },
];

// Clean monochrome brand marks for top-right external app launcher
const BRAND_SVG = {
  codex: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M22.28 9.82a5.98 5.98 0 0 0-.52-4.91 6.05 6.05 0 0 0-6.51-2.9A6.07 6.07 0 0 0 4.98 4.18a5.98 5.98 0 0 0-4 2.9 6.05 6.05 0 0 0 .74 7.1 5.98 5.98 0 0 0 .51 4.91 6.05 6.05 0 0 0 6.51 2.9A5.98 5.98 0 0 0 13.26 24a6.06 6.06 0 0 0 5.77-4.21 5.99 5.99 0 0 0 4-2.9 6.06 6.06 0 0 0-.75-7.07zM13.26 22.43a4.48 4.48 0 0 1-2.88-1.04l.14-.08 4.78-2.76a.8.8 0 0 0 .39-.68v-6.74l2.02 1.17a.07.07 0 0 1 .04.05v5.58a4.5 4.5 0 0 1-4.49 4.5zm-9.66-4.13a4.47 4.47 0 0 1-.54-3.01l.14.09 4.78 2.76a.77.77 0 0 0 .78 0l5.84-3.37v2.33a.08.08 0 0 1-.03.06L9.74 19.95a4.5 4.5 0 0 1-6.14-1.65zM2.34 7.9a4.49 4.49 0 0 1 2.37-1.97V11.6a.77.77 0 0 0 .39.68l5.81 3.35-2.02 1.17a.08.08 0 0 1-.07 0l-4.83-2.79A4.5 4.5 0 0 1 2.34 7.9zm16.6 3.86-5.84-3.39 2.02-1.16a.08.08 0 0 1 .07 0l4.83 2.79a4.49 4.49 0 0 1-.68 8.1v-5.67a.79.79 0 0 0-.4-.67zm2.01-3.02-.14-.09-4.77-2.78a.78.78 0 0 0-.79 0L9.41 9.23V6.9a.07.07 0 0 1 .03-.06l4.83-2.79a4.5 4.5 0 0 1 6.68 4.66zM8.31 12.86l-2.02-1.16a.08.08 0 0 1-.04-.06V6.07a4.5 4.5 0 0 1 7.38-3.45l-.14.08L8.7 5.46a.8.8 0 0 0-.39.68zm1.1-2.37 2.6-1.5 2.6 1.5v3l-2.6 1.5-2.6-1.5z"/></svg>`,
  deepseek: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M19.8 6.4c-.6-.3-1.3.1-1.9.8-.5.6-1 1.4-1.3 2-.9-.9-2.3-1.6-4.1-1.7-2.9-.2-5.4 1.1-6.9 3.1-.5-.5-1.4-1.2-2.4-1.2-.5 0-.8.3-.7.8.2.8.8 1.6 1.6 2.1-.6.6-1.2 1.5-1.3 2.4-.1.5.2.8.7.7 1-.2 1.8-.9 2.3-1.5 1.1 2.6 3.8 4.5 7.3 4.5 4.6 0 7.7-2.8 8.2-6.8.2-1.8-.1-4.5-1.5-5.2zm-8.6 5.9c-.6 0-1.1-.5-1.1-1.1s.5-1.1 1.1-1.1 1.1.5 1.1 1.1-.5 1.1-1.1 1.1zm5.8 1.6c-.8 1.4-2.5 2.3-4.6 2.3-1.4 0-2.5-.3-3.4-.9.9.2 1.9.1 2.8-.2 1.4-.5 2.2-1.4 2.5-2.1.2-.4.7-.5 1.1-.3.8.4 1.5.7 1.6 1.2z"/></svg>`,
};

let state = {
  stage: 'compact', // 'compact' | 'peek' | 'card'
  mode: 'chat',
  view: '',
  menuOpen: false,
  settings: initial,
  project: null,
  attachments: [],
  history: [],
  contentSearch: false,
  openSources: {},
  customSize: null,
};

let actions = [];
let selected = -1;
let searching;
let projectRequest = 0;
let previewRequest = 0;
let searchRequest = 0;
let answerId = 0;
let lastSize = '';
let heightMotion = null;
let morphRaf = 0;
let bodyMotion = null;
let viewKey = '';
let instant = false;
let revealRequest = 0;
let panelMoving = true;
let peekDragStartY = null;
let cornerResize = null;
let cornerRaf = 0;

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
  if (state.stage !== 'card') state.stage = 'card';
  render();
}

function focusInput() {
  if (state.stage !== 'peek') input.focus({ preventScroll: true });
}

function select(index) {
  selected = index;
  for (let i = 0; i < actions.length; i++) actions[i].dataset.active = String(i === index);
  if (index >= 0) {
    actions[index]?.scrollIntoView({ block: 'nearest' });
    el('announcement').textContent = actions[index]?.querySelector('.row-title')?.textContent || '';
  }
}

const moving = () => !instant && !reducedMotion.matches;

function resize(force = false) {
  if ((heightMotion || cornerResize) && !force) return;
  const height = panel.offsetHeight;
  material.setStage(state.stage);
  const geometry = material.measure();
  const isExpanded = state.stage !== 'compact';
  // Keep live blur enabled even across size transitions; only disable while initial summon/dismiss transform runs.
  const stableCount = panelMoving ? 0 : geometry.length;
  const signature = JSON.stringify([height, isExpanded, state.stage, geometry, stableCount]);
  if (lastSize !== signature) {
    lastSize = signature;
    material.setGeometry(geometry, geometry.slice(0, stableCount));
    const ipcShapes = geometry.map(({ x, y, width, height: h, radius }) => ({ x, y, width, height: h, radius }));
    void api.resize(height, isExpanded, ipcShapes, stableCount);
  }
}

function stopHeightMotion() {
  if (morphRaf) {
    cancelAnimationFrame(morphRaf);
    morphRaf = 0;
  }
  if (!heightMotion) return;
  heightMotion.cancel();
  heightMotion = null;
  material.setMorphing(false);
  lastSize = '';
}

function morphCard(fromWidth, fromHeight) {
  const toWidth = card.offsetWidth;
  const toHeight = card.offsetHeight;
  if (!moving() || !fromHeight || (Math.abs(toHeight - fromHeight) < 3 && Math.abs(toWidth - fromWidth) < 3)) return;
  material.setMorphing(true);
  const duration = state.busy ? 180 : 240;
  const easing = easeOut;
  const motion = card.animate(
    [{ width: `${fromWidth}px`, height: `${fromHeight}px` }, { width: `${toWidth}px`, height: `${toHeight}px` }],
    { duration, easing, fill: 'backwards' },
  );
  heightMotion = motion;
  // Stream live animated geometry to GNOME's GPU live blur every frame (backpressure-coalesced in main.cjs).
  const tickLiveBlur = () => {
    morphRaf = 0;
    if (heightMotion !== motion || panelMoving) return;
    const geometry = material.measure();
    if (geometry.length) {
      const ipcShapes = geometry.map(({ x, y, width, height: h, radius }) => ({ x, y, width, height: h, radius }));
      api.liveRect(ipcShapes);
    }
    morphRaf = requestAnimationFrame(tickLiveBlur);
  };
  morphRaf = requestAnimationFrame(tickLiveBlur);
  motion.onfinish = () => {
    if (heightMotion !== motion) return;
    stopHeightMotion();
    resize(true);
  };
}

function clearCustomSize() {
  state.customSize = null;
  card.style.width = '';
  card.style.height = '';
  card.style.maxHeight = '';
  card.style.marginLeft = '';
  panel.style.alignItems = '';
}

function applyCustomSize() {
  if (state.stage === 'card' && state.customSize) {
    card.style.width = `${state.customSize.width}px`;
    card.style.height = `${state.customSize.height}px`;
    card.style.maxHeight = 'none';
  } else if (!cornerResize) {
    card.style.width = '';
    card.style.height = '';
    card.style.maxHeight = '';
  }
}

function setStage(nextStage) {
  const prevStage = state.stage;
  state.stage = nextStage;
  state.menuOpen = false;
  if (nextStage !== 'card') clearCustomSize();
  if (nextStage === 'compact') {
    state.view = '';
    state.notice = '';
  }
  selected = -1;
  // When expanding a single-turn answer from Peek, start at top so the summary paragraph stays anchored in place.
  const scrollToBottom = nextStage === 'card' && state.history.length > 2;
  render(scrollToBottom);
  if (nextStage === 'card' && prevStage === 'peek' && state.history.length <= 2) {
    body.scrollTop = 0;
  }
  if (nextStage !== 'peek') focusInput();
}

function setMode(mode) {
  state.mode = mode;
  if (mode === 'files') state.draftPreset = false;
  state.view = '';
  state.menuOpen = false;
  state.notice = '';
  state.results = null;
  selected = -1;
  setStage('card');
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
  state.menuOpen = false;
  state.stage = 'card';
  state.view = view;
  render();
}

function address(value) {
  try {
    const candidate = /^(?:[\w-]+\.)+(?:com|net|org|edu|gov|dev|app|ai|io|[a-z]{2})(?::\d+)?(?:[/#?][^\s]*)?$/i.test(value) ? `https://${value}` : value;
    const url = new URL(candidate);
    return ['https:', 'http:'].includes(url.protocol) ? url.href : null;
  } catch { return null; }
}

function stripInlineMarkdown(text) {
  return text
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '$1')
    .replace(/[`*_~]+/g, '')
    .replace(/^#+\s+/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

// Model-autonomous peek summary detector:
// - If the model starts directly with a code block, table, or list -> autoExpand to full card.
// - If the first paragraph is a concise summary/lead-in -> display in Peek bubble, with grabber when more content follows.
function splitPeekSummary(markdown) {
  const raw = (markdown || '').replace(/\r\n/g, '\n').trim();
  if (!raw) return { summary: '', hasMore: false, autoExpand: false };
  if (/^(```|~~~|\||#{1,4}\s|[-*+]\s|\d+\.\s)/.test(raw)) {
    return { summary: stripInlineMarkdown(raw), hasMore: true, autoExpand: true };
  }
  const splitIdx = raw.indexOf('\n\n');
  const firstRaw = splitIdx >= 0 ? raw.slice(0, splitIdx).trim() : raw;
  const restRaw = splitIdx >= 0 ? raw.slice(splitIdx + 2).trim() : '';
  const summary = stripInlineMarkdown(firstRaw);
  const autoExpand = (!restRaw && summary.length > 165) || firstRaw.includes('```') || firstRaw.includes('\n|');
  return {
    summary,
    hasMore: Boolean(restRaw) || summary.length > 96,
    autoExpand,
  };
}

function extractSources(turn) {
  const list = [];
  const seen = new Set();
  for (const ref of turn.refs || []) {
    if (seen.has(ref.path)) continue;
    seen.add(ref.path);
    list.push({
      kind: 'file',
      label: ref.agent ? `${ref.agent} / ${ref.name}` : ref.name,
      sub: '本地文件',
      ref,
    });
  }
  const content = turn.content || '';
  const mdLinkRe = /\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g;
  let match;
  while ((match = mdLinkRe.exec(content)) !== null) {
    const href = match[2];
    try {
      const host = new URL(href).hostname.replace(/^www\./, '');
      const key = `web:${href}`;
      if (seen.has(key)) continue;
      seen.add(key);
      list.push({ kind: 'web', label: host, sub: match[1].slice(0, 36), href });
    } catch { /* ignore invalid */ }
  }
  const bareRe = /(?<![(\w])(https?:\/\/[^\s)<>]+)/g;
  while ((match = bareRe.exec(content)) !== null) {
    const href = match[1].replace(/[.,;!?]+$/, '');
    try {
      const host = new URL(href).hostname.replace(/^www\./, '');
      const key = `web:${href}`;
      if (seen.has(key)) continue;
      seen.add(key);
      list.push({ kind: 'web', label: host, sub: '网页来源', href });
    } catch { /* ignore */ }
  }
  return list;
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
    const remove = button('', 'x', () => toggleAttach(item), 'ref-remove');
    remove.setAttribute('aria-label', `移除引用 ${item.name}`);
    pill.append(remove);
  }
  return pill;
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
  if (!state.context.docs.length && !state.context.agents.some(agent => agent.files.length)) {
    body.append(node('p', 'empty', '这个目录里暂未发现状态文档或 Agent 产出。你也可以在「本地文件」里选取引用。'));
  }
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
  links.append(
    button('打开原文件', '', () => api.open('file', item.path)),
    button('所在目录', '', () => api.open('reveal', item.path)),
    button('复制路径', '', async () => { await api.copy(item.path); el('announcement').textContent = '已复制路径'; }),
  );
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
  body.append(heading('模型设置'));
  const options = node('div', 'rows');
  const saveProvider = async provider => {
    state.settings = await api['save-settings'](provider, '');
    if (provider === 'codex' || state.settings.hasKey) { showView(''); focusInput(); }
    else { render(); el('api-key')?.focus(); }
  };
  options.append(row('Codex · Luna', 'GPT-6 Luna Max · Fast 1.5×', () => saveProvider('codex'), state.settings.provider === 'codex' ? '当前' : ''));
  options.append(row('DeepSeek · Flash', state.settings.hasKey ? '已配置 API Key · 关联 DSH Next' : '需要 API Key · 关联 DSH Next', () => saveProvider('deepseek'), state.settings.provider === 'deepseek' ? '当前' : ''));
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
  const ctrls = node('div', 'actions');
  ctrls.append(button('保存密钥', '', saveKey, 'action primary'));
  fields.append(label, node('span', 'row-detail', state.settings.keyring ? '密钥保存到本机加密存储。' : '桌面密钥环不可用，密钥仅在本次运行中使用。'), ctrls);
  body.append(fields);
}

async function openNotes() {
  showView('notes');
  if (state.noteDraft == null) state.noteDraft = await api.notes();
  if (state.view === 'notes') render();
}

function renderNotes() {
  body.append(heading('本机记事本'));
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
  for (const item of files.slice(0, state.mode === 'files' ? 16 : 5)) {
    list.append(row(item.name, item.detail, () => preview(item), state.mode === 'chat' ? '文件' : ''));
  }
  if (state.mode === 'chat') {
    for (const item of apps.slice(0, 3)) {
      list.append(row(item.name, item.generic || '', () => api.open('app', item.id), '应用'));
    }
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
  const singleTurn = state.history.length <= 2;
  state.history.forEach((turn, idx) => {
    const wrap = node('article', `turn ${turn.role}`);
    // On a single Q&A expanded from the compact/peek pill, keep the card clean starting directly with the answer (like Image 3).
    if (turn.role === 'user' && idx === 0 && singleTurn && !turn.refs?.length) {
      wrap.classList.add('is-implicit');
    }
    const message = node('div', 'message');
    if (turn.role === 'user') {
      message.textContent = turn.content;
    } else if (turn.content) {
      message.innerHTML = DOMPurify.sanitize(marked.parse(turn.content), {
        ALLOWED_TAGS: ['a', 'p', 'br', 'strong', 'b', 'em', 'i', 'ol', 'ul', 'li', 'code', 'pre', 'blockquote', 'h1', 'h2', 'h3', 'h4', 'table', 'thead', 'tbody', 'tr', 'td', 'th', 'hr'],
        ALLOWED_ATTR: ['href'],
      });
    } else {
      message.textContent = turn.pending ? '正在生成…' : '';
    }
    wrap.append(message);
    if (turn.error) wrap.append(node('p', 'notice error', turn.error));

    if (turn.role === 'assistant') {
      const srcItems = extractSources(turn);
      if (!turn.pending && srcItems.length) {
        const srcWrap = node('div', 'sources-wrap');
        const first = srcItems[0];
        const pill = node('button', 'source-pill');
        pill.type = 'button';
        pill.append(node('span', '', first.label));
        if (srcItems.length > 1) pill.append(node('span', 'source-pill-count', `+${srcItems.length - 1}`));
        const expandedDrawer = Boolean(state.openSources[turn.id]);
        pill.setAttribute('aria-expanded', String(expandedDrawer));
        pill.addEventListener('click', () => {
          state.openSources[turn.id] = !state.openSources[turn.id];
          render();
        });
        srcWrap.append(pill);
        if (expandedDrawer) {
          const drawer = node('div', 'source-drawer');
          for (const item of srcItems) {
            const btn = node('button', 'source-drawer-item');
            btn.type = 'button';
            btn.append(node('span', '', item.label), node('span', '', item.sub));
            btn.addEventListener('click', () => {
              if (item.kind === 'file') void preview(item.ref).catch(report);
              else void api.open('web', item.href).catch(report);
            });
            drawer.append(btn);
          }
          srcWrap.append(drawer);
        }
        wrap.append(srcWrap);
      }

      if (turn.pending) {
        const footer = node('div', 'turn-footer');
        footer.append(button('停止生成', 'square', () => api.stop(), 'small-action'));
        wrap.append(footer);
      } else if (turn.content) {
        const footer = node('div', 'turn-footer');
        const copyBtn = button('', turn.copied ? 'check' : 'copy', async () => {
          await api.copy(turn.content);
          turn.copied = true;
          el('announcement').textContent = '已复制回复';
          render();
          setTimeout(() => { turn.copied = false; render(); }, 1500);
        }, `turn-icon-btn${turn.copied ? ' is-done' : ''}`);
        copyBtn.title = turn.copied ? '已复制' : '复制回复';
        copyBtn.setAttribute('aria-label', copyBtn.title);

        const noteBtn = button('', turn.saved ? 'bookmark-check' : 'bookmark-plus', async () => {
          if (turn.saved) return openNotes();
          const entry = `## ${new Date().toLocaleString('zh-CN')}\n\n${turn.content}`;
          await api['save-notes'](entry, true);
          state.noteDraft = state.notesDirty ? `${state.noteDraft.trimEnd()}\n\n${entry}`.trimStart() : null;
          turn.saved = true;
          el('announcement').textContent = '已写入本机记事本';
          render();
        }, `turn-icon-btn${turn.saved ? ' is-done' : ''}`);
        noteBtn.title = turn.saved ? '已在记事本中，点击打开' : '记一笔到记事本';
        noteBtn.setAttribute('aria-label', noteBtn.title);

        footer.append(copyBtn, noteBtn);
        if (idx === state.history.length - 1 && !state.busy) {
          const resetBtn = button('', 'square-pen', resetChat, 'turn-icon-btn');
          resetBtn.title = '开启新对话';
          resetBtn.setAttribute('aria-label', '开启新对话');
          footer.append(resetBtn);
        }
        wrap.append(footer);
      }
    }
    body.append(wrap);
  });
}

function renderChat() {
  if (state.history.length) renderConversation();
  if (state.commits?.length) body.append(node('p', 'notice', `随问题发送 ${state.commits.length} 条 Git 提交`));
  const query = input.value.trim();
  if (state.draftPreset) return;
  if (query && !state.history.length) {
    const group = node('div', 'rows');
    group.append(row('直接提问', query, send, '对话'));
    body.append(group);
    renderResults(query);
  } else if (query && address(query)) {
    renderResults(query);
  } else if (!state.history.length) {
    body.append(heading('快捷提示词'));
    const group = node('div', 'rows');
    presets.forEach((preset, index) => group.append(row(preset.label, preset.detail, () => configureProject(index))));
    body.append(group);
  }
}

function renderDockRefs() {
  dockRefs.replaceChildren();
  const visible = state.stage === 'card' && state.attachments.length > 0 && !state.view;
  dockRefs.hidden = !visible;
  card.classList.toggle('has-dock-refs', visible);
  if (!visible) return;
  for (const item of state.attachments) dockRefs.append(reference(item, true));
  lucide.createIcons({ root: dockRefs });
}

function updateActionChip() {
  if (state.stage !== 'compact') {
    actionChip.hidden = true;
    return;
  }
  const query = input.value.trim();
  const url = query ? address(query) : null;
  const files = state.results?.files || [];
  const apps = state.results?.apps || [];
  const total = files.length + apps.length;
  if (!query || (!url && !total)) {
    actionChip.hidden = true;
    return;
  }
  actionChip.hidden = false;
  if (url) {
    el('action-chip-label').textContent = `打开网页 · ${new URL(url).hostname.replace(/^www\./, '')}`;
  } else if (total === 1) {
    const only = files[0] || apps[0];
    el('action-chip-label').textContent = `Show Results · ${only.name}`;
  } else {
    el('action-chip-label').textContent = `Show Results (${total})`;
  }
}

function updateModelLauncher() {
  const isDeepSeek = state.settings.provider === 'deepseek';
  const targetIcon = isDeepSeek ? 'deepseek' : 'codex';
  if (modelLaunch.dataset.brand !== targetIcon) {
    modelLaunch.dataset.brand = targetIcon;
    modelLaunch.innerHTML = BRAND_SVG[targetIcon];
  }
  const label = isDeepSeek ? '打开 DeepSeek Harness' : '打开 ChatGPT';
  modelLaunch.title = label;
  modelLaunch.setAttribute('aria-label', label);
}

function updateHeader() {
  const inCard = state.stage === 'card';
  cardHeader.hidden = !inCard;
  if (!inCard) return;

  // Top-left button: back arrow in subviews, close X in main chat/files.
  const isBack = Boolean(state.view);
  if (cardClose.dataset.mode !== (isBack ? 'back' : 'close')) {
    cardClose.dataset.mode = isBack ? 'back' : 'close';
    cardClose.replaceChildren(icon(isBack ? 'arrow-left' : 'x'));
    lucide.createIcons({ root: cardClose });
  }
  cardClose.setAttribute('aria-label', isBack ? '返回上一层' : '关闭');
  cardClose.title = isBack ? '返回' : '收起';

  // Center pill: completely empty in normal chat (pure drag region), subtle pill when scoped or in files/subview.
  let pillLabel = '';
  let accent = false;
  if (state.view === 'settings') pillLabel = '模型设置';
  else if (state.view === 'notes') pillLabel = '本机记事本';
  else if (state.view === 'projects') pillLabel = '项目来源';
  else if (state.view === 'sources') { pillLabel = state.project?.name || '项目来源'; accent = true; }
  else if (state.view === 'preview') pillLabel = state.preview?.item?.name || '文件预览';
  else if (state.mode === 'files') pillLabel = state.contentSearch ? '文件 · 按内容' : '本地文件';
  else if (state.project) { pillLabel = state.project.name; accent = true; }

  headerPill.hidden = !pillLabel;
  headerPill.classList.toggle('is-accent', accent);
  if (pillLabel) headerPillText.textContent = pillLabel;

  updateModelLauncher();
}

function updatePeek() {
  const inPeek = state.stage === 'peek';
  peekView.hidden = !inPeek;
  if (!inPeek) return;
  const last = [...state.history].reverse().find(turn => turn.role === 'assistant');
  if (!last) {
    peekContent.textContent = '';
    return;
  }
  if (last.error) {
    peekContent.classList.remove('is-thinking');
    peekContent.textContent = last.error;
    peekHandle.classList.remove('is-subtle');
    return;
  }
  if (!last.content) {
    peekContent.classList.add('is-thinking');
    peekContent.textContent = '正在思考…';
    peekHandle.classList.add('is-subtle');
    return;
  }
  const { summary, hasMore } = splitPeekSummary(last.content);
  peekContent.classList.remove('is-thinking');
  peekContent.textContent = summary;
  peekHandle.classList.toggle('is-subtle', !hasMore && !last.pending);
}

function updateDock() {
  const inPeek = state.stage === 'peek';
  const inCard = state.stage === 'card';
  const inCompact = state.stage === 'compact';
  cardDock.hidden = inPeek;
  resizeGrip.hidden = !inCard;
  plusBtn.hidden = !inCard;
  plusBtn.setAttribute('aria-expanded', String(state.menuOpen));
  plusMenu.hidden = !(inCard && state.menuOpen);

  const hasText = Boolean(input.value);
  const hasTrimmed = Boolean(input.value.trim());
  clearBtn.hidden = !(inCard && hasText);
  compactSuffix.hidden = !(inCompact && hasTrimmed && input.value.length <= 36);

  // Right dock button in card stage: Stop while busy, Send when typing, New/Files shortcut when idle.
  sendBtn.hidden = !inCard;
  if (inCard) {
    let mode = 'idle';
    if (state.busy) mode = 'stop';
    else if (hasTrimmed && !state.view) mode = 'send';
    if (sendBtn.dataset.mode !== mode) {
      sendBtn.dataset.mode = mode;
      sendBtn.replaceChildren(icon(mode === 'stop' ? 'square' : mode === 'send' ? 'arrow-up' : 'sparkles'));
      lucide.createIcons({ root: sendBtn });
    }
    sendBtn.classList.toggle('is-send', mode === 'send');
    sendBtn.classList.toggle('is-stop', mode === 'stop');
    sendBtn.type = mode === 'send' ? 'submit' : 'button';
    sendBtn.setAttribute('aria-label', mode === 'stop' ? '停止生成' : mode === 'send' ? '发送消息' : '打开工具');
    sendBtn.title = sendBtn.getAttribute('aria-label');
  }

  // Update plus menu badges & model labels
  el('badge-chat').hidden = state.mode !== 'chat' || Boolean(state.view);
  el('badge-files').hidden = state.mode !== 'files' || Boolean(state.view);
  el('menu-scope-name').textContent = state.project?.name || '项目来源';
  el('badge-scope').hidden = !state.project;
  el('menu-new').hidden = !state.history.length || state.busy;
  el('model-name').textContent = state.settings.provider === 'deepseek' ? 'DeepSeek · Flash' : 'Codex · Luna';
  el('model-detail').textContent = state.settings.provider === 'deepseek' ? 'DSH Next' : 'Max · 1.5×';

  input.placeholder = inCompact
    ? 'Ask Prism'
    : state.mode === 'files'
      ? '搜索本地文件…'
      : state.history.length
        ? 'Ask Prism'
        : '问点什么，或搜索本地文件…';
}

function render(scroll = false) {
  const fromWidth = card.offsetWidth;
  const fromHeight = card.offsetHeight;
  stopHeightMotion();
  const oldScroll = body.scrollTop;
  actions = [];

  panel.dataset.stage = state.stage;
  applyCustomSize();
  updateHeader();
  updatePeek();
  updateDock();
  renderDockRefs();
  updateActionChip();

  const inCard = state.stage === 'card';
  body.hidden = !inCard;
  if (inCard) {
    body.replaceChildren();
    if (state.notice) body.append(node('p', 'notice error', state.notice));
    if (state.view === 'settings') renderSettings();
    else if (state.view === 'notes') renderNotes();
    else if (state.view === 'projects') renderProjects();
    else if (state.view === 'sources') renderSources();
    else if (state.view === 'preview') renderPreview();
    else if (state.mode === 'files') renderResults(input.value.trim());
    else renderChat();
    lucide.createIcons({ root: body });
    body.scrollTop = scroll ? body.scrollHeight : oldScroll;
    if (actions.length && selected >= 0) select(Math.min(selected, actions.length - 1));
  }

  const key = `${state.stage}|${state.mode}|${state.view}`;
  if (key !== viewKey && moving()) {
    if (inCard) {
      bodyMotion?.cancel();
      bodyMotion = body.animate(
        [{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }],
        { duration: 200, easing: easeOut },
      );
    }
    morphCard(fromWidth, fromHeight);
  } else if (inCard && fromHeight) {
    morphCard(fromWidth, fromHeight);
  }

  resize();
  viewKey = key;
}

async function resetChat() {
  await api['reset-chat']();
  state.history = [];
  state.attachments = [];
  state.commits = [];
  state.draftPreset = false;
  state.openSources = {};
  state.menuOpen = false;
  input.value = '';
  state.mode = 'chat';
  state.view = '';
  render();
  focusInput();
}

async function send() {
  const text = input.value.trim();
  if (!text || state.busy) return;
  if (state.settings.provider === 'deepseek' && !state.settings.hasKey) {
    showView('settings');
    el('api-key')?.focus();
    return;
  }
  const fromCompact = state.stage === 'compact';
  const id = ++answerId;
  const refs = [...state.attachments];
  const commits = state.commits;
  const user = { role: 'user', content: text, refs };
  const assistant = { role: 'assistant', content: '', provider: el('model-name').textContent, pending: true, id };
  state.history.push(user, assistant);
  state.busy = true;
  state.notice = '';
  state.menuOpen = false;
  state.attachments = [];
  state.commits = [];
  state.draftPreset = false;
  state.view = '';
  input.value = '';
  selected = -1;
  // First question from compact pill enters Peek summary bubble; follow-ups stay in Card.
  state.stage = fromCompact ? 'peek' : 'card';
  render(true);
  if (state.stage === 'card') focusInput();
  try {
    const answer = await api.ask({ id, message: text, attachments: refs.map(item => item.path), commits });
    if (answer === null) assistant.error = '已停止生成。';
    else assistant.content = answer;
    if (state.stage === 'peek' && assistant.content) {
      const parsed = splitPeekSummary(assistant.content);
      if (parsed.autoExpand) state.stage = 'card';
    }
  } catch (error) {
    assistant.error = error.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '');
    if (state.stage === 'peek') state.stage = 'card';
    if (!input.value) {
      input.value = text;
      state.attachments = [...refs];
      state.commits = commits;
    }
  } finally {
    assistant.pending = false;
    state.busy = false;
    render(true);
    if (state.stage === 'card') focusInput();
  }
}

function collapseOrHide() {
  if (state.menuOpen) { state.menuOpen = false; render(); focusInput(); }
  else if (state.view === 'preview') { showView(state.preview.previous); focusInput(); }
  else if (state.view) { showView(''); focusInput(); }
  else if (state.stage === 'card') setStage('compact');
  else if (state.stage === 'peek') setStage('compact');
  else void api.hide();
}

// Form submission
el('composer').addEventListener('submit', event => {
  event.preventDefault();
  const query = input.value.trim();
  if (state.stage === 'compact') {
    const url = query ? address(query) : null;
    if (url) { void api.open('web', url).catch(report); return; }
    if (query) { void send().catch(report); return; }
    setStage('card');
    return;
  }
  if (selected >= 0) actions[selected]?.click();
  else if (state.view || state.mode === 'files') actions[0]?.click();
  else if (query) void send().catch(report);
  else actions[0]?.click();
});

input.addEventListener('input', () => {
  state.view = '';
  state.notice = '';
  state.menuOpen = false;
  state.results = null;
  state.searchPending = Boolean(input.value.trim());
  selected = -1;
  if (!input.value) state.draftPreset = false;
  render();
  scheduleSearch();
});

document.addEventListener('keydown', event => {
  if (event.isComposing || event.keyCode === 229) return;
  if (event.key === 'Escape') {
    event.preventDefault();
    collapseOrHide();
    return;
  }
  if (state.stage === 'peek') {
    if (event.key === 'ArrowDown' || event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      setStage('card');
    } else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      setStage('card');
      focusInput();
    }
    return;
  }
  if (document.activeElement !== input) return;
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault();
    if (state.stage === 'compact') {
      setStage('card');
      scheduleSearch();
      return;
    }
    if (actions.length) {
      select(selected < 0
        ? (event.key === 'ArrowDown' ? 0 : actions.length - 1)
        : (selected + (event.key === 'ArrowDown' ? 1 : -1) + actions.length) % actions.length);
    }
  }
});

// Clicking outside the compact pill dismisses Prism; clicking outside plus-menu closes it.
document.body.addEventListener('pointerdown', event => {
  if (state.menuOpen && !plusMenu.contains(event.target) && !plusBtn.contains(event.target)) {
    state.menuOpen = false;
    render();
  }
  if (state.stage === 'compact' && !card.contains(event.target) && !actionChip.contains(event.target)) {
    void api.hide();
  }
});

// Stage 1 detached Show Results pill
actionChip.addEventListener('click', () => {
  const query = input.value.trim();
  const url = query ? address(query) : null;
  if (url && !(state.results?.files?.length || state.results?.apps?.length)) {
    void api.open('web', url).catch(report);
    return;
  }
  setStage('card');
  scheduleSearch();
});

// Stage 2 Peek bubble expand on click or downward drag on grabber
peekContent.addEventListener('click', () => setStage('card'));
peekHandle.addEventListener('click', () => setStage('card'));
peekHandle.addEventListener('pointerdown', event => {
  if (event.button !== 0) return;
  peekDragStartY = event.clientY;
  peekHandle.setPointerCapture(event.pointerId);
});
peekHandle.addEventListener('pointermove', event => {
  if (peekDragStartY === null) return;
  if (event.clientY - peekDragStartY > 12) {
    peekDragStartY = null;
    setStage('card');
  }
});
peekHandle.addEventListener('pointerup', () => { peekDragStartY = null; });
peekHandle.addEventListener('pointercancel', () => { peekDragStartY = null; });

// Stage 3 native Mutter free-floating window drag on top header drag-region
dragRegion.addEventListener('pointerdown', event => {
  if (event.button !== 0 || headerPill.contains(event.target)) return;
  event.preventDefault();
  api.dragStart();
});

// Proximity reveal for the bottom-right iPadOS curved white arc resize handle
card.addEventListener('pointermove', event => {
  if (state.stage !== 'card' || cornerResize) return;
  const rect = card.getBoundingClientRect();
  const dx = rect.right - event.clientX;
  const dy = rect.bottom - event.clientY;
  const near = dx >= -6 && dy >= -6 && Math.hypot(Math.max(0, dx), Math.max(0, dy)) <= 56;
  card.classList.toggle('near-resize', near);
});
card.addEventListener('pointerleave', () => {
  if (!cornerResize) card.classList.remove('near-resize');
});

// Stage 3 bottom-right corner only free-resize gesture (runs at full monitor Hz with live GPU blur sync)
resizeGrip.addEventListener('pointerdown', event => {
  if (event.button !== 0 || state.stage !== 'card') return;
  event.preventDefault();
  event.stopPropagation();
  stopHeightMotion();
  const measured = material.measure()[0];
  const leftOffset = measured ? measured.x : 54;
  const bodyPadLeft = parseFloat(getComputedStyle(document.body).paddingLeft) || 36;
  const startW = card.offsetWidth;
  const startH = card.offsetHeight;
  panel.style.alignItems = 'flex-start';
  card.style.marginLeft = `${Math.max(0, leftOffset - bodyPadLeft)}px`;
  card.style.width = `${startW}px`;
  card.style.height = `${startH}px`;
  card.style.maxHeight = 'none';
  card.classList.add('is-corner-resizing');
  material.setMorphing(true);
  cornerResize = {
    startX: event.clientX,
    startY: event.clientY,
    startW,
    startH,
    leftOffset,
    maxW: 960,
    maxH: 900,
  };
  resizeGrip.setPointerCapture(event.pointerId);
  void api.cornerResizeStart(leftOffset).then(limits => {
    if (cornerResize && limits) {
      cornerResize.maxW = limits.maxCardWidth;
      cornerResize.maxH = limits.maxCardHeight;
    }
  });
});

resizeGrip.addEventListener('pointermove', event => {
  if (!cornerResize) return;
  const nextW = Math.round(Math.min(cornerResize.maxW, Math.max(320, cornerResize.startW + (event.clientX - cornerResize.startX))));
  const nextH = Math.round(Math.min(cornerResize.maxH, Math.max(220, cornerResize.startH + (event.clientY - cornerResize.startY))));
  card.style.width = `${nextW}px`;
  card.style.height = `${nextH}px`;
  if (!cornerRaf) {
    cornerRaf = requestAnimationFrame(() => {
      cornerRaf = 0;
      if (!cornerResize) return;
      const geometry = material.measure();
      if (geometry.length) {
        api.liveRect(geometry.map(({ x, y, width, height, radius }) => ({ x, y, width, height, radius })));
      }
    });
  }
});

const finishCornerResize = async () => {
  if (!cornerResize) return;
  const { leftOffset } = cornerResize;
  cornerResize = null;
  if (cornerRaf) { cancelAnimationFrame(cornerRaf); cornerRaf = 0; }
  const finalW = card.offsetWidth;
  const finalH = card.offsetHeight;
  card.classList.remove('is-corner-resizing', 'near-resize');
  state.customSize = { width: finalW, height: finalH };
  await api.cornerResizeEnd({ width: finalW, height: finalH, leftOffset });
  panel.style.alignItems = '';
  card.style.marginLeft = '';
  material.setMorphing(false);
  lastSize = '';
  resize(true);
};
resizeGrip.addEventListener('pointerup', () => { void finishCornerResize(); });
resizeGrip.addEventListener('pointercancel', () => { void finishCornerResize(); });

// Top header buttons
cardClose.addEventListener('click', () => {
  if (state.view) collapseOrHide();
  else void api.hide();
});
headerPill.addEventListener('click', () => {
  if (state.mode === 'files' && !state.view) {
    state.contentSearch = !state.contentSearch;
    state.results = null;
    render();
    scheduleSearch();
    focusInput();
  } else if (state.project && !state.view) {
    void loadProject(state.project, null).catch(report);
  }
});
modelLaunch.addEventListener('click', () => {
  void api['open-model-app']().catch(report);
});

// Bottom dock & "+" menu controls
plusBtn.addEventListener('click', () => {
  state.menuOpen = !state.menuOpen;
  render();
});
clearBtn.addEventListener('click', () => {
  state.draftPreset = false;
  setQuery('');
  focusInput();
});
sendBtn.addEventListener('click', () => {
  if (state.busy) {
    void api.stop();
  } else if (sendBtn.dataset.mode === 'idle') {
    state.menuOpen = !state.menuOpen;
    render();
  }
});

el('menu-chat').addEventListener('click', () => setMode('chat'));
el('menu-files').addEventListener('click', () => setMode('files'));
el('menu-scope').addEventListener('click', () => {
  state.menuOpen = false;
  void (state.project ? loadProject(state.project, null) : configureProject()).catch(report);
});
el('menu-presets').addEventListener('click', () => {
  state.menuOpen = false;
  state.view = '';
  state.mode = 'chat';
  if (state.history.length) void resetChat().catch(report);
  else render();
  focusInput();
});
el('menu-notes').addEventListener('click', () => {
  state.menuOpen = false;
  void openNotes().catch(report);
});
el('menu-new').addEventListener('click', () => {
  void resetChat().catch(report);
});
el('menu-model').addEventListener('click', () => {
  state.menuOpen = false;
  showView(state.view === 'settings' ? '' : 'settings');
});

// Markdown link interception inside card body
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

// Main-process lifecycle events
let backdropReady = Promise.resolve();
api.onSummon((height, backdrop) => {
  revealRequest++;
  panelMoving = true;
  panel.classList.add('is-away');
  document.documentElement.style.setProperty('--height-cap', `${height}px`);
  backdropReady = material.setBackdrop(backdrop);
  instant = true;
  panel.classList.add('is-instant');
  try {
    clearCustomSize();
    state.menuOpen = false;
    state.stage = 'compact';
    state.view = '';
    state.notice = '';
    selected = -1;
    render();
  } finally {
    instant = false;
    panel.classList.remove('is-instant');
  }
  viewKey = '';
  lastSize = '';
  resize(true);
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
  await Promise.race([backdropReady, new Promise(resolve => setTimeout(resolve, 90))]);
  if (request !== revealRequest) return;
  focusInput();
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
  stopHeightMotion();
  panel.classList.add('is-away');
  resize(true);
});
api.onAnswer((id, answer) => {
  const current = state.history.at(-1);
  if (current?.id !== id || !current.pending) return;
  current.content = answer;
  if (state.stage === 'peek') {
    const parsed = splitPeekSummary(answer);
    if (parsed.autoExpand) {
      state.stage = 'card';
      render(true);
      focusInput();
      return;
    }
    updatePeek();
    resize();
    return;
  }
  if (state.stage === 'card' && state.mode === 'chat' && !state.view) {
    render(body.scrollHeight - body.scrollTop - body.clientHeight < 52);
  }
});

new ResizeObserver(() => resize()).observe(card);
new ResizeObserver(() => resize()).observe(actionChip);
lucide.createIcons();
void api.settings().then(settings => { state.settings = settings; render(); }).catch(report);
render();
