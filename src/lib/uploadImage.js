import { adminApi } from '@/lib/api';

const MAX_BYTES = 8 * 1024 * 1024;

export const ACCEPTED_IMAGES = 'image/jpeg,image/png,image/webp,image/gif';

/** Checks the file, uploads it through the backend and returns its URL. */
export async function uploadImage(file, onProgress) {
    if (!file.type.startsWith('image/')) throw new Error('That file isn’t an image.');
    if (file.size > MAX_BYTES) throw new Error('Images can be up to 8MB. Choose a smaller one.');

    const result = await adminApi.uploadImage(file, { onProgress });
    return result.data.url;
}
