export async function findPlacePhoto(names: string[]): Promise<string | undefined> {
  const query = names.find((name) => /[A-Za-z]/.test(name)) ?? names[0]
  if (!query) return undefined

  const response = await fetch(
    `https://commons.wikimedia.org/w/rest.php/v1/search/page?q=${encodeURIComponent(query)}&limit=3`,
  )
  if (!response.ok) throw new Error(`Wikimedia photo search failed (${response.status}).`)
  const payload = await response.json() as {
    pages?: Array<{ title?: string; thumbnail?: { url?: string } }>
  }
  const page = payload.pages?.find((item) => item.title && item.thumbnail?.url)
  if (!page?.title) return undefined

  const imageParams = new URLSearchParams({
    action: 'query',
    titles: page.title,
    prop: 'imageinfo',
    iiprop: 'url',
    iiurlwidth: '640',
    format: 'json',
    origin: '*',
  })
  const imageResponse = await fetch(`https://commons.wikimedia.org/w/api.php?${imageParams}`)
  if (!imageResponse.ok) throw new Error(`Wikimedia image lookup failed (${imageResponse.status}).`)
  const imagePayload = await imageResponse.json() as {
    query?: { pages?: Record<string, { imageinfo?: Array<{ thumburl?: string; url?: string }> }> }
  }
  const imageInfo = Object.values(imagePayload.query?.pages ?? {})[0]?.imageinfo?.[0]
  const imageUrl = imageInfo?.thumburl ?? imageInfo?.url
  if (!imageUrl || !['thumb.wikimedia.org', 'upload.wikimedia.org'].includes(new URL(imageUrl).hostname)) {
    return undefined
  }
  return imageUrl
}
