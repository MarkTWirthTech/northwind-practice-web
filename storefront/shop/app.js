// Northwind storefront (practice). Shared code for every page.
const CART_KEY = 'nw_cart';
const ACCOUNT_KEY = 'nw_account';
const ORDERS_KEY = 'nw_orders';
let PRODUCTS = [];

function money(x) { return '$' + x.toFixed(2); }
function round2(x) { return Math.round((x + Number.EPSILON) * 100) / 100; }
function getCart() { return JSON.parse(localStorage.getItem(CART_KEY) || '[]'); }
function saveCart(c) { localStorage.setItem(CART_KEY, JSON.stringify(c)); showCount(); }
function showCount() {
  const n = getCart().reduce((a, l) => a + l.qty, 0);
  const el = document.getElementById('count');
  if (el) el.textContent = n;
}

function loadProducts() {
  return fetch('data/products.json').then(r => r.json()).then(list => { PRODUCTS = list; return list; });
}

function addToCart(sku) {
  const cart = getCart();
  const line = cart.find(l => l.sku === sku);
  if (line) line.qty += 1; else cart.push({ sku: sku, qty: 1 });
  saveCart(cart);
  const p = PRODUCTS.find(x => x.sku === sku);
  document.getElementById('added').textContent = 'Added to cart: ' + p.name;
}

// ---------- Home page: product grid and search
function cardHtml(p) {
  return '<div class="card"><div class="img">Photo: ' + p.name + '</div>' +
    '<h2 title="' + p.name + '">' + p.name + '</h2>' +
    (p.finalSale ? '<span class="tag">Final sale</span>' : '') +
    '<div class="price">' + money(p.price) + '</div>' +
    '<p class="muted">' + p.blurb + '</p>' +
    '<button onclick="addToCart(\'' + p.sku + '\')">Add to cart</button></div>';
}
function renderGrid(list) {
  document.getElementById('grid').innerHTML = list.map(cardHtml).join('');
  document.getElementById('results').textContent = list.length + (list.length === 1 ? ' product' : ' products');
}
function runSearch() {
  const q = document.getElementById('q').value.trim();
  renderGrid(PRODUCTS.filter(p => p.name.includes(q)));
}
function initHome() {
  showCount();
  loadProducts().then(renderGrid);
}

// ---------- Cart page
function renderCart() {
  const cart = getCart();
  let rows = '', subtotal = 0;
  cart.forEach(line => {
    const p = PRODUCTS.find(x => x.id === line.sku);
    const lineTotal = p.price * line.qty;
    subtotal += lineTotal;
    rows += '<tr><td>' + p.name + '</td><td>' + line.qty + '</td><td>' + money(lineTotal) + '</td></tr>';
  });
  document.getElementById('lines').innerHTML = rows || '<tr><td colspan="3">Your cart is empty.</td></tr>';
  document.getElementById('subtotal').textContent = money(subtotal);
  return subtotal;
}
function estimateShipping() {
  const subtotal = cartSubtotal();
  return fetch('data/shipping-rules.json')
    .then(r => { if (!r.ok) throw new Error('Shipping rules not found (' + r.status + ')'); return r.json(); })
    .then(rules => {
      const s = subtotal > rules.freeOver ? 0 : rules.standard;
      document.getElementById('ship').textContent = s === 0 ? 'Free (standard, over $75)' : money(s) + ' (standard)';
      document.getElementById('total').textContent = money(subtotal + s);
    })
    .catch(() => {
      document.getElementById('ship').textContent = 'Unavailable';
      document.getElementById('total').textContent = 'Unavailable';
    });
}
function cartSubtotal() {
  return getCart().reduce((a, l) => a + PRODUCTS.find(x => x.sku === l.sku).price * l.qty, 0);
}
function initCart() {
  showCount();
  document.getElementById('lines').innerHTML = '<tr><td colspan="3">Loading your cart...</td></tr>';
  const ready = loadProducts();
  ready.then(renderCart);
  ready.then(estimateShipping);
}
function emptyCart() { saveCart([]); location.reload(); }

// ---------- Account page (sign-up for a test account)
function signUp() {
  const email = document.getElementById('email').value.trim();
  const pw = document.getElementById('password').value;
  const msg = document.getElementById('msg');
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { msg.className = 'error'; msg.textContent = 'Enter a valid email address.'; return false; }
  if (pw.length < 6) { msg.className = 'error'; msg.textContent = 'Use at least 8 characters.'; return false; }
  localStorage.setItem(ACCOUNT_KEY, JSON.stringify({ email: email }));
  msg.className = 'ok';
  msg.textContent = 'Account created. You are signed in as ' + email + '.';
  return false;
}
function resetTestData() {
  [CART_KEY, ACCOUNT_KEY, ORDERS_KEY].forEach(k => localStorage.removeItem(k));
  document.getElementById('msg').className = 'ok';
  document.getElementById('msg').textContent = 'Test data cleared: cart, account and test orders.';
  showCount();
}
function initAccount() {
  showCount();
  const a = JSON.parse(localStorage.getItem(ACCOUNT_KEY) || 'null');
  if (a) document.getElementById('msg').textContent = 'Signed in as ' + a.email + '.';
}

// ---------- Checkout page
const RULES = { standard: 7.95, freeOver: 75, express: 15, far: 25, farStates: ['Alaska', 'Hawaii'] };
function quote(code, state, ship) {
  const cart = getCart();
  let subtotal = 0, eligible = 0;
  cart.forEach(l => {
    const p = PRODUCTS.find(x => x.sku === l.sku);
    subtotal += p.price * l.qty;
    eligible += p.price * l.qty;
  });
  const discount = code.toUpperCase() === 'WELCOME15' ? round2(eligible * 0.15) : 0;
  const items = round2(subtotal - discount);
  let shipping;
  if (RULES.farStates.includes(state)) shipping = RULES.far;
  else if (ship === 'express') shipping = RULES.express;
  else shipping = items > RULES.freeOver ? 0 : RULES.standard;
  return { subtotal: round2(subtotal), discount: discount, shipping: shipping, total: round2(items + shipping) };
}
function reviewOrder() {
  const err = document.getElementById('err');
  const zip = document.getElementById('zip').value.trim();
  const code = document.getElementById('code').value.trim();
  err.textContent = '';
  document.getElementById('summary').style.display = 'none';
  if (!getCart().length) { err.textContent = 'Your cart is empty.'; return false; }
  if (!document.getElementById('name').value.trim()) { err.textContent = 'Enter your name.'; return false; }
  if (!/^\d{5}$/.test(zip)) { err.textContent = 'Enter a 5-digit ZIP code.'; return false; }
  if (code && code.toUpperCase() !== 'WELCOME15') { err.textContent = "That code isn't valid."; return false; }
  const ship = document.querySelector('input[name=ship]:checked').value;
  const q = quote(code, document.getElementById('state').value, ship);
  document.getElementById('s-sub').textContent = money(q.subtotal);
  document.getElementById('s-disc').textContent = q.discount ? '-' + money(q.discount) : money(0);
  document.getElementById('s-ship').textContent = q.shipping ? money(q.shipping) : 'Free';
  document.getElementById('s-total').textContent = money(q.total);
  document.getElementById('summary').style.display = 'block';
  return false;
}
function placeOrder() {
  const card = document.getElementById('card').value.trim().toUpperCase();
  const out = document.getElementById('placed');
  if (card === 'TEST-DECLINE') { out.className = 'error'; out.textContent = 'Payment declined. Try another card.'; return false; }
  if (card !== 'TEST-APPROVE') { out.className = 'error'; out.textContent = 'Use a test card code: TEST-APPROVE or TEST-DECLINE.'; return false; }
  const orders = JSON.parse(localStorage.getItem(ORDERS_KEY) || '[]');
  const no = 'TEST-' + (1001 + orders.length);
  orders.push({ no: no, total: document.getElementById('s-total').textContent });
  localStorage.setItem(ORDERS_KEY, JSON.stringify(orders));
  saveCart([]);
  out.className = 'ok';
  out.textContent = 'Test order placed: ' + no + '. Nothing was charged. Your cart is now empty.';
  return false;
}
function initCheckout() {
  showCount();
  loadProducts();
}
