const express = require('express');
const session = require('express-session');
const bcrypt = require('bcrypt');
const bodyParser = require('body-parser');
const { rateLimit } = require('express-rate-limit');
const db = require('./db');
const exphbs = require('express-handlebars');
const validateItem = require('./validateItem');


const app = express();
const PORT = Number(process.env.PORT) || 3000;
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

// Makes the logged-in user available to every page. The menu shows only when there is one.
app.use((req, res, next) => {
  res.locals.user = req.session.user;
  next();
});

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

// Starts a new session at login, so an old session ID cannot be reused.
async function logIn(req, user) {
  await new Promise((resolve, reject) => {
    req.session.regenerate(err => (err ? reject(err) : resolve()));
  });
  req.session.user = { id: user.id, username: user.username };
}

// Blocks an address for 15 minutes after 10 failed logins.
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => {
    res.status(429).render('login', { title: 'Login', error: 'Too many failed logins. Try again in 15 minutes.' });
  }
});

// Routes
// Errors in these routes go to the error handler at the end of this file.
app.get('/', (req, res) => res.redirect('/login'));
app.get('/login', (req, res) => res.render('login', { title: 'Login' }));

// Login
app.post('/login', loginLimiter, async (req, res) => {
  const { username, password } = req.body ?? {};

  if (typeof username !== 'string' || typeof password !== 'string' || !username || !password) {
    return res.status(400).render('login', { title: 'Login', error: 'Enter your username and password' });
  }

  const rows = await db.query('SELECT * FROM users WHERE username = ?', [username]);

  if (rows.length === 0 || !(await bcrypt.compare(password, rows[0].password))) {
    return res.status(401).render('login', { title: 'Login', error: 'Invalid username or password' });
  }

  await logIn(req, rows[0]);
  res.redirect('/home');
});


// Register
app.get('/register', (req, res) => res.render('register', { title: 'Register' }));

app.post('/register', async (req, res) => {
  const { username, password } = req.body ?? {};
  const showError = (status, error) =>
    res.status(status).render('register', { title: 'Register', username, error });

  if (typeof username !== 'string' || !/^[A-Za-z0-9_]{3,50}$/.test(username)) {
    return showError(400, 'Username must be 3 to 50 letters, numbers or underscores.');
  }

  // bcrypt ignores everything after 72 bytes.
  if (typeof password !== 'string' || password.length < 8 || Buffer.byteLength(password) > 72) {
    return showError(400, 'Password must be 8 to 72 characters.');
  }

  const hash = await bcrypt.hash(password, 10);

  try {
    const result = await db.query('INSERT INTO users (username, password) VALUES (?, ?)', [username, hash]);
    await logIn(req, { id: Number(result.insertId), username });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return showError(409, 'That username is taken.');
    }
    throw err;
  }

  res.redirect('/home');
});


// Home Page
app.get('/home', requireLogin, async (req, res) => {
  const items = await db.query(
    'SELECT itemId, itemName, category FROM ItemsForSale WHERE userId = ?',
    [req.session.user.id]
  );

  res.render('home', { title: 'Home', items });
});


// Render addItem Page
app.get('/addItem', requireLogin, (req, res) => {
  res.render('addItem', { title: 'Add Item' });
});

// Add Item to the Sell List
app.post('/addItem', requireLogin, async (req, res) => {
  const { item, error } = validateItem(req.body ?? {});

  if (error) {
    return res.status(400).render('addItem', { title: 'Add Item', item, error });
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
    return res.status(400).render('editItem', { title: 'Edit Item', item: { ...item, itemId }, error });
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

  res.render('editItem', { title: 'Edit Item', item: rows[0] });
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
      const saved = await db.query('SELECT itemId FROM Wishlist WHERE userId = ?', [req.session.user.id]);
      const savedIds = new Set(saved.map(row => row.itemId));
      items = results
        .filter(item => item.userId !== req.session.user.id)
        .map(item => ({ ...item, price: item.price.toFixed(2), saved: savedIds.has(item.itemId) }));
    }

    res.render('buy', { title: 'Buy', categories, category, items });
  } catch (err) {
    console.error('Buy page error:', err);
    res.status(500).send('Search is not available right now. Please try again.');
  }
});


// Wishlist
app.get('/wishlist', requireLogin, async (req, res) => {
  const items = await db.query(
    `SELECT i.itemId, i.itemName, i.category, i.price, i.location, i.status
     FROM Wishlist w JOIN ItemsForSale i ON i.itemId = w.itemId
     WHERE w.userId = ?
     ORDER BY w.savedAt DESC, i.itemName`,
    [req.session.user.id]
  );

  res.render('wishlist', { title: 'Wishlist', items });
});

// Save another user's item. Saving it twice changes nothing.
app.post('/wishlist/add', requireLogin, async (req, res) => {
  const itemId = parseItemId(req.body?.itemId);
  const userId = req.session.user.id;
  const rows = itemId ? await db.query(
    'SELECT itemId FROM ItemsForSale WHERE itemId = ? AND userId <> ?',
    [itemId, userId]
  ) : [];

  if (rows.length === 0) {
    return res.status(404).send('Item not found.');
  }

  await db.query('INSERT IGNORE INTO Wishlist (userId, itemId) VALUES (?, ?)', [userId, itemId]);

  const { category } = req.body;
  res.redirect(typeof category === 'string' ? `/buy?${new URLSearchParams({ category })}` : '/wishlist');
});

app.post('/wishlist/remove', requireLogin, async (req, res) => {
  const itemId = parseItemId(req.body?.itemId);

  if (itemId) {
    await db.query('DELETE FROM Wishlist WHERE userId = ? AND itemId = ?', [req.session.user.id, itemId]);
  }

  res.redirect('/wishlist');
});


// Help
app.get('/help', requireLogin, (req, res) => res.render('help', { title: 'Help' }));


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
