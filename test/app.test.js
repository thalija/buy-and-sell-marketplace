// Runs the real app with the database and search service from Docker.
// The tests create their own users and delete them at the end, with everything those users added.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { randomBytes } = require('node:crypto');
const path = require('node:path');
const db = require('../db');

const PORT = 3099;
const URL = `http://127.0.0.1:${PORT}`;
const PASSWORD = 'test-password';
const RUN = randomBytes(4).toString('hex');
const SELLER = `test_seller_${RUN}`;
const BUYER = `test_buyer_${RUN}`;
const CATEGORY = `Test ${RUN}`;
const ITEM = { itemName: 'Lamp', category: CATEGORY, price: '10.50', location: 'Salem', status: 'Available', description: 'A lamp.' };
let app;
let seller;
let buyer;

function post(route, fields, cookie = '') {
  return fetch(URL + route, {
    method: 'POST',
    headers: { cookie },
    body: new URLSearchParams(fields),
    redirect: 'manual'
  });
}

function get(route, cookie = '') {
  return fetch(URL + route, { headers: { cookie }, redirect: 'manual' });
}

// Registers a user and returns the session cookie.
async function register(username) {
  const response = await post('/register', { username, password: PASSWORD });
  assert.equal(response.status, 302);
  return response.headers.getSetCookie()[0].split(';')[0];
}

async function addItem(cookie, itemName) {
  const response = await post('/addItem', { ...ITEM, itemName }, cookie);
  assert.equal(response.status, 302);
  const [row] = await db.query('SELECT * FROM ItemsForSale WHERE itemName = ? AND category = ?', [itemName, CATEGORY]);
  return row;
}

before(async () => {
  app = spawn(process.execPath, ['app.js'], {
    cwd: path.join(__dirname, '..'),
    env: { ...process.env, PORT, SESSION_SECRET: randomBytes(32).toString('hex') },
    stdio: ['ignore', 'pipe', 'inherit']
  });
  await new Promise((resolve, reject) => {
    app.stdout.on('data', text => String(text).includes('Server running') && resolve());
    app.once('exit', () => reject(new Error('The app did not start.')));
  });
  seller = await register(SELLER);
  buyer = await register(BUYER);
});

after(async () => {
  app?.kill();
  await db.query('DELETE FROM users WHERE username IN (?, ?)', [SELLER, BUYER]);
  await db.end();
});

test('pages that need a login send visitors to the login page', async () => {
  for (const page of ['/home', '/addItem', '/editItem/1', '/buy', '/wishlist', '/help']) {
    const response = await get(page);
    assert.equal(response.status, 302, page);
    assert.equal(response.headers.get('location'), '/login', page);
  }
});

test('registering a taken username does not change its password', async () => {
  assert.equal((await post('/register', { username: SELLER, password: 'other-password' })).status, 409);
  assert.equal((await post('/login', { username: SELLER, password: 'other-password' })).status, 401);
  assert.equal((await post('/login', { username: SELLER, password: PASSWORD })).status, 302);
});

test('an item can be added, changed and deleted', async () => {
  const { itemId, price } = await addItem(seller, 'Desk');
  assert.equal(Number(price), 10.5);

  assert.equal((await post('/updateItem', { ...ITEM, itemId, itemName: 'Big desk' }, seller)).status, 302);
  assert.ok((await (await get('/home', seller)).text()).includes('Big desk'));

  assert.equal((await post('/deleteItem', { itemId }, seller)).status, 302);
  assert.equal((await get(`/editItem/${itemId}`, seller)).status, 404);
});

test('invalid items are rejected', async () => {
  for (const change of [{ price: '-5' }, { price: 'abc' }, { price: '1.999' }, { itemName: ' ' }, { itemName: 'x'.repeat(101) }]) {
    assert.equal((await post('/addItem', { ...ITEM, ...change }, seller)).status, 400, JSON.stringify(change));
  }
});

test("users cannot change or delete each other's items", async () => {
  const { itemId } = await addItem(seller, 'Chair');

  assert.equal((await get(`/editItem/${itemId}`, buyer)).status, 404);
  assert.equal((await post('/updateItem', { ...ITEM, itemId, itemName: 'Mine now' }, buyer)).status, 404);
  assert.equal((await post('/deleteItem', { itemId }, buyer)).status, 404);

  const [row] = await db.query('SELECT itemName FROM ItemsForSale WHERE itemId = ?', [itemId]);
  assert.equal(row.itemName, 'Chair');
});

test("the Buy page finds other users' items and saves them to the wishlist", async () => {
  const { itemId } = await addItem(seller, 'Guitar');
  const search = `/buy?${new URLSearchParams({ category: CATEGORY })}`;

  assert.ok((await (await get(search, buyer)).text()).includes('Guitar'));
  assert.ok(!(await (await get(search, seller)).text()).includes('Guitar'));

  assert.equal((await post('/wishlist/add', { itemId }, buyer)).status, 302);
  assert.ok((await (await get('/wishlist', buyer)).text()).includes('Guitar'));

  assert.equal((await post('/wishlist/remove', { itemId }, buyer)).status, 302);
  assert.ok(!(await (await get('/wishlist', buyer)).text()).includes('Guitar'));
});

// Keep this last. It blocks logins from this address for the rest of the run.
test('repeated failed logins are blocked', async () => {
  let status;
  for (let attempt = 0; attempt < 11; attempt++) {
    status = (await post('/login', { username: BUYER, password: 'wrong' })).status;
  }
  assert.equal(status, 429);
});
