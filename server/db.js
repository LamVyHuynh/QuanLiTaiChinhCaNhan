import { DatabaseSync } from "node:sqlite";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Tạo thư mục data nếu chưa tồn tại
const dataDir = path.join(__dirname, "data");
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, "finance.sqlite");
const db = new DatabaseSync(dbPath);

// Kích hoạt foreign keys và tối ưu hiệu năng WAL mode
db.exec("PRAGMA journal_mode = WAL;");
db.exec("PRAGMA foreign_keys = ON;");

// Khởi tạo bảng transactions (Giao dịch thu chi)
db.exec(`
  CREATE TABLE IF NOT EXISTS transactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    amount REAL NOT NULL,
    type TEXT NOT NULL CHECK(type IN ('income', 'expense')),
    category TEXT NOT NULL,
    date TEXT NOT NULL,
    note TEXT DEFAULT '',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );
`);

// Khởi tạo bảng budgets (Hạn mức ngân sách theo tháng)
db.exec(`
  CREATE TABLE IF NOT EXISTS budgets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    month TEXT NOT NULL UNIQUE,
    limit_amount REAL NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );
`);

// Khởi tạo bảng categories (Danh mục thu chi tùy chỉnh)
db.exec(`
  CREATE TABLE IF NOT EXISTS categories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    type TEXT NOT NULL CHECK(type IN ('income', 'expense')),
    emoji TEXT NOT NULL DEFAULT '📌',
    color TEXT DEFAULT 'from-slate-400 to-slate-600',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(name, type)
  );
`);

// Khởi tạo bảng recurring_transactions (Giao dịch định kỳ / Lặp lại tự động)
db.exec(`
  CREATE TABLE IF NOT EXISTS recurring_transactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    amount REAL NOT NULL,
    type TEXT NOT NULL CHECK(type IN ('income', 'expense')),
    category TEXT NOT NULL,
    day_of_month INTEGER NOT NULL CHECK(day_of_month >= 1 AND day_of_month <= 31),
    frequency TEXT NOT NULL DEFAULT 'monthly',
    last_executed TEXT DEFAULT NULL,
    is_active INTEGER NOT NULL DEFAULT 1,
    note TEXT DEFAULT '',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );
`);

// Seed danh mục mặc định nếu chưa có
const catCount = db.prepare("SELECT COUNT(*) as count FROM categories").get();
if (catCount.count === 0) {
  const insertCat = db.prepare(`
    INSERT OR IGNORE INTO categories (name, type, emoji, color)
    VALUES (?, ?, ?, ?)
  `);

  const defaultExpenses = [
    ["Trà sữa / Cà phê", "expense", "🧋", "from-amber-400 to-orange-500"],
    ["Ăn uống", "expense", "🍜", "from-orange-400 to-rose-500"],
    ["Mua sắm", "expense", "🛍️", "from-pink-400 to-rose-500"],
    ["Tiền trọ / Nhà", "expense", "🏠", "from-blue-400 to-indigo-500"],
    ["Đi lại", "expense", "🛵", "from-emerald-400 to-teal-500"],
    ["Học tập", "expense", "📚", "from-violet-400 to-purple-500"],
    ["Giải trí", "expense", "🎮", "from-cyan-400 to-blue-500"],
    ["Thú cưng", "expense", "🐱", "from-amber-400 to-yellow-500"],
    ["Khác", "expense", "📌", "from-slate-400 to-slate-600"],
  ];

  const defaultIncomes = [
    ["Lương", "income", "💼", "from-emerald-400 to-green-600"],
    ["Làm thêm", "income", "⏳", "from-teal-400 to-emerald-600"],
    ["Thưởng", "income", "🎁", "from-amber-400 to-yellow-500"],
    ["Gia đình hỗ trợ", "income", "💖", "from-pink-400 to-rose-500"],
    ["Đầu tư", "income", "📈", "from-blue-400 to-cyan-500"],
    ["Khác", "income", "✨", "from-slate-400 to-slate-600"],
  ];

  defaultExpenses.forEach(([name, type, emoji, color]) => insertCat.run(name, type, emoji, color));
  defaultIncomes.forEach(([name, type, emoji, color]) => insertCat.run(name, type, emoji, color));
}

export default db;
