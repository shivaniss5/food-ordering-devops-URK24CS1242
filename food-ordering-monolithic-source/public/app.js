let token = localStorage.getItem("qb_token") || "";
let currentUser = JSON.parse(localStorage.getItem("qb_user") || "null");
let restaurants = [];
let cart = [];

const $ = (id) => document.getElementById(id);
const headers = () => ({ "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) });
async function api(url, options = {}) {
  const response = await fetch(url, { ...options, headers: { ...headers(), ...(options.headers || {}) } });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || "Something went wrong.");
  return data;
}
function message(text, error = false) { $("message").textContent = text; $("message").className = error ? "error" : ""; }
function updateAccount() {
  $("account-area").innerHTML = currentUser
    ? `Hi, ${escapeHtml(currentUser.name)} <button class="link-btn" id="logout">Log out</button>`
    : "Guest";
  if ($("logout")) $("logout").onclick = logout;
}
function escapeHtml(value) { return String(value).replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c])); }
function updateCartCount() { $("cart-count").textContent = cart.reduce((n, x) => n + x.quantity, 0); }
function logout() { token = ""; currentUser = null; localStorage.removeItem("qb_token"); localStorage.removeItem("qb_user"); updateAccount(); message("Logged out."); showRestaurants(); }
async function loadRestaurants() {
  restaurants = await api("/api/restaurants");
  showRestaurants();
}
function showRestaurants() {
  $("content").innerHTML = `<div class="section-head"><h2>Restaurants</h2><span class="muted">Choose a restaurant to view its menu</span></div><div class="restaurant-grid" id="restaurant-list"></div>`;
  const list = $("restaurant-list");
  restaurants.forEach(r => {
    const card = document.createElement("article"); card.className = "restaurant-card";
    card.innerHTML = `<p class="eyebrow">${escapeHtml(r.cuisine)}</p><h3>${escapeHtml(r.name)}</h3><p class="muted">⭐ ${r.rating} · ${r.menu.length} menu items</p><button class="primary">View menu</button>`;
    card.querySelector("button").onclick = () => showMenu(r._id);
    list.appendChild(card);
  });
}
function showMenu(restaurantId) {
  const r = restaurants.find(x => x._id === restaurantId); if (!r) return;
  $("content").innerHTML = `<div class="section-head"><div><p class="eyebrow">${escapeHtml(r.cuisine)}</p><h2>${escapeHtml(r.name)} menu</h2></div><button class="link-btn" id="back">← All restaurants</button></div><div class="menu-grid" id="menu-list"></div>`;
  $("back").onclick = showRestaurants;
  r.menu.forEach(item => {
    const card = document.createElement("article"); card.className = "menu-card";
    card.innerHTML = `<h3>${escapeHtml(item.name)}</h3><p class="muted">${escapeHtml(item.description)}</p><div class="card-row"><span class="price">₹${item.price}</span><button class="small-btn">Add to cart</button></div>`;
    card.querySelector("button").onclick = () => addToCart(r, item);
    $("menu-list").appendChild(card);
  });
}
function addToCart(r, item) {
  if (cart.length && cart[0].restaurantId !== r._id) {
    if (!confirm("Your cart has items from another restaurant. Clear it and add this item?")) return;
    cart = [];
  }
  const found = cart.find(x => x.menuId === item.id);
  if (found) found.quantity++; else cart.push({ restaurantId: r._id, restaurantName: r.name, menuId: item.id, name: item.name, price: item.price, quantity: 1 });
  updateCartCount(); message(`${item.name} added to cart.`);
}
function showCart() {
  $("content").innerHTML = `<h2>Your cart</h2><div id="cart-view"></div>`;
  const view = $("cart-view");
  if (!cart.length) { view.innerHTML = `<p class="muted">Your cart is empty. Browse restaurants to add food.</p><button class="primary" id="browse">Browse restaurants</button>`; $("browse").onclick = showRestaurants; return; }
  const total = cart.reduce((s,x) => s + x.price*x.quantity, 0);
  view.innerHTML = `<div class="panel"><p class="muted">Restaurant: ${escapeHtml(cart[0].restaurantName)}</p>${cart.map((x,i)=>`<div class="card-row"><span>${escapeHtml(x.name)} × ${x.quantity}</span><span>₹${x.price*x.quantity} <button class="link-btn" data-remove="${i}">Remove</button></span></div>`).join("")}<hr><h3>Total: ₹${total}</h3></div>
    <form id="checkout" class="panel"><h3>Delivery details</h3><input name="address" placeholder="Full delivery address" required><label class="muted">Payment method</label><select name="paymentMethod"><option>Cash on delivery (demo)</option><option>Online payment (simulation only)</option></select><p class="muted">This student project records a demo checkout. It does not process real payments.</p><button class="primary">Place order</button></form>`;
  view.querySelectorAll("[data-remove]").forEach(b => b.onclick = () => { cart.splice(Number(b.dataset.remove),1); updateCartCount(); showCart(); });
  $("checkout").onsubmit = async e => {
    e.preventDefault();
    if (!token) { message("Please log in or register before placing an order.", true); $("auth-panel").scrollIntoView({behavior:"smooth"}); return; }
    const form = new FormData(e.target);
    try {
      const result = await api("/api/orders", { method:"POST", body:JSON.stringify({ items:cart.map(x=>({restaurantId:x.restaurantId,menuId:x.menuId,quantity:x.quantity})), address:form.get("address"), paymentMethod:form.get("paymentMethod")}) });
      cart=[]; updateCartCount(); message(result.message); showOrders();
    } catch(err) { message(err.message,true); }
  };
}
async function showOrders() {
  $("content").innerHTML = `<h2>My orders</h2><div id="orders-list"></div>`;
  if (!token) { $("orders-list").textContent = "Log in to view your orders."; return; }
  try {
    const list = await api("/api/orders/mine");
    if (!list.length) { $("orders-list").innerHTML = `<p class="muted">You have not placed any orders yet.</p>`; return; }
    list.forEach(order => {
      const card = document.createElement("article"); card.className = "order-card";
      card.innerHTML = `<div class="card-row"><h3>${escapeHtml(order.restaurantName)}</h3><span class="status">${escapeHtml(order.status)}</span></div><p class="muted">${new Date(order.createdAt).toLocaleString()}</p><ul>${order.items.map(i=>`<li>${escapeHtml(i.name)} × ${i.quantity} — ₹${i.price*i.quantity}</li>`).join("")}</ul><p><b>Total: ₹${order.total}</b></p><p class="muted">Delivery address: ${escapeHtml(order.address)}</p><p class="muted">Payment: ${escapeHtml(order.paymentStatus)} (${escapeHtml(order.paymentMethod)})</p>
      <label class="muted">Update demo delivery status: </label><select class="status-select"><option>Order placed</option><option>Preparing</option><option>Out for delivery</option><option>Delivered</option></select> <button class="small-btn update-status">Update</button>`;
      const select=card.querySelector("select"); select.value=order.status;
      card.querySelector("button").onclick=async()=>{try{await api(`/api/orders/${order._id}/status`,{method:"PATCH",body:JSON.stringify({status:select.value})});message("Order status updated.");showOrders();}catch(err){message(err.message,true);}};
      $("orders-list").appendChild(card);
    });
  } catch(err) { message(err.message,true); }
}
$("login-form").onsubmit = async e => {
  e.preventDefault(); const f=new FormData(e.target);
  try { const data=await api("/api/auth/login",{method:"POST",body:JSON.stringify({email:f.get("email"),password:f.get("password")})}); saveSession(data); e.target.reset(); message("Login successful."); }
  catch(err){message(err.message,true);}
};
$("register-form").onsubmit = async e => {
  e.preventDefault(); const f=new FormData(e.target);
  try { const data=await api("/api/auth/register",{method:"POST",body:JSON.stringify({name:f.get("name"),email:f.get("email"),password:f.get("password")})}); saveSession(data); e.target.reset(); message("Account created successfully."); }
  catch(err){message(err.message,true);}
};
function saveSession(data){token=data.token;currentUser=data.user;localStorage.setItem("qb_token",token);localStorage.setItem("qb_user",JSON.stringify(currentUser));updateAccount();$("auth-panel").style.display="none";}
document.querySelectorAll("[data-view]").forEach(b=>b.onclick=()=>({restaurants:showRestaurants,cart:showCart,orders:showOrders}[b.dataset.view])());
updateAccount(); updateCartCount();
if(currentUser) $("auth-panel").style.display="none";
loadRestaurants().catch(err=>message(err.message,true));
