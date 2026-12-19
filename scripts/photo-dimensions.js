const { imageSize } = require('image-size');

function hasDimensions(dimensions) {
  return Number.isInteger(dimensions?.width) && dimensions.width > 0
    && Number.isInteger(dimensions?.height) && dimensions.height > 0;
}

async function readPhotoDimensions(url) {
  let lastError;

  // Photo headers can include large EXIF/ICC blocks. Read more only if needed.
  for (const bytes of [65536, 262144, 1048576, 4194304]) {
    const response = await fetch(url, {
      headers: { Range: `bytes=0-${bytes - 1}` },
      signal: AbortSignal.timeout(30000),
    });
    if (!response.ok) {
      await response.body?.cancel();
      throw new Error(`Cannot read photo dimensions (${response.status}): ${url}`);
    }

    try {
      const dimensions = imageSize(new Uint8Array(await response.arrayBuffer()));
      // Browsers display EXIF-rotated JPEGs with their axes swapped.
      const rotated = dimensions.orientation >= 5 && dimensions.orientation <= 8;
      const result = rotated
        ? { width: dimensions.height, height: dimensions.width }
        : { width: dimensions.width, height: dimensions.height };
      if (!hasDimensions(result)) throw new Error('Invalid image dimensions');
      return result;
    } catch (error) {
      lastError = error;
    }
  }

  throw new Error(`Cannot read photo dimensions: ${url}`, { cause: lastError });
}

async function resolvePhotoDimensions(url, uploadedAt, cached, readDimensions = readPhotoDimensions) {
  // An overwrite at the same S3 key must invalidate the saved dimensions.
  if (uploadedAt && cached?.uploadedAt === uploadedAt && hasDimensions(cached)) {
    return { width: cached.width, height: cached.height, uploadedAt };
  }

  const dimensions = await readDimensions(url);
  if (!hasDimensions(dimensions)) throw new Error(`Invalid image dimensions: ${url}`);
  return { width: dimensions.width, height: dimensions.height, uploadedAt };
}

module.exports = { readPhotoDimensions, resolvePhotoDimensions };
