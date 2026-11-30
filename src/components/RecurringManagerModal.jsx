import { useState } from "react";
import {
  X,
  Plus,
  Pencil,
  Trash2,
  Repeat,
  Zap,
  Power,
  Tag,
  CheckCircle2,
  FileText,
  Clock,
  Sparkles,
} from "lucide-react";
import { formatRawVND, parseSmartAmount, numberToVietnameseWords } from "../utils/format";

// Các gợi ý khoản định kỳ mẫu phổ biến
const SUGGESTED_TEMPLATES = [
  {
    title: "Tiền phòng trọ & Điện nước",
    amount: "2tr5",
    type: "expense",
    category: "Tiền trọ / Nhà",
    day_of_month: 5,
    note: "Đóng tiền trọ đầu tháng",
    icon: "🏠",
  },
  {
    title: "Tiền mạng Internet Wifi",
    amount: "220k",
    type: "expense",
    category: "Khác",
    day_of_month: 10,
    note: "Gói cước mạng gia đình / phòng trọ",
    icon: "🌐",
  },
  {
    title: "Nhận lương công ty / Làm thêm",
    amount: "7tr",
    type: "income",
    category: "Lương",
    day_of_month: 15,
    note: "Lương định kỳ giữa tháng",
    icon: "💼",
  },
  {
    title: "Gói cước 4G & Điện thoại",
    amount: "120k",
    type: "expense",
    category: "Khác",
    day_of_month: 20,
    note: "Gia hạn gói cước 4G",
    icon: "📱",
  },
];

export default function RecurringManagerModal({
  isOpen,
  onClose,
  recurringList = [],
  categories = [],
  onAddRecurring,
  onUpdateRecurring,
  onDeleteRecurring,
  onProcessRecurring,
}) {
  const [activeTab, setActiveTab] = useState("all"); // "all" | "expense" | "income"
  const [type, setType] = useState("expense");
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [dayOfMonth, setDayOfMonth] = useState(5);
  const [category, setCategory] = useState("Tiền trọ / Nhà");
  const [note, setNote] = useState("");
  const [editingId, setEditingId] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [feedbackMessage, setFeedbackMessage] = useState("");

  if (!isOpen) return null;

  const currentMonth = new Date().toISOString().slice(0, 7);

  // Lọc danh sách hiển thị
  const filteredList = recurringList.filter((item) => {
    if (activeTab === "expense") return item.type === "expense";
    if (activeTab === "income") return item.type === "income";
    return true;
  });

  const parsedAmount = parseSmartAmount(amount);
  const amountWords = numberToVietnameseWords(parsedAmount);

  // Danh mục tương ứng với loại đang chọn
  const availableCategories = categories.filter(
    (c) => c.type === type && (c.name || c.label) !== "Số dư tổng của ví"
  );

  const handleStartEdit = (item) => {
    setEditingId(item.id);
    setType(item.type);
    setTitle(item.title);
    setAmount(String(item.amount));
    setDayOfMonth(item.day_of_month);
    setCategory(item.category);
    setNote(item.note || "");
    // Cuộn xuống form chỉnh sửa
    const formEl = document.getElementById("recurring-form");
    if (formEl) formEl.scrollIntoView({ behavior: "smooth" });
  };

  const handleCancelEdit = () => {
    setEditingId(null);
    setTitle("");
    setAmount("");
    setDayOfMonth(5);
    setNote("");
  };

  const handleApplyTemplate = (tmpl) => {
    setType(tmpl.type);
    setTitle(tmpl.title);
    setAmount(tmpl.amount);
    setDayOfMonth(tmpl.day_of_month);
    setCategory(tmpl.category);
    setNote(tmpl.note);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!title.trim()) {
      alert("Vui lòng nhập tên khoản định kỳ!");
      return;
    }
    const num = parseSmartAmount(amount);
    if (!num || num <= 0) {
      alert("Vui lòng nhập số tiền hợp lệ (ví dụ: 2tr5, 500k, 2500000)!");
      return;
    }

    setIsSubmitting(true);
    setFeedbackMessage("");
    try {
      if (editingId) {
        await onUpdateRecurring(editingId, {
          title: title.trim(),
          amount: num,
          type,
          category,
          day_of_month: Number(dayOfMonth),
          note: note.trim(),
        });
        setFeedbackMessage("✓ Đã cập nhật khoản định kỳ thành công!");
        handleCancelEdit();
      } else {
        const res = await onAddRecurring({
          title: title.trim(),
          amount: num,
          type,
          category,
          day_of_month: Number(dayOfMonth),
          frequency: "monthly",
          note: note.trim(),
        });

        if (res && res.autoCreatedCount > 0) {
          setFeedbackMessage(
            `🎉 Đã lưu và tự động ghi sổ khoản này ngay cho tháng ${currentMonth}!`
          );
        } else {
          setFeedbackMessage(
            `✓ Đã thêm khoản định kỳ! Sẽ tự động ghi sổ vào ngày mùng ${dayOfMonth} hàng tháng.`
          );
        }

        setTitle("");
        setAmount("");
        setNote("");
      }
    } finally {
      setIsSubmitting(false);
      setTimeout(() => setFeedbackMessage(""), 4000);
    }
  };

  const handleDelete = async (id, itemTitle) => {
    if (window.confirm(`Bạn có chắc muốn xóa khoản định kỳ "${itemTitle}"?`)) {
      await onDeleteRecurring(id);
      if (editingId === id) handleCancelEdit();
    }
  };

  const handleToggleActive = async (item) => {
    const newActive = item.is_active ? 0 : 1;
    await onUpdateRecurring(item.id, { is_active: newActive });
  };

  const handleForceExecute = async (item) => {
    if (
      window.confirm(
        `Bạn có muốn ghi nhận ngay khoản "${item.title}" (${formatRawVND(
          item.amount
        )}) vào sổ giao dịch tháng này không?`
      )
    ) {
      setIsProcessing(true);
      try {
        const res = await onProcessRecurring({ forceId: item.id });
        if (res && res.count > 0) {
          alert(`✓ Đã tạo thành công giao dịch "${item.title}" vào sổ giao dịch!`);
        } else {
          alert(`Khoản này đã được ghi sổ trong tháng ${currentMonth} rồi nhé.`);
        }
      } finally {
        setIsProcessing(false);
      }
    }
  };

  const handleScanAll = async () => {
    setIsProcessing(true);
    try {
      const res = await onProcessRecurring();
      if (res && res.count > 0) {
        alert(`🎉 Đã quét và tự động tạo ${res.count} giao dịch định kỳ tới hạn trong tháng này!`);
      } else {
        alert("Hiện tại tất cả các khoản định kỳ tới hạn của tháng này đều đã được ghi sổ đầy đủ.");
      }
    } finally {
      setIsProcessing(false);
    }
  };

  // Nút bấm nhanh hậu tố k, tr
  const handleQuickSuffix = (suffix) => {
    if (!amount) {
      if (suffix === "k") setAmount("200k");
      else if (suffix === "tr") setAmount("2tr");
      return;
    }
    const trimmed = amount.trim();
    const base = trimmed.replace(/[a-zA-Zà-ỹÀ-Ỹ\s]+$/, "");
    setAmount(`${base || "1"}${suffix}`);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="bg-white rounded-3xl max-w-lg w-full max-h-[92vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden">
        {/* Header Modal */}
        <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-500 text-white flex items-center justify-center font-bold shadow-xs">
              <Repeat className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-black text-slate-900 flex items-center gap-1.5">
                <span>Giao Dịch Định Kỳ</span>
                <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800">
                  Tự Động
                </span>
              </h2>
              <p className="text-[11px] text-slate-400 font-medium">
                Tự động ghi chép khoản tiền cố định mỗi tháng, không bao giờ quên
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Thanh trạng thái & Nút quét nhanh */}
        <div className="px-4 py-2.5 bg-gradient-to-r from-amber-50/80 to-orange-50/80 border-b border-amber-100/80 flex items-center justify-between text-xs shrink-0">
          <div className="flex items-center gap-1.5 text-amber-900 font-bold">
            <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
            <span>
              {recurringList.filter((r) => r.is_active).length} khoản đang kích hoạt
            </span>
          </div>
          <button
            type="button"
            onClick={handleScanAll}
            disabled={isProcessing}
            className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-[11px] shadow-2xs transition-all active:scale-95 disabled:opacity-50"
            title="Quét và ghi nhận ngay các khoản đã tới hạn tháng này"
          >
            <Zap className={`w-3 h-3 ${isProcessing ? "animate-spin" : ""}`} />
            <span>{isProcessing ? "Đang quét..." : "Quét Ngay"}</span>
          </button>
        </div>

        {/* Thông báo phản hồi */}
        {feedbackMessage && (
          <div className="mx-4 mt-3 p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold animate-in fade-in duration-200 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{feedbackMessage}</span>
          </div>
        )}

        {/* Body cuộn được */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
          {/* Tabs bộ lọc danh sách */}
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-500">
              Danh Sách Khoản Định Kỳ ({filteredList.length})
            </h3>
            <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg text-[11px] font-bold">
              <button
                type="button"
                onClick={() => setActiveTab("all")}
                className={`px-2 py-0.5 rounded-md transition-all ${
                  activeTab === "all" ? "bg-white text-slate-900 shadow-2xs" : "text-slate-500"
                }`}
              >
                Tất cả
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("expense")}
                className={`px-2 py-0.5 rounded-md transition-all ${
                  activeTab === "expense" ? "bg-white text-rose-600 shadow-2xs" : "text-slate-500"
                }`}
              >
                Chi
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("income")}
                className={`px-2 py-0.5 rounded-md transition-all ${
                  activeTab === "income" ? "bg-white text-emerald-600 shadow-2xs" : "text-slate-500"
                }`}
              >
                Thu
              </button>
            </div>
          </div>

          {/* Danh sách các khoản lặp lại */}
          {filteredList.length === 0 ? (
            <div className="text-center py-6 px-4 bg-slate-50 rounded-2xl border border-dashed border-slate-200">
              <div className="w-10 h-10 rounded-2xl bg-amber-100 text-amber-600 flex items-center justify-center mx-auto mb-2 font-bold text-lg">
                🗓️
              </div>
              <p className="text-xs font-bold text-slate-700">Chưa có khoản định kỳ nào</p>
              <p className="text-[11px] text-slate-400 mt-0.5 mb-3">
                Thêm ngay để app tự động ghi chép tiền trọ, tiền mạng, tiền lương hàng tháng!
              </p>

              {/* Gợi ý mẫu 1 chạm */}
              <div className="text-left mt-3 pt-3 border-t border-slate-200/60">
                <span className="text-[10px] font-extrabold uppercase text-slate-400 tracking-wider block mb-2">
                  Gợi ý thêm nhanh:
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {SUGGESTED_TEMPLATES.map((tmpl, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => handleApplyTemplate(tmpl)}
                      className="p-2.5 rounded-xl bg-white border border-slate-200 hover:border-amber-400 hover:bg-amber-50/50 text-left transition-all text-xs group shadow-2xs"
                    >
                      <div className="flex items-center gap-2">
                        <span className="text-base">{tmpl.icon}</span>
                        <div className="truncate">
                          <span className="font-bold text-slate-800 block truncate group-hover:text-amber-800">
                            {tmpl.title}
                          </span>
                          <span className="text-[10px] text-slate-400">
                            Mùng {tmpl.day_of_month} • {tmpl.amount}
                          </span>
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredList.map((item) => {
                const isExecutedThisMonth =
                  item.last_executed && item.last_executed.startsWith(currentMonth);

                return (
                  <div
                    key={item.id}
                    className={`p-3 rounded-2xl border transition-all ${
                      item.is_active
                        ? "bg-white border-slate-200 shadow-2xs hover:border-slate-300"
                        : "bg-slate-50/80 border-slate-200/60 opacity-60"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2.5">
                      {/* Huy hiệu ngày trong tháng */}
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className={`w-11 h-11 rounded-xl flex flex-col items-center justify-center shrink-0 border ${
                            item.type === "expense"
                              ? "bg-rose-50 border-rose-100 text-rose-700"
                              : "bg-emerald-50 border-emerald-100 text-emerald-700"
                          }`}
                        >
                          <span className="text-[9px] font-bold uppercase leading-none opacity-80">
                            Mùng
                          </span>
                          <span className="text-sm font-black leading-tight">
                            {String(item.day_of_month).padStart(2, "0")}
                          </span>
                        </div>

                        {/* Tiêu đề & Thông tin */}
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-xs font-black text-slate-800 truncate">
                              {item.title}
                            </span>
                            <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-md bg-slate-100 text-slate-600 border border-slate-200/50 shrink-0">
                              {item.category}
                            </span>
                          </div>

                          <div className="flex items-center gap-2 mt-0.5">
                            <span
                              className={`text-xs font-black ${
                                item.type === "expense" ? "text-rose-600" : "text-emerald-600"
                              }`}
                            >
                              {item.type === "expense" ? "-" : "+"}
                              {formatRawVND(item.amount)}
                            </span>
                            <span className="text-[10px] text-slate-400">• Hàng tháng</span>
                          </div>

                          {/* Trạng thái thực hiện trong tháng */}
                          <div className="mt-1 flex items-center gap-1.5 text-[10px]">
                            {isExecutedThisMonth ? (
                              <span className="inline-flex items-center gap-1 font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded-md border border-emerald-200/60">
                                <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                <span>Đã tạo ngày {item.last_executed.slice(8, 10)}</span>
                              </span>
                            ) : item.is_active ? (
                              <span className="inline-flex items-center gap-1 font-medium text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded-md border border-amber-200/60">
                                <Clock className="w-3 h-3 text-amber-600" />
                                <span>Chờ tới ngày {item.day_of_month}</span>
                              </span>
                            ) : (
                              <span className="text-slate-400 font-medium italic">
                                Đang tạm tắt
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Các nút thao tác */}
                      <div className="flex items-center gap-1 shrink-0">
                        {/* Nút Tạo ngay cho tháng này nếu chưa tạo */}
                        {item.is_active && !isExecutedThisMonth && (
                          <button
                            type="button"
                            onClick={() => handleForceExecute(item)}
                            className="p-1.5 rounded-lg text-amber-600 hover:text-amber-800 hover:bg-amber-50 transition-colors"
                            title="Ghi nhận ngay khoản này cho tháng này"
                          >
                            <Zap className="w-4 h-4" />
                          </button>
                        )}

                        {/* Nút bật/tắt kích hoạt */}
                        <button
                          type="button"
                          onClick={() => handleToggleActive(item)}
                          className={`p-1.5 rounded-lg transition-colors ${
                            item.is_active
                              ? "text-emerald-600 hover:bg-emerald-50"
                              : "text-slate-400 hover:bg-slate-100"
                          }`}
                          title={item.is_active ? "Tạm tắt tự động lặp lại" : "Bật lại tự động lặp lại"}
                        >
                          <Power className="w-4 h-4" />
                        </button>

                        {/* Sửa */}
                        <button
                          type="button"
                          onClick={() => handleStartEdit(item)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 transition-colors"
                          title="Chỉnh sửa"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>

                        {/* Xóa */}
                        <button
                          type="button"
                          onClick={() => handleDelete(item.id, item.title)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                          title="Xóa khoản định kỳ"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Form Thêm / Chỉnh sửa */}
          <div
            id="recurring-form"
            className="pt-4 border-t border-slate-200/80 bg-slate-50/60 -mx-4 -mb-4 sm:-mx-5 sm:-mb-5 p-4 sm:p-5"
          >
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-black uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
                {editingId ? (
                  <>
                    <Pencil className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Chỉnh Sửa Khoản Định Kỳ</span>
                  </>
                ) : (
                  <>
                    <Plus className="w-3.5 h-3.5 text-amber-600" />
                    <span>Thêm Khoản Định Kỳ Mới</span>
                  </>
                )}
              </span>

              {editingId && (
                <button
                  type="button"
                  onClick={handleCancelEdit}
                  className="text-[11px] text-slate-400 hover:text-slate-600 font-bold"
                >
                  Hủy chỉnh sửa
                </button>
              )}
            </div>

            <form onSubmit={handleSubmit} className="space-y-3">
              {/* Chọn Chi hay Thu */}
              <div className="grid grid-cols-2 gap-2 p-1 bg-white border border-slate-200 rounded-xl text-xs font-bold shadow-2xs">
                <button
                  type="button"
                  onClick={() => setType("expense")}
                  className={`py-1.5 px-3 rounded-lg flex items-center justify-center gap-1.5 transition-all ${
                    type === "expense"
                      ? "bg-rose-500 text-white shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <span>💸 Khoản Chi</span>
                </button>
                <button
                  type="button"
                  onClick={() => setType("income")}
                  className={`py-1.5 px-3 rounded-lg flex items-center justify-center gap-1.5 transition-all ${
                    type === "income"
                      ? "bg-emerald-500 text-white shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <span>💵 Khoản Thu</span>
                </button>
              </div>

              {/* Tên khoản */}
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  Tên khoản định kỳ:
                </label>
                <input
                  type="text"
                  placeholder={
                    type === "expense"
                      ? "Ví dụ: Tiền phòng trọ, Tiền mạng, Tiền gửi xe..."
                      : "Ví dụ: Nhận lương cố định, Trợ cấp..."
                  }
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium outline-none focus:border-amber-500 text-slate-900 transition-colors shadow-2xs"
                />
              </div>

              {/* Số tiền & Ngày trong tháng */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[11px] font-bold text-slate-600">
                      Số tiền (Nhập 2tr5, 200k...):
                    </label>
                  </div>
                  <input
                    type="text"
                    placeholder="Ví dụ: 2tr5 hoặc 500k"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold outline-none focus:border-amber-500 text-slate-900 transition-colors shadow-2xs"
                  />
                  {/* Bấm nhanh k, tr */}
                  <div className="flex items-center gap-1 mt-1">
                    <button
                      type="button"
                      onClick={() => handleQuickSuffix("k")}
                      className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 font-extrabold text-[10px] border border-indigo-100"
                    >
                      +k (nghìn)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleQuickSuffix("tr")}
                      className="px-2 py-0.5 rounded-md bg-purple-50 text-purple-700 font-extrabold text-[10px] border border-purple-100"
                    >
                      +tr (triệu)
                    </button>
                  </div>
                </div>

                {/* Ngày lặp lại hàng tháng */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1 flex items-center justify-between">
                    <span>Lặp lại vào ngày:</span>
                    <span className="text-amber-700 font-black">
                      Mùng {String(dayOfMonth).padStart(2, "0")} hàng tháng
                    </span>
                  </label>
                  <select
                    value={dayOfMonth}
                    onChange={(e) => setDayOfMonth(Number(e.target.value))}
                    className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold outline-none focus:border-amber-500 text-slate-900 transition-colors shadow-2xs"
                  >
                    {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                      <option key={d} value={d}>
                        Ngày mùng {d} hàng tháng
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Xem trước số tiền quy đổi */}
              {parsedAmount > 0 && (
                <div className="p-2 rounded-xl bg-white border border-slate-200 text-xs flex items-center justify-between">
                  <span className="font-black text-slate-900">
                    {formatRawVND(parsedAmount)}
                  </span>
                  <span className="text-[11px] text-slate-500 font-medium">
                    {amountWords}
                  </span>
                </div>
              )}

              {/* Danh mục */}
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1 flex items-center gap-1">
                  <Tag className="w-3 h-3 text-slate-400" />
                  <span>Chọn danh mục:</span>
                </label>
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
                  {availableCategories.map((c) => {
                    const cName = c.name || c.label;
                    const isSelected = category === cName;
                    return (
                      <button
                        key={cName}
                        type="button"
                        onClick={() => setCategory(cName)}
                        className={`shrink-0 px-2.5 py-1.5 rounded-xl text-[11px] font-bold transition-all border ${
                          isSelected
                            ? "bg-slate-900 text-white border-slate-900 shadow-2xs"
                            : "bg-white text-slate-700 border-slate-200 hover:bg-slate-100"
                        }`}
                      >
                        <span className="mr-1">{c.emoji || "📌"}</span>
                        <span>{cName}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Ghi chú */}
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1 flex items-center gap-1">
                  <FileText className="w-3 h-3 text-slate-400" />
                  <span>Ghi chú (Tùy chọn):</span>
                </label>
                <input
                  type="text"
                  placeholder="Ghi chú thêm (ví dụ: Chuyển khoản qua MB Bank...)"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  className="w-full bg-white border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-medium outline-none focus:border-amber-500 text-slate-900 transition-colors shadow-2xs"
                />
              </div>

              {/* Nút lưu */}
              <div className="pt-1">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-black text-xs shadow-sm shadow-amber-600/20 active:scale-98 transition-all disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>
                    {isSubmitting
                      ? "Đang lưu..."
                      : editingId
                      ? "Cập Nhật Khoản Định Kỳ"
                      : "Lưu Khoản Định Kỳ Mới"}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
