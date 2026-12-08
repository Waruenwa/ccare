const http = require('http');
const https = require('https');

const normalizeQuotedEnv = (value) =>
  String(value || '')
    .trim()
    .replace(/^['"]|['"]$/g, '');

const getBearerToken = (authorizationHeader) => {
  const authorization = String(authorizationHeader || '').trim();
  if (authorization.toLowerCase().startsWith('bearer ')) {
    return authorization.slice(7).trim();
  }

  return '';
};

const getAdminTokenFromRequest = (req) =>
  getBearerToken(req.headers.authorization) ||
  String(req.headers['x-admin-token'] || '').trim();

const getAdminApiUrl = () =>
  normalizeQuotedEnv(process.env.ADMIN_API_URL) || 'http://197.1.1.130:5900';

const getAllowedAdminIds = () => {
  const configuredIds = normalizeQuotedEnv(process.env.ADMIN_ALLOWED_USER_IDS);
  const ids = configuredIds || 'N796,0007,O100';

  return new Set(
    ids
      .split(',')
      .map((id) => id.trim())
      .filter(Boolean),
  );
};

const requestJson = (url, options = {}) =>
  new Promise((resolve, reject) => {
    const targetUrl = new URL(url);
    const client = targetUrl.protocol === 'https:' ? https : http;

    const request = client.request(
      targetUrl,
      {
        method: options.method || 'GET',
        headers: options.headers || {},
        timeout: options.timeout || 5000,
      },
      (response) => {
        let body = '';

        response.setEncoding('utf8');
        response.on('data', (chunk) => {
          body += chunk;
        });
        response.on('end', () => {
          if (response.statusCode < 200 || response.statusCode >= 300) {
            return reject(new Error(`Admin API returned ${response.statusCode}`));
          }

          try {
            return resolve(JSON.parse(body));
          } catch (error) {
            return reject(error);
          }
        });
      },
    );

    request.on('timeout', () => {
      request.destroy(new Error('Admin API request timed out'));
    });
    request.on('error', reject);
    request.end();
  });

const adminAuth = async (req, res, next) => {
  try {
    const token = getAdminTokenFromRequest(req);
    if (!token) {
      return res.status(401).json({ status: false, message: 'Unauthorized' });
    }

    const profileResponse = await requestJson(`${getAdminApiUrl()}/getprofile`, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });
    const profile = profileResponse?.data;

    if (!profile || !getAllowedAdminIds().has(profile?.UserID)) {
      return res.status(403).json({ status: false, message: 'Forbidden' });
    }

    req.admin = profile;
    req.user = {
      role: 'admin',
      user_id: profile.UserID,
      username: profile.EUserName,
    };

    return next();
  } catch (error) {
    console.error('Admin auth failed', error.message);
    return res.status(401).json({ status: false, message: 'Unauthorized' });
  }
};

module.exports = { adminAuth };
