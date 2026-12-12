import { dbSelect, dbUpsert, localRead, localWrite, useSupabase } from './storage.js';
import { runAgentCycle, type AgentCycleItem } from '../modules/agent-os/cycle.js';

export type AgentQueueStatus = 'pending' | 'running' | 'processed';
export type AgentQueueItem = {
  id: string; url: string; status: AgentQueueStatus; createdAt: string; updatedAt: string;
  result?: AgentCycleItem;
};
export type AgentQueueState = { items: AgentQueueItem[]; lastRunAt: string | null };
const FILE = 'rpd-agent-queue.json';
const MAX_QUEUE = 50;
let cycleRunning = false;

async function readState(): Promise<AgentQueueState> {
  if (useSupabase()) {
    const rows = await dbSelect<{ state: AgentQueueState }>('rpd_agent_queue_state', '?id=eq.primary&select=state');
    return rows[0]?.state ?? { items: [], lastRunAt: null };
  }
  return localRead<AgentQueueState>(FILE, { items: [], lastRunAt: null });
}
async function writeState(state: AgentQueueState): Promise<void> {
  if (useSupabase()) {
    await dbUpsert('rpd_agent_queue_state', {
      id: 'primary', state, updated_at: new Date().toISOString(),
    }, 'id');
    return;
  }
  await localWrite(FILE, state);
}
export function validateAgentCandidateUrls(urls: unknown): string[] {
  if (!Array.isArray(urls) || urls.length === 0 || urls.length > 5 || urls.some((v) => typeof v !== 'string')) {
    throw new Error('Provide between one and five HTTPS candidate URLs.');
  }
  const unique = [...new Set(urls.map((v) => String(v).trim()))];
  for (const value of unique) {
    let parsed: URL;
    try { parsed = new URL(value); } catch { throw new Error('Invalid candidate URL: ' + value); }
    if (parsed.protocol !== 'https:') throw new Error('Only HTTPS candidate URLs are accepted.');
  }
  return unique;
}
export async function enqueueAgentCandidates(urls: unknown): Promise<{ queued: number; skipped: number; state: AgentQueueState }> {
  const candidates = validateAgentCandidateUrls(urls);
  const state = await readState();
  const active = new Set(state.items.filter((item) => item.status !== 'processed').map((item) => item.url));
  const additions = candidates.filter((url) => !active.has(url));
  if (state.items.filter((item) => item.status !== 'processed').length + additions.length > MAX_QUEUE) {
    throw new Error('RPD agent queue is full. Process or clear pending work before adding more.');
  }
  const now = new Date().toISOString();
  for (const url of additions) {
    state.items.push({ id: 'rpdq_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8),
      url, status: 'pending', createdAt: now, updatedAt: now });
  }
  await writeState(state);
  return { queued: additions.length, skipped: candidates.length - additions.length, state };
}
export async function getAgentQueueState(): Promise<AgentQueueState> {
  return readState();
}
/** Processes at most five queued candidates. The in-process lock prevents overlapping cycles. */
export async function runAgentQueueBatch(): Promise<{ status: 'completed' | 'already_running' | 'empty'; processed: number; state: AgentQueueState }> {
  if (cycleRunning) return { status: 'already_running', processed: 0, state: await readState() };
  cycleRunning = true;
  try {
    const state = await readState();
    const now = Date.now();
    // Recover work left in "running" after a process crash or restart.
    for (const item of state.items) {
      if (item.status === 'running' && now - Date.parse(item.updatedAt) > 15 * 60 * 1000) item.status = 'pending';
    }
    const batch = state.items.filter((item) => item.status === 'pending').slice(0, 5);
    if (batch.length === 0) {
      await writeState(state);
      return { status: 'empty', processed: 0, state };
    }
    const startedAt = new Date().toISOString();
    for (const item of batch) { item.status = 'running'; item.updatedAt = startedAt; }
    await writeState(state);
    const cycle = await runAgentCycle(batch.map((item) => item.url));
    for (const item of batch) {
      const result = cycle.items.find((candidate) => candidate.sourceUrl === item.url);
      item.status = 'processed';
      item.updatedAt = new Date().toISOString();
      if (result) item.result = result;
    }
    state.lastRunAt = new Date().toISOString();
    await writeState(state);
    return { status: 'completed', processed: batch.length, state };
  } finally {
    cycleRunning = false;
  }
}
