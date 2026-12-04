const { spawn } = require('node:child_process');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

const allowed = new Map();
const indexes = new Map();
const ignored = ['.git', '.venv*', 'node_modules', '__pycache__', '.cache', '.codex', '.ssh', '.env*', 'credentials*', 'secrets*', '*.pem', '*.key', '*.p12'];
const filters = ignored.flatMap(name => ['-g', `!${name}`, '-g', `!**/${name}/**`]);
const textTypes = new Set(['.md', '.markdown', '.txt', '.log', '.json', '.jsonl', '.csv', '.tsv', '.yaml', '.yml', '.toml', '.rst', '.html', '.py', '.js', '.cjs', '.mjs', '.ts', '.sh', '.css', '.xml', '.ipynb', '.cpp', '.h']);
const projectWords = new Intl.Segmenter('zh', { granularity: 'word' });
const commonWords = new Set(['这个', '那个', '就是', '什么', '一下', '刚才', '怎么', '哪些', '可以', '补全', '继续', '告诉', 'the', 'and', 'how', 'what', 'this', 'that']);

async function children(directory) {
  return (await fs.readdir(directory, { withFileTypes: true }).catch(() => [])).filter(entry => !entry.name.startsWith('.'));
}

async function describe(file, label, detail = '', agent = '') {
  const actual = await fs.realpath(file).catch(() => null);
  if (!actual || actual !== file) return null;
  const info = await fs.stat(actual).catch(() => null);
  if (!info || (!info.isFile() && !info.isDirectory())) return null;
  const item = {
    path: actual, name: label || path.basename(actual), detail,
    ext: path.extname(actual).slice(1).toUpperCase(), modified: info.mtimeMs,
    kind: info.isDirectory() ? 'folder' : 'file', agent,
    readable: info.isFile() && textTypes.has(path.extname(actual).toLowerCase()),
  };
  allowed.set(actual, item);
  return item;
}

async function roots(customProjects = []) {
  const home = os.homedir();
  const chat = path.join(home, 'Documents', 'ChatGPT');
  const collaboration = path.join(home, 'Documents', 'SJTURM');
  const options = [collaboration, ...customProjects];
  for (const entry of await children(chat)) {
    if (entry.isDirectory() && entry.name !== 'RM') options.push(path.join(chat, entry.name));
  }
  const projectPaths = await Promise.all(options.map(item => fs.realpath(item).catch(() => null)));
  const projects = (await Promise.all([...new Set(projectPaths.filter(Boolean))].map(item => describe(item)))).filter(item => item?.kind === 'folder');
  const searchRoots = new Set(projects.map(project => project.path));
  for (const name of ['Desktop', 'Downloads', 'Documents']) {
    const location = path.join(home, name);
    if (await fs.realpath(location).catch(() => null) === location) searchRoots.add(location);
  }
  return { projects, searchRoots: [...searchRoots] };
}

function lines(command, args, { limit = 10000, seconds = 4, separator = '\n' } = {}) {
  return new Promise(resolve => {
    const child = spawn(command, args, { stdio: ['ignore', 'pipe', 'ignore'] });
    const result = [];
    let pending = '';
    const timeout = setTimeout(() => child.kill(), seconds * 1000);
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', chunk => {
      pending += chunk;
      const records = pending.split(separator);
      pending = records.pop();
      for (const record of records) {
        if (record) result.push(record);
        if (result.length >= limit) {
          pending = '';
          child.kill();
          break;
        }
      }
    });
    const finish = () => {
      clearTimeout(timeout);
      if (pending && result.length < limit) result.push(pending);
      resolve(result.slice(0, limit));
    };
    child.once('error', finish);
    child.once('close', finish);
  });
}

function fileIndex(directory, shallow = false) {
  const key = `${directory}\0${shallow}`;
  const existing = indexes.get(key);
  if (existing && Date.now() - existing.time < 30_000) return existing.files;
  const files = lines('rg', ['--files', '-0', '--hidden', '--no-ignore', ...filters, '--max-depth', shallow ? '2' : '10', '--', directory], { separator: '\0', limit: 30000 });
  indexes.set(key, { time: Date.now(), files });
  return files;
}

function filenameScore(file, query) {
  const name = path.basename(file).toLowerCase();
  const fullPath = file.toLowerCase();
  if (name === query) return 1;
  if (name.startsWith(query)) return 2;
  if (name.includes(query)) return 3;
  if (query.split(/\s+/).every(term => name.includes(term))) return 4;
  if (fullPath.includes(query)) return 5;
  return 0;
}

async function search(query, mode, { projects, searchRoots }, scoped) {
  query = query.trim().toLowerCase();
  if (!query) return [];
  const dirs = scoped ? [scoped.path] : searchRoots;
  let matches;
  if (mode === 'content') {
    const replies = await Promise.all(dirs.map(directory => lines('rg', [
      '--files-with-matches', '-0', '-i', '-F', '--hidden', '--no-ignore', ...filters,
      '--max-filesize', '2M', '--max-depth', directory === path.join(os.homedir(), 'Documents') && !scoped ? '2' : '10', '--', query, directory,
    ], { limit: 24, separator: '\0', seconds: 3 })));
    matches = [...new Set(replies.flat())];
  } else {
    const replies = await Promise.all(dirs.map(directory => fileIndex(directory, !scoped && directory === path.join(os.homedir(), 'Documents'))));
    matches = [...new Set(replies.flat())].map(file => ({ file, score: filenameScore(file, query) }))
      .filter(item => item.score > 0).sort((a, b) => a.score - b.score || a.file.length - b.file.length).map(item => item.file);
  }
  return (await Promise.all(matches.slice(0, 26).map(file => {
    const root = [...projects].reverse().find(project => file.startsWith(`${project.path}${path.sep}`));
    return describe(file, '', root ? `${root.name} / ${path.relative(root.path, file)}` : file.replace(os.homedir(), '~'));
  }))).filter(Boolean).slice(0, 16);
}

async function loadText(item, maxBytes = 24_000) {
  if (!item?.readable || await fs.realpath(item.path).catch(() => null) !== item.path) return null;
  const handle = await fs.open(item.path, 'r').catch(() => null);
  if (!handle) return null;
  try {
    const stat = await handle.stat();
    if (!stat.isFile()) return null;
    const tail = item.ext === 'JSONL' && stat.size > maxBytes;
    const { buffer, bytesRead } = await handle.read(Buffer.alloc(maxBytes), 0, maxBytes, tail ? stat.size - maxBytes : 0);
    let content = buffer.subarray(0, bytesRead).toString('utf8');
    if (content.includes('\0')) return null;
    if (tail && content.includes('\n')) content = content.slice(content.indexOf('\n') + 1);
    return { content, clipped: stat.size > maxBytes };
  } finally {
    await handle.close();
  }
}

async function projectMatches(project, query) {
  const text = query.toLowerCase();
  const phrases = (text.match(/\p{Script=Han}{2,10}/gu) || []).map(phrase => phrase.replace(/^(?:把|将|对|给)/, ''));
  const words = [...projectWords.segment(text)].map(({ segment }) => segment);
  const terms = [...new Set([...words, ...phrases].filter(word =>
    (/^[a-z][a-z0-9]{2,}$/u.test(word) || /^\p{Script=Han}{2,10}$/u.test(word)) && !commonWords.has(word),
  ))].slice(0, 18);
  if (!terms.length) return [];

  const files = await lines('rg', [
    '--files-with-matches', '-0', '-i', '-F', '--no-ignore', ...filters,
    '-g', '*.md', '-g', '*.markdown', '-g', '*.rst', '--max-filesize', '256K', '--max-depth', '10',
    ...terms.flatMap(term => ['-e', term]), '--', project.path,
  ], { limit: 160, seconds: 2, separator: '\0' });
  const candidates = (await Promise.all(files.map(async file => {
    const detail = path.relative(project.path, file);
    const excerpt = await loadText({ path: file, readable: true }, 7000).catch(() => null);
    if (!excerpt) return null;
    const body = excerpt.content.toLowerCase();
    const heading = `${detail}\n${body.split('\n', 1)[0]}`.toLowerCase();
    const matches = terms.map(term => heading.includes(term) ? 2 : Number(body.includes(term)));
    return { file, detail, excerpt, matches };
  }))).filter(Boolean);
  const weights = terms.map((term, index) => {
    const frequency = candidates.filter(candidate => candidate.matches[index]).length;
    return Math.log1p(candidates.length / Math.max(1, frequency)) * (term.length >= 4 ? 2 : 1);
  });
  for (const candidate of candidates) {
    candidate.score = candidate.matches.reduce((sum, match, index) => sum + match * weights[index], 0);
  }
  const ranked = candidates.filter(candidate => candidate.score > 0).sort((a, b) => b.score - a.score || a.detail.localeCompare(b.detail));
  const results = await Promise.all(ranked.slice(0, 4).map(async ({ file, detail, excerpt }) => {
    const item = await describe(file, '', detail);
    return item ? { item, name: item.name, ...excerpt } : null;
  }));
  return results.filter(Boolean);
}

async function recentFrom(directory, root, agent, count) {
  if (await fs.realpath(directory).catch(() => null) !== directory) return [];
  const files = await fileIndex(directory);
  const entries = await Promise.all(files.slice(0, 1200).map(file => fs.stat(file).then(info => ({ file, time: info.mtimeMs })).catch(() => null)));
  const latest = entries.filter(Boolean).sort((a, b) => b.time - a.time);
  const featured = latest.filter(entry => textTypes.has(path.extname(entry.file).toLowerCase()));
  const ordered = [...new Set([...latest.slice(0, count - 1), ...featured.slice(0, 1), ...latest])];
  return (await Promise.all(ordered.slice(0, count).map(({ file }) => describe(file, '', path.relative(root, file), agent)))).filter(Boolean);
}

async function projectContext(project, custom = []) {
  const root = project.path;
  const candidates = [
    ['collab/STATUS.md', '项目状态'], ['STATUS.md', '项目状态'], ['PROGRESS.md', '当前进度'],
    ['collab/events.jsonl', '协作动态'], ['collab/ASSETS.md', '资产清单'],
    ['TODO.md', '待办'], ['ROADMAP.md', '路线图'], ['handoff.md', '项目交接'], ['README.md', '项目说明'],
  ];
  const taskRoot = path.join(root, 'collab', 'tasks');
  const handoffs = (await children(taskRoot)).filter(entry => entry.isDirectory()).map(entry => [
    `collab/tasks/${entry.name}/handoff.md`, `交接 · ${entry.name}`,
  ]);
  const regular = await Promise.all(candidates.map(([file, label]) => describe(path.join(root, file), label, file)));
  const tasks = (await Promise.all(handoffs.map(([file, label]) => describe(path.join(root, file), label, file))))
    .filter(Boolean).sort((a, b) => b.modified - a.modified).slice(0, 4);
  const events = regular.find(item => item?.name === '协作动态');
  const eventsText = (await loadText(events, 50_000))?.content || '';
  const byAgent = new Map();
  for (const line of eventsText.trim().split('\n')) {
    if (!line) continue;
    let entry;
    try { entry = JSON.parse(line); } catch { continue; }
    if (typeof entry.agent !== 'string' || !entry.agent) continue;
    const group = byAgent.get(entry.agent) || [];
    group.unshift(entry);
    byAgent.set(entry.agent, group);
  }
  const agentRoot = path.join(root, 'collab', 'agents');
  const direct = (await children(agentRoot)).filter(entry => entry.isDirectory()).map(entry => ({
    name: entry.name, directories: ['outputs', 'notes'].map(sub => path.join(agentRoot, entry.name, sub)),
  }));
  const agentDirs = new Map(direct.map(source => [source.name, source.directories]));
  for (const item of custom) agentDirs.set(item.name, [...(agentDirs.get(item.name) || []), item.directory]);
  for (const name of byAgent.keys()) if (!agentDirs.has(name)) agentDirs.set(name, []);
  const agents = await Promise.all([...agentDirs].map(async ([name, directories]) => {
    const recent = byAgent.get(name) || [];
    const eventPaths = [...new Set(recent.slice(0, 8).flatMap(entry => Array.isArray(entry.outputs) ? entry.outputs : [])
      .filter(file => typeof file === 'string').map(file => path.resolve(root, file))
      .filter(file => file.startsWith(`${root}${path.sep}`) && !path.relative(root, file).split(path.sep).some(segment => segment.startsWith('.'))))];
    const eventItems = await Promise.all(eventPaths.slice(0, 14).map(file => describe(file, '', path.relative(root, file), name)));
    const local = (await Promise.all(directories.map(directory => recentFrom(directory, root, name, 4)))).flat();
    const located = [...new Map([...eventItems.filter(Boolean), ...local].map(item => [item.path, item])).values()];
    const files = located.sort((a, b) => b.modified - a.modified).slice(0, 5);
    if (files.length === 5 && !files.some(item => item.readable)) {
      const readable = located.find(item => item.readable);
      if (readable) files[4] = readable;
    }
    const activity = recent[0];
    return { name, files, activity: typeof activity?.summary === 'string' ? activity.summary : '', time: activity?.ts || '' };
  }));
  const docs = [...regular.filter(Boolean), ...tasks];
  let commits = [];
  if (!docs.some(item => item.name !== '项目说明')) {
    commits = await lines('git', ['-C', root, 'log', '-5', '--date=short', '--format=%h %ad %s'], { limit: 5, seconds: 2 });
  }
  return { docs, agents, commits };
}

module.exports = { allowed, roots, search, projectContext, projectMatches, loadText };
