// The game's updater: where it is played with `npm run play` (tools/play.mjs), it can ask that server what is new on
// GitHub, and have it pulled and built, from its own menus. Anywhere else (served some other way, or on Patch) there
// is no such server, and the menus never mention it.
export function createUpdater({ onChange = () => {} } = {}) {
  const state = { can: false, checking: false, busy: false, behind: 0, subjects: [], why: '', done: null, failed: null, offline: false };
  async function check(fresh = false) {
    if (location.protocol !== 'http:' || !/^(127\.0\.0\.1|localhost)$/.test(location.hostname)) return state;
    state.checking = true; onChange(state);
    try {
      const r = await fetch(`./__update/status${fresh ? '?fresh' : ''}`, { cache: 'no-store' });
      if (!r.ok) throw new Error(String(r.status));
      const s = await r.json();
      Object.assign(state, { can: Boolean(s.can), behind: s.behind ?? 0, subjects: s.subjects ?? [], why: s.why ?? '', offline: Boolean(s.offline), local: s.local });
    } catch { state.can = false; }
    state.checking = false; onChange(state);
    return state;
  }
  async function run() {
    if (state.busy) return state;
    state.busy = true; state.failed = null; onChange(state);
    try {
      const r = await fetch('./__update', { method: 'POST', headers: { 'X-Small-Magic': 'update' } });
      const o = await r.json();
      if (o.ok && o.updated) { state.done = o; onChange(state); setTimeout(() => location.reload(), 1200); return state; }
      if (o.ok) { state.behind = 0; state.why = o.why ?? ''; } else state.failed = o.why ?? 'The update failed';
    } catch { state.failed = 'Lost the game server: is npm run play still running?'; }
    state.busy = false; onChange(state);
    return state;
  }
  /** What the menu writes beside its line for it. */
  const told = () => (state.busy ? 'updating…' : state.checking ? 'looking…' : state.failed ? 'failed' : state.offline ? 'GitHub not reached' : state.behind ? `${state.behind} new` : 'up to date');
  return { state, check, run, told };
}
