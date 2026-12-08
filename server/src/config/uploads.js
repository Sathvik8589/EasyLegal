const maxFileMb = Number(process.env.MAX_FILE_MB ?? '10');

if (!Number.isFinite(maxFileMb) || maxFileMb <= 0) {
  throw new Error('MAX_FILE_MB must be a positive number.');
}

export const maxUploadBytes = Math.floor(maxFileMb * 1024 * 1024);

if (maxUploadBytes < 1) {
  throw new Error('MAX_FILE_MB must allow at least one byte.');
}

const maxImages = Number(process.env.MAX_IMAGES ?? '5');

if (!Number.isInteger(maxImages) || maxImages < 1) {
  throw new Error('MAX_IMAGES must be a positive integer.');
}

export const maxUploadImages = maxImages;
export const maxImageBytes = 4 * 1024 * 1024;
