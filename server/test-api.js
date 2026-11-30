import app from "./server.js";

// Sử dụng port test ngẫu nhiên trên 127.0.0.1
const server = app.listen(0, "127.0.0.1", async () => {
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}/api`;

  console.log(`\n========================================`);
  console.log(`🧪 BẮT ĐẦU KIỂM THỬ TỰ ĐỘNG BACKEND API`);
  console.log(`   (Server test chạy tại ${baseUrl})`);
  console.log(`========================================\n`);

  let passed = 0;
  let failed = 0;

  async function test(name, fn) {
    try {
      await fn();
      console.log(`  ✅ [PASS] ${name}`);
      passed++;
    } catch (err) {
      console.error(`  ❌ [FAIL] ${name}:`, err.message);
      failed++;
    }
  }

  try {
    // 1. Test Health Check
    await test("Health check GET /api/health", async () => {
      const res = await fetch(`${baseUrl}/health`);
      const data = await res.json();
      if (res.status !== 200 || data.status !== "ok") throw new Error("Health check failed");
    });

    // 2. Test Lấy danh sách giao dịch ban đầu
    await test("Lấy danh sách giao dịch GET /api/transactions", async () => {
      const res = await fetch(`${baseUrl}/transactions`);
      const json = await res.json();
      if (!json.success || !Array.isArray(json.data)) throw new Error("Không lấy được danh sách");
    });

    // 3. Test Thêm mới giao dịch thành công
    let createdId = null;
    await test("Thêm giao dịch mới POST /api/transactions", async () => {
      const res = await fetch(`${baseUrl}/transactions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: "Mua trà sữa Matcha Macchiato",
          amount: 55000,
          type: "expense",
          category: "Trà sữa / Cà phê",
          date: new Date().toISOString().split("T")[0],
          note: "Uống giải khát khi học bài",
        }),
      });
      const json = await res.json();
      if (res.status !== 201 || !json.success || !json.data.id) {
        throw new Error(json.message || "Tạo giao dịch không thành công");
      }
      createdId = json.data.id;
    });

    // 4. Test Validation khi thêm giao dịch không hợp lệ
    await test("Validate dữ liệu không hợp lệ POST /api/transactions (title rỗng)", async () => {
      const res = await fetch(`${baseUrl}/transactions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: "",
          amount: 50000,
          type: "expense",
        }),
      });
      if (res.status !== 400) throw new Error("Server không chặn title rỗng");
    });

    await test("Validate dữ liệu không hợp lệ POST /api/transactions (tiền âm)", async () => {
      const res = await fetch(`${baseUrl}/transactions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: "Test âm tiền",
          amount: -20000,
          type: "expense",
        }),
      });
      if (res.status !== 400) throw new Error("Server không chặn số tiền âm");
    });

    // 5. Test Cập nhật giao dịch
    await test(`Cập nhật giao dịch PUT /api/transactions/${createdId}`, async () => {
      const res = await fetch(`${baseUrl}/transactions/${createdId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: "Mua trà sữa Matcha Macchiato (Upsize L)",
          amount: 65000,
        }),
      });
      const json = await res.json();
      if (!json.success || json.data.amount !== 65000) {
        throw new Error("Cập nhật giao dịch thất bại");
      }
    });

    // 6. Test Thống kê tổng quan & phân bổ (Khoản Chi và Khoản Thu)
    await test("Lấy thống kê GET /api/stats (khoản chi & khoản thu)", async () => {
      const res = await fetch(`${baseUrl}/stats`);
      const json = await res.json();
      if (
        !json.success ||
        typeof json.data.balance !== "number" ||
        typeof json.data.hasInitialBalance !== "boolean" ||
        !Array.isArray(json.data.categories) ||
        !Array.isArray(json.data.expenseCategories) ||
        !Array.isArray(json.data.incomeCategories)
      ) {
        throw new Error("Dữ liệu thống kê không đúng format");
      }
    });

    // 6b. Test Nhập và Xóa Số Dư Tổng Của Ví (hasInitialBalance toggle)
    await test("Kiểm tra bật/tắt hasInitialBalance khi nhập và xóa số dư tổng của ví", async () => {
      // Dọn dẹp bất kỳ giao dịch số dư nào còn sót lại trước khi kiểm tra
      const listRes = await fetch(`${baseUrl}/transactions?type=income`);
      const listJson = await listRes.json();
      if (Array.isArray(listJson.data)) {
        for (const tx of listJson.data) {
          if (tx.category === "Số dư tổng của ví" || tx.title === "Số dư tổng của ví") {
            await fetch(`${baseUrl}/transactions/${tx.id}`, { method: "DELETE" });
          }
        }
      }

      const res1 = await fetch(`${baseUrl}/stats`);
      const json1 = await res1.json();
      if (json1.data.hasInitialBalance !== false) throw new Error("Ban đầu hasInitialBalance phải là false");

      const postRes = await fetch(`${baseUrl}/transactions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: "Số dư tổng của ví",
          amount: 4021000,
          type: "income",
          category: "Số dư tổng của ví",
        }),
      });
      const postJson = await postRes.json();
      const initId = postJson.data.id;

      const res2 = await fetch(`${baseUrl}/stats`);
      const json2 = await res2.json();
      if (json2.data.hasInitialBalance !== true) throw new Error("Sau khi nhập hasInitialBalance phải là true");

      await fetch(`${baseUrl}/transactions/${initId}`, { method: "DELETE" });

      const res3 = await fetch(`${baseUrl}/stats`);
      const json3 = await res3.json();
      if (json3.data.hasInitialBalance !== false) throw new Error("Sau khi xóa hasInitialBalance phải quay về false");
    });

    // 7. Test Ngân sách
    await test("Lấy và Cập nhật hạn mức ngân sách GET & POST /api/budget", async () => {
      const month = new Date().toISOString().slice(0, 7);
      const postRes = await fetch(`${baseUrl}/budget`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ month, limit_amount: 5000000 }),
      });
      const postJson = await postRes.json();
      if (!postJson.success || postJson.data.limit_amount !== 5000000) {
        throw new Error("Lỗi cập nhật ngân sách");
      }

      const getRes = await fetch(`${baseUrl}/budget?month=${month}`);
      const getJson = await getRes.json();
      if (!getJson.success || getJson.data.limit_amount !== 5000000) {
        throw new Error("Lỗi truy vấn ngân sách");
      }
    });

    // 8. Test Xóa giao dịch vừa tạo
    await test(`Xóa giao dịch DELETE /api/transactions/${createdId}`, async () => {
      const res = await fetch(`${baseUrl}/transactions/${createdId}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (!json.success) throw new Error("Lỗi khi xóa giao dịch");

      // Kiểm tra xem đã thực sự xóa chưa
      const verifyRes = await fetch(`${baseUrl}/transactions`);
      const verifyJson = await verifyRes.json();
      if (verifyJson.data.some((tx) => tx.id === createdId)) {
        throw new Error("Giao dịch vẫn còn tồn tại trong DB sau khi xóa");
      }
    });

    // 9. Test Danh mục: Lấy danh sách GET /api/categories
    let testCatId = null;
    await test("Lấy danh sách danh mục GET /api/categories", async () => {
      const res = await fetch(`${baseUrl}/categories`);
      const json = await res.json();
      if (!json.success || !Array.isArray(json.data) || json.data.length === 0) {
        throw new Error("Lấy danh mục thất bại hoặc danh sách rỗng");
      }
    });

    // 10. Test Danh mục: Thêm mới POST /api/categories
    await test("Thêm danh mục mới POST /api/categories", async () => {
      const res = await fetch(`${baseUrl}/categories`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Thú cưng & Mèo",
          type: "expense",
          emoji: "🐱",
          color: "from-amber-400 to-orange-500",
        }),
      });
      const json = await res.json();
      if (!json.success || !json.data || json.data.name !== "Thú cưng & Mèo") {
        throw new Error("Thêm danh mục thất bại");
      }
      testCatId = json.data.id;
    });

    // 11. Test Danh mục: Cập nhật PUT /api/categories/:id
    await test(`Cập nhật danh mục PUT /api/categories/${testCatId}`, async () => {
      const res = await fetch(`${baseUrl}/categories/${testCatId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Thú cưng & Chó mèo",
          emoji: "🐶",
        }),
      });
      const json = await res.json();
      if (!json.success || json.data.name !== "Thú cưng & Chó mèo" || json.data.emoji !== "🐶") {
        throw new Error("Cập nhật danh mục thất bại");
      }
    });

    // 12. Test Danh mục: Xóa DELETE /api/categories/:id
    await test(`Xóa danh mục DELETE /api/categories/${testCatId}`, async () => {
      const res = await fetch(`${baseUrl}/categories/${testCatId}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (!json.success) throw new Error("Xóa danh mục thất bại");
    });

    // 13. Test Giao dịch định kỳ: Lấy danh sách GET /api/recurring
    let recurringId = null;
    await test("Lấy danh sách giao dịch định kỳ GET /api/recurring", async () => {
      const res = await fetch(`${baseUrl}/recurring`);
      const json = await res.json();
      if (!json.success || !Array.isArray(json.data)) throw new Error("Lấy danh sách định kỳ thất bại");
    });

    // 14. Test Giao dịch định kỳ: Thêm mới POST /api/recurring
    await test("Thêm giao dịch định kỳ mới POST /api/recurring", async () => {
      const res = await fetch(`${baseUrl}/recurring`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: "Tiền phòng trọ mùng 5",
          amount: 2500000,
          type: "expense",
          category: "Tiền trọ / Nhà",
          day_of_month: 5,
          note: "Đóng tiền trọ định kỳ",
        }),
      });
      const json = await res.json();
      if (!json.success || !json.data || !json.data.id) {
        throw new Error(json.message || "Thêm giao dịch định kỳ thất bại");
      }
      recurringId = json.data.id;
    });

    // 15. Test Giao dịch định kỳ: Cập nhật PUT /api/recurring/:id
    await test(`Cập nhật giao dịch định kỳ PUT /api/recurring/${recurringId}`, async () => {
      const res = await fetch(`${baseUrl}/recurring/${recurringId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: 2600000,
          note: "Đã tăng tiền điện",
        }),
      });
      const json = await res.json();
      if (!json.success || json.data.amount !== 2600000) {
        throw new Error("Cập nhật giao dịch định kỳ thất bại");
      }
    });

    // 16. Test Giao dịch định kỳ: Kích hoạt quét tự động POST /api/recurring/process
    await test(`Kích hoạt tạo giao dịch định kỳ POST /api/recurring/process`, async () => {
      const res = await fetch(`${baseUrl}/recurring/process`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ forceId: recurringId }),
      });
      const json = await res.json();
      if (!json.success || !Array.isArray(json.data)) {
        throw new Error("Xử lý giao dịch định kỳ thất bại");
      }
      // Dọn dẹp giao dịch được tạo ra do forceId
      for (const tx of json.data) {
        await fetch(`${baseUrl}/transactions/${tx.id}`, { method: "DELETE" });
      }
    });

    // 17. Test Giao dịch định kỳ: Xóa DELETE /api/recurring/:id
    await test(`Xóa giao dịch định kỳ DELETE /api/recurring/${recurringId}`, async () => {
      const res = await fetch(`${baseUrl}/recurring/${recurringId}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (!json.success) throw new Error("Xóa giao dịch định kỳ thất bại");

      // Dọn dẹp giao dịch tự động sinh ra trong bài test nếu có
      const txRes = await fetch(`${baseUrl}/transactions`);
      const txJson = await txRes.json();
      if (Array.isArray(txJson.data)) {
        for (const tx of txJson.data) {
          if (tx.title === "Tiền phòng trọ mùng 5") {
            await fetch(`${baseUrl}/transactions/${tx.id}`, { method: "DELETE" });
          }
        }
      }
    });

    console.log(`\n----------------------------------------`);
    console.log(`KẾT QUẢ KIỂM THỬ: ${passed} PASS, ${failed} FAIL`);
    console.log(`----------------------------------------\n`);

    server.close(() => {
      process.exit(failed > 0 ? 1 : 0);
    });
  } catch (fatal) {
    console.error("Lỗi nghiêm trọng trong test suite:", fatal);
    server.close(() => {
      process.exit(1);
    });
  }
});
