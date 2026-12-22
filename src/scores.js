// The daily high-score tables. A score is a game id, a day (YYYY-MM-DD), a name of 1-6 letters A-Z and a whole
// number. They live in a Supabase table (see ../sql/scores.sql, table tl_scores) so everyone sees the same board;
// until that table exists, or when offline, scores are kept on this device only and the board shows those.
const SB = { url: 'https://msxbtpnpioqtypkfyzhm.supabase.co', key: 'sb_publishable_jPR6r7DVZTNMv_KPesf8uw_urETvpwt', table: 'tl_scores' };
const KEY = 'tl:scores';
const SHARED = false;                            // turn on once sql/scores.sql has been run in Supabase; until then asking only logs a red 404 in the console
let offUntil = SHARED ? 0 : Infinity;                                 // the shared board did not answer (no table yet, or offline): leave it alone for five minutes
const local = () => { try { const o = JSON.parse(localStorage.getItem(KEY) || '{}'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } };
const rest = (q, opt = {}) => fetch(`${SB.url}/rest/v1/${SB.table}${q}`, { ...opt, headers: { apikey: SB.key, Authorization: 'Bearer ' + SB.key, 'Content-Type': 'application/json', ...(opt.headers || {}) } });
// a name as an arcade machine takes it: capitals A-Z only, six at most
export const clean = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);   // 12-23: a name you type yourself: letters and digits, ten at most (was six letters)
const okRow = r => r && typeof r.name === 'string' && /^[A-Z0-9]{1,10}$/.test(r.name) && Number.isFinite(r.score);
const okDay = d => /^\d{4}-\d{2}-\d{2}$/.test(d);
const merge = (a, b, n) => { const seen = new Set(), out = []; for (const r of [...a, ...b].sort((x, y) => y.score - x.score)) { const k = r.name + '|' + r.score; if (seen.has(k)) continue; seen.add(k); out.push({ name: r.name, score: r.score }); if (out.length >= n) break; } return out; };

// the best n scores for a game on a day, highest first: [{ name, score }]. shared = whether they came from the common board
export async function top(game, day, n = 10) {
  const mine = (local()[game + '|' + day] || []).filter(okRow);
  if (okDay(day) && Date.now() > offUntil) try { const r = await rest(`?select=name,score&game=eq.${encodeURIComponent(game)}&day=eq.${day}&order=score.desc&limit=${n}`); if (r.ok) { const rows = (await r.json()).filter(okRow); return { rows: merge(rows, mine, n), shared: true }; } offUntil = Date.now() + 300000; } catch (e) { offUntil = Date.now() + 300000; }
  return { rows: merge(mine, [], n), shared: false };
}
// record a score. Resolves to { rows, shared, rank } (rank = 1-based place of this score on the day's board, 0 if off it)
export async function submit(game, day, name, score, n = 10) {
  name = clean(name) || 'AAA'; score = Math.max(0, Math.min(2147483647, Math.round(+score || 0)));
  const all = local(), k = game + '|' + day; all[k] = merge([{ name, score }], (all[k] || []).filter(okRow), 50);
  const keys = Object.keys(all).sort((a, b) => a.split('|')[1] < b.split('|')[1] ? -1 : 1); while (keys.length > 60) delete all[keys.shift()];   // about two months
  try { localStorage.setItem(KEY, JSON.stringify(all)); } catch (e) {}
  if (okDay(day) && Date.now() > offUntil) try { await rest('', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ game, day, name, score }) }); } catch (e) {}
  const t = await top(game, day, n); return { ...t, rank: t.rows.findIndex(r => r.name === name && r.score === score) + 1 };
}
