// diff.js — line-based text diff (screens 4/5: diff of current contract vs draft). Pure — node --test.
// Simple LCS over lines; fragments/contracts are small (quotas: ≤10 tables, ≤200 fields).

export function diffLines(a, b) {
  const A = String(a).split('\n'), B = String(b).split('\n');
  const n = A.length, m = B.length;
  // LCS table (n,m small by quota)
  const dp = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--)
      dp[i][j] = A[i] === B[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const out = [];
  let i = 0, j = 0;
  while (i < n && j < m) {
    if (A[i] === B[j]) { out.push({ type: 'same', line: A[i] }); i++; j++; }
    else if (dp[i + 1][j] >= dp[i][j + 1]) { out.push({ type: 'del', line: A[i] }); i++; }
    else { out.push({ type: 'add', line: B[j] }); j++; }
  }
  while (i < n) out.push({ type: 'del', line: A[i++] });
  while (j < m) out.push({ type: 'add', line: B[j++] });
  return out;
}

export function diffStats(a, b) {
  const d = diffLines(a, b);
  return {
    added: d.filter(x => x.type === 'add').length,
    removed: d.filter(x => x.type === 'del').length,
    same: d.filter(x => x.type === 'same').length
  };
}

// JSON pretty diff with stable key order (canonical, same as server canonicalForCompare style)
export function canonicalJson(v) {
  if (Array.isArray(v)) return '[' + v.map(canonicalJson).join(',') + ']';
  if (v && typeof v === 'object') return '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + canonicalJson(v[k])).join(',') + '}';
  return JSON.stringify(v);
}

export function diffFragment(a, b) {
  return diffLines(JSON.stringify(a, null, 2), JSON.stringify(b, null, 2));
}
