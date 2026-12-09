import multer from 'multer';

const mem = multer.memoryStorage();
export const imageUpload = multer({ storage: mem, limits: { fileSize: 5 * 1024 * 1024, files: 10 } });
export const documentUpload = multer({ storage: mem, limits: { fileSize: 10 * 1024 * 1024, files: 1 } });
