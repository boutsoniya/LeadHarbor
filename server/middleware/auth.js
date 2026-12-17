const jwt = require('jsonwebtoken');

module.exports = (req, res, next) => {
  const authorization = req.get('Authorization') || '';
  const [scheme, token, extra] = authorization.split(' ');

  if (scheme !== 'Bearer' || !token || extra) {
    return res.status(401).json({ message: 'A valid bearer token is required.' });
  }
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    return res.status(503).json({ message: 'Authentication is not configured.' });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET, {
      issuer: 'leadharbor-api',
      audience: 'leadharbor-client',
    });
    if (!decoded.user?.id) {
      return res.status(401).json({ message: 'Token is not valid.' });
    }
    req.user = decoded.user;
    return next();
  } catch (error) {
    return res.status(401).json({ message: 'Session is invalid or expired.' });
  }
};
