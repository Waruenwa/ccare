const jwt = require('jsonwebtoken');
const CryptoJS = require('crypto-js');
const fs = require('fs/promises');

const cleanupUploadedFiles = async (files = []) => {
  await Promise.all(
    (Array.isArray(files) ? files : []).map(async (file) => {
      if (!file?.path) {
        return;
      }

      try {
        await fs.unlink(file.path);
      } catch (_) {
        // Ignore cleanup failures because the request is already being rejected.
      }
    }),
  );
};

const normalizeQuotedEnv = (value) =>
  String(value || '')
    .trim()
    .replace(/^['"]|['"]$/g, '');

const getSecretKey = () => {
  const configuredSecret = normalizeQuotedEnv(
    process.env.CHAT_SECRET_KEY || process.env.SecretKey,
  );
  if (configuredSecret) {
    return configuredSecret;
  }

  if (process.env.NODE_ENV === 'production') {
    throw new Error('SecretKey is not configured');
  }

  return 'chase';
};

const isPrimitiveInput = (value) =>
  typeof value === 'string' || typeof value === 'number';

const normalizeIdCard = (value) =>
  String(value || '')
    .trim()
    .replace(/\D/g, '');

const isValidIdCard = (idCard) => /^\d{13}$/.test(idCard);

const extractBearerToken = (authorizationHeader) => {
  if (
    typeof authorizationHeader === 'string' &&
    authorizationHeader.toLowerCase().startsWith('bearer ')
  ) {
    return authorizationHeader.slice(7).trim();
  }
  return '';
};

const extractTokenFromHeaders = (headers = {}) =>
  headers.tokenmobile ||
  headers.Tokenmobile ||
  extractBearerToken(headers.authorization);

const extractTokenFromSocket = (socket) =>
  socket?.handshake?.auth?.tokenmobile ||
  socket?.handshake?.auth?.token ||
  extractTokenFromHeaders(socket?.handshake?.headers || {});

const decodeTokenToUser = (token) => {
  const secretKey = getSecretKey();
  const decryptedBytes = CryptoJS.AES.decrypt(String(token || ''), secretKey);
  const decryptedToken = decryptedBytes.toString(CryptoJS.enc.Utf8);
  if (!decryptedToken) {
    throw new Error('Invalid token');
  }

  const decoded = jwt.verify(decryptedToken, secretKey);
  if (!decoded?.user) {
    throw new Error('Invalid token payload');
  }

  return decoded.user;
};

const auth = (req, res, next) => {
  try {
    const token = extractTokenFromHeaders(req.headers || {});
    if (!token) {
      void cleanupUploadedFiles(req.files);
      return res
        .status(401)
        .json({ status: false, message: 'Unauthorized' });
    }

    req.user = decodeTokenToUser(token);
    return next();
  } catch (error) {
    console.error('HTTP auth failed', error.message);
    void cleanupUploadedFiles(req.files);
    return res
      .status(401)
      .json({ status: false, message: 'Unauthorized' });
  }
};

const attachSocketUser = (socket, next) => {
  try {
    const token = extractTokenFromSocket(socket);
    if (!token) {
      return next();
    }

    socket.data = socket.data || {};
    socket.data.user = decodeTokenToUser(token);
    return next();
  } catch (error) {
    console.error('Socket auth failed', error.message);
    return next(new Error('Unauthorized'));
  }
};

module.exports = {
  auth,
  attachSocketUser,
  isPrimitiveInput,
  normalizeIdCard,
  isValidIdCard,
};
