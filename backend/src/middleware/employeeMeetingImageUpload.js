const path = require('path');
const { createUpload, cleanupUploadedFiles } = require('../utils/uploadFiles');

const allowedMimeTypes = new Set(['image/jpeg', 'image/png', 'image/webp', 'application/octet-stream']);
const allowedExtensions = new Set(['.jpg', '.jpeg', '.png', '.webp']);

const upload = createUpload({
  limits: {
    files: 4,
    fileSize: 2 * 1024 * 1024
  },
  fileFilter: (req, file, callback) => {
    const extension = path.extname(file.originalname).toLowerCase();
    if (!allowedExtensions.has(extension) || !allowedMimeTypes.has(file.mimetype)) {
      const error = new Error('Solo se aceptan imágenes JPG, PNG o WebP.');
      error.statusCode = 400;
      return callback(error);
    }
    callback(null, true);
  }
});

module.exports = (req, res, next) => {
  upload.array('imagenes', 4)(req, res, error => {
    if (error) {
      if (error.code === 'LIMIT_FILE_SIZE') {
        error.statusCode = 400;
        error.userMessage = 'Cada imagen debe pesar 2 MB o menos.';
      } else if (error.code === 'LIMIT_UNEXPECTED_FILE' || error.code === 'LIMIT_FILE_COUNT') {
        error.statusCode = 400;
        error.userMessage = 'Puedes agregar hasta 4 imágenes a la reunión.';
      } else if (!error.statusCode) {
        error.statusCode = 400;
      }
      return cleanupUploadedFiles(req).then(
        () => next(error),
        cleanupError => next(cleanupError)
      );
    }
    return next();
  });
};
