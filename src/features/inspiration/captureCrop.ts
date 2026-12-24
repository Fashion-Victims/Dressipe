/** Geometry of the capture crop. A crop is in fractions (0-1) of the image, so it survives rotation. */
export type Crop = { x: number; y: number; width: number; height: number };
export type Handle = 'move' | 'topLeft' | 'topRight' | 'bottomLeft' | 'bottomRight';
export type Size = { width: number; height: number };

export const FULL_CROP: Crop = { x: 0, y: 0, width: 1, height: 1 };
/** Smallest crop side, so a slip of the finger cannot leave an unusable sliver. */
export const MIN_CROP = 0.15;
/** Longest side of the working image: enough detail for one garment and well under the 4 MB limit. */
export const MAX_SIDE = 2400;

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

/** Size of the whole image inside the stage, keeping its proportions. */
export function fitImage(image: Size, stage: Size): Size {
  const scale = Math.min(stage.width / image.width, stage.height / image.height);
  return { width: image.width * scale, height: image.height * scale };
}

/** `dx` and `dy` are fractions of the image, measured from where the drag started. */
export function dragCrop(start: Crop, handle: Handle, dx: number, dy: number): Crop {
  const right = start.x + start.width; const bottom = start.y + start.height;
  if (handle === 'move') {
    return { ...start, x: clamp(start.x + dx, 0, 1 - start.width), y: clamp(start.y + dy, 0, 1 - start.height) };
  }
  const left = handle === 'topLeft' || handle === 'bottomLeft';
  const top = handle === 'topLeft' || handle === 'topRight';
  const x = left ? clamp(start.x + dx, 0, right - MIN_CROP) : start.x;
  const y = top ? clamp(start.y + dy, 0, bottom - MIN_CROP) : start.y;
  return {
    x, y,
    width: (left ? right : clamp(right + dx, start.x + MIN_CROP, 1)) - x,
    height: (top ? bottom : clamp(bottom + dy, start.y + MIN_CROP, 1)) - y,
  };
}

/** Crop in whole pixels, always inside the image. */
export function cropPixels(crop: Crop, image: Size) {
  const originX = clamp(Math.round(crop.x * image.width), 0, image.width - 1);
  const originY = clamp(Math.round(crop.y * image.height), 0, image.height - 1);
  return {
    originX, originY,
    width: clamp(Math.round(crop.width * image.width), 1, image.width - originX),
    height: clamp(Math.round(crop.height * image.height), 1, image.height - originY),
  };
}

/** Resize for the longest side, or null when the image is already small enough. */
export function fitLongestSide(size: Size): { width: number } | { height: number } | null {
  if (Math.max(size.width, size.height) <= MAX_SIDE) return null;
  return size.width >= size.height ? { width: MAX_SIDE } : { height: MAX_SIDE };
}
