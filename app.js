const express = require('express');
const session = require('express-session');
const bcrypt = require('bcrypt');
const bodyParser = require('body-parser');
const { rateLimit } = require('express-rate-limit');
const db = require('./db');
const exphbs = require('express-handlebars');
const validateItem = require('./validateItem');


const app = express();
const PORT = 3000;
const SEARCH_SERVICE_URL = process.env.SEARCH_SERVICE_URL || 'http://127.0.0.1:3008';
const { SESSION_SECRET } = process.env;

if (!SESSION_SECRET || SESSION_SECRET.length < 32) {
  throw new Error('SESSION_SECRET must be at least 32 characters. See the setup steps in README.md.');
}

app.use(express.static('public'));

// Handlebars setup
app.engine('hbs', exphbs.engine({ extname: '.hbs' }));
app.set('view engine', 'hbs');

// Middleware
app.use(bodyParser.urlencoded({ extended: false }));
app.use(session({
  secret: SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  // sameSite stops other websites from submitting forms as a logged-in user.
  cookie: { httpOnly: true, sameSite: 'lax' }
}));

function requireLogin(req, res, next) {
  if (!req.session.user) {
    return res.redirect('/login');
  }
  next();
}

// Item IDs are whole numbers above 0. Returns null for anything else.
function parseItemId(value) {
  return /^[1-9]\d{0,8}$/.test(value) ? Number(value) : null;
}

// Blocks an address for 15 minutes after 10 failed logins.
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => {
    res.status(429).render('login', { error: 'Too many failed logins. Try again in 15 minutes.' });
  }
});

// Routes
// Errors in these routes go to the error handler at the end of this file.
app.get('/', (req, res) => res.redirect('/login'));
app.get('/login', (req, res) => res.render('login'));

// Login
app.post('/login', loginLimiter, async (req, res) => {
  const { username, password } = req.body ?? {};

  if (typeof username !== 'string' || typeof password !== 'string' || !username || !password) {
    return res.status(400).render('login', { error: 'Enter your username and password' });
  }

  const rows = await db.query('SELECT * FROM users WHERE username = ?', [username]);

  if (rows.length === 0 || !(await bcrypt.compare(password, rows[0].password))) {
    return res.status(401).render('login', { error: 'Invalid username or password' });
  }

  // Start a new session at login, so an old session ID cannot be reused.
  await new Promise((resolve, reject) => {
    req.session.regenerate(err => (err ? reject(err) : resolve()));
  });
  req.session.user = { id: rows[0].id, username: rows[0].username };
  res.redirect('/home');
});


// Home Page
app.get('/home', requireLogin, async (req, res) => {
  const items = await db.query(
    'SELECT itemId, itemName, category FROM ItemsForSale WHERE userId = ?',
    [req.session.user.id]
  );

  res.render('home', { username: req.session.user.username, items });
});


// Render addItem Page
app.get('/addItem', requireLogin, (req, res) => {
  res.render('addItem');
});

// Add Item to the Sell List
app.post('/addItem', requireLogin, async (req, res) => {
  const { item, error } = validateItem(req.body ?? {});

  if (error) {
    return res.status(400).render('addItem', { item, error });
  }

  await db.query(
    `INSERT INTO ItemsForSale (itemName, category, price, location, status, description, userId)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [item.itemName, item.category, item.price, item.location, item.status, item.description, req.session.user.id]
  );

  res.redirect('/home');
});

// Delete Item for the Sell List
app.post('/deleteItem', requireLogin, async (req, res) => {
  const itemId = parseItemId(req.body?.itemId);
  const result = itemId && await db.query(
    'DELETE FROM ItemsForSale WHERE itemId = ? AND userId = ?',
    [itemId, req.session.user.id]
  );

  if (!result || result.affectedRows === 0) {
    return res.status(404).send('Item not found.');
  }

  res.redirect('/home');
});


// Update Item of the Sell List
app.post('/updateItem', requireLogin, async (req, res) => {
  const itemId = parseItemId(req.body?.itemId);

  if (!itemId) {
    return res.status(404).send('Item not found.');
  }

  const { item, error } = validateItem(req.body);

  if (error) {
    return res.status(400).render('editItem', { item: { ...item, itemId }, error });
  }

  const result = await db.query(
    `UPDATE ItemsForSale
     SET itemName = ?, category = ?, price = ?, location = ?, status = ?, description = ?
     WHERE itemId = ? AND userId = ?`,
    [item.itemName, item.category, item.price, item.location, item.status, item.description, itemId, req.session.user.id]
  );

  if (result.affectedRows === 0) {
    return res.status(404).send('Item not found.');
  }

  res.redirect('/home');
});


// Render an item details for view or edit
app.get('/editItem/:id', requireLogin, async (req, res) => {
  const itemId = parseItemId(req.params.id);
  const rows = itemId ? await db.query(
    'SELECT * FROM ItemsForSale WHERE itemId = ? AND userId = ?',
    [itemId, req.session.user.id]
  ) : [];

  if (rows.length === 0) {
    return res.status(404).send('Item not found.');
  }

  res.render('editItem', { item: rows[0] });
});


// Browse items that other users are selling.
// The search itself is done by the search service in services/search-service.
app.get('/buy', requireLogin, async (req, res) => {
  const category = typeof req.query.category === 'string' ? req.query.category : '';

  try {
    const rows = await db.query('SELECT DISTINCT category FROM ItemsForSale ORDER BY category');
    const categories = rows.map(row => ({
      name: row.category,
      selected: row.category === category
    }));

    let items = [];
    if (category) {
      const url = new URL('/search', SEARCH_SERVICE_URL);
      url.searchParams.set('category', category);
      const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
      if (!response.ok) {
        throw new Error(`Search service returned ${response.status}`);
      }
      const results = await response.json();
      items = results
        .filter(item => item.userId !== req.session.user.id)
        .map(item => ({ ...item, price: item.price.toFixed(2) }));
    }

    res.render('buy', { categories, category, items });
  } catch (err) {
    console.error('Buy page error:', err);
    res.status(500).send('Search is not available right now. Please try again.');
  }
});


// Logout
app.get('/logout', (req, res) => {
  req.session.destroy(() => {
    res.redirect('/login');
  });
});

// Error handler. Keeps the details in the server log and shows users a plain message.
app.use((err, req, res, next) => {
  if (res.headersSent) {
    return next(err);
  }

  if (err.status >= 400 && err.status < 500) {
    return res.status(err.status).send('That request could not be read. Please try again.');
  }

  console.error(err);
  res.status(500).send('Something went wrong. Please try again.');
});

app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});
