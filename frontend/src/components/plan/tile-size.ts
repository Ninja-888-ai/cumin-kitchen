/** Every tile has this size in every state, so nothing moves when the plan
 *  changes (D6). The photo takes the top 108 px. On a board where no meal
 *  has a photo (`data-tiles="compact"`, see `boardHasPhotos`) the photo
 *  shrinks to a 40 px band that keeps the badge, and the tile to 152 px. */
export const TILE = "h-[236px] [[data-tiles=compact]_&]:h-[152px]"
export const TILE_PHOTO = "h-[108px] [[data-tiles=compact]_&]:h-10"
