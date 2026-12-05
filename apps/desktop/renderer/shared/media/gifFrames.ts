/** Parse GIF blocks rather than counting bytes inside compressed image data. */
export function gifFrameCount(bytes: Uint8Array): number {
  if (
    bytes.length < 14 ||
    !/^GIF8[79]a$/.test(String.fromCharCode(...bytes.subarray(0, 6)))
  )
    throw new Error("The converted artwork is not a GIF.");
  let position = 13 + (bytes[10] & 128 ? 3 * (1 << ((bytes[10] & 7) + 1)) : 0),
    frames = 0;
  const skipBlocks = () => {
    while (position < bytes.length) {
      const length = bytes[position++];
      if (!length) return;
      position += length;
      if (position > bytes.length) throw new Error("Incomplete GIF artwork.");
    }
    throw new Error("Incomplete GIF artwork.");
  };
  while (position < bytes.length) {
    const marker = bytes[position++];
    if (marker === 0x3b) return frames;
    if (marker === 0x21) {
      position++;
      skipBlocks();
      continue;
    }
    if (marker !== 0x2c || position + 9 > bytes.length)
      throw new Error("Invalid GIF artwork.");
    const packed = bytes[position + 8];
    position += 9;
    if (packed & 128) position += 3 * (1 << ((packed & 7) + 1));
    position++;
    skipBlocks();
    frames++;
  }
  throw new Error("Incomplete GIF artwork.");
}
