// Translate canned session rows to the v1 wire shape. Leave explicit live/stored
// and error responses alone so contract-specific tests exercise their own data.
export async function sessionListFixture(request, route, method, params, ...rest) {
  const response = await request(route, method, params, ...rest)
  if (method !== 'session.list' || !Array.isArray(response?.sessions) || response.scope || params?.title !== undefined) return response
  return { ...response, scope: params.scope, sessions: params.scope === 'live' ? [] : response.sessions }
}
