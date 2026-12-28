const photoLookups = new Map<string, Promise<string | undefined>>()

export function findPlacePhoto(names: string[]): Promise<string | undefined> {
  const key = names.join('\u0000')
  const cached = photoLookups.get(key)
  if (cached) return cached

  const lookup = lookupPlacePhoto(names)
  photoLookups.set(key, lookup)
  void lookup.catch(() => photoLookups.delete(key))
  return lookup
}

async function lookupPlacePhoto(names: string[]): Promise<string | undefined> {
  const normalize = (value: string) => value.toLocaleLowerCase().replace(/[^a-z0-9]/g, '')
  const queries = [...new Set(names.filter((name) => /[A-Za-z]/.test(name)).map((name) => name.trim()).filter(Boolean))]
  const useLargerThumbnail = (imageUrl: string) => {
    const url = new URL(imageUrl)
    if (url.hostname === 'thumb.wikimedia.org') {
      url.pathname = url.pathname.replace(/\/\d+px-/, '/960px-')
    }
    return url.toString()
  }

  for (const query of queries) {
    const title = encodeURIComponent(query.replace(/ /g, '_'))
    const response = await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${title}`)
    if (response.status === 404) continue
    if (!response.ok) throw new Error(`Wikipedia photo lookup failed (${response.status}).`)
    const payload = await response.json() as {
      title?: string
      thumbnail?: { source?: string }
      originalimage?: { source?: string }
    }
    if (!payload.title || !normalize(payload.title).includes(normalize(query))) continue
    const imageUrl = payload.thumbnail?.source ?? payload.originalimage?.source
    if (imageUrl && ['thumb.wikimedia.org', 'upload.wikimedia.org'].includes(new URL(imageUrl).hostname)) {
      return useLargerThumbnail(imageUrl)
    }
  }

  for (const query of queries) {
    const response = await fetch(
      `https://commons.wikimedia.org/w/rest.php/v1/search/page?q=${encodeURIComponent(query)}&limit=10`,
    )
    if (!response.ok) throw new Error(`Wikimedia photo search failed (${response.status}).`)
    const payload = await response.json() as {
      pages?: Array<{ title?: string; thumbnail?: { url?: string } }>
    }
    const page = payload.pages?.find((item) =>
      item.title?.startsWith('File:')
      && normalize(item.title).includes(normalize(query))
      && item.thumbnail?.url
      && ['thumb.wikimedia.org', 'upload.wikimedia.org'].includes(new URL(item.thumbnail.url).hostname),
    )
    if (page?.thumbnail?.url) return useLargerThumbnail(page.thumbnail.url)
  }
  return undefined
}
