// Translate canned session rows to the v1 wire shape. Leave explicit live/stored
// and error responses alone so contract-specific tests exercise their own data.
export async function sessionListFixture(request, route, method, params, ...rest) {
  const response = await request(route, method, params, ...rest)
  if (method !== 'session.list' || !Array.isArray(response?.sessions) || response.scope || params?.title !== undefined) return response
  return { ...response, scope: params.scope, sessions: params.scope === 'live' ? [] : response.sessions }
}

// The recent list reads host.listPersistedSessions. Tests describe a profile's sessions once, in their
// requestProfile('session.list') handler, so serve the same rows there. A handler that answers per scope keeps
// them under 'stored'. The handler is looked up per call because tests replace it.
export const persistedSessionsFixture = host => async (route, { limit }) => {
  const reply = await host.requestProfile(route, 'session.list', { limit, scope: 'stored' })
  if (reply?.error) throw reply.error
  return reply
}
