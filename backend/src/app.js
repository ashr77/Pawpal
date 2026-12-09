const path = require('path');
const express = require('express');
const session = require('express-session');
const pgSession = require('connect-pg-simple')(session);
const cors = require('cors');
const helmet = require('helmet');
const { pool } = require('./config/db');

// Route imports
const authRoutes = require('./routes/auth.routes');
const userRoutes = require('./routes/user.routes');
const reportRoutes = require('./routes/report.routes');
const uploadRoutes = require('./routes/upload.routes');
const petRoutes = require('./routes/pet.routes');
const reminderRoutes = require('./routes/reminder.routes');
const clinicRoutes = require('./routes/clinic.routes');
const imageRoutes = require('./routes/image.routes');
const articleRoutes = require('./routes/article.routes');
const adminRoutes = require('./routes/admin.routes');

const app = express();

// In production, never sign session cookies with a missing, placeholder or short secret.
const PLACEHOLDER_SECRETS = ['dev_secret_replace_in_env', 'replace_with_a_random_32_byte_secret'];
if (process.env.NODE_ENV === 'production') {
  const secret = process.env.SESSION_SECRET || '';
  if (secret.length < 32 || PLACEHOLDER_SECRETS.includes(secret)) {
    throw new Error('SESSION_SECRET must be a random value of at least 32 characters in production.');
  }
}

// Security and middleware
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);
app.use(
  cors({
    origin: 'http://localhost:5173',
    credentials: true,
  })
);
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Serve uploaded files statically: image files only, never rendered as documents.
// (Older uploads could carry any extension, e.g. .html; those are no longer served.)
const UPLOADED_IMAGE_EXT = /\.(jpe?g|png|gif|webp)$/i;
app.use(
  '/uploads',
  (req, res, next) => {
    if (!UPLOADED_IMAGE_EXT.test(req.path)) {
      return res.status(404).json({ error: 'Endpoint not found' });
    }
    res.set('X-Content-Type-Options', 'nosniff');
    res.set('Content-Security-Policy', "default-src 'none'; sandbox");
    return next();
  },
  express.static(require('./services/storage.service').UPLOAD_DIR)
);

// PostgreSQL-backed Session
app.use(
  session({
    store: new pgSession({
      pool: pool,
      tableName: 'session',
      createTableIfMissing: true,
    }),
    name: 'pawpal.sid',
    secret: process.env.SESSION_SECRET || 'dev_secret_replace_in_env',
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
    },
  })
);

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Mount modular API routes
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/upload', uploadRoutes);
app.use('/api/pets', petRoutes);
app.use('/api/reminders', reminderRoutes);
app.use('/api/clinics', clinicRoutes);
app.use('/api/images', imageRoutes);
app.use('/api/articles', articleRoutes.articles);
app.use('/api/article-categories', articleRoutes.categories);
app.get('/api/knowledge-hub', require('./controllers/article.controller').hubInfo);
app.use('/api/admin', adminRoutes);

// 404 handler
app.use((req, res) => {
  res.status(404).json({ error: 'Endpoint not found' });
});

// Centralized error handling
app.use((err, req, res, next) => {
  // Malformed ids in the URL (e.g. /api/pets/not-a-uuid): PostgreSQL "invalid text
  // representation". Answer like a missing record instead of a 500.
  if (err && err.code === '22P02') {
    return res.status(404).json({ error: 'Requested record was not found.' });
  }
  console.error('Unhandled server error:', err);
  const status = err.status || 500;
  const message = process.env.NODE_ENV === 'production' 
    ? 'Internal server error' 
    : err.message || 'Internal server error';
  res.status(status).json({ error: message });
});

module.exports = app;
