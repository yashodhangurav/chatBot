import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const RUN_DIR = path.join(os.tmpdir(), 'yindra-agent-runs');

function getMemoryMap() {
  if (!globalThis.__yindraBackendAgentRuns) {
    globalThis.__yindraBackendAgentRuns = new Map();
  }
  return globalThis.__yindraBackendAgentRuns;
}

export function savePausedAgentRun(run) {
  const map = getMemoryMap();
  map.set(run.runId, run);

  try {
    fs.mkdirSync(RUN_DIR, { recursive: true });
    fs.writeFileSync(path.join(RUN_DIR, `${run.runId}.json`), JSON.stringify(run), 'utf8');
  } catch {
    // Memory retains state if tmpfs unavailable
  }
}

export function loadPausedAgentRun(runId) {
  const safeId = String(runId || '').replace(/[^a-zA-Z0-9_-]/g, '');
  if (!safeId) return null;

  const map = getMemoryMap();
  const inMem = map.get(safeId);
  if (inMem) return inMem;

  try {
    const filePath = path.join(RUN_DIR, `${safeId}.json`);
    if (!fs.existsSync(filePath)) return null;
    const raw = fs.readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw);
    map.set(safeId, parsed);
    return parsed;
  } catch {
    return null;
  }
}

export function deletePausedAgentRun(runId) {
  const safeId = String(runId || '').replace(/[^a-zA-Z0-9_-]/g, '');
  if (!safeId) return;

  getMemoryMap().delete(safeId);
  try {
    const filePath = path.join(RUN_DIR, `${safeId}.json`);
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch {
    // Ignore cleanup
  }
}
