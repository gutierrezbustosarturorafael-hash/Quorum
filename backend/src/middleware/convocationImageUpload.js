const path = require('path');
const { createUpload, cleanupUploadedFiles } = require('../utils/uploadFiles');

const allowedMimeTypes = new Set(['image/jpeg', 'image/png', 'image/webp', 'application/octet-stream']);
const allowedExtensions = new Set(['.jpg', '.jpeg', '.png', '.webp']);

const upload = createUpload({
  limits: {
    files: 3,
    fields: 1,
    parts: 4,
    fileSize: 2 * 1024 * 1024
  },
  fileFilter: (req, file, callback) => {
    const extension = path.extname(file.originalname).toLowerCase();
    if (!allowedExtensions.has(extension) || !allowedMimeTypes.has(file.mimetype)) {
      return callback(Object.assign(
        new Error('Solo se aceptan imágenes JPG, PNG o WebP.'),
        { statusCode: 400 }
      ));
    }
    callback(null, true);
  }
});

module.exports = (req, res, next) => {
  upload.array('imagenes', 3)(req, res, error => {
    if (error) {
      if (error.code === 'LIMIT_FILE_SIZE') {
        error.userMessage = 'Cada imagen debe pesar 2 MB o menos.';
      } else if (error.code === 'LIMIT_UNEXPECTED_FILE') {
        error.statusCode = 400;
        error.userMessage = 'Puedes adjuntar hasta 3 imágenes en el campo indicado.';
      } else if (!error.statusCode) {
        error.statusCode = 400;
      }
      return cleanupUploadedFiles(req).then(() => next(error), cleanupError => next(cleanupError));
    }
    next();
  });
};
