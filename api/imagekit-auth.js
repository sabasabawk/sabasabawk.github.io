const crypto = require('crypto');

const CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

/* Returns true only for a valid, unexpired Firebase login token */
async function isSignedIn(req) {
  try {
    const projectId = process.env.FIREBASE_PROJECT_ID;
    const idToken = String(req.headers.authorization || '').replace(/^Bearer /, '');
    const [head, body, sign] = idToken.split('.');
    if (!projectId || !sign) return false;

    const decode = (part) => JSON.parse(Buffer.from(part, 'base64url').toString());
    const header = decode(head);
    const payload = decode(body);
    const now = Math.floor(Date.now() / 1000);

    if (header.alg !== 'RS256') return false;
    if (payload.aud !== projectId) return false;
    if (payload.iss !== 'https://securetoken.google.com/' + projectId) return false;
    if (!payload.sub || !(payload.exp > now)) return false;

    const certs = await (await fetch(CERTS_URL)).json();
    const cert = certs[header.kid];
    if (!cert) return false;

    return crypto
      .createVerify('RSA-SHA256')
      .update(head + '.' + body)
      .verify(cert, sign, 'base64url');
  } catch (error) {
    console.error('Login check failed:', error.message);
    return false;
  }
}

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Authorization');
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  /* Login is enforced only after REQUIRE_LOGIN is set to true in Vercel */
  if (process.env.REQUIRE_LOGIN === 'true' && !(await isSignedIn(req))) {
    return res.status(401).json({ error: 'Please sign in again.' });
  }

  const privateKey = process.env.IMAGEKIT_PRIVATE_KEY;
  const token = crypto.randomUUID();
  const expire = Math.floor(Date.now() / 1000) + 2400;

  const signature = crypto
    .createHmac('sha1', privateKey)
    .update(token + expire)
    .digest('hex');

  res.status(200).json({ token, expire, signature });
};
