import { useState } from "react";
import { Eye, EyeOff, ArrowDownLeft, ArrowUpRight, Wallet } from "lucide-react";
import { formatRawVND } from "../utils/format";

export default function OverviewCards({ balance, totalIncome, totalExpense }) {
  const [showBalance, setShowBalance] = useState(true);

  return (
    <div className="bg-white rounded-2xl p-4 sm:p-5 shadow-xs border border-slate-200/80 mb-4">
      {/* Tiêu đề & Nút ẩn hiện số dư */}
      <div className="flex items-center justify-between mb-1.5">
        <div className="flex items-center gap-1.5 text-slate-500">
          <Wallet className="w-3.5 h-3.5" />
          <span className="text-xs font-bold uppercase tracking-wider">
            Số dư ví
          </span>
        </div>

        <button
          onClick={() => setShowBalance(!showBalance)}
          className="flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-slate-800 bg-slate-100 hover:bg-slate-200/80 px-2 py-0.5 rounded-lg transition-colors"
          title={showBalance ? "Ẩn số dư" : "Hiện số dư"}
        >
          {showBalance ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
          <span>{showBalance ? "Ẩn" : "Hiện"}</span>
        </button>
      </div>

      {/* Số dư to rõ */}
      <div className="py-1 mb-2.5">
        {showBalance ? (
          <div
            className={`text-2xl sm:text-3xl font-black tracking-tight ${
              balance >= 0 ? "text-slate-900" : "text-rose-600"
            }`}
          >
            {formatRawVND(balance)}
          </div>
        ) : (
          <div className="text-2xl text-slate-300 font-mono tracking-widest py-0.5">
            ••••••••
          </div>
        )}
      </div>

      {/* Hai ô Thu và Chi */}
      <div className="grid grid-cols-2 gap-2.5 pt-2.5 border-t border-slate-100">
        <div className="bg-emerald-50/60 border border-emerald-100/80 p-2.5 rounded-xl flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-emerald-500 text-white flex items-center justify-center shrink-0 shadow-2xs">
            <ArrowDownLeft className="w-3.5 h-3.5" />
          </div>
          <div className="min-w-0">
            <span className="text-[10px] font-bold text-emerald-700 block">
              Thu vào
            </span>
            <span className="text-xs sm:text-sm font-black text-emerald-800 block truncate">
              {showBalance ? (totalIncome > 0 ? `+${formatRawVND(totalIncome)}` : formatRawVND(0)) : "••••"}
            </span>
          </div>
        </div>

        <div className="bg-rose-50/60 border border-rose-100/80 p-2.5 rounded-xl flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-rose-500 text-white flex items-center justify-center shrink-0 shadow-2xs">
            <ArrowUpRight className="w-3.5 h-3.5" />
          </div>
          <div className="min-w-0">
            <span className="text-[10px] font-bold text-rose-700 block">
              Đã chi
            </span>
            <span className="text-xs sm:text-sm font-black text-rose-800 block truncate">
              {showBalance ? (totalExpense > 0 ? `-${formatRawVND(totalExpense)}` : formatRawVND(0)) : "••••"}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
