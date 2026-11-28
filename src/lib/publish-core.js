// publish-core.js — pure helpers of the screen 5 "Publish" button for an EXISTING core table
// (POST /admin/model channel, E11 v1). No DOM — node --test.

// Feature-detect result → does the server expose the hot core-model channel?
// The route answers 401 (unauthenticated) / 403 (non-admin) / 405 (non-POST) when present,
// 404 when the ext/route is absent → fallback = download model.json.
export function canalPresent(statusOrError) {
  if (statusOrError instanceof Error) return false;          // network error → no proof of channel
  if (typeof statusOrError === 'number') return statusOrError !== 404;
  return false;
}

// ApiError status → i18n key of the inline message shown under the Publish button.
export function corePublishErrorKey(status) {
  if (status === 409) return 'pub.core.409';   // If-Match stale: modified on the server meanwhile
  if (status === 403) return 'pub.core.403';   // admin role required
  if (status === 422) return 'pub.core.422';   // non-additive diff or validation failed
  if (status === 428) return 'pub.core.428';   // If-Match missing (should not happen: hash read first)
  return 'pub.core.ko';
}

// body sent to POST /admin/model: the whole edited core fragment (annexe A), nothing else.
export function corePublishBody(fragment) {
  return { model: fragment };
}
