# Online Food Ordering System — Monolithic Architecture

A student-friendly full-stack application using **HTML, CSS, JavaScript, Node.js, Express and MongoDB**.

## Why this is monolithic
The frontend is served by one Express application, and all backend modules (accounts, restaurant/menu listing, cart checkout, orders, payment demo and delivery tracking) are handled by one backend application and one database. The modules are organized as features, not separately deployed services.

## Features
1. User registration and login
2. Restaurant listing
3. Food menu
4. Shopping cart
5. Order placement
6. Demo payment selection (no real payment processing)
7. Order tracking
8. Demo delivery-status management

## Requirements
- Node.js 18 or later
- MongoDB local server or MongoDB Atlas connection string

## Run locally
1. Extract the ZIP and open this folder in VS Code.
2. Open a terminal in this folder and run `npm install`.
3. Copy `.env.example` to a new file named `.env`.
4. Set `MONGO_URL` to your MongoDB connection string. For local MongoDB, keep `mongodb://127.0.0.1:27017`.
5. Set a private `JWT_SECRET` value in `.env`.
6. Run `npm start`.
7. Open `http://localhost:5000` in your browser.

## First use
Register a customer account. Sample restaurants and menus are inserted automatically the first time the app connects to an empty database.

## Demo notes
- Checkout is a simulation. It does not connect to a payment gateway or collect card/bank details.
- For this classroom prototype, a signed-in customer can update the status of their own order to demonstrate delivery tracking. A production system must use separate staff permissions and stronger validation.
- Do not upload `.env` to GitHub. `.gitignore` excludes it.
