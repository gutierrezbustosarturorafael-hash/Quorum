const formats = [
  {
    extensions: ['.jpg', '.jpeg'],
    contentType: 'image/jpeg',
    matches: header => header.length >= 3
      && header[0] === 0xff
      && header[1] === 0xd8
      && header[2] === 0xff
  },
  {
    extensions: ['.png'],
    contentType: 'image/png',
    matches: header => header.length >= 8
      && header.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  },
  {
    extensions: ['.webp'],
    contentType: 'image/webp',
    matches: header => header.length >= 12
      && header.toString('ascii', 0, 4) === 'RIFF'
      && header.toString('ascii', 8, 12) === 'WEBP'
  }
];

const detectConvocationImageFormat = (header, extension, mimeType) => {
  const format = formats.find(item =>
    item.matches(header)
    && item.extensions.includes(String(extension || '').toLowerCase())
    && (mimeType === 'application/octet-stream' || mimeType === item.contentType)
  );
  if (!format) {
    const error = new Error('Una de las imágenes no coincide con su formato JPG, PNG o WebP.');
    error.statusCode = 400;
    throw error;
  }
  return {
    extension: format.extensions[0],
    contentType: format.contentType
  };
};

module.exports = detectConvocationImageFormat;
