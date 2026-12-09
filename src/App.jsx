import { useState, useEffect, useCallback } from "react";
import Header from "./components/Header";
import OverviewCards from "./components/OverviewCards";
import BudgetTracker from "./components/BudgetTracker";
import QuickAddForm from "./components/QuickAddForm";
import FilterBar from "./components/FilterBar";
import TransactionList from "./components/TransactionList";
import AnalyticsChart from "./components/AnalyticsChart";
import MobileBottomNav from "./components/MobileBottomNav";
import CategoryManagerModal from "./components/CategoryManagerModal";
import RecurringManagerModal from "./components/RecurringManagerModal";
import { api } from "./services/api";
import { ReceiptText, PieChart, Target, X } from "lucide-react";

export default function App() {
  const [activeTab, setActiveTab] = useState("overview"); // "overview" (Tổng quan: Thống kê + Thêm) | "history" (Sổ giao dịch) | "budget" (Hạn mức)
  const [transactions, setTransactions] = useState([]);
  const [allCategories, setAllCategories] = useState([]);
  const [isCatModalOpen, setIsCatModalOpen] = useState(false);
  const [stats, setStats] = useState({
    totalIncome: 0,
    totalExpense: 0,
    balance: 0,
    budgetLimit: 0,
    spentPercent: 0,
    categories: [],
    expenseCategories: [],
    incomeCategories: [],
  });
  const [filters, setFilters] = useState({
    search: "",
    type: "all", // Hiển thị đầy đủ các khoản góp vào số dư ví
    category: "Tất cả",
    period: "all",
  });
  const [isLoading, setIsLoading] = useState(true);
  const [initialBalanceSet, setInitialBalanceSet] = useState(false);
  const [recurringList, setRecurringList] = useState([]);
  const [isRecurringModalOpen, setIsRecurringModalOpen] = useState(false);
  const [recurringNotice, setRecurringNotice] = useState(null);

  // Load danh sách giao dịch và thống kê
  const refreshData = useCallback(async (currentFilters = filters) => {
    try {
      const [txResult, statsResult] = await Promise.all([
        api.getTransactions(currentFilters),
        api.getStats(),
      ]);

      setTransactions(txResult.data);

      if (statsResult.data) {
        setStats(statsResult.data);
      }
    } catch (err) {
      console.error("Lỗi khi tải dữ liệu:", err);
    }
  }, [filters]);

  // Load danh mục thu chi
  const loadCategories = useCallback(async () => {
    try {
      const res = await api.getCategories();
      if (res && res.data) {
        setAllCategories(res.data);
      }
    } catch (err) {
      console.error("Lỗi khi tải danh mục:", err);
    }
  }, []);

  // Load danh sách giao dịch định kỳ
  const loadRecurring = useCallback(async () => {
    try {
      const res = await api.getRecurring();
      if (res && res.data) {
        setRecurringList(res.data);
      }
    } catch (err) {
      console.error("Lỗi khi tải giao dịch định kỳ:", err);
    }
  }, []);

  // Khởi tạo danh mục và danh sách định kỳ ban đầu
  useEffect(() => {
    let isCancelled = false;

    async function initCategoriesAndRecurring() {
      try {
        const [catRes, recRes] = await Promise.all([
          api.getCategories(),
          api.getRecurring(),
        ]);
        if (!isCancelled) {
          if (catRes && catRes.data) setAllCategories(catRes.data);
          if (recRes && recRes.data) setRecurringList(recRes.data);
        }
      } catch (err) {
        console.error("Lỗi khi khởi tạo danh mục hoặc định kỳ:", err);
      }
    }

    initCategoriesAndRecurring();

    return () => {
      isCancelled = true;
    };
  }, []);

  // Tự động quét và phát sinh các giao dịch định kỳ tới hạn khi mở app
  useEffect(() => {
    let isCancelled = false;

    async function checkRecurringOnLaunch() {
      try {
        const res = await api.processRecurring();
        if (!isCancelled && res && res.count > 0) {
          setRecurringNotice(`🎉 Đã tự động tạo ${res.count} giao dịch định kỳ cho tháng này!`);
          await refreshData(filters);
          await loadRecurring();
        }
      } catch (err) {
        console.error("Lỗi khi tự động quét giao dịch định kỳ:", err);
      }
    }

    checkRecurringOnLaunch();

    return () => {
      isCancelled = true;
    };
  }, [filters, refreshData, loadRecurring]);

  // Tự động lọc khi filters thay đổi
  useEffect(() => {
    let isCancelled = false;

    async function fetchData() {
      try {
        const [txResult, statsResult] = await Promise.all([
          api.getTransactions(filters),
          api.getStats(),
        ]);

        if (!isCancelled) {
          setTransactions(txResult.data);
          if (statsResult.data) {
            setStats(statsResult.data);
          }
        }
      } catch (err) {
        console.error("Lỗi khi lọc dữ liệu:", err);
      } finally {
        if (!isCancelled) {
          setIsLoading(false);
        }
      }
    }

    fetchData();

    return () => {
      isCancelled = true;
    };
  }, [filters]);

  // Thêm giao dịch mới
  const handleAddTransaction = async (newTx) => {
    if (
      newTx.type === "income" &&
      (newTx.category === "Số dư tổng của ví" || newTx.title === "Số dư tổng của ví")
    ) {
      setInitialBalanceSet(true);
    }
    await api.createTransaction(newTx);
    await refreshData(filters);
  };

  // Xóa giao dịch
  const handleDeleteTransaction = async (id) => {
    if (window.confirm("Bạn có chắc muốn xóa giao dịch này?")) {
      await api.deleteTransaction(id);
      setInitialBalanceSet(false);
      await refreshData(filters);
    }
  };

  // Xóa toàn bộ giao dịch để đưa ví về 0đ
  const handleClearAllTransactions = async () => {
    if (window.confirm("Xóa toàn bộ giao dịch để đưa số dư ví về 0đ?")) {
      await api.clearTransactions();
      setInitialBalanceSet(false);
      await refreshData(filters);
    }
  };

  // Cập nhật hạn mức ngân sách
  const handleUpdateBudget = async (limitAmount) => {
    const currentMonth = new Date().toISOString().slice(0, 7);
    await api.updateBudget(currentMonth, limitAmount);
    await refreshData(filters);
  };

  // Thao tác với Danh mục (Thêm, Sửa, Xóa)
  const handleAddCategory = async (catData) => {
    await api.createCategory(catData);
    await loadCategories();
    await refreshData(filters);
  };

  const handleUpdateCategory = async (id, catData) => {
    await api.updateCategory(id, catData);
    await loadCategories();
    await refreshData(filters);
  };

  const handleDeleteCategory = async (id) => {
    await api.deleteCategory(id);
    await loadCategories();
    await refreshData(filters);
  };

  // Thao tác với Giao dịch định kỳ (Thêm, Sửa, Xóa, Quét tự động)
  const handleAddRecurring = async (data) => {
    const res = await api.createRecurring(data);
    await loadRecurring();
    if (res && res.autoCreatedCount > 0) {
      await refreshData(filters);
    }
    return res;
  };

  const handleUpdateRecurring = async (id, data) => {
    const res = await api.updateRecurring(id, data);
    await loadRecurring();
    await refreshData(filters);
    return res;
  };

  const handleDeleteRecurring = async (id) => {
    await api.deleteRecurring(id);
    await loadRecurring();
  };

  const handleProcessRecurring = async (payload) => {
    const res = await api.processRecurring(payload);
    if (res && res.count > 0) {
      await refreshData(filters);
      await loadRecurring();
    }
    return res;
  };

  // Kiểm tra xem đã có giao dịch nhập Số Dư Tổng Của Ví chưa
  const hasInitialBalance = Boolean(
    initialBalanceSet ||
      stats.hasInitialBalance ||
      (stats.incomeCategories &&
        stats.incomeCategories.some((c) => c.category === "Số dư tổng của ví")) ||
      transactions.some(
        (t) =>
          t.type === "income" &&
          (t.category === "Số dư tổng của ví" || t.title === "Số dư tổng của ví")
      )
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 font-sans p-4 sm:p-6 pb-20 sm:pb-8 antialiased">
      <div className="max-w-md mx-auto">
        <Header
          onOpenCategoryManager={() => setIsCatModalOpen(true)}
          onOpenRecurringManager={() => setIsRecurringModalOpen(true)}
          recurringCount={recurringList.filter((r) => r.is_active).length}
        />

        {/* Thông báo phát sinh giao dịch định kỳ tự động */}
        {recurringNotice && (
          <div className="mb-4 p-3 rounded-2xl bg-amber-500 text-white font-bold text-xs shadow-md flex items-center justify-between animate-in fade-in slide-in-from-top-2">
            <span>{recurringNotice}</span>
            <button
              type="button"
              onClick={() => setRecurringNotice(null)}
              className="p-1 rounded-lg hover:bg-black/10 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        <OverviewCards
          balance={stats.balance}
          totalIncome={stats.totalIncome}
          totalExpense={stats.totalExpense}
        />

        {/* Thanh chuyển tab trên Desktop / Tablet */}
        <div className="hidden sm:flex bg-slate-200/60 p-1 rounded-xl mb-5 text-xs font-semibold">
          <button
            onClick={() => setActiveTab("overview")}
            className={`flex-1 py-2 rounded-lg flex items-center justify-center gap-1.5 transition-all ${
              activeTab === "overview"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-500 hover:text-slate-800"
            }`}
          >
            <PieChart className="w-3.5 h-3.5" />
            <span>Tổng Quan</span>
          </button>
          <button
            onClick={() => setActiveTab("history")}
            className={`flex-1 py-2 rounded-lg flex items-center justify-center gap-1.5 transition-all ${
              activeTab === "history"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-500 hover:text-slate-800"
            }`}
          >
            <ReceiptText className="w-3.5 h-3.5" />
            <span>Sổ Giao Dịch</span>
          </button>
          <button
            onClick={() => setActiveTab("budget")}
            className={`flex-1 py-2 rounded-lg flex items-center justify-center gap-1.5 transition-all ${
              activeTab === "budget"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-500 hover:text-slate-800"
            }`}
          >
            <Target className="w-3.5 h-3.5" />
            <span>Hạn Mức</span>
          </button>
        </div>

        {/* Nội dung theo Tab */}
        {/* Tab 1: Gộp chức năng Thêm Thu Chi & Thống Kê Thu Chi vào 1 tab để tiết kiệm không gian */}
        {activeTab === "overview" && (
          <>
            <QuickAddForm
              onAddTransaction={handleAddTransaction}
              allCategories={allCategories}
              onOpenCategoryManager={() => setIsCatModalOpen(true)}
              hasInitialBalance={hasInitialBalance}
            />
            <AnalyticsChart
              expenseCategories={stats.expenseCategories || stats.categories || []}
              incomeCategories={stats.incomeCategories || []}
              totalExpense={stats.totalExpense}
              totalIncome={stats.totalIncome}
            />
          </>
        )}

        {/* Tab 2: Sổ giao dịch chi tiết và bộ lọc tìm kiếm */}
        {activeTab === "history" && (
          <>
            <FilterBar
              filters={filters}
              setFilters={setFilters}
              categories={allCategories}
            />
            <TransactionList
              transactions={transactions}
              onDeleteTransaction={handleDeleteTransaction}
              onClearAllTransactions={handleClearAllTransactions}
              isLoading={isLoading}
            />
          </>
        )}

        {/* Tab 3: Hạn mức ngân sách */}
        {activeTab === "budget" && (
          <BudgetTracker
            budgetLimit={stats.budgetLimit}
            totalExpense={stats.totalExpense}
            onUpdateBudget={handleUpdateBudget}
          />
        )}
      </div>

      {/* Modal quản lý & tùy chỉnh danh mục */}
      <CategoryManagerModal
        isOpen={isCatModalOpen}
        onClose={() => setIsCatModalOpen(false)}
        categories={allCategories}
        onAddCategory={handleAddCategory}
        onUpdateCategory={handleUpdateCategory}
        onDeleteCategory={handleDeleteCategory}
      />

      {/* Modal quản lý giao dịch định kỳ / lặp lại tự động */}
      <RecurringManagerModal
        isOpen={isRecurringModalOpen}
        onClose={() => setIsRecurringModalOpen(false)}
        recurringList={recurringList}
        categories={allCategories}
        onAddRecurring={handleAddRecurring}
        onUpdateRecurring={handleUpdateRecurring}
        onDeleteRecurring={handleDeleteRecurring}
        onProcessRecurring={handleProcessRecurring}
      />

      {/* Điều hướng dưới đáy cho Mobile */}
      <MobileBottomNav activeTab={activeTab} setActiveTab={setActiveTab} />
    </div>
  );
}
