import imageCompression from 'browser-image-compression';
import compressionWorkerUrl from 'browser-image-compression/dist/browser-image-compression.js?url';

const maxCompressedBytes = 3 * 1024 * 1024;

export async function compressImage(file) {
  try {
    const compressed = await imageCompression(file, {
      fileType: 'image/jpeg',
      libURL: compressionWorkerUrl,
      maxSizeMB: 2.9,
      maxWidthOrHeight: 1600,
      useWebWorker: true,
    });

    if (compressed.size >= maxCompressedBytes) {
      throw new Error('The compressed image is still too large.');
    }

    const filename = file.name.replace(/\.[^.]+$/, '') || 'image-page';
    return new File([compressed], `${filename}.jpg`, {
      type: 'image/jpeg',
      lastModified: file.lastModified,
    });
  } catch (error) {
    throw new Error(
      `Could not prepare "${file.name}" for upload. Try a smaller, clearer JPG, PNG, or WEBP image.`,
      { cause: error },
    );
  }
}
