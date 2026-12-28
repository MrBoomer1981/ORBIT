const query = new URLSearchParams(location.search)
const legacyCheck = query.has('test') && !query.has('neighborhood')
if (location.hash === '#classic' || legacyCheck) void import('./main')
else void import('./pilot')

// Both workspaces own their canvas and shortcuts. Reload only for an
// explicit workspace change, never for a change of scale or destination.
export function switchAtlas(classic: boolean) {
  history.replaceState(null, '', location.pathname + (classic ? '#classic' : ''))
  location.reload()
}
