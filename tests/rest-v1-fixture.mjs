// Shared prelude for tests compiling the tagged SDK REST path with a fake
// Electron bridge. These fixtures do not configure Hermes Cloud connections.
export function localRestPrelude(clientSource) {
  const begin = clientSource.indexOf('const inFlightGetsByTransport =')
  const end = clientSource.indexOf('export function hermesApiAs<T>', begin)
  if (begin < 0 || end < 0) throw Error('Hermes v1 REST coalescing contract changed')
  return 'const $connectionsRegistry={get:()=>null};\n' + clientSource.slice(begin, end)
}
