const path = require('path');

const allowedTypes = new Map([
  ['.pdf', 'application/pdf'],
  ['.doc', 'application/msword'],
  ['.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
  ['.xls', 'application/vnd.ms-excel'],
  ['.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
  ['.xlsb', 'application/vnd.ms-excel.sheet.binary.macroEnabled.12']
]);

const getEmployeeMeetingDocumentType = filename =>
  path.extname(String(filename || '')).toLowerCase().slice(1).toUpperCase();

module.exports = {
  allowedEmployeeMeetingDocumentTypes: [...allowedTypes.keys()].map(extension => extension.slice(1).toUpperCase()),
  getEmployeeMeetingDocumentType,
  isAllowedEmployeeMeetingDocument: (filename, mimeType) => {
    const expectedMime = allowedTypes.get(path.extname(String(filename || '')).toLowerCase());
    return Boolean(expectedMime
      && (mimeType === expectedMime || mimeType === 'application/octet-stream'));
  }
};
