import { apiFetch, apiFetchKeptAlive } from "./client"

/** Who made a photo and under which license. */
export interface PhotoCredit {
  source: string
  source_page: string
  title: string
  /** "" when the source names nobody. */
  author: string
  license: string
  license_url: string
}

export interface PhotoOption extends PhotoCredit {
  /** Names the photo when it is picked. */
  ref: string
  thumb_url: string
}

export interface PhotoOptions {
  /** What was searched: the recipe's name when the request had no words. */
  query: string
  photos: PhotoOption[]
}

/** Slow when the photo library is busy. */
export function findPhotos(id: number, query: string): Promise<PhotoOptions> {
  const q = query ? `?${new URLSearchParams({ q: query })}` : ""
  return apiFetchKeptAlive(`/foods/${id}/photos${q}`)
}

/** Other search words from the assistant; slow with a local model. */
export function suggestPhotoWords(id: number): Promise<{ words: string[] }> {
  return apiFetchKeptAlive(`/foods/${id}/photos/words`, { method: "POST" })
}

export function pickPhoto(
  id: number,
  ref: string
): Promise<{ image_path: string }> {
  return apiFetch(`/foods/${id}/photo`, {
    method: "POST",
    body: JSON.stringify({ ref }),
  })
}

export function getPhotoCredit(
  id: number
): Promise<{ credit: PhotoCredit | null }> {
  return apiFetch(`/foods/${id}/photo-credit`)
}
