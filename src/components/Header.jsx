import { Wallet, Tag, Repeat } from "lucide-react";

export default function Header({
  onOpenCategoryManager,
  onOpenRecurringManager,
  recurringCount = 0,
}) {
  return (
    <header className="mb-5 flex items-center justify-between">
      <div className="flex items-center gap-2.5">
        <div className="w-9 h-9 rounded-xl bg-slate-900 text-white flex items-center justify-center shadow-sm">
          <Wallet className="w-5 h-5 text-indigo-400" />
        </div>
        <div>
          <h1 className="text-lg font-bold text-slate-900 tracking-tight">
            Ví Chi Tiêu
          </h1>
        </div>
      </div>

      <div className="flex items-center gap-1.5 sm:gap-2">
        {onOpenRecurringManager && (
          <button
            type="button"
            onClick={onOpenRecurringManager}
            className="flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-700 transition-colors shadow-2xs"
            title="Quản lý giao dịch định kỳ / lặp lại tự động hàng tháng"
          >
            <Repeat className="w-3 h-3 text-amber-600" />
            <span>Định Kỳ</span>
            {recurringCount > 0 && (
              <span className="w-4 h-4 rounded-full bg-amber-600 text-white text-[9px] flex items-center justify-center font-bold">
                {recurringCount}
              </span>
            )}
          </button>
        )}

        {onOpenCategoryManager && (
          <button
            type="button"
            onClick={onOpenCategoryManager}
            className="flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 transition-colors shadow-2xs"
            title="Quản lý & tùy chỉnh danh mục thu chi"
          >
            <Tag className="w-3 h-3 text-indigo-600" />
            <span>Danh Mục</span>
          </button>
        )}

        <div
          className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-50 border border-emerald-200/80 text-emerald-700 shadow-2xs"
          title="Dữ liệu lưu an toàn trực tiếp trên thiết bị của bạn (Chạy Offline 100%)"
        >
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
          <span>Lưu Cục Bộ</span>
        </div>
      </div>
    </header>
  );
}
