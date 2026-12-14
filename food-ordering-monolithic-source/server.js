require("dotenv").config();
const express = require("express");
const { MongoClient, ObjectId } = require("mongodb");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const path = require("path");

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

const PORT = process.env.PORT || 5000;
const JWT_SECRET = process.env.JWT_SECRET || "development_secret_change_me";
let db, users, restaurants, orders;

const starterRestaurants = [
  { name: "Spice Garden", cuisine: "South Indian", rating: 4.5, menu: [
    { id: "sg1", name: "Masala Dosa", description: "Crispy dosa with potato masala", price: 80 },
    { id: "sg2", name: "Idli (2 pieces)", description: "Steamed idlis with sambar", price: 45 },
    { id: "sg3", name: "Veg Meals", description: "South Indian lunch meals", price: 130 }
  ]},
  { name: "Pizza Corner", cuisine: "Italian", rating: 4.3, menu: [
    { id: "pc1", name: "Margherita Pizza", description: "Classic cheese pizza", price: 180 },
    { id: "pc2", name: "Farmhouse Pizza", description: "Vegetables and cheese", price: 240 },
    { id: "pc3", name: "Garlic Bread", description: "Toasted garlic bread", price: 90 }
  ]},
  { name: "Wok Express", cuisine: "Asian", rating: 4.2, menu: [
    { id: "we1", name: "Veg Fried Rice", description: "Rice tossed with vegetables", price: 120 },
    { id: "we2", name: "Noodles", description: "Stir-fried noodles", price: 130 },
    { id: "we3", name: "Paneer Manchurian", description: "Paneer in a tangy sauce", price: 160 }
  ]}
];

function auth(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ message: "Please log in first." });
  }
}
function adminOnly(req, res, next) {
  if (req.user.role !== "admin") return res.status(403).json({ message: "Admin access required." });
  next();
}
function safeUser(user) {
  return { id: user._id, name: user.name, email: user.email, role: user.role };
}

app.get("/api/health", (req, res) => res.json({ status: "ok", architecture: "monolithic" }));

app.post("/api/auth/register", async (req, res) => {
  try {
    const { name, email, password } = req.body;
    if (!name || !email || !password || password.length < 6)
      return res.status(400).json({ message: "Enter name, email and a password of at least 6 characters." });
    const normalizedEmail = email.trim().toLowerCase();
    if (await users.findOne({ email: normalizedEmail }))
      return res.status(409).json({ message: "This email is already registered." });
    const user = { name: name.trim(), email: normalizedEmail, password: await bcrypt.hash(password, 10), role: "customer", createdAt: new Date() };
    const result = await users.insertOne(user);
    const token = jwt.sign({ id: result.insertedId.toString(), name: user.name, role: user.role }, JWT_SECRET, { expiresIn: "2d" });
    res.status(201).json({ token, user: safeUser({ ...user, _id: result.insertedId }) });
  } catch (err) { res.status(500).json({ message: "Could not register user." }); }
});

app.post("/api/auth/login", async (req, res) => {
  const email = String(req.body.email || "").trim().toLowerCase();
  const user = await users.findOne({ email });
  if (!user || !(await bcrypt.compare(String(req.body.password || ""), user.password)))
    return res.status(401).json({ message: "Invalid email or password." });
  const token = jwt.sign({ id: user._id.toString(), name: user.name, role: user.role }, JWT_SECRET, { expiresIn: "2d" });
  res.json({ token, user: safeUser(user) });
});

app.get("/api/restaurants", async (req, res) => {
  const list = await restaurants.find({}, { projection: { name: 1, cuisine: 1, rating: 1, menu: 1 } }).toArray();
  res.json(list);
});

app.post("/api/orders", auth, async (req, res) => {
  try {
    const { items, address, paymentMethod } = req.body;
    if (!Array.isArray(items) || items.length === 0 || !address?.trim())
      return res.status(400).json({ message: "Add food items and enter a delivery address." });

    const restaurantIds = [...new Set(items.map(i => String(i.restaurantId)))];
    if (restaurantIds.length !== 1) return res.status(400).json({ message: "Please order from one restaurant at a time." });
    const restaurant = await restaurants.findOne({ _id: new ObjectId(restaurantIds[0]) });
    if (!restaurant) return res.status(400).json({ message: "Restaurant not found." });

    const orderItems = [];
    for (const item of items) {
      const menuItem = restaurant.menu.find(m => m.id === item.menuId);
      const qty = Math.max(1, Math.min(20, Number(item.quantity) || 1));
      if (!menuItem) return res.status(400).json({ message: "Invalid menu item." });
      orderItems.push({ menuId: menuItem.id, name: menuItem.name, price: menuItem.price, quantity: qty });
    }
    const total = orderItems.reduce((sum, item) => sum + item.price * item.quantity, 0);
    const order = {
      userId: new ObjectId(req.user.id), customerName: req.user.name,
      restaurantId: restaurant._id, restaurantName: restaurant.name,
      items: orderItems, address: address.trim(), paymentMethod: paymentMethod || "Demo payment",
      paymentStatus: "Demo payment recorded", status: "Order placed",
      total, createdAt: new Date()
    };
    const result = await orders.insertOne(order);
    res.status(201).json({ message: "Order placed successfully (demo checkout).", order: { ...order, _id: result.insertedId } });
  } catch (err) { res.status(500).json({ message: "Could not place order." }); }
});

app.get("/api/orders/mine", auth, async (req, res) => {
  const list = await orders.find({ userId: new ObjectId(req.user.id) }).sort({ createdAt: -1 }).toArray();
  res.json(list);
});

// Demo delivery/admin endpoint: change an order's progress.
app.patch("/api/orders/:id/status", auth, async (req, res) => {
  const allowed = ["Order placed", "Preparing", "Out for delivery", "Delivered"];
  const status = req.body.status;
  if (!allowed.includes(status)) return res.status(400).json({ message: "Invalid status." });
  const filter = { _id: new ObjectId(req.params.id) };
  if (req.user.role !== "admin") filter.userId = new ObjectId(req.user.id);
  const result = await orders.updateOne(filter, { $set: { status, updatedAt: new Date() } });
  if (!result.matchedCount) return res.status(404).json({ message: "Order not found." });
  res.json({ message: "Order status updated." });
});

// Create a demo admin account only when ADMIN_SETUP_KEY is configured.
app.post("/api/admin/setup", async (req, res) => {
  if (!process.env.ADMIN_SETUP_KEY || req.body.setupKey !== process.env.ADMIN_SETUP_KEY)
    return res.status(403).json({ message: "Admin setup is disabled or the key is incorrect." });
  const email = String(req.body.email || "").trim().toLowerCase();
  const existing = await users.findOne({ email });
  if (existing) return res.status(409).json({ message: "An account with this email already exists." });
  const password = String(req.body.password || "");
  if (!req.body.name || !email || password.length < 8)
    return res.status(400).json({ message: "Provide name, email and a password of at least 8 characters." });
  const user = { name: req.body.name, email, password: await bcrypt.hash(password, 10), role: "admin", createdAt: new Date() };
  await users.insertOne(user);
  res.status(201).json({ message: "Admin account created. Log in through the normal login form." });
});

async function start() {
  const client = new MongoClient(process.env.MONGO_URL || "mongodb://127.0.0.1:27017");
  await client.connect();
  db = client.db(process.env.DB_NAME || "food_ordering_monolithic");
  users = db.collection("users");
  restaurants = db.collection("restaurants");
  orders = db.collection("orders");
  await users.createIndex({ email: 1 }, { unique: true });
  if (await restaurants.countDocuments() === 0) await restaurants.insertMany(starterRestaurants);
  app.listen(PORT, () => console.log(`Food Ordering System running at http://localhost:${PORT}`));
}
start().catch(err => { console.error("Database connection failed:", err.message); process.exit(1); });
