const db = require('../config/db');
const authService = require('../services/auth.service');

// Errors with a deliberate status/message (409, 429, 503, ...) are returned as-is.
function sendAuthError(res, err) {
  return res.status(err.status).json({ error: err.message });
}

// Issue a NEW session id on sign-in (prevents session fixation), then store the user.
function startSession(req, user) {
  return new Promise((resolve, reject) => {
    req.session.regenerate((err) => {
      if (err) return reject(err);
      req.session.user = {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        phone: user.phone,
        area: user.area,
      };
      return resolve(req.session.user);
    });
  });
}

async function register(req, res, next) {
  try {
    const { name, email, password, phone, area } = req.body;

    const existing = await db.query('SELECT id FROM users WHERE LOWER(email) = LOWER($1);', [email]);
    if (existing.rows.length > 0) {
      return res.status(409).json({ error: 'An account with this email address already exists.' });
    }

    // local: bcrypt in public.users (original); supabase: also creates the Supabase Auth user
    const newUser = await authService.registerUser({ name, email, password, phone, area });

    // Establish session (new session id)
    await startSession(req, newUser);

    return res.status(201).json({
      message: 'Registration successful',
      user: req.session.user,
    });
  } catch (err) {
    if (err instanceof authService.AuthServiceError) return sendAuthError(res, err);
    next(err);
  }
}

async function login(req, res, next) {
  try {
    const { email, password } = req.body;

    // local: bcrypt check (original); supabase: checked by Supabase Auth
    const user = await authService.verifyCredentials(email, password);
    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    await startSession(req, user);

    return res.json({
      message: 'Login successful',
      user: req.session.user,
    });
  } catch (err) {
    if (err instanceof authService.AuthServiceError) return sendAuthError(res, err);
    next(err);
  }
}

function logout(req, res) {
  req.session.destroy((err) => {
    if (err) {
      return res.status(500).json({ error: 'Could not log out at this time.' });
    }
    res.clearCookie('pawpal.sid');
    res.clearCookie('connect.sid');
    return res.json({ message: 'Logged out successfully.' });
  });
}

async function getMe(req, res, next) {
  try {
    if (!req.session || !req.session.user) {
      return res.json({ user: null });
    }

    const result = await db.query(
      'SELECT id, name, email, phone, area, role, created_at FROM users WHERE id = $1;',
      [req.session.user.id]
    );

    if (result.rows.length === 0) {
      req.session.destroy();
      return res.json({ user: null });
    }

    const user = result.rows[0];
    req.session.user = user;
    return res.json({ user });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  register,
  login,
  logout,
  getMe,
};

