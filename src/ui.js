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
const headerPillMain = el('header-pill-main');
const headerPillText = el('header-pill-text');
const headerPillClose = el('header-pill-close');
const modelLaunch = el('model-launch');
const cardDock = el('card-dock');
const dockRefs = el('dock-refs');
const plusBtn = el('plus');
const plusMenu = el('plus-menu');
const sendBtn = el('send');
const clearBtn = el('clear');
const compactSuffix = el('compact-suffix');
const voicePill = el('voice-pill');
const voicePillText = el('voice-pill-text');

const material = new GlassMaterial(card, actionChip);
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const curve = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const spring = curve('--spring');
const springSoft = curve('--spring-soft');
const easeOut = curve('--ease-out');
const initial = { provider: 'codex', codexEffort: 'max', geminiThinking: 'medium', hasKey: false, keyring: false };

const presets = [
  { label: '查项目进度', detail: '已完成、在推进、还卡在哪里', text: '根据引用资料做一份项目进度速览。列出最近已确认的进展、当前在做的事、阻塞和下一步。每项关键结论标注附件名。' },
  { label: '汇总 Agent 产出', detail: '各自交付了什么，哪里还需要对齐', text: '按 Agent 汇总引用资料里的最新产出和交付物。标注证据来源，指出结论冲突或重复工作，并列出需要进一步对齐的事项。' },
  { label: '整理待办与交接', detail: '下一步、负责人和原始出处', text: '把引用资料整理成简短的待办与交接。按紧急程度列出可执行的下一步，有明确记录时写负责人和验收标准，附上对应资料名。' },
];

// Monochrome brand marks matching CrossPet's agent launcher icons (Simple Icons CC0)
const BRAND_SVG = {
  codex: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22.2819 9.8211a5.9847 5.9847 0 0 0-.5157-4.9108 6.0462 6.0462 0 0 0-6.5098-2.9A6.0651 6.0651 0 0 0 4.9807 4.1818a5.9847 5.9847 0 0 0-3.9977 2.9 6.0462 6.0462 0 0 0 .7427 7.0966 5.98 5.98 0 0 0 .511 4.9107 6.051 6.051 0 0 0 6.5146 2.9001A5.9847 5.9847 0 0 0 13.2599 24a6.0557 6.0557 0 0 0 5.7718-4.2058 5.9894 5.9894 0 0 0 3.9977-2.9001 6.0557 6.0557 0 0 0-.7475-7.0729zm-9.022 12.6081a4.4755 4.4755 0 0 1-2.8764-1.0408l.1419-.0804 4.7783-2.7582a.7948.7948 0 0 0 .3927-.6813v-6.7369l2.02 1.1686a.071.071 0 0 1 .038.052v5.5826a4.504 4.504 0 0 1-4.4945 4.4944zm-9.6607-4.1254a4.4708 4.4708 0 0 1-.5346-3.0137l.142.0852 4.783 2.7582a.7712.7712 0 0 0 .7806 0l5.8428-3.3685v2.3324a.0804.0804 0 0 1-.0332.0615L9.74 19.9502a4.4992 4.4992 0 0 1-6.1408-1.6464zM2.3408 7.8956a4.485 4.485 0 0 1 2.3655-1.9728V11.6a.7664.7664 0 0 0 .3879.6765l5.8144 3.3543-2.0201 1.1685a.0757.0757 0 0 1-.071 0l-4.8303-2.7865A4.504 4.504 0 0 1 2.3408 7.872zm16.5963 3.8558L13.1038 8.364 15.1192 7.2a.0757.0757 0 0 1 .071 0l4.8303 2.7913a4.4944 4.4944 0 0 1-.6765 8.1042v-5.6772a.79.79 0 0 0-.407-.667zm2.0107-3.0231l-.142-.0852-4.7735-2.7818a.7759.7759 0 0 0-.7854 0L9.409 9.2297V6.8974a.0662.0662 0 0 1 .0284-.0615l4.8303-2.7866a4.4992 4.4992 0 0 1 6.6802 4.66zM8.3065 12.863l-2.02-1.1638a.0804.0804 0 0 1-.038-.0567V6.0742a4.4992 4.4992 0 0 1 7.3757-3.4537l-.142.0805L8.704 5.459a.7948.7948 0 0 0-.3927.6813zm1.0976-2.3654l2.602-1.4998 2.6069 1.4998v2.9994l-2.5974 1.4997-2.6067-1.4997Z"/></svg>`,
  gemini: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2.5C13.1 8.4 15.6 10.9 21.5 12C15.6 13.1 13.1 15.6 12 21.5C10.9 15.6 8.4 13.1 2.5 12C8.4 10.9 10.9 8.4 12 2.5Z"/></svg>`,
  deepseek: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M23.748 4.651c-.254-.124-.364.113-.512.233-.051.04-.094.09-.137.137-.372.397-.806.657-1.373.626-.829-.046-1.537.214-2.163.848-.133-.782-.575-1.248-1.247-1.548-.352-.155-.708-.311-.955-.65-.172-.24-.219-.509-.305-.774-.055-.16-.11-.323-.293-.35-.2-.031-.278.136-.356.276-.313.572-.434 1.202-.422 1.84.027 1.436.633 2.58 1.838 3.393.137.094.172.187.129.323-.082.28-.18.553-.266.833-.055.179-.137.218-.328.14a5.5 5.5 0 0 1-1.737-1.179c-.857-.828-1.631-1.743-2.597-2.46a12 12 0 0 0-.689-.47c-.985-.957.13-1.743.387-1.836.27-.098.094-.433-.778-.428-.872.003-1.67.295-2.687.685a3 3 0 0 1-.465.136 9.6 9.6 0 0 0-2.883-.101c-1.885.21-3.39 1.1-4.497 2.622C.082 8.776-.231 10.854.152 13.02c.403 2.284 1.568 4.175 3.36 5.653 1.857 1.533 3.997 2.284 6.438 2.14 1.482-.085 3.132-.284 4.994-1.86.47.234.962.328 1.78.398.629.058 1.235-.031 1.705-.129.735-.155.684-.836.418-.961-2.155-1.004-1.682-.595-2.112-.926 1.095-1.295 2.768-3.598 3.284-6.733.05-.346.115-.834.108-1.114-.004-.171.035-.238.23-.257a4.2 4.2 0 0 0 1.545-.475c1.397-.763 1.96-2.016 2.093-3.517.02-.23-.004-.467-.247-.588M11.58 18.168c-2.088-1.642-3.101-2.183-3.52-2.16-.39.024-.32.472-.234.763.09.288.207.487.371.74.114.167.192.416-.113.603-.673.416-1.842-.14-1.897-.168-1.361-.801-2.5-1.86-3.301-3.306-.775-1.393-1.225-2.888-1.299-4.482-.02-.385.094-.522.477-.592a4.7 4.7 0 0 1 1.53-.038c2.131.311 3.946 1.264 5.467 2.774.868.86 1.525 1.887 2.202 2.89.72 1.066 1.494 2.082 2.48 2.915.348.291.626.513.892.677-.802.09-2.14.109-3.055-.615zm1.001-6.44a.306.306 0 0 1 .415-.287.3.3 0 0 1 .113.074.3.3 0 0 1 .086.214c0 .17-.136.307-.308.307a.303.303 0 0 1-.306-.307m3.11 1.596c-.2.081-.4.151-.591.16a1.25 1.25 0 0 1-.798-.254c-.274-.23-.47-.358-.551-.758a1.7 1.7 0 0 1 .015-.588c.07-.327-.007-.537-.238-.727-.188-.156-.426-.199-.689-.199a.6.6 0 0 1-.254-.078.253.253 0 0 1-.114-.358 1 1 0 0 1 .192-.21c.356-.202.767-.136 1.146.016.352.144.618.408 1.001.782.392.451.462.576.685.915.176.264.336.536.446.848.066.194-.02.353-.25.45"/></svg>`,
};

const EFFORT_LABELS = { low: 'Low', medium: 'Medium', high: 'High', xhigh: 'XHigh', max: 'Max' };
const effortLabel = value => EFFORT_LABELS[value] || 'Medium';

const PROVIDERS = {
  codex: { name: 'Codex · Luna', detail: s => `${effortLabel(s.codexEffort || 'max')} · 1.5×`, launchLabel: '打开 ChatGPT' },
  gemini: { name: 'Gemini · Hydrogen', detail: s => effortLabel(s.geminiThinking || 'medium'), launchLabel: '打开 Gemini' },
  deepseek: { name: 'DeepSeek · Flash', detail: () => 'DSH Next', launchLabel: '打开 DeepSeek Harness' },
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
let voiceToken = 0;
let voice = {
  phase: 'idle', // 'idle' | 'recording' | 'transcribing'
  id: null,
  trigger: null, // 'key' | 'button'
  pendingStop: false,
  pendingCancel: false,
  target: 'query', // 'query' | 'notes'
  hint: '',
  hintTimer: null,
};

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
  if (heightMotion && !force) return;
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

function setStage(nextStage) {
  const prevStage = state.stage;
  state.stage = nextStage;
  state.menuOpen = false;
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
  if (view !== 'projects' && view !== 'sources') state.pendingPreset = null;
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
  if (state.project && state.project.path !== project.path) state.commits = [];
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

function clearProjectState() {
  const prevPath = state.project?.path || '';
  const prevContext = state.context;
  const hadProject = Boolean(prevPath || prevContext || state.pendingPreset != null || state.commits?.length);
  projectRequest++;
  state.project = null;
  state.context = null;
  state.pendingPreset = null;
  state.commits = [];
  if (hadProject) {
    if (state.draftPreset && presets.some(item => item.text === input.value)) input.value = '';
    state.draftPreset = false;
    state.results = null;
    if (prevPath || prevContext) {
      const projectFilePaths = new Set([
        ...(prevContext?.docs || []).map(item => item.path),
        ...(prevContext?.agents || []).flatMap(agent => agent.files.map(item => item.path)),
      ]);
      state.attachments = state.attachments.filter(item => (
        item.path !== prevPath
        && !(prevPath && item.path.startsWith(`${prevPath}/`))
        && !projectFilePaths.has(item.path)
      ));
    }
  }
  return hadProject;
}

function exitProject() {
  const exitedName = state.project?.name || '';
  clearProjectState();
  state.menuOpen = false;
  state.notice = '';
  if (state.view === 'sources' || state.view === 'projects') state.view = '';
  selected = -1;
  if (exitedName) el('announcement').textContent = `已退出项目 ${exitedName}`;
  render();
  scheduleSearch();
  focusInput();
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
  const controls = node('div', 'actions');
  if (state.project) controls.append(button('退出项目', '', exitProject, 'small-action'));
  controls.append(button('添加目录', '', async () => {
    const directory = await api['pick-folder']();
    state.projects = await api.projects();
    const project = state.projects.find(item => item.path === directory);
    if (project) await loadProject(project);
    else render();
  }, 'small-action'));
  body.append(heading('选择项目来源', controls));
  const choices = node('div', 'rows');
  if (state.project) {
    choices.append(row('退出当前项目', `取消「${state.project.name}」范围，恢复全局搜索与对话`, exitProject, '退出'));
  }
  for (const project of state.projects || []) {
    const isCurrent = state.project?.path === project.path;
    choices.append(row(project.name, project.path, () => loadProject(project), isCurrent ? '当前' : ''));
  }
  if (!state.projects) choices.append(node('p', 'notice', '正在读取项目目录…'));
  body.append(choices);
}

function renderSources() {
  const controls = node('div', 'actions');
  controls.append(button('换项目', '', () => configureProject(), 'small-action'));
  controls.append(button('退出项目', '', exitProject, 'small-action'));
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
  const codexEffort = state.settings.codexEffort || 'max';
  const geminiThinking = state.settings.geminiThinking || 'medium';
  const saveProvider = async provider => {
    const same = state.settings.provider === provider;
    state.settings = await api['save-settings'](provider, '');
    if (provider === 'deepseek' && !state.settings.hasKey) {
      render();
      el('api-key')?.focus();
      return;
    }
    if (same) {
      showView('');
      focusInput();
    } else {
      render();
      focusInput();
    }
  };
  const saveThinking = async patch => {
    state.settings = await api['save-settings'](state.settings.provider, '', patch);
    render();
    focusInput();
  };
  const addProviderRow = (id, title, detail) => {
    const isCurrent = state.settings.provider === id;
    const item = row(title, detail, () => saveProvider(id), isCurrent ? '当前' : '');
    if (isCurrent) item.dataset.current = 'true';
    options.append(item);
  };
  addProviderRow('codex', 'Codex · Luna', `GPT-6 Luna ${effortLabel(codexEffort)} · Fast 1.5×`);
  addProviderRow('gemini', 'Gemini · Hydrogen', `Gemini 4 Hydrogen ${effortLabel(geminiThinking)} · Antigravity CLI`);
  addProviderRow('deepseek', 'DeepSeek · Flash', state.settings.hasKey ? '已配置 API Key · 关联 DSH Next' : '需要 API Key · 关联 DSH Next');
  body.append(options);

  if (state.settings.provider === 'codex' || state.settings.provider === 'gemini') {
    const isGemini = state.settings.provider === 'gemini';
    const levels = isGemini ? ['low', 'medium', 'high', 'xhigh'] : ['low', 'medium', 'high', 'max'];
    const current = isGemini ? geminiThinking : codexEffort;
    const fields = node('div', 'fields');
    fields.append(heading('思考深度'));
    const group = node('div', 'effort-group');
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', '思考深度');
    for (const level of levels) {
      const btn = button(effortLabel(level), '', () => saveThinking(isGemini ? { geminiThinking: level } : { codexEffort: level }), 'effort-btn');
      btn.setAttribute('aria-pressed', String(current === level));
      group.append(btn);
    }
    fields.append(group);
    body.append(fields);
    return;
  }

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
  const targetIcon = PROVIDERS[state.settings.provider] ? state.settings.provider : 'codex';
  if (modelLaunch.dataset.brand !== targetIcon) {
    modelLaunch.dataset.brand = targetIcon;
    modelLaunch.innerHTML = BRAND_SVG[targetIcon];
  }
  const label = PROVIDERS[targetIcon].launchLabel;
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
  let showProjectExit = false;
  if (state.view === 'settings') pillLabel = '模型设置';
  else if (state.view === 'notes') pillLabel = '本机记事本';
  else if (state.view === 'projects') pillLabel = '项目来源';
  else if (state.view === 'sources') {
    pillLabel = state.project?.name || '项目来源';
    accent = true;
    showProjectExit = Boolean(state.project);
  }
  else if (state.view === 'preview') pillLabel = state.preview?.item?.name || '文件预览';
  else if (state.mode === 'files') {
    pillLabel = state.project
      ? `${state.project.name} · ${state.contentSearch ? '按内容' : '文件'}`
      : (state.contentSearch ? '文件 · 按内容' : '本地文件');
    accent = Boolean(state.project);
    showProjectExit = Boolean(state.project);
  }
  else if (state.project) {
    pillLabel = state.project.name;
    accent = true;
    showProjectExit = true;
  }

  headerPill.hidden = !pillLabel;
  headerPill.classList.toggle('is-accent', accent);
  headerPill.classList.toggle('has-close', showProjectExit);
  headerPillClose.hidden = !showProjectExit;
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
  plusBtn.hidden = !inCard;
  plusBtn.setAttribute('aria-expanded', String(state.menuOpen));
  plusMenu.hidden = !(inCard && state.menuOpen);

  const hasText = Boolean(input.value);
  const hasTrimmed = Boolean(input.value.trim());
  const voiceActive = voice.phase !== 'idle';
  card.classList.toggle('is-voice-recording', voice.phase === 'recording');
  clearBtn.hidden = !(inCard && hasText && !voiceActive);
  compactSuffix.hidden = !(inCompact && !voiceActive && hasTrimmed && input.value.length <= 36);
  voicePill.hidden = !(inCompact && voiceActive);
  voicePill.classList.toggle('is-transcribing', voice.phase === 'transcribing');
  if (inCompact && voiceActive) {
    voicePillText.textContent = voice.phase === 'recording' ? '正在听…' : '识别中…';
  }

  // Right dock button in card stage: Stop while busy, Voice recording/transcribing, Send when typing, Mic push-to-talk when idle.
  let mode = 'voice';
  if (state.busy) mode = 'stop';
  else if (voice.phase === 'recording') mode = 'recording';
  else if (voice.phase === 'transcribing') mode = 'transcribing';
  else if (hasTrimmed && !state.view) mode = 'send';
  sendBtn.hidden = !inCard;
  if (inCard) {
    if (sendBtn.dataset.mode !== mode) {
      sendBtn.dataset.mode = mode;
      const glyph = mode === 'stop' ? 'square'
        : mode === 'recording' ? 'audio-lines'
          : mode === 'transcribing' ? 'loader-circle'
            : mode === 'send' ? 'arrow-up'
              : 'mic';
      sendBtn.replaceChildren(icon(glyph));
      lucide.createIcons({ root: sendBtn });
    }
    sendBtn.classList.toggle('is-send', mode === 'send');
    sendBtn.classList.toggle('is-stop', mode === 'stop');
    sendBtn.classList.toggle('is-recording', mode === 'recording');
    sendBtn.classList.toggle('is-transcribing', mode === 'transcribing');
    sendBtn.type = mode === 'send' ? 'submit' : 'button';
    const label = mode === 'stop' ? '停止生成'
      : mode === 'recording' ? '松开结束语音输入'
        : mode === 'transcribing' ? '正在识别语音…'
          : mode === 'send' ? '发送消息'
            : '按住说话（Ctrl+N）';
    sendBtn.setAttribute('aria-label', label);
    sendBtn.title = label;
  }

  // Update plus menu badges & model labels
  el('badge-chat').hidden = state.mode !== 'chat' || Boolean(state.view);
  el('badge-files').hidden = state.mode !== 'files' || Boolean(state.view);
  el('menu-scope-name').textContent = state.project?.name || '项目来源';
  el('badge-scope').hidden = !state.project;
  el('menu-exit-scope').hidden = !state.project;
  el('menu-new').hidden = !state.history.length || state.busy;
  const providerMeta = PROVIDERS[state.settings.provider] || PROVIDERS.codex;
  el('model-name').textContent = providerMeta.name;
  el('model-detail').textContent = providerMeta.detail(state.settings);

  input.placeholder = voice.phase === 'recording'
    ? '正在听… 松开识别'
    : voice.phase === 'transcribing'
      ? '正在识别语音…'
      : voice.hint
        ? voice.hint
        : inCompact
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
  panel.dataset.provider = PROVIDERS[state.settings.provider] ? state.settings.provider : 'codex';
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
    const answer = await api.ask({ id, message: text, attachments: refs.map(item => item.path), commits, projectPath: state.project?.path });
    if (answer === null) assistant.error = '已停止生成。';
    else {
      assistant.content = answer.reply;
      assistant.refs = answer.sources;
    }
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

function resetVoiceVisuals() {
  voice.phase = 'idle';
  voice.id = null;
  voice.trigger = null;
  voice.pendingStop = false;
  voice.pendingCancel = false;
  card.style.setProperty('--voice-level', '0');
}

function setVoiceHint(text) {
  clearTimeout(voice.hintTimer);
  voice.hint = text;
  el('announcement').textContent = text;
  updateDock();
  voice.hintTimer = setTimeout(() => {
    voice.hint = '';
    voice.hintTimer = null;
    updateDock();
  }, 2200);
}

function spliceDictatedText(field, text) {
  const existing = field.value;
  const focused = document.activeElement === field;
  const start = focused && typeof field.selectionStart === 'number' ? field.selectionStart : existing.length;
  const end = focused && typeof field.selectionEnd === 'number' ? field.selectionEnd : existing.length;
  const before = existing.slice(0, start);
  const after = existing.slice(end);
  const needLeadSpace = before && /[A-Za-z0-9]$/.test(before) && /^[A-Za-z0-9]/.test(text);
  const needTrailSpace = after && /[A-Za-z0-9]$/.test(text) && /^[A-Za-z0-9]/.test(after);
  const inserted = `${needLeadSpace ? ' ' : ''}${text}${needTrailSpace ? ' ' : ''}`;
  field.value = `${before}${inserted}${after}`;
  const cursor = before.length + inserted.length;
  field.focus({ preventScroll: true });
  field.setSelectionRange(cursor, cursor);
}

function insertDictatedText(text) {
  const notesEditor = voice.target === 'notes' && state.view === 'notes' ? body.querySelector('.notes-editor') : null;
  if (notesEditor) {
    spliceDictatedText(notesEditor, text);
    state.noteDraft = notesEditor.value;
    state.notesDirty = true;
    return;
  }
  state.view = '';
  state.notice = '';
  state.menuOpen = false;
  state.results = null;
  selected = -1;
  spliceDictatedText(input, text);
  state.searchPending = Boolean(input.value.trim());
  render();
  scheduleSearch();
  focusInput();
}

async function startVoiceInput(trigger) {
  if (voice.phase !== 'idle' || state.busy) return;
  const token = ++voiceToken;
  clearTimeout(voice.hintTimer);
  voice.hint = '';
  voice.hintTimer = null;
  if (state.stage === 'peek') setStage('card');
  const activeNotes = state.view === 'notes' && document.activeElement?.classList?.contains('notes-editor');
  voice.target = activeNotes ? 'notes' : 'query';
  voice.phase = 'recording';
  voice.trigger = trigger;
  voice.id = null;
  voice.pendingStop = false;
  voice.pendingCancel = false;
  state.menuOpen = false;
  card.style.setProperty('--voice-level', '0');
  updateDock();
  el('announcement').textContent = '开始语音输入，松开结束';
  try {
    const res = await api['voice-start']();
    const id = res?.id;
    if (typeof id !== 'number') throw new Error('语音服务未返回会话 ID。');
    if (token !== voiceToken || voice.pendingCancel || voice.phase === 'idle') {
      void api['voice-cancel'](id).catch(() => {});
      return;
    }
    voice.id = id;
    if (voice.pendingStop) {
      voice.pendingStop = false;
      void api['voice-stop'](id).catch(report);
    }
  } catch (error) {
    if (token !== voiceToken) return;
    resetVoiceVisuals();
    report(error);
  }
}

function finishVoiceInput() {
  if (voice.phase !== 'recording') return;
  voice.phase = 'transcribing';
  voice.trigger = null;
  card.style.setProperty('--voice-level', '0');
  updateDock();
  if (voice.id === null) {
    voice.pendingStop = true;
  } else {
    void api['voice-stop'](voice.id).catch(error => {
      resetVoiceVisuals();
      report(error);
    });
  }
}

function cancelVoiceInput() {
  if (voice.phase === 'idle') return;
  voiceToken++;
  const id = voice.id;
  resetVoiceVisuals();
  updateDock();
  if (id !== null) void api['voice-cancel'](id).catch(() => {});
}

document.addEventListener('keydown', event => {
  if (event.isComposing || event.keyCode === 229) return;
  if (event.key === 'Escape') {
    event.preventDefault();
    if (voice.phase !== 'idle') {
      cancelVoiceInput();
      return;
    }
    collapseOrHide();
    return;
  }
  if (event.ctrlKey && !event.altKey && !event.metaKey && !event.shiftKey && event.key.toLowerCase() === 'n') {
    event.preventDefault();
    if (!event.repeat) void startVoiceInput('key');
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

document.addEventListener('keyup', event => {
  if (voice.phase === 'recording' && voice.trigger === 'key' && (event.key.toLowerCase() === 'n' || event.key === 'Control')) {
    event.preventDefault();
    finishVoiceInput();
  }
});

window.addEventListener('blur', () => {
  if (voice.phase === 'recording') finishVoiceInput();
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

// Stage 3 native 240Hz X11 drag on top header drag-region
dragRegion.addEventListener('pointerdown', event => {
  if (event.button !== 0 || headerPill.contains(event.target)) return;
  event.preventDefault();
  api.dragStart();
});

// Top header buttons
cardClose.addEventListener('click', () => {
  if (state.view) collapseOrHide();
  else void api.hide();
});
headerPillMain.addEventListener('click', () => {
  if (state.mode === 'files' && !state.view) {
    state.contentSearch = !state.contentSearch;
    state.results = null;
    render();
    scheduleSearch();
    focusInput();
  } else if (state.project && !state.view) {
    void loadProject(state.project, null).catch(report);
  } else if (state.view === 'sources') {
    void configureProject().catch(report);
  }
});
headerPillClose.addEventListener('click', event => {
  event.stopPropagation();
  exitProject();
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
  if (state.busy) void api.stop();
});
sendBtn.addEventListener('pointerdown', event => {
  if (event.button !== 0 || sendBtn.dataset.mode !== 'voice') return;
  event.preventDefault();
  sendBtn.setPointerCapture(event.pointerId);
  void startVoiceInput('button');
});
sendBtn.addEventListener('pointerup', () => {
  if (voice.phase === 'recording' && voice.trigger === 'button') finishVoiceInput();
});
sendBtn.addEventListener('pointercancel', () => {
  if (voice.phase === 'recording' && voice.trigger === 'button') cancelVoiceInput();
});

el('menu-chat').addEventListener('click', () => setMode('chat'));
el('menu-files').addEventListener('click', () => setMode('files'));
el('menu-scope').addEventListener('click', () => {
  state.menuOpen = false;
  void (state.project ? loadProject(state.project, null) : configureProject()).catch(report);
});
el('menu-exit-scope').addEventListener('click', () => {
  exitProject();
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
    state.menuOpen = false;
    state.stage = 'compact';
    state.view = '';
    state.notice = '';
    clearProjectState();
    selected = -1;
    render();
  } finally {
    instant = false;
    panel.classList.remove('is-instant');
  }
  viewKey = '';
  lastSize = '';
  resize(true);
  if (input.value.trim() && !state.results) scheduleSearch();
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
  cancelVoiceInput();
  revealRequest++;
  panelMoving = true;
  stopHeightMotion();
  panel.classList.add('is-away');
  resize(true);
});
api.onHidden(() => {
  cancelVoiceInput();
  const hadProject = clearProjectState();
  if (hadProject && (state.view === 'sources' || state.view === 'projects')) {
    state.view = '';
  }
});
api.onVoice(payload => {
  if (!payload || typeof payload !== 'object') return;
  if (payload.type === 'level') {
    if (voice.phase === 'recording' && payload.id === voice.id) {
      card.style.setProperty('--voice-level', String(payload.rms || 0));
    }
    return;
  }
  if (payload.type === 'result') {
    if (payload.id !== voice.id) return;
    resetVoiceVisuals();
    const text = (payload.text || '').trim();
    if (text) {
      insertDictatedText(text);
    } else if (payload.tooShort) {
      setVoiceHint('按住说话，松手识别');
    } else {
      setVoiceHint('未检测到语音，请重试');
    }
    updateDock();
    return;
  }
  if (payload.type === 'error') {
    if (payload.id != null && payload.id !== voice.id) return;
    resetVoiceVisuals();
    report(new Error(payload.error || '语音识别失败'));
    return;
  }
  if (payload.type === 'cancelled') {
    if (payload.id === voice.id) {
      resetVoiceVisuals();
      updateDock();
    }
  }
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
