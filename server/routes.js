import { Router } from "express";
import db from "./db.js";

const router = Router();

// Hàm xử lý tự động tạo giao dịch định kỳ khi tới hạn trong tháng
export function processDueRecurring(customDate = null, forceId = null) {
  try {
    const todayStr = customDate || new Date().toISOString().split("T")[0];
    const [currentYear, currentMonthStr, currentDayStr] = todayStr.split("-");
    const currentMonth = `${currentYear}-${currentMonthStr}`;
    const currentDay = Number(currentDayStr);

    const [y, m] = currentMonth.split("-").map(Number);
    const daysInMonth = new Date(y, m, 0).getDate();

    let query = "SELECT * FROM recurring_transactions WHERE is_active = 1";
    const params = [];
    if (forceId) {
      query = "SELECT * FROM recurring_transactions WHERE id = ?";
      params.push(forceId);
    }

    const rules = db.prepare(query).all(...params);
    const generated = [];

    const insertTx = db.prepare(`
      INSERT INTO transactions (title, amount, type, category, date, note)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    const updateRule = db.prepare(`
      UPDATE recurring_transactions
      SET last_executed = ?
      WHERE id = ?
    `);

    for (const rule of rules) {
      const targetDay = Math.min(rule.day_of_month, daysInMonth);
      const isDue = forceId ? true : currentDay >= targetDay;
      const alreadyExecutedThisMonth = rule.last_executed && rule.last_executed.startsWith(currentMonth);

      if (isDue && !alreadyExecutedThisMonth) {
        const txDate = `${currentMonth}-${String(targetDay).padStart(2, "0")}`;
        const notePrefix = "[Định kỳ tự động]";
        const fullNote = rule.note
          ? `${notePrefix} ${rule.note}`
          : `${notePrefix} Ngày ${rule.day_of_month} hàng tháng`;

        const result = insertTx.run(rule.title, rule.amount, rule.type, rule.category, txDate, fullNote);
        updateRule.run(txDate, rule.id);

        const createdTx = db.prepare("SELECT * FROM transactions WHERE id = ?").get(result.lastInsertRowid);
        generated.push({
          ...createdTx,
          recurringId: rule.id,
          ruleTitle: rule.title,
        });
      }
    }

    return generated;
  } catch (err) {
    console.error("Lỗi khi xử lý giao dịch định kỳ:", err);
    return [];
  }
}

// 1. Lấy danh sách giao dịch (Có hỗ trợ lọc theo loại, danh mục, thời gian, tìm kiếm)
router.get("/transactions", (req, res) => {
  try {
    processDueRecurring();
    const { type, category, search, month, startDate, endDate } = req.query;

    let sql = "SELECT * FROM transactions WHERE 1=1";
    const params = [];

    if (type && (type === "income" || type === "expense")) {
      sql += " AND type = ?";
      params.push(type);
    }

    if (category && category !== "Tất cả") {
      sql += " AND category = ?";
      params.push(category);
    }

    if (search && search.trim() !== "") {
      sql += " AND (title LIKE ? OR note LIKE ?)";
      params.push(`%${search.trim()}%`, `%${search.trim()}%`);
    }

    if (month) {
      sql += " AND date LIKE ?";
      params.push(`${month}%`);
    }

    if (startDate) {
      sql += " AND date >= ?";
      params.push(startDate);
    }

    if (endDate) {
      sql += " AND date <= ?";
      params.push(endDate);
    }

    sql += " ORDER BY date DESC, id DESC";

    const rows = db.prepare(sql).all(...params);
    res.json({ success: true, data: rows });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// 2. Thêm mới giao dịch
router.post("/transactions", (req, res) => {
  try {
    const { title, amount, type, category, date, note } = req.body;

    if (!title || !title.trim()) {
      return res.status(400).json({ success: false, message: "Tên khoản thu/chi không được để trống" });
    }

    const numericAmount = Number(amount);
    if (isNaN(numericAmount) || numericAmount <= 0) {
      return res.status(400).json({ success: false, message: "Số tiền phải lớn hơn 0" });
    }

    if (!type || !["income", "expense"].includes(type)) {
      return res.status(400).json({ success: false, message: "Loại giao dịch phải là 'income' hoặc 'expense'" });
    }

    const txDate = date || new Date().toISOString().split("T")[0];
    const txCategory = category || (type === "income" ? "Lương" : "Khác");
    const txNote = note || "";

    const stmt = db.prepare(`
      INSERT INTO transactions (title, amount, type, category, date, note)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    const result = stmt.run(title.trim(), numericAmount, type, txCategory, txDate, txNote);
    const newTx = db.prepare("SELECT * FROM transactions WHERE id = ?").get(result.lastInsertRowid);

    res.status(201).json({ success: true, data: newTx, message: "Thêm giao dịch thành công!" });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// 3. Cập nhật giao dịch
router.put("/transactions/:id", (req, res) => {
  try {
    const { id } = req.params;
    const { title, amount, type, category, date, note } = req.body;

    const existing = db.prepare("SELECT * FROM transactions WHERE id = ?").get(id);
    if (!existing) {
      return res.status(404).json({ success: false, message: "Không tìm thấy giao dịch" });
    }

    const stmt = db.prepare(`
      UPDATE transactions
      SET title = COALESCE(?, title),
          amount = COALESCE(?, amount),
          type = COALESCE(?, type),
          category = COALESCE(?, category),
          date = COALESCE(?, date),
          note = COALESCE(?, note)
      WHERE id = ?
    `);

    stmt.run(
      title ? title.trim() : null,
      amount ? Number(amount) : null,
      type || null,
      category || null,
      date || null,
      note !== undefined ? note : null,
      id
    );

    const updated = db.prepare("SELECT * FROM transactions WHERE id = ?").get(id);
    res.json({ success: true, data: updated, message: "Cập nhật thành công!" });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// 4. Xóa giao dịch
router.delete("/transactions/:id", (req, res) => {
  try {
    const { id } = req.params;
    const existing = db.prepare("SELECT * FROM transactions WHERE id = ?").get(id);

    if (!existing) {
      return res.status(404).json({ success: false, message: "Không tìm thấy giao dịch cần xóa" });
    }

    db.prepare("DELETE FROM transactions WHERE id = ?").run(id);
    res.json({ success: true, message: "Đã xóa giao dịch thành công!" });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// 5. Thống kê tổng quan & phân bổ chi tiêu
router.get("/stats", (req, res) => {
  try {
    processDueRecurring();
    const { month } = req.query; // YYYY-MM
    const currentMonth = month || new Date().toISOString().slice(0, 7);

    // Tính tổng thu, tổng chi toàn thời gian hoặc theo tháng
    const totals = db.prepare(`
      SELECT 
        COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 0) as totalIncome,
        COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) as totalExpense
      FROM transactions
      WHERE date LIKE ?
    `).get(`${currentMonth}%`);

    const balance = totals.totalIncome - totals.totalExpense;

    // Phân bổ chi tiêu theo từng danh mục trong tháng
    const expenseBreakdown = db.prepare(`
      SELECT 
        category,
        SUM(amount) as total,
        COUNT(*) as count
      FROM transactions
      WHERE type = 'expense' AND date LIKE ?
      GROUP BY category
      ORDER BY total DESC
    `).all(`${currentMonth}%`);

    const formattedExpenseCategories = expenseBreakdown.map((item) => ({
      category: item.category,
      total: item.total,
      count: item.count,
      percentage: totals.totalExpense > 0 ? Math.round((item.total / totals.totalExpense) * 100) : 0,
    }));

    // Phân bổ thu nhập theo từng danh mục trong tháng
    const incomeBreakdown = db.prepare(`
      SELECT 
        category,
        SUM(amount) as total,
        COUNT(*) as count
      FROM transactions
      WHERE type = 'income' AND date LIKE ?
      GROUP BY category
      ORDER BY total DESC
    `).all(`${currentMonth}%`);

    const formattedIncomeCategories = incomeBreakdown.map((item) => ({
      category: item.category,
      total: item.total,
      count: item.count,
      percentage: totals.totalIncome > 0 ? Math.round((item.total / totals.totalIncome) * 100) : 0,
    }));

    // Lấy thông tin hạn mức ngân sách tháng
    const budgetInfo = db.prepare("SELECT * FROM budgets WHERE month = ?").get(currentMonth);
    const budgetLimit = budgetInfo ? budgetInfo.limit_amount : 0;
    const spentPercent = budgetLimit > 0 ? Math.round((totals.totalExpense / budgetLimit) * 100) : 0;

    // Kiểm tra xem đã từng có giao dịch thiết lập Số Dư Tổng Của Ví chưa (toàn thời gian)
    const initialBalanceTx = db.prepare(`
      SELECT id FROM transactions 
      WHERE type = 'income' AND (category = 'Số dư tổng của ví' OR title = 'Số dư tổng của ví')
      LIMIT 1
    `).get();
    const hasInitialBalance = Boolean(initialBalanceTx);

    res.json({
      success: true,
      data: {
        month: currentMonth,
        totalIncome: totals.totalIncome,
        totalExpense: totals.totalExpense,
        balance,
        budgetLimit,
        spentPercent,
        categories: formattedExpenseCategories,
        expenseCategories: formattedExpenseCategories,
        incomeCategories: formattedIncomeCategories,
        hasInitialBalance,
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// 6. Quản lý ngân sách tháng (Budget)
router.get("/budget", (req, res) => {
  try {
    const month = req.query.month || new Date().toISOString().slice(0, 7);
    const budget = db.prepare("SELECT * FROM budgets WHERE month = ?").get(month);

    res.json({
      success: true,
      data: budget || { month, limit_amount: 0 },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

router.post("/budget", (req, res) => {
  try {
    const { month, limit_amount } = req.body;
    const currentMonth = month || new Date().toISOString().slice(0, 7);
    const amount = Number(limit_amount);

    if (isNaN(amount) || amount < 0) {
      return res.status(400).json({ success: false, message: "Hạn mức ngân sách không hợp lệ" });
    }

    db.prepare(`
      INSERT INTO budgets (month, limit_amount)
      VALUES (?, ?)
      ON CONFLICT(month) DO UPDATE SET limit_amount = excluded.limit_amount
    `).run(currentMonth, amount);

    res.json({
      success: true,
      message: "Cập nhật ngân sách thành công!",
      data: { month: currentMonth, limit_amount: amount },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// 7. Quản lý danh mục thu chi (Categories CRUD)
router.get("/categories", (req, res) => {
  try {
    const { type } = req.query;
    let categories;
    if (type && (type === "expense" || type === "income")) {
      categories = db.prepare("SELECT * FROM categories WHERE type = ? ORDER BY id ASC").all(type);
    } else {
      categories = db.prepare("SELECT * FROM categories ORDER BY type ASC, id ASC").all();
    }
    res.json({ success: true, data: categories });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

router.post("/categories", (req, res) => {
  try {
    const { name, type, emoji, color } = req.body;
    if (!name || !name.trim()) {
      return res.status(400).json({ success: false, message: "Tên danh mục không được để trống" });
    }
    if (!type || !["income", "expense"].includes(type)) {
      return res.status(400).json({ success: false, message: "Loại danh mục không hợp lệ" });
    }

    const trimmedName = name.trim();
    const existing = db.prepare("SELECT * FROM categories WHERE name = ? AND type = ?").get(trimmedName, type);
    if (existing) {
      return res.status(400).json({ success: false, message: "Danh mục này đã tồn tại" });
    }

    const stmt = db.prepare(`
      INSERT INTO categories (name, type, emoji, color)
      VALUES (?, ?, ?, ?)
    `);
    const result = stmt.run(
      trimmedName,
      type,
      emoji || "📌",
      color || "from-slate-400 to-slate-600"
    );

    const newCategory = db.prepare("SELECT * FROM categories WHERE id = ?").get(result.lastInsertRowid);
    res.status(201).json({ success: true, data: newCategory, message: "Thêm danh mục thành công!" });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

router.put("/categories/:id", (req, res) => {
  try {
    const { id } = req.params;
    const { name, emoji, color } = req.body;

    const existing = db.prepare("SELECT * FROM categories WHERE id = ?").get(id);
    if (!existing) {
      return res.status(404).json({ success: false, message: "Không tìm thấy danh mục" });
    }

    const newName = name ? name.trim() : existing.name;
    const newEmoji = emoji !== undefined ? emoji : existing.emoji;
    const newColor = color !== undefined ? color : existing.color;

    // Cập nhật tên trong các giao dịch cũ nếu đổi tên danh mục
    if (newName !== existing.name) {
      db.prepare("UPDATE transactions SET category = ? WHERE category = ? AND type = ?").run(
        newName,
        existing.name,
        existing.type
      );
    }

    db.prepare(`
      UPDATE categories
      SET name = ?, emoji = ?, color = ?
      WHERE id = ?
    `).run(newName, newEmoji, newColor, id);

    const updated = db.prepare("SELECT * FROM categories WHERE id = ?").get(id);
    res.json({ success: true, data: updated, message: "Cập nhật danh mục thành công!" });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

router.delete("/categories/:id", (req, res) => {
  try {
    const { id } = req.params;
    const existing = db.prepare("SELECT * FROM categories WHERE id = ?").get(id);
    if (!existing) {
      return res.status(404).json({ success: false, message: "Không tìm thấy danh mục" });
    }

    // Đưa các giao dịch thuộc danh mục này về 'Khác' để không bị mồ côi
    db.prepare("UPDATE transactions SET category = 'Khác' WHERE category = ? AND type = ?").run(
      existing.name,
      existing.type
    );

    db.prepare("DELETE FROM categories WHERE id = ?").run(id);
    res.json({ success: true, message: "Đã xóa danh mục thành công!" });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// ==========================================
// 8. QUẢN LÝ GIAO DỊCH ĐỊNH KỲ / LẶP LẠI TỰ ĐỘNG
// ==========================================

// Lấy danh sách giao dịch định kỳ
router.get("/recurring", (req, res) => {
  try {
    processDueRecurring();
    const rows = db.prepare(`
      SELECT * FROM recurring_transactions
      ORDER BY is_active DESC, day_of_month ASC, id DESC
    `).all();
    res.json({ success: true, data: rows });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// Thêm mới giao dịch định kỳ
router.post("/recurring", (req, res) => {
  try {
    const { title, amount, type, category, day_of_month, frequency, note } = req.body;

    if (!title || !title.trim()) {
      return res.status(400).json({ success: false, message: "Tên khoản định kỳ không được để trống" });
    }

    const numericAmount = Number(amount);
    if (isNaN(numericAmount) || numericAmount <= 0) {
      return res.status(400).json({ success: false, message: "Số tiền phải lớn hơn 0" });
    }

    if (!type || !["income", "expense"].includes(type)) {
      return res.status(400).json({ success: false, message: "Loại giao dịch phải là 'income' hoặc 'expense'" });
    }

    const day = Number(day_of_month);
    if (isNaN(day) || day < 1 || day > 31) {
      return res.status(400).json({ success: false, message: "Ngày lặp lại trong tháng phải từ ngày 1 đến ngày 31" });
    }

    const recCategory = category || (type === "income" ? "Lương" : "Khác");
    const recFrequency = frequency || "monthly";
    const recNote = note ? note.trim() : "";

    const stmt = db.prepare(`
      INSERT INTO recurring_transactions (title, amount, type, category, day_of_month, frequency, note)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    const result = stmt.run(title.trim(), numericAmount, type, recCategory, day, recFrequency, recNote);
    const newRule = db.prepare("SELECT * FROM recurring_transactions WHERE id = ?").get(result.lastInsertRowid);

    // Kích hoạt quét tự động xem khoản này đã tới hạn tháng này chưa
    const autoCreated = processDueRecurring();

    res.status(201).json({
      success: true,
      data: newRule,
      autoCreatedCount: autoCreated.length,
      message: "Thêm giao dịch định kỳ thành công!",
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// Cập nhật giao dịch định kỳ
router.put("/recurring/:id", (req, res) => {
  try {
    const { id } = req.params;
    const { title, amount, type, category, day_of_month, frequency, is_active, note, last_executed } = req.body;

    const existing = db.prepare("SELECT * FROM recurring_transactions WHERE id = ?").get(id);
    if (!existing) {
      return res.status(404).json({ success: false, message: "Không tìm thấy giao dịch định kỳ" });
    }

    const newTitle = title !== undefined ? title.trim() : existing.title;
    const newAmount = amount !== undefined ? Number(amount) : existing.amount;
    const newType = type !== undefined ? type : existing.type;
    const newCategory = category !== undefined ? category : existing.category;
    const newDay = day_of_month !== undefined ? Number(day_of_month) : existing.day_of_month;
    const newFreq = frequency !== undefined ? frequency : existing.frequency;
    const newActive = is_active !== undefined ? (is_active ? 1 : 0) : existing.is_active;
    const newNote = note !== undefined ? note.trim() : existing.note;
    const newLast = last_executed !== undefined ? last_executed : existing.last_executed;

    db.prepare(`
      UPDATE recurring_transactions
      SET title = ?, amount = ?, type = ?, category = ?, day_of_month = ?, frequency = ?, is_active = ?, note = ?, last_executed = ?
      WHERE id = ?
    `).run(newTitle, newAmount, newType, newCategory, newDay, newFreq, newActive, newNote, newLast, id);

    const updated = db.prepare("SELECT * FROM recurring_transactions WHERE id = ?").get(id);

    if (newActive === 1 && existing.is_active === 0) {
      processDueRecurring();
    }

    res.json({ success: true, data: updated, message: "Cập nhật giao dịch định kỳ thành công!" });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// Xóa giao dịch định kỳ
router.delete("/recurring/:id", (req, res) => {
  try {
    const { id } = req.params;
    const existing = db.prepare("SELECT * FROM recurring_transactions WHERE id = ?").get(id);
    if (!existing) {
      return res.status(404).json({ success: false, message: "Không tìm thấy giao dịch định kỳ" });
    }

    db.prepare("DELETE FROM recurring_transactions WHERE id = ?").run(id);
    res.json({ success: true, message: "Đã xóa giao dịch định kỳ thành công!" });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// Kích hoạt quét và tự động tạo giao dịch định kỳ tới hạn
router.post("/recurring/process", (req, res) => {
  try {
    const { date, forceId } = req.body || {};
    const generated = processDueRecurring(date, forceId);
    res.json({
      success: true,
      data: generated,
      count: generated.length,
      message: `Đã tự động tạo ${generated.length} giao dịch định kỳ thành công!`,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

export default router;
