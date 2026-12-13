'use strict';

const $ = id => document.getElementById(id);
const field = $('credential');
const labels = new Map([
  ['CURRENT', 'Current'],
  ['EXPIRED', 'Expired'],
  ['REVOKED', 'Revoked'],
  ['UNVERIFIED', 'Unverified'],
  ['REJECTED', 'Rejected']
]);
let token = null;
let pending = null;

function notice(message = '', error = false) {
  $('notice').textContent = message;
  $('notice').dataset.error = String(error);
}

function showConsole(open) {
  $('gate').hidden = open;
  $('dashboard').hidden = !open;
  $('logout').hidden = !open;
}

function lock(message = '', error = false, focus = true) {
  pending?.abort();
  pending = null;
  token = null;
  field.value = '';
  for (const id of ['rows', 'observed', 'count', 'execution', 'database', 'audit-state', 'evidence-state', 'integrity-state', 'audit-events']) $(id).replaceChildren();
  $('connect').disabled = $('refresh').disabled = false;
  showConsole(false);
  notice(message, error);
  if (focus) field.focus();
}

function render(snapshot) {
  if (!snapshot || snapshot.database !== 'connected' ||
      typeof snapshot.execution !== 'string' || !Array.isArray(snapshot.machines) ||
      !snapshot.machines.every(row => row && typeof row.machineId === 'string' &&
        /^[A-Za-z0-9_-]{1,80}$/.test(row.machineId) && typeof row.status === 'string')) {
    throw new TypeError('Unexpected snapshot');
  }
  $('database').textContent = 'Connected';
  $('execution').textContent = snapshot.execution === 'locked' ? 'Locked' : 'Not reported';
  $('count').textContent = String(snapshot.machines.length);
  $('observed').textContent = typeof snapshot.observedAt === 'string' &&
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(snapshot.observedAt) ?
    'Observed at ' + snapshot.observedAt + ' (UTC)' : '';
  const rows = document.createDocumentFragment();
  for (const machine of snapshot.machines) {
    const row = rows.appendChild(document.createElement('tr'));
    row.appendChild(document.createElement('td')).textContent = machine.machineId;
    row.appendChild(document.createElement('td')).textContent = labels.get(machine.status) || 'Unknown';
  }
  $('rows').replaceChildren(rows);
  $('machines').hidden = !snapshot.machines.length;
  $('empty').hidden = Boolean(snapshot.machines.length);
  const audit = new Map([
    ['EMPTY', 'No audit events recorded.'],
    ['VERIFIED_LOCAL', 'Local audit chain checked. Not externally anchored.'],
    ['VERIFIED_WINDOW', 'Recent audit entries checked. Older history was not checked.'],
    ['FAIL', 'Audit chain integrity check failed.']
  ]);
  $('audit-state').textContent = audit.get(snapshot.audit?.status) || 'Audit result unavailable.';
  $('evidence-state').textContent = snapshot.verification === 'configured' ? 'Signed attestation intake configured.' : 'Attestation intake locked: trusted evidence source or validators not configured.';
  $('integrity-state').textContent = snapshot.superbia === 'SAFE_MODE' ? 'Integrity posture: safe mode recommended.' : 'Integrity posture: no verified stable-state claim.';
  const events = Array.isArray(snapshot.audit?.events) ? snapshot.audit.events : [];
  $('audit-events').replaceChildren(...events.slice(0, 12).map((event) => {
    const item = document.createElement('li');
    item.textContent = '#' + String(event.sequence) + ' · ' + String(event.kind) + ' · ' + String(event.subject);
    return item;
  }));

}

async function refresh() {
  if (!token || pending) return;
  const controller = new AbortController();
  pending = controller;
  const timeout = setTimeout(() => controller.abort(), 15000);
  $('connect').disabled = $('refresh').disabled = true;
  notice('Loading snapshot…');
  try {
    const response = await fetch('/api/operations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify({ action: 'snapshot' }),
      cache: 'no-store',
      redirect: 'error',
      signal: controller.signal
    });
    if (pending !== controller) return;
    if (response.status === 401 || response.status === 403) {
      lock('Operator access was not accepted.', true);
      return;
    }
    if (!response.ok) throw new Error('Snapshot request failed');
    const data = await response.json();
    if (pending !== controller) return;
    render(data);
    const first = $('dashboard').hidden;
    showConsole(true);
    notice('Snapshot loaded.');
    if (first) $('refresh').focus();
  } catch {
    if (pending !== controller) return;
    lock('Snapshot unavailable. Try again when the service is reachable.', true);
  } finally {
    clearTimeout(timeout);
    if (pending === controller) {
      $('connect').disabled = $('refresh').disabled = false;
      pending = null;
    }
  }
}

$('login').addEventListener('submit', event => {
  event.preventDefault();
  if (pending || $('gate').hidden) return;
  const candidate = field.value.trim();
  if (!candidate) return;
  token = candidate;
  field.value = '';
  refresh();
});
$('refresh').addEventListener('click', refresh);
$('logout').addEventListener('click', () => lock('Console locked.'));
window.addEventListener('pagehide', () => lock('', false, false));
