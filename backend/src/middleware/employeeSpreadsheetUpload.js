const { createUpload } = require('../utils/uploadFiles');
const { isAllowedEmployeeMeetingDocument } = require('../utils/employeeMeetingDocument');

module.exports = createUpload({
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter: (req, file, callback) => {
    if (!isAllowedEmployeeMeetingDocument(file.originalname, file.mimetype)) {
      const error = new Error('Solo se aceptan documentos PDF, Word o Excel.');
      error.statusCode = 400;
      return callback(error);
    }
    callback(null, true);
  }
}); 
