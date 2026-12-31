const express = require('express');
const session = require('express-session');
const bcrypt = require('bcrypt');
const bodyParser = require('body-parser');
const db = require('./db');
const exphbs = require('express-handlebars');


const app = express();
const PORT = 3000;
const SEARCH_SERVICE_URL = process.env.SEARCH_SERVICE_URL || 'http://127.0.0.1:3008';

app.use(express.static('public'));

// Handlebars setup
app.engine('hbs', exphbs.engine({ extname: '.hbs' }));
app.set('view engine', 'hbs');

// Middleware
app.use(bodyParser.urlencoded({ extended: false }));
app.use(session({
  secret: 'your_secret_key',
  resave: false,
  saveUninitialized: false
}));

// Routes
app.get('/', (req, res) => res.redirect('/login'));
app.get('/login', (req, res) => res.render('login'));

// Login
app.post('/login', async (req, res) => {
  const { username, password } = req.body;
  try {
    const conn = await db.getConnection();
    const rows = await conn.query("SELECT * FROM users WHERE username = ?", [username]);
    conn.release();

    if (rows.length > 0 && await bcrypt.compare(password, rows[0].password)) {

    req.session.user = {
      id: rows[0].id,          
      username: rows[0].username
    };

      res.redirect('/home');
    } else {
      res.render('login', { error: 'Invalid username or password' });
    }
  } catch (err) {
    res.status(500).send('Login error: ' + err.message);
  }
});


// Home Page
app.get('/home', async (req, res) => {
  if (!req.session.user) {
    return res.redirect('/login');
  }

  try {
    const conn = await db.getConnection();
    const userId = req.session.user?.id;

    const rows = await conn.query(
      'SELECT itemId, itemName, category FROM ItemsForSale WHERE userId = ?',
      [userId]
    );
    conn.release();

    res.render('home', {
      username: req.session.user.username,
      items: rows
    });
  } catch (err) {
    res.status(500).send('Database error: ' + err.message);
  }
});


// Render addItem Page
app.get('/addItem', (req, res) => {
    res.render('addItem'); 
});

// Add Item to the Sell List
app.post('/addItem', async (req, res) => {

  const { itemName, category, price, location, status, description } = req.body;
  const userId = req.session.user?.id;

  if (!userId) {
    return res.status(401).send('Unauthorized: No user ID found.');
  }

  try {
    const conn = await db.getConnection();
    await conn.query(
      `INSERT INTO ItemsForSale (itemName, category, price, location, status, description, userId)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [itemName, category, price, location, status, description, userId]
    );
    conn.release();

    res.redirect('/home');
  } catch (err) {
    res.status(500).send('Database error: ' + err.message);
  }
});

// Delete Item for the Sell List

app.post('/deleteItem', async (req, res) => {

  const { itemId } = req.body;
  const userId = req.session.user.id;

  try {
    const conn = await db.getConnection();
    await conn.query(
      'DELETE FROM ItemsForSale WHERE itemId = ? AND userId = ?',
      [itemId, userId]
    );
    conn.release();

    res.redirect('/home');
  } catch (err) {
    res.status(500).send('Error deleting item: ' + err.message);
  }
});


// Update Item of the Sell List

app.post('/updateItem', async (req, res) => {

  const { itemId, itemName, category, price, location, status, description } = req.body;
  const userId = req.session.user?.id;

  if (!userId) {
    return res.status(401).send('Unauthorized: No user ID found.');
  }

  try {
    const conn = await db.getConnection();
    await conn.query(
      `UPDATE ItemsForSale
       SET itemName = ?, category = ?, price = ?, location = ?, status = ?, description = ?
       WHERE itemId = ? AND userId = ?`,
      [itemName, category, price, location, status, description, itemId, userId]
    );
    conn.release();

    res.redirect('/home');
  } catch (err) {
    res.status(500).send('Database error: ' + err.message);
  }
});

// Render an item details for view or edit  

app.get('/editItem/:id', async (req, res) => {
  if (!req.session.user) {
    return res.redirect('/login');
  }

  const itemId = req.params.id;
  const userId = req.session.user.id;

  try {
    const conn = await db.getConnection();
    const rows = await conn.query(
      'SELECT * FROM ItemsForSale WHERE itemId = ? AND userId = ?',
      [itemId, userId]
    );
    conn.release();

    if (rows.length === 0) {
      return res.status(404).send('Item not found or access denied.');
    }

    res.render('editItem', { item: rows[0] });
  } catch (err) {
    res.status(500).send('Database error: ' + err.message);
  }
});


// Browse items that other users are selling.
// The search itself is done by the search service in services/search-service.
app.get('/buy', async (req, res) => {
  if (!req.session.user) {
    return res.redirect('/login');
  }

  const category = typeof req.query.category === 'string' ? req.query.category : '';
  let conn;

  try {
    conn = await db.getConnection();
    const rows = await conn.query('SELECT DISTINCT category FROM ItemsForSale ORDER BY category');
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
  } finally {
    if (conn) conn.release();
  }
});


// Logout
app.get('/logout', (req, res) => {
  req.session.destroy(() => {
    res.redirect('/login');
  });
});

app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});