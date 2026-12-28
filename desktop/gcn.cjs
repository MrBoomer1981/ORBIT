const archive = 'https://gcn.nasa.gov/circulars'
const limit = 10

// The Atom feed carries only links. Never follow a supplied URL directly.
async function fetchGcn(get) {
  const feed = await get(archive + '.atom')
  if (feed.length > 16384 || !/<feed\b/.test(feed) || !/<\/feed>\s*$/.test(feed))
    throw Error('Invalid GCN feed')
  const links = /<link\s+href="https:\/\/gcn\.nasa\.gov\/circulars\/([1-9]\d{0,7})"\s*\/?>/
  const entries = feed.split(/<entry\b/).slice(1, limit + 1)
  const ids = entries.map((entry) => Number(links.exec(entry.split('</entry>')[0])?.[1]))
  if (ids.length !== limit || ids.some((id, i) => !id || (i > 0 && id >= ids[i - 1])))
    throw Error('Invalid GCN index')

  const records = []
  for (const id of ids) {
    const text = await get(archive + '/' + id + '.json')
    const { circularId, subject, createdOn, editedOn, version, eventId, eventType } = JSON.parse(text)
    if (circularId !== id) throw Error('GCN ID mismatch')
    // Keep only bibliographic metadata. No bodies or personal contact fields cross IPC.
    records.push({ circularId, subject, createdOn, editedOn, version, eventId, eventType })
  }
  return JSON.stringify(records)
}

module.exports = { fetchGcn }
