// api.js — HTTP client for ext/shacl + E11 admin channel (workstream 2, §4.1: no own persistence,
// everything goes through existing APIs). Endpoints (contracts/ldp-shacl-api-v1.yaml):
//   GET /shapes/                     source index (F3.6)
//   GET /shapes                      core contract, Turtle (F3.4)
//   GET /fragment                    core model.json (F3.5)
//   GET /apps/<slug>/shapes          package contract, Turtle (F3.2)
//   GET /apps/<slug>/fragment        raw fragment + hash + supersedes (F3.5)
//   POST /apps/<slug>/validate[/<table>]  W3C validation report (F4.1)
//   POST /admin/apps                 E11 install (screen 5, J6)
//   POST /admin/model                E11 v1 hot additive patch of the CORE model (screen 5, core branch)
//   GET  /admin/model                feature-detect of that channel (any status ≠ 404 = present)
export class ApiError extends Error {
  constructor(status, code, message) {
    super(message || code || `HTTP ${status}`);
    this.status = status;
    this.code = code;
  }
}

export function createApi({ base, token, fetchImpl }) {
  // fetchImpl/fetcher: when injected (e.g. window.sibStore.fetchAuthn in the host app), auth is
  // already handled by it — no Authorization header added here.
  const doFetch = fetchImpl || ((url, init) => {
    const headers = { ...(init?.headers || {}) };
    if (token) headers.Authorization = `Bearer ${token}`;
    return fetch(url, { ...init, headers });
  });

  async function req(path, { method = 'GET', accept, body, headers: extraHeaders } = {}) {
    const headers = { ...(extraHeaders || {}) };
    if (!fetchImpl && token) headers.Authorization = `Bearer ${token}`;
    if (accept) headers.Accept = accept;
    if (body !== undefined) headers['Content-Type'] = 'application/ld+json';
    const res = await doFetch(base.replace(/\/?$/, '') + path, {
      method, headers, body: body !== undefined ? JSON.stringify(body) : undefined
    });
    if (!res.ok) {
      let code = 'http_' + res.status, message = res.statusText;
      try {
        const err = await res.json();
        if (err && err.code) { code = err.code; message = err.message || code; }
      } catch { /* non-JSON error body */ }
      throw new ApiError(res.status, code, message);
    }
    return res;
  }

  return {
    index: () => req('/shapes/', { accept: 'application/ld+json' }).then(r => r.json()),
    coreContract: () => req('/shapes', { accept: 'text/turtle' }).then(async r => ({
      turtle: await r.text(), etag: r.headers.get('ETag')
    })),
    coreFragment: () => req('/fragment', { accept: 'application/json' }).then(r => r.json()),
    contract: (slug) => req(`/apps/${slug}/shapes`, { accept: 'text/turtle' }).then(async r => ({
      turtle: await r.text(), etag: r.headers.get('ETag')
    })),
    fragment: (slug) => req(`/apps/${slug}/fragment`, { accept: 'application/json' }).then(r => r.json()),
    validate: (slug, table, dataDoc) => req(`/apps/${slug}${table ? '/' + table : ''}/validate`, {
      method: 'POST', accept: 'application/ld+json', body: dataDoc
    }).then(r => r.json()),
    installPackage: (payload) => req('/admin/apps', {
      method: 'POST', accept: 'application/ld+json', body: payload
    }).then(r => r.json()),
    // POST /admin/model — hot additive publish of the core model (admin only, If-Match required).
    // hash = fragmentHash served by GET /fragment (sha256 of the raw model.json).
    publishCoreModel: ({ hash, model }) => req('/admin/model', {
      method: 'POST', accept: 'application/ld+json', body: { model },
      headers: { 'If-Match': `"${hash}"` }
    }).then(r => r.json()),
    // feature-detect of the channel: 401/403/405 mean it exists, 404 means absent (fallback = download)
    adminModelAvailable: () => req('/admin/model', { method: 'GET', accept: 'application/ld+json' })
      .then(() => true)
      .catch(e => (e instanceof ApiError ? e.status !== 404 : false)),
    // POST /shacl/preview — read-only draft compilation + optional sample validation (screen 4)
    preview: (body) => req('/shacl/preview', { method: 'POST', accept: 'application/ld+json', body })
      .then(r => r.json())
  };
}
