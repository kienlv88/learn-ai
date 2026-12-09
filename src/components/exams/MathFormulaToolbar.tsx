"use client";

import { useState } from "react";
import { Calculator, ChevronDown, ChevronUp } from "lucide-react";

type MathSymbolItem = {
  label: string;
  insert: string;
  title: string;
  cursorOffset?: number;
};

const QUICK_SYMBOLS: MathSymbolItem[] = [
  { label: "x²", insert: "²", title: "Bình phương (²)" },
  { label: "x³", insert: "³", title: "Lập phương (³)" },
  { label: "√()", insert: "√()", title: "Căn bậc hai", cursorOffset: -1 },
  { label: "a/b", insert: "()/()", title: "Phân số", cursorOffset: -4 },
  { label: "×", insert: "×", title: "Dấu nhân" },
  { label: "÷", insert: "÷", title: "Dấu chia" },
  { label: "±", insert: "±", title: "Cộng trừ (±)" },
  { label: "≤", insert: "≤", title: "Nhỏ hơn hoặc bằng" },
  { label: "≥", insert: "≥", title: "Lớn hơn hoặc bằng" },
  { label: "≠", insert: "≠", title: "Khác (≠)" },
  { label: "≈", insert: "≈", title: "Xấp xỉ (≈)" },
  { label: "π", insert: "π", title: "Số Pi (π)" },
  { label: "°", insert: "°", title: "Độ (°)" },
  { label: "∠", insert: "∠", title: "Góc (∠)" },
  { label: "△", insert: "△", title: "Tam giác (△)" },
  { label: "⊥", insert: "⊥", title: "Vuông góc (⊥)" },
  { label: "∥", insert: "∥", title: "Song song (∥)" },
  { label: "⇒", insert: " ⇒ ", title: "Suy ra (⇒)" },
  { label: "⇔", insert: " ⇔ ", title: "Tương đương (⇔)" },
  { label: "∈", insert: " ∈ ", title: "Thuộc (∈)" },
];

const SYMBOL_TABS: Array<{
  id: "basic" | "power" | "geometry" | "sets";
  label: string;
  items: MathSymbolItem[];
}> = [
  {
    id: "basic",
    label: "Phép tính & So sánh",
    items: [
      { label: "+", insert: "+", title: "Cộng" },
      { label: "−", insert: "−", title: "Trừ" },
      { label: "×", insert: "×", title: "Nhân" },
      { label: "·", insert: "·", title: "Nhân chấm" },
      { label: "÷", insert: "÷", title: "Chia" },
      { label: "=", insert: "=", title: "Bằng" },
      { label: "≠", insert: "≠", title: "Khác" },
      { label: "≈", insert: "≈", title: "Xấp xỉ" },
      { label: "≡", insert: "≡", title: "Đồng dư / Trùng" },
      { label: "<", insert: "<", title: "Nhỏ hơn" },
      { label: ">", insert: ">", title: "Lớn hơn" },
      { label: "≤", insert: "≤", title: "Nhỏ hơn hoặc bằng" },
      { label: "≥", insert: "≥", title: "Lớn hơn hoặc bằng" },
      { label: "±", insert: "±", title: "Cộng trừ" },
      { label: "|x|", insert: "| |", title: "Giá trị tuyệt đối", cursorOffset: -2 },
      { label: "%", insert: "%", title: "Phần trăm" },
      { label: "⇒", insert: " ⇒ ", title: "Suy ra" },
      { label: "⇔", insert: " ⇔ ", title: "Tương đương" },
    ],
  },
  {
    id: "power",
    label: "Lũy thừa, Căn & Phân số",
    items: [
      { label: "⁰", insert: "⁰", title: "Mũ 0" },
      { label: "¹", insert: "¹", title: "Mũ 1" },
      { label: "²", insert: "²", title: "Mũ 2" },
      { label: "³", insert: "³", title: "Mũ 3" },
      { label: "⁴", insert: "⁴", title: "Mũ 4" },
      { label: "⁵", insert: "⁵", title: "Mũ 5" },
      { label: "ⁿ", insert: "ⁿ", title: "Mũ n" },
      { label: "⁻¹", insert: "⁻¹", title: "Mũ -1" },
      { label: "₀", insert: "₀", title: "Chỉ số dưới 0" },
      { label: "₁", insert: "₁", title: "Chỉ số dưới 1" },
      { label: "₂", insert: "₂", title: "Chỉ số dưới 2" },
      { label: "₃", insert: "₃", title: "Chỉ số dưới 3" },
      { label: "ₙ", insert: "ₙ", title: "Chỉ số dưới n" },
      { label: "√()", insert: "√()", title: "Căn bậc 2", cursorOffset: -1 },
      { label: "∛()", insert: "∛()", title: "Căn bậc 3", cursorOffset: -1 },
      { label: "()/()", insert: "()/()", title: "Phân số", cursorOffset: -4 },
      { label: "½", insert: "½", title: "Một phần hai" },
      { label: "⅓", insert: "⅓", title: "Một phần ba" },
      { label: "¼", insert: "¼", title: "Một phần tư" },
      { label: "¾", insert: "¾", title: "Ba phần tư" },
    ],
  },
  {
    id: "geometry",
    label: "Hình học & Lượng giác",
    items: [
      { label: "°", insert: "°", title: "Độ" },
      { label: "′", insert: "′", title: "Phút" },
      { label: "∠", insert: "∠", title: "Góc" },
      { label: "△", insert: "△", title: "Tam giác" },
      { label: "⊥", insert: "⊥", title: "Vuông góc" },
      { label: "∥", insert: "∥", title: "Song song" },
      { label: "≅", insert: "≅", title: "Bằng nhau" },
      { label: "∼", insert: "∼", title: "Đồng dạng" },
      { label: "⊙", insert: "⊙", title: "Đường tròn" },
      { label: "⌒", insert: "⌒", title: "Cung" },
      { label: "→", insert: "→", title: "Vectơ / Suy ra" },
      { label: "π", insert: "π", title: "Pi" },
      { label: "sin()", insert: "sin()", title: "Sin", cursorOffset: -1 },
      { label: "cos()", insert: "cos()", title: "Cos", cursorOffset: -1 },
      { label: "tan()", insert: "tan()", title: "Tan", cursorOffset: -1 },
      { label: "cot()", insert: "cot()", title: "Cot", cursorOffset: -1 },
    ],
  },
  {
    id: "sets",
    label: "Tập hợp, Giải tích & Hy Lạp",
    items: [
      { label: "∈", insert: " ∈ ", title: "Thuộc" },
      { label: "∉", insert: " ∉ ", title: "Không thuộc" },
      { label: "⊂", insert: " ⊂ ", title: "Tập con" },
      { label: "∪", insert: " ∪ ", title: "Hợp" },
      { label: "∩", insert: " ∩ ", title: "Giao" },
      { label: "∅", insert: "∅", title: "Tập rỗng" },
      { label: "∀", insert: "∀", title: "Với mọi" },
      { label: "∃", insert: "∃", title: "Tồn tại" },
      { label: "∞", insert: "∞", title: "Vô cực" },
      { label: "∑", insert: "∑", title: "Tổng Sigma" },
      { label: "∫", insert: "∫", title: "Tích phân" },
      { label: "lim", insert: "lim ", title: "Giới hạn" },
      { label: "Δ", insert: "Δ", title: "Delta" },
      { label: "α", insert: "α", title: "Alpha" },
      { label: "β", insert: "β", title: "Beta" },
      { label: "γ", insert: "γ", title: "Gamma" },
      { label: "θ", insert: "θ", title: "Theta" },
      { label: "λ", insert: "λ", title: "Lambda" },
      { label: "ℝ", insert: "ℝ", title: "Tập số thực" },
      { label: "ℕ", insert: "ℕ", title: "Tập số tự nhiên" },
      { label: "ℤ", insert: "ℤ", title: "Tập số nguyên" },
      { label: "ℚ", insert: "ℚ", title: "Tập số hữu tỉ" },
    ],
  },
];

export function MathFormulaToolbar({
  getTarget,
  value,
  onChange,
}: {
  getTarget: () => HTMLTextAreaElement | HTMLInputElement | null;
  value: string;
  onChange: (nextValue: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [activeTab, setActiveTab] = useState<
    "basic" | "power" | "geometry" | "sets"
  >("basic");

  function insertSymbol(item: MathSymbolItem) {
    const el = getTarget();
    const start = el?.selectionStart ?? value.length;
    const end = el?.selectionEnd ?? value.length;

    const next =
      value.slice(0, start) + item.insert + value.slice(end);
    onChange(next);

    const nextCursor =
      start + item.insert.length + (item.cursorOffset ?? 0);

    requestAnimationFrame(() => {
      const target = getTarget();
      if (!target) return;
      target.focus();
      try {
        target.setSelectionRange(nextCursor, nextCursor);
      } catch {
        // Ignore if element type doesn't support selectionRange
      }
    });
  }

  const currentTab =
    SYMBOL_TABS.find((t) => t.id === activeTab) ?? SYMBOL_TABS[0];

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/90 p-2 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex flex-wrap items-center gap-1">
          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-700 mr-1">
            <Calculator className="w-3.5 h-3.5" />
            Công thức Toán:
          </span>
          {QUICK_SYMBOLS.map((item) => (
            <button
              key={item.label}
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => insertSymbol(item)}
              title={item.title}
              className="px-2 py-1 rounded-lg bg-white hover:bg-indigo-50 border border-slate-200 hover:border-indigo-300 text-xs font-semibold text-slate-800 transition cursor-pointer"
            >
              {item.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => setExpanded((v) => !v)}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-100 hover:bg-indigo-200 text-indigo-800 text-[11px] font-bold transition cursor-pointer shrink-0"
        >
          <span>{expanded ? "Thu gọn" : "Thêm ký hiệu"}</span>
          {expanded ? (
            <ChevronUp className="w-3.5 h-3.5" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5" />
          )}
        </button>
      </div>

      {expanded ? (
        <div className="pt-2 border-t border-slate-200 space-y-2">
          <div className="flex flex-wrap items-center gap-1">
            {SYMBOL_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => setActiveTab(tab.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                  activeTab === tab.id
                    ? "bg-indigo-600 text-white"
                    : "bg-white text-slate-600 hover:bg-slate-100 border border-slate-200"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1">
            {currentTab.items.map((item) => (
              <button
                key={`${currentTab.id}-${item.label}`}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => insertSymbol(item)}
                title={item.title}
                className="min-w-[32px] px-2 py-1 rounded-lg bg-white hover:bg-indigo-50 border border-slate-200 hover:border-indigo-300 text-xs font-semibold text-slate-800 transition cursor-pointer"
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
