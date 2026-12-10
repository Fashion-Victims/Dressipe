import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (path) => readFileSync(join(root, path), 'utf8').replace(/\r\n/g, '\n');
const json = (path) => JSON.parse(read(path));
const contract = json('contracts/manifest.json');
const manifest = json('docs/project/data/manifest.json');
const { items, totalCount } = json('docs/project/data/items.json');
const details = json('docs/project/data/details.json');
const fields = json('docs/project/data/fields.json');
const byNumber = new Map(items.map((item) => [item.content.number, item]));
const relations = new Map(details.items.nodes.map((item) => [item.content.number, item]));
const excluded = new Set(contract.quality.excludedIssues);
const tasks = items.filter((item) => item.labels.includes('task') && !excluded.has(item.content.number));
const hours = Object.fromEntries(contract.quality.users.map((user) => [user, 0]));
const issueDir = join(root, 'docs/project/issues');
const issueFiles = readdirSync(issueDir).filter((file) => file.endsWith('.md'));

assert.equal(byNumber.size, items.length, 'Duplicate issue in snapshot');
assert.equal(relations.size, items.length, 'Missing relationship record');
assert.equal(items.length, totalCount);
assert.equal(items.length, manifest.itemCount);
assert.equal(items.length, manifest.expectedItemCount);
assert.equal(items.length, details.items.totalCount);
assert.equal(issueFiles.length, items.length, 'Missing or stale issue file');
assert.equal(fields.fields.length, manifest.fieldCount);
assert.equal(fields.totalCount, manifest.fieldCount);
assert.equal(details.views.totalCount, manifest.viewCount);
assert.equal(details.items.pageInfo.hasNextPage, false, 'Incomplete project export');
assert.equal(manifest.hasMoreItems, false);
assert.equal(tasks.length, contract.quality.taskCount);
assert.equal(tasks.length, manifest.reorganization.taskCount);
assert.deepEqual(manifest.reorganization.excludedIssuesUnchanged, [...excluded]);
assert.equal(manifest.contractVersion, contract.version);

for (const item of items) {
  const n = item.content.number;
  const node = relations.get(n);
  assert.equal(item.id, node.id, '#' + n + ': project item mismatch');
  assert.equal(item.title, item.content.title);
  assert.equal(item.title, node.content.title);
  assert.ok(read('docs/project/issues/' + n + '.md').includes(item.content.body.trim()), '#' + n + ': stale Markdown body');
  const values = Object.fromEntries(node.fieldValues.nodes.filter((v) => v.field).map((v) => [v.field.name, v]));
  assert.equal(item.status, values.Status?.name, '#' + n + ': stale status');
  assert.equal(item.estimateHours, values['Estimación (h)']?.number, '#' + n + ': stale estimate');
  assert.equal(item.execution, values['Ejecución']?.name, '#' + n + ': stale execution mode');
  for (const key of ['subIssues', 'blockedBy', 'comments']) {
    assert.equal(node.content[key].totalCount, node.content[key].nodes.length, '#' + n + ': incomplete ' + key);
  }
  for (const child of node.content.subIssues.nodes) {
    assert.equal(relations.get(child.number)?.content.parent?.number, n, '#' + n + ': inconsistent child');
  }
  if (node.content.parent) {
    assert.ok(relations.get(node.content.parent.number)?.content.subIssues.nodes.some((c) => c.number === n), '#' + n + ': inconsistent parent');
  }
  if (excluded.has(n)) continue;
  assert.ok(!/\/outfit\/\[id\]|\/garment\/\[id\]|Figma/.test(item.content.body), '#' + n + ': stale route/design contract');
}

for (const task of tasks) {
  const n = task.content.number;
  assert.equal(task.assignees.length, 1, '#' + n + ': needs one owner');
  const owner = task.assignees[0];
  assert.ok(Object.hasOwn(hours, owner), '#' + n + ': unexpected owner');
  assert.ok(Number.isFinite(task.estimateHours) && task.estimateHours > 0, '#' + n + ': invalid hours');
  const bodyHours = task.content.body.match(/Estimación:\s*(\d+)\s*h/);
  assert.ok(bodyHours, '#' + n + ': missing body estimate');
  assert.equal(Number(bodyHours[1]), task.estimateHours, '#' + n + ': body/field hours differ');
  hours[owner] += task.estimateHours;
  const expectedMode = n === 82 ? 'Integración de medios' : n === 83 ? 'Integración final' : 'Autónoma';
  assert.equal(task.execution, expectedMode, '#' + n + ': execution differs from dependency policy');
  assert.ok(task.content.body.includes(contract.references.design), '#' + n + ': missing official design reference');
  if (![82, 83].includes(n)) {
    assert.equal(relations.get(n).content.blockedBy.totalCount, 0, '#' + n + ': unexpected blocker on autonomous task');
  }
}
for (const [user, total] of Object.entries(hours)) {
  assert.equal(total, contract.quality.hoursPerParticipant, user + ': unbalanced estimated effort');
}
assert.equal(Object.values(hours).reduce((a, b) => a + b, 0), manifest.reorganization.estimatedHours);
assert.equal(manifest.reorganization.hoursPerParticipant, contract.quality.hoursPerParticipant);
const qualityTasks = tasks.filter((t) => /^US-17\.[5-8] Calidad /.test(t.title));
assert.equal(qualityTasks.length, contract.quality.users.length);
assert.deepEqual(qualityTasks.map((t) => t.assignees[0]).sort(), [...contract.quality.users].sort());
for (const t of qualityTasks) {
  assert.equal(t.estimateHours, 4);
  assert.equal(relations.get(t.content.number).content.parent.number, 74);
  assert.ok(relations.get(83).content.blockedBy.nodes.some((b) => b.number === t.content.number), 'Release missing domain quality gate');
}
assert.deepEqual(relations.get(82).content.blockedBy.nodes.map((n) => n.number).sort((a, b) => a - b), [75, 76, 77, 78]);
assert.ok(!relations.get(83).content.blockedBy.nodes.some((n) => n.number === 26), 'Optional spike must not block release');

const visited = new Set();
function visit(n, active = new Set()) {
  assert.ok(!active.has(n), 'Circular dependency at #' + n);
  if (visited.has(n)) return;
  assert.ok(relations.has(n), 'Missing dependency #' + n);
  active.add(n);
  for (const b of relations.get(n).content.blockedBy.nodes) visit(b.number, active);
  active.delete(n);
  visited.add(n);
}
for (const n of relations.keys()) visit(n);
for (const route of Object.values(contract.routes)) {
  assert.ok(byNumber.get(1).content.body.includes(route), 'Root agreement missing ' + route);
  assert.ok(read('docs/project/quality/CONTRACTS.md').includes(route), 'Integration spec missing ' + route);
}
for (const table of contract.ownership.C) assert.ok(byNumber.get(1).content.body.includes(table), 'Missing data ownership: ' + table);

function markdownFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? markdownFiles(path) : path.endsWith('.md') ? [path] : [];
  });
}
for (const path of [join(root, 'README.md'), ...markdownFiles(join(root, 'contracts')), ...markdownFiles(join(root, 'docs/project'))]) {
  const text = readFileSync(path, 'utf8');
  for (const match of text.matchAll(/\[[^\]\n]+\]\(([^)\s]+)\)/g)) {
    const href = match[1];
    if (/^(https?:|mailto:|#)/.test(href)) continue;
    assert.ok(existsSync(resolve(dirname(path), decodeURIComponent(href.split('#')[0]))), path + ': broken local link ' + href);
  }
}
console.log('Project snapshot valid:', items.length, 'issues;', tasks.length, 'tasks;', hours);
