require("dotenv").config();
const crypto = require("crypto");
const path = require("path");
const express = require("express");
const mongoose = require("mongoose");

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const MONGODB_URI =
  process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/bulalo_pos_inventory";

// ============================================================================
// 1. AUTH CONFIG & SESSION HELPERS (BUILT-IN CRYPTO)
// ============================================================================
const SESSION_COOKIE_NAME = "bulalo_pos_session";
const SESSION_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours

const AUTH_USERNAME = (process.env.AUTH_USERNAME || "cashier").trim();
const AUTH_RAW_PASSWORD = process.env.AUTH_PASSWORD || "ChangeMe123!";
const SESSION_SECRET =
  process.env.SESSION_SECRET ||
  crypto.createHash("sha256").update(`${MONGODB_URI}:${AUTH_RAW_PASSWORD}`).digest("hex");

function hashPassword(plainPassword, saltHex = null) {
  const salt = saltHex || crypto.randomBytes(16).toString("hex");
  const derivedKey = crypto.scryptSync(plainPassword, salt, 64).toString("hex");
  return `${salt}:${derivedKey}`;
}

function verifyPassword(plainPassword, storedHash) {
  const parts = String(storedHash || "").split(":");
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  const actualBuf = crypto.scryptSync(plainPassword, salt, 64);
  const expectedBuf = Buffer.from(expectedHex, "hex");
  if (actualBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

const ADMIN_CREDENTIAL = {
  username: AUTH_USERNAME,
  passwordHash: hashPassword(AUTH_RAW_PASSWORD)
};

function signSessionToken(payloadObj) {
  const encodedPayload = Buffer.from(JSON.stringify(payloadObj), "utf8").toString("base64url");
  const signature = crypto
    .createHmac("sha256", SESSION_SECRET)
    .update(encodedPayload)
    .digest("base64url");
  return `${encodedPayload}.${signature}`;
}

function verifySessionToken(token) {
  if (typeof token !== "string" || !token.includes(".")) return null;
  const dotIndex = token.indexOf(".");
  const encodedPayload = token.slice(0, dotIndex);
  const signature = token.slice(dotIndex + 1);
  if (!encodedPayload || !signature) return null;

  const expectedSig = crypto
    .createHmac("sha256", SESSION_SECRET)
    .update(encodedPayload)
    .digest("base64url");

  const sigBuf = Buffer.from(signature, "utf8");
  const expBuf = Buffer.from(expectedSig, "utf8");
  if (sigBuf.length !== expBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(encodedPayload, "base64url").toString("utf8"));
    if (!parsed || typeof parsed.username !== "string" || typeof parsed.exp !== "number") {
      return null;
    }
    if (Date.now() > parsed.exp) {
      return null;
    }
    return parsed;
  } catch (err) {
    return null;
  }
}

function parseCookies(cookieHeader) {
  const result = {};
  if (!cookieHeader || typeof cookieHeader !== "string") return result;

  const pairs = cookieHeader.split(";");
  for (const part of pairs) {
    const eqIndex = part.indexOf("=");
    if (eqIndex === -1) continue;
    const key = part.slice(0, eqIndex).trim();
    const val = part.slice(eqIndex + 1).trim();
    if (key) {
      result[key] = decodeURIComponent(val);
    }
  }
  return result;
}

function getAuthenticatedUser(req) {
  const cookies = parseCookies(req.headers.cookie);
  const token = cookies[SESSION_COOKIE_NAME];
  return verifySessionToken(token);
}

function setSessionCookie(res, username) {
  const token = signSessionToken({
    username: username,
    exp: Date.now() + SESSION_TTL_MS
  });
  const isHttps =
    reqSecureCheck(res) || process.env.NODE_ENV === "production";

  const attrs = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`
  ];
  if (isHttps && process.env.ALLOW_HTTP_COOKIE !== "true") {
    attrs.push("Secure");
  }
  res.setHeader("Set-Cookie", attrs.join("; "));
}

function reqSecureCheck(res) {
  const req = res.req;
  if (!req) return false;
  if (req.secure) return true;
  const forwardedProto = req.headers["x-forwarded-proto"];
  return typeof forwardedProto === "string" && forwardedProto.split(",")[0].trim() === "https";
}

function clearSessionCookie(res) {
  const attrs = [
    `${SESSION_COOKIE_NAME}=`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    "Max-Age=0"
  ];
  res.setHeader("Set-Cookie", attrs.join("; "));
}

function requireAuth(req, res, next) {
  const session = getAuthenticatedUser(req);
  if (!session) {
    return res.status(401).json({ ok: false, error: "Authentication required." });
  }
  req.user = session;
  next();
}

// ============================================================================
// 2. MIDDLEWARE & STATIC FILES
// ============================================================================
app.use(express.json({ limit: "1mb" }));
app.use(express.static(path.join(__dirname, "public")));

// ============================================================================
// 3. SCHEMAS & MODELS
// ============================================================================
const menuItemSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120
    },
    category: {
      type: String,
      required: true,
      trim: true,
      enum: ["Bulalo & Mains", "Sizzling & Sides", "Rice & Drinks"],
      default: "Bulalo & Mains"
    },
    priceCentavos: {
      type: Number,
      required: true,
      min: 0
    },
    stockQty: {
      type: Number,
      required: true,
      min: 0,
      default: 0
    },
    lowStockThreshold: {
      type: Number,
      required: true,
      min: 0,
      default: 5
    },
    isAvailable: {
      type: Boolean,
      default: true
    }
  },
  { timestamps: true }
);

const orderLineSchema = new mongoose.Schema(
  {
    itemId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "MenuItem",
      required: true
    },
    name: {
      type: String,
      required: true
    },
    unitPriceCentavos: {
      type: Number,
      required: true,
      min: 0
    },
    qty: {
      type: Number,
      required: true,
      min: 1
    },
    lineTotalCentavos: {
      type: Number,
      required: true,
      min: 0
    }
  },
  { _id: false }
);

const orderSchema = new mongoose.Schema(
  {
    orderNumber: {
      type: String,
      required: true,
      unique: true
    },
    customerNote: {
      type: String,
      trim: true,
      maxlength: 160,
      default: ""
    },
    items: {
      type: [orderLineSchema],
      validate: {
        validator: function (arr) {
          return Array.isArray(arr) && arr.length > 0;
        },
        message: "Order must contain at least one item."
      }
    },
    totalCentavos: {
      type: Number,
      required: true,
      min: 0
    },
    cashReceivedCentavos: {
      type: Number,
      required: true,
      min: 0
    },
    changeCentavos: {
      type: Number,
      required: true,
      min: 0
    },
    status: {
      type: String,
      enum: ["COMPLETED", "VOIDED"],
      default: "COMPLETED"
    }
  },
  { timestamps: true }
);

const MenuItem = mongoose.model("MenuItem", menuItemSchema);
const Order = mongoose.model("Order", orderSchema);

// ============================================================================
// 4. SHARED HELPERS
// ============================================================================
function createHttpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function parsePesoToCentavos(value) {
  if (typeof value === "number") {
    if (!Number.isFinite(value) || value < 0) return null;
    return Math.round(value * 100);
  }
  if (typeof value === "string") {
    const cleaned = value.replace(/[^0-9.-]/g, "").trim();
    if (!cleaned) return null;
    const num = Number(cleaned);
    if (!Number.isFinite(num) || num < 0) return null;
    return Math.round(num * 100);
  }
  return null;
}

function parseNonNegativeInt(value, fallback = null) {
  if (value === undefined || value === null || value === "") return fallback;
  const num = Number(value);
  if (!Number.isInteger(num) || num < 0) return null;
  return num;
}

function parsePositiveInt(value) {
  const num = Number(value);
  if (!Number.isInteger(num) || num <= 0) return null;
  return num;
}

function formatOrderCode(dateObj = new Date()) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, "0");
  const d = String(dateObj.getDate()).padStart(2, "0");
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `ORD-${y}${m}${d}-${rand}`;
}

function getStartOfToday() {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
}

async function seedStarterMenuIfEmpty() {
  const count = await MenuItem.countDocuments();
  if (count > 0) return;

  await MenuItem.insertMany([
    {
      name: "Regular Bulalo",
      category: "Bulalo & Mains",
      priceCentavos: 24900,
      stockQty: 25,
      lowStockThreshold: 6,
      isAvailable: true
    },
    {
      name: "Special Bone Marrow Bulalo",
      category: "Bulalo & Mains",
      priceCentavos: 38900,
      stockQty: 15,
      lowStockThreshold: 4,
      isAvailable: true
    },
    {
      name: "Crispy Pork Knuckle",
      category: "Bulalo & Mains",
      priceCentavos: 52000,
      stockQty: 10,
      lowStockThreshold: 3,
      isAvailable: true
    },
    {
      name: "Sizzling Sisig",
      category: "Sizzling & Sides",
      priceCentavos: 16500,
      stockQty: 20,
      lowStockThreshold: 5,
      isAvailable: true
    },
    {
      name: "Crispy Fried Chicharon",
      category: "Sizzling & Sides",
      priceCentavos: 13500,
      stockQty: 18,
      lowStockThreshold: 5,
      isAvailable: true
    },
    {
      name: "Steamed Rice",
      category: "Rice & Drinks",
      priceCentavos: 2500,
      stockQty: 80,
      lowStockThreshold: 15,
      isAvailable: true
    },
    {
      name: "Sweet Coconut Pitcher",
      category: "Rice & Drinks",
      priceCentavos: 9500,
      stockQty: 22,
      lowStockThreshold: 5,
      isAvailable: true
    }
  ]);
}

// ============================================================================
// 5. API ROUTES - AUTH & SESSION
// ============================================================================
app.get("/api/health", function (req, res) {
  res.json({
    ok: true,
    dbState: mongoose.connection.readyState
  });
});

app.get("/api/auth/session", function (req, res) {
  const session = getAuthenticatedUser(req);
  if (!session) {
    return res.json({ ok: true, data: { authenticated: false, username: null } });
  }
  res.json({
    ok: true,
    data: { authenticated: true, username: session.username }
  });
});

app.post("/api/auth/login", function (req, res, next) {
  try {
    const username = typeof req.body.username === "string" ? req.body.username.trim() : "";
    const password = typeof req.body.password === "string" ? req.body.password : "";

    if (!username || !password) {
      throw createHttpError(400, "Username and password are required.");
    }

    const userMatches = username === ADMIN_CREDENTIAL.username;
    const passMatches = verifyPassword(password, ADMIN_CREDENTIAL.passwordHash);

    if (!userMatches || !passMatches) {
      throw createHttpError(401, "Invalid username or password.");
    }

    setSessionCookie(res, ADMIN_CREDENTIAL.username);
    res.json({
      ok: true,
      data: { authenticated: true, username: ADMIN_CREDENTIAL.username }
    });
  } catch (err) {
    next(err);
  }
});

app.post("/api/auth/logout", function (req, res) {
  clearSessionCookie(res);
  res.json({ ok: true, data: { authenticated: false } });
});

// Protect all POS, Inventory, and Order endpoints below
app.use("/api/items", requireAuth);
app.use("/api/orders", requireAuth);

// ============================================================================
// 6. API ROUTES - MENU & INVENTORY
// ============================================================================
app.get("/api/items", async function (req, res, next) {
  try {
    const queryFilter = {};
    if (req.query.category && req.query.category !== "ALL") {
      queryFilter.category = String(req.query.category).trim();
    }
    if (typeof req.query.q === "string" && req.query.q.trim() !== "") {
      const escaped = req.query.q.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      queryFilter.name = { $regex: escaped, $options: "i" };
    }

    const items = await MenuItem.find(queryFilter).sort({ category: 1, name: 1 });
    res.json({ ok: true, data: items });
  } catch (err) {
    next(err);
  }
});

app.post("/api/items", async function (req, res, next) {
  try {
    const name = typeof req.body.name === "string" ? req.body.name.trim() : "";
    const category =
      typeof req.body.category === "string" ? req.body.category.trim() : "Bulalo & Mains";
    const priceCentavos =
      req.body.priceCentavos !== undefined
        ? parseNonNegativeInt(req.body.priceCentavos)
        : parsePesoToCentavos(req.body.pricePeso);
    const stockQty = parseNonNegativeInt(req.body.stockQty, 0);
    const lowStockThreshold = parseNonNegativeInt(req.body.lowStockThreshold, 5);

    if (!name) {
      throw createHttpError(400, "Item name is required.");
    }
    if (priceCentavos === null) {
      throw createHttpError(400, "Valid item price is required.");
    }
    if (stockQty === null || lowStockThreshold === null) {
      throw createHttpError(400, "Stock quantity and low-stock alert must be valid whole numbers.");
    }

    const created = await MenuItem.create({
      name,
      category,
      priceCentavos,
      stockQty,
      lowStockThreshold,
      isAvailable: stockQty > 0
    });

    res.status(201).json({ ok: true, data: created });
  } catch (err) {
    next(err);
  }
});

app.patch("/api/items/:id", async function (req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      throw createHttpError(400, "Invalid item ID.");
    }

    const existing = await MenuItem.findById(req.params.id);
    if (!existing) {
      throw createHttpError(404, "Menu item not found.");
    }

    if (typeof req.body.name === "string" && req.body.name.trim() !== "") {
      existing.name = req.body.name.trim();
    }
    if (typeof req.body.category === "string" && req.body.category.trim() !== "") {
      existing.category = req.body.category.trim();
    }
    if (req.body.priceCentavos !== undefined || req.body.pricePeso !== undefined) {
      const nextPrice =
        req.body.priceCentavos !== undefined
          ? parseNonNegativeInt(req.body.priceCentavos)
          : parsePesoToCentavos(req.body.pricePeso);
      if (nextPrice === null) {
        throw createHttpError(400, "Invalid price value.");
      }
      existing.priceCentavos = nextPrice;
    }
    if (req.body.lowStockThreshold !== undefined) {
      const nextAlert = parseNonNegativeInt(req.body.lowStockThreshold);
      if (nextAlert === null) {
        throw createHttpError(400, "Invalid low-stock threshold.");
      }
      existing.lowStockThreshold = nextAlert;
    }
    if (req.body.stockQty !== undefined) {
      const nextStock = parseNonNegativeInt(req.body.stockQty);
      if (nextStock === null) {
        throw createHttpError(400, "Invalid stock quantity.");
      }
      existing.stockQty = nextStock;
      if (nextStock === 0) {
        existing.isAvailable = false;
      }
    }
    if (typeof req.body.isAvailable === "boolean") {
      existing.isAvailable = req.body.isAvailable;
    }

    await existing.save();
    res.json({ ok: true, data: existing });
  } catch (err) {
    next(err);
  }
});

app.post("/api/items/:id/restock", async function (req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      throw createHttpError(400, "Invalid item ID.");
    }

    const addQty = Number(req.body.delta);
    if (!Number.isInteger(addQty) || addQty === 0) {
      throw createHttpError(400, "Restock adjustment must be a non-zero whole number.");
    }

    const current = await MenuItem.findById(req.params.id);
    if (!current) {
      throw createHttpError(404, "Menu item not found.");
    }

    const nextStock = current.stockQty + addQty;
    if (nextStock < 0) {
      throw createHttpError(400, "Stock cannot go below zero.");
    }

    current.stockQty = nextStock;
    current.isAvailable = nextStock > 0;

    await current.save();
    res.json({ ok: true, data: current });
  } catch (err) {
    next(err);
  }
});

app.delete("/api/items/:id", async function (req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      throw createHttpError(400, "Invalid item ID.");
    }

    const deleted = await MenuItem.findByIdAndDelete(req.params.id);
    if (!deleted) {
      throw createHttpError(404, "Menu item not found.");
    }

    res.json({ ok: true, data: { deletedId: deleted._id } });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// 7. API ROUTES - POS ORDERS & DAILY SUMMARY
// ============================================================================
app.get("/api/orders", async function (req, res, next) {
  try {
    const limit = Math.min(Number(req.query.limit) || 30, 100);
    const orders = await Order.find().sort({ createdAt: -1 }).limit(limit);
    res.json({ ok: true, data: orders });
  } catch (err) {
    next(err);
  }
});

app.get("/api/orders/summary", async function (req, res, next) {
  try {
    const startOfToday = getStartOfToday();
    const todayOrders = await Order.find({
      createdAt: { $gte: startOfToday },
      status: "COMPLETED"
    });

    let grossSalesCentavos = 0;
    let itemsSoldCount = 0;

    for (const order of todayOrders) {
      grossSalesCentavos += order.totalCentavos;
      for (const line of order.items) {
        itemsSoldCount += line.qty;
      }
    }

    res.json({
      ok: true,
      data: {
        orderCount: todayOrders.length,
        grossSalesCentavos,
        itemsSoldCount
      }
    });
  } catch (err) {
    next(err);
  }
});

app.post("/api/orders", async function (req, res, next) {
  const deductedLines = [];

  try {
    const rawItems = Array.isArray(req.body.items) ? req.body.items : [];
    const customerNote =
      typeof req.body.customerNote === "string" ? req.body.customerNote.trim() : "";

    if (rawItems.length === 0) {
      throw createHttpError(400, "Cart is empty. Add at least one item.");
    }

    const qtyById = new Map();
    for (const entry of rawItems) {
      const id = entry && entry.itemId ? String(entry.itemId) : "";
      const qty = parsePositiveInt(entry && entry.qty);
      if (!mongoose.isValidObjectId(id) || qty === null) {
        throw createHttpError(400, "Invalid item or quantity in cart.");
      }
      qtyById.set(id, (qtyById.get(id) || 0) + qty);
    }

    const orderLines = [];
    let totalCentavos = 0;

    for (const [itemId, requestedQty] of qtyById.entries()) {
      const updatedItem = await MenuItem.findOneAndUpdate(
        {
          _id: itemId,
          isAvailable: true,
          stockQty: { $gte: requestedQty }
        },
        {
          $inc: { stockQty: -requestedQty }
        },
        {
          returnDocument: "after"
        }
      );

      if (!updatedItem) {
        const checkItem = await MenuItem.findById(itemId);
        if (!checkItem) {
          throw createHttpError(404, "One of the items in the cart no longer exists.");
        }
        throw createHttpError(
          409,
          `Insufficient stock for "${checkItem.name}" (available: ${checkItem.stockQty}).`
        );
      }

      if (updatedItem.stockQty === 0) {
        updatedItem.isAvailable = false;
        await updatedItem.save();
      }

      deductedLines.push({ itemId: updatedItem._id, qty: requestedQty });

      const lineTotalCentavos = updatedItem.priceCentavos * requestedQty;
      totalCentavos += lineTotalCentavos;

      orderLines.push({
        itemId: updatedItem._id,
        name: updatedItem.name,
        unitPriceCentavos: updatedItem.priceCentavos,
        qty: requestedQty,
        lineTotalCentavos
      });
    }

    const cashReceivedCentavos =
      req.body.cashReceivedCentavos !== undefined
        ? parseNonNegativeInt(req.body.cashReceivedCentavos)
        : parsePesoToCentavos(req.body.cashReceivedPeso);

    if (cashReceivedCentavos === null || cashReceivedCentavos < totalCentavos) {
      throw createHttpError(400, "Cash tendered is less than the order total.");
    }

    const changeCentavos = cashReceivedCentavos - totalCentavos;

    const savedOrder = await Order.create({
      orderNumber: formatOrderCode(new Date()),
      customerNote,
      items: orderLines,
      totalCentavos,
      cashReceivedCentavos,
      changeCentavos,
      status: "COMPLETED"
    });

    res.status(201).json({ ok: true, data: savedOrder });
  } catch (err) {
    for (const line of deductedLines) {
      await MenuItem.findByIdAndUpdate(line.itemId, {
        $inc: { stockQty: line.qty },
        $set: { isAvailable: true }
      }).catch(function () {});
    }
    next(err);
  }
});

// ============================================================================
// 8. FALLBACK & CENTRAL ERROR HANDLER
// ============================================================================
app.use(function (req, res, next) {
  if (req.path.startsWith("/api/")) {
    return res.status(404).json({ ok: false, error: "API endpoint not found." });
  }
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.use(function (err, req, res, next) {
  console.error("[SERVER ERROR]", err);
  const status = Number.isInteger(err.status) ? err.status : 500;
  const message =
    status < 500 ? err.message : "Unexpected server error while processing request.";
  res.status(status).json({ ok: false, error: message });
});

// ============================================================================
// 9. STARTUP
// ============================================================================
async function startServer() {
  try {
    await mongoose.connect(MONGODB_URI);
    console.log("Connected to MongoDB:", MONGODB_URI);
    await seedStarterMenuIfEmpty();

    app.listen(PORT, function () {
      console.log(`POS & Inventory server running at http://localhost:${PORT}`);
    });
  } catch (err) {
    console.error("Failed to start server:", err);
    process.exit(1);
  }
}

startServer();