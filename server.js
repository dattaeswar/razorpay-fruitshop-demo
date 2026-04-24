const express = require("express");
const Razorpay = require("razorpay");
const crypto = require("crypto");
const path = require("path");

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

const KEY_ID = process.env.RAZORPAY_KEY_ID || "rzp_test_SgrA41DnEbAc6f";
const KEY_SECRET = process.env.RAZORPAY_KEY_SECRET || "6c4lAjrlTW9RDAcA74EI3x58";

console.log("KEY_ID loaded:", KEY_ID ? KEY_ID.slice(0, 12) + "..." : "MISSING");

const razorpay = new Razorpay({
  key_id: KEY_ID,
  key_secret: KEY_SECRET,
});

// Authoritative price list — prevents client-side tampering
const PRODUCTS = {
  apple:  { name: "Apple",  price: 1 },
  orange: { name: "Orange", price: 1 },
  banana: { name: "Banana", price: 1 },
  kiwi:   { name: "Kiwi",   price: 1 },
};

app.post("/create-order", async (req, res) => {
  try {
    const { cart } = req.body;

    if (!cart || !Array.isArray(cart) || cart.length === 0) {
      return res.status(400).json({ error: "Cart is empty" });
    }

    let totalPaise = 0;
    for (const item of cart) {
      const product = PRODUCTS[item.id];
      if (!product) return res.status(400).json({ error: `Unknown product: ${item.id}` });
      if (!Number.isInteger(item.qty) || item.qty < 1) {
        return res.status(400).json({ error: `Invalid qty for ${item.id}` });
      }
      totalPaise += product.price * item.qty * 100;
    }

    // Razorpay minimum is 100 paise — enforce it
    if (totalPaise < 100) totalPaise = 100;

    console.log("Creating order, amount paise:", totalPaise);

    const order = await razorpay.orders.create({
      amount: totalPaise,
      currency: "INR",
      receipt: `receipt_${Date.now()}`,
    });

    console.log("Order created:", order.id);
    res.json({ order_id: order.id, amount: order.amount, currency: order.currency, key_id: KEY_ID });
  } catch (err) {
    console.error("Order creation failed:", JSON.stringify(err));
    res.status(500).json({
      error: "Order creation failed",
      details: err.message || JSON.stringify(err),
      description: err.error?.description || "",
    });
  }
});

app.post("/verify-payment", (req, res) => {
  const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;

  const expectedSig = crypto
    .createHmac("sha256", KEY_SECRET)
    .update(`${razorpay_order_id}|${razorpay_payment_id}`)
    .digest("hex");

  if (expectedSig === razorpay_signature) {
    res.json({ success: true, payment_id: razorpay_payment_id });
  } else {
    res.status(400).json({ success: false, error: "Signature mismatch" });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server running → http://localhost:${PORT}`));
