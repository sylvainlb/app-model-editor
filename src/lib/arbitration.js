// arbitration.js — journal d'arbitrage humain de l'assistant IA (écran 3, C11):
// une proposition est acceptée ou refusée, JAMAIS appliquée en silence ; une proposition
// refusée n'apparaît jamais dans le fragment. Pure logic with injectable storage — node --test.

export function createJournal(storage, key = 'app-model-editor:arbitration') {
  function read() {
    try { return JSON.parse(storage.getItem(key) || '[]'); } catch { return []; }
  }
  function write(list) { storage.setItem(key, JSON.stringify(list)); }

  return {
    list: () => read(),
    // record a proposal as pending; returns the entry. The caller applies the payload to the
    // draft ONLY on explicit accept() — never here.
    propose(entry) {
      const list = read();
      const e = {
        id: 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
        ts: new Date().toISOString(),
        status: 'pending', // pending | accepted | refused
        kind: entry.kind,          // 'align_proposal' | 'nl2fragment'
        summary: entry.summary,
        payload: entry.payload     // { table, field, key, value } | { fragment }
      };
      list.push(e); write(list);
      return e;
    },
    decide(id, decision) {
      if (!['accepted', 'refused'].includes(decision)) throw new Error('decision must be accepted|refused');
      const list = read();
      const e = list.find(x => x.id === id);
      if (!e) throw new Error('unknown proposal ' + id);
      e.status = decision; e.decidedAt = new Date().toISOString();
      write(list);
      return e;
    }
  };
}

// Apply an ACCEPTED align proposal to a draft fragment. Refused/pending proposals never apply (C11).
export function applyAcceptedProposal(fragment, entry) {
  if (entry.status !== 'accepted') throw new Error('only accepted proposals apply (C11)');
  if (entry.kind !== 'align_proposal') throw new Error('not an align proposal');
  const { table, field, key, value } = entry.payload;
  const f = { ...fragment, tables: { ...fragment.tables } };
  const t = { ...f.tables[table], fields: { ...f.tables[table].fields } };
  t.fields[field] = { ...t.fields[field], [key]: value };
  f.tables[table] = t;
  return f;
}
