// Keep byte offsets in the ZIP's original representation. A CDN's HEAD response
// can report the gzip transfer length, while 206 responses address original bytes.
export function fixSkatePackSize(source) {
  const start=source.indexOf('async function sizeOf(url, signal) {');
  const end=source.indexOf('\n// `storeFor`',start);
  if(start<0||end<0)throw Error('Skate ZIP loader changed; review its size probe.');
  return source.slice(0,start)+`async function sizeOf(url, signal) {
  const probe = await fetch(url, { headers: { Range: 'bytes=0-0' }, cache: 'no-store', signal });
  if (probe.body) probe.body.cancel().catch(() => {});
  if (probe.status === 200) throw new Error(url + ' ignores range requests, so the browser cannot read single files out of it');
  if (probe.status !== 206) throw new Error(url + ': HTTP ' + probe.status);
  const total = /^bytes 0-0\\/(\\d+)$/.exec(probe.headers.get('content-range') || '');
  const size = total ? Number(total[1]) : 0;
  if (!Number.isSafeInteger(size) || size < 22) throw new Error(url + ' did not report a valid ZIP size in Content-Range');
  return { size, tag: probe.headers.get('etag') || probe.headers.get('last-modified') || '' };
}
`+source.slice(end);
}
