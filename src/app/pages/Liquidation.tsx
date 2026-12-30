import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { Plus, ChevronDown, Loader2 } from "lucide-react";
import { motion, AnimatePresence, useMotionValue, useTransform, animate } from "../components/ui/MotionPresence";
import { InquireModal } from "../components/InquireModal";
import { track } from "../services/analytics";
import { Navbar } from "../components/Navbar";
import { Footer } from "../components/Footer";
import { ProfilePopup } from "../components/ProfilePopup";
import { useIdleEmailPrompt } from "../hooks/useIdleEmailPrompt";

/* ════════════════════════════════════
   TYPES
   ════════════════════════════════════ */

interface LiquidationModule {
  id: string;
  brand: string;
  partNum: string;
  power: string;
  totalWatts: string;
  notes: string;
}

interface LiquidationEquipment {
  id: string;
  type: string;
  brand: string;
  model: string;
  capacity: string;
  notes: string;
  power: string;
}

interface LiquidationData {
  residentialModules: LiquidationModule[];
  ciModules: LiquidationModule[];
  inverters: LiquidationEquipment[];
  batteries: LiquidationEquipment[];
  accessories: LiquidationEquipment[];
}

/* ════════════════════════════════════
   SHARED STYLES
   ════════════════════════════════════ */

const font = "Inter, sans-serif";

const thStyle: React.CSSProperties = {
  fontFamily: font, fontWeight: 700, fontSize: "0.72rem",
  color: "#374151", padding: "10px 14px", textAlign: "left",
  whiteSpace: "nowrap", borderBottom: "2px solid #E5E7EB",
  background: "#fff", verticalAlign: "bottom",
};
const tdStyle: React.CSSProperties = {
  fontFamily: font, fontWeight: 400, fontSize: "0.8rem",
  color: "#374151", padding: "10px 14px", verticalAlign: "middle",
  borderBottom: "1px solid #F3F4F6", whiteSpace: "nowrap",
};
const labelStyle: React.CSSProperties = {
  fontFamily: font, fontWeight: 600, fontSize: "0.78rem",
  color: "#0B2545", marginBottom: "4px", display: "block",
};
const inputStyle: React.CSSProperties = {
  fontFamily: font, fontWeight: 400, fontSize: "0.82rem",
  color: "#374151", border: "1.5px solid #E5E7EB", borderRadius: "6px",
  padding: "8px 12px", width: "100%", background: "#fff", outline: "none",
};
const detailLabelStyle: React.CSSProperties = {
  fontFamily: font, fontWeight: 600, fontSize: "0.68rem",
  color: "#0B2545", display: "block", marginBottom: 1,
};
const detailValueStyle: React.CSSProperties = {
  fontFamily: font, fontSize: "0.82rem", color: "#374151",
};

const H = "hidden md:table-cell";
const ITEMS_PER_PAGE = 10;

/* ════════════════════════════════════
   SMALL UI PIECES
   ════════════════════════════════════ */

let _onInquireOpenChange: ((open: boolean) => void) | null = null;

function InquireBtn({ trackingData }: { trackingData: Record<string, unknown> }) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => { setOpen(false); _onInquireOpenChange?.(false); }, []);

  return (
    <>
      <span style={{ position: "relative", display: "inline-flex" }}>
        <motion.span
          style={{ position: "absolute", inset: -3, borderRadius: 10, border: "2px solid #FF6B00", pointerEvents: "none" }}
          initial={{ opacity: 0, scale: 1 }}
          whileHover={{ opacity: [0, 0.6, 0], scale: [1, 1.12, 1.18] }}
          transition={{ duration: 0.5, ease: "easeOut" }}
        />
        <button
          type="button"
          aria-label={`Inquire about ${trackingData.name}`}
          onClick={() => { setOpen(true); _onInquireOpenChange?.(true); }}
          className="inline-flex items-center gap-2 rounded-lg px-3 py-2 transition-all hover:brightness-105 active:scale-95"
          style={{
            background: "linear-gradient(135deg, #FF6B00 0%, #FF8533 100%)",
            color: "#fff", fontFamily: font, fontWeight: 700, fontSize: "0.8rem",
            border: "none", cursor: "pointer", boxShadow: "0 2px 6px rgba(255, 107, 0, 0.12)",
          }}
        >
          <svg className="hidden lg:block" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m3 21 1.9-5.7a8.5 8.5 0 1 1 3.8 3.8z" />
          </svg>
          Inquire Now
        </button>
      </span>
      <AnimatePresence>
        {open && <InquireModal trackingData={trackingData} onClose={close} />}
      </AnimatePresence>
    </>
  );
}

function moduleInquiryData(r: LiquidationModule, category: string): Record<string, unknown> {
  return {
    sku: r.id, name: `${r.brand} ${r.partNum}`, part: r.partNum,
    category, price: 'Contact Us', power: r.power, totalWatts: r.totalWatts,
  };
}

function equipmentInquiryData(r: LiquidationEquipment, title: string): Record<string, unknown> {
  return {
    sku: r.id, name: `${r.brand} ${r.model}`, part: r.model,
    category: `Liquidation - ${title}`, price: 'Contact Us',
    type: r.type, power: r.power,
  };
}

function ExpandBtn({ expanded, onClick, onExpand }: { expanded: boolean; onClick: () => void; onExpand?: () => void }) {
  return (
    <button
      aria-expanded={expanded} aria-label="Product details"
      onClick={() => { if (!expanded) onExpand?.(); onClick(); }}
      className="flex h-5 w-5 items-center justify-center rounded transition-colors hover:bg-gray-100"
    >
      <motion.span animate={{ rotate: expanded ? 45 : 0 }} transition={{ duration: 0.2, ease: "easeInOut" }} style={{ display: "inline-flex" }}>
        <Plus className="h-3.5 w-3.5" style={{ color: "#4B5563" }} />
      </motion.span>
    </button>
  );
}

function FilterSelect({ label, value, onChange, options }: {
  label: string; value: string; onChange: (v: string) => void; options: string[];
}) {
  return (
    <div>
      <label style={labelStyle}>{label}</label>
      <select value={value} onChange={(e) => onChange(e.target.value)} style={{ ...inputStyle, cursor: "pointer", appearance: "auto" }}>
        <option value="All">All</option>
        {options.map((o) => <option key={o} value={o}>{o}</option>)}
      </select>
    </div>
  );
}

function ShowMoreButton({ onClick, remaining, itemLabel = "products" }: { onClick: () => void; remaining: number; itemLabel?: string }) {
  if (remaining <= 0) return null;
  return (
    <div className="mt-2 flex justify-center">
      <button onClick={onClick} className="group flex flex-col items-center gap-1 transition-all hover:opacity-80">
        <span style={{ fontFamily: font, fontWeight: 600, fontSize: "0.85rem", color: "#FF6B00" }}>
          Show {Math.min(10, remaining)} More {itemLabel}
        </span>
        <motion.span animate={{ y: [0, 4, 0] }} transition={{ duration: 1.2, repeat: Infinity, ease: "easeInOut" }}>
          <ChevronDown className="h-5 w-5" style={{ color: "#FF6B00" }} />
        </motion.span>
      </button>
    </div>
  );
}

function SectionHeading({ title, icon }: { title: string; icon?: string }) {
  return (
    <div className="mb-8 flex items-center gap-4">
      <div className="flex h-12 w-12 items-center justify-center rounded-lg" style={{ background: "#F9FAFB", border: "1px solid #E5E7EB" }}>
        {icon ? (
          <img src={icon} alt={title} width={28} height={28} style={{ objectFit: "contain" }} />
        ) : (
          <svg width="28" height="28" viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M10 34 L24 12 L38 34" stroke="#4B5563" strokeWidth="1.5" fill="none" strokeLinejoin="round" />
            <line x1="14" y1="28" x2="34" y2="28" stroke="#4B5563" strokeWidth="1.5" />
            <line x1="8" y1="40" x2="40" y2="40" stroke="#4B5563" strokeWidth="1.5" />
            <line x1="17" y1="34" x2="17" y2="40" stroke="#4B5563" strokeWidth="1.5" />
            <line x1="31" y1="34" x2="31" y2="40" stroke="#4B5563" strokeWidth="1.5" />
          </svg>
        )}
      </div>
      <h2 style={{ fontFamily: font, fontWeight: 800, fontSize: "1.5rem", color: "#1f2937", letterSpacing: "-0.02em" }}>{title}</h2>
    </div>
  );
}

function ClearFiltersBtn({ onClick }: { onClick: () => void }) {
  return (
    <div className="mt-3 flex justify-end">
      <button onClick={onClick}
        className="rounded-full px-5 py-2 transition-all hover:opacity-90"
        style={{ background: "#FF6B00", color: "#fff", fontFamily: font, fontWeight: 600, fontSize: "0.82rem", whiteSpace: "nowrap" }}
      >Clear All Filters</button>
    </div>
  );
}

function DetailItem({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <span style={detailLabelStyle}>{label}</span>
      <span style={detailValueStyle}>{value}</span>
    </div>
  );
}

function EmptyState({ message }: { message: string }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl py-16" style={{ background: "#FAFAFA", border: "1px solid #F3F4F6" }}>
      <p style={{ fontFamily: font, fontWeight: 500, fontSize: "0.9rem", color: "#9CA3AF" }}>{message}</p>
    </div>
  );
}

function SectionFooter({ filtered, total }: { filtered: number; total: number }) {
  return (
    <p style={{ fontFamily: font, fontSize: "0.85rem", color: "#9CA3AF", marginTop: 8, marginBottom: 4, textAlign: "center" }}>
      {filtered} products{filtered !== total ? " (Filtered)" : ""}
    </p>
  );
}

/* ════════════════════════════════════
   HERO (matches homepage HeroStrip style)
   ════════════════════════════════════ */

function LiquidationHero({ data, unavailable, title = 'Liquidation Inventory', description = 'Solar panels, inverters, and equipment at wholesale liquidation prices. Contact us for pricing and availability.' }: { data: LiquidationData; unavailable: FocusCategory[]; title?: string; description?: string }) {
  const totalDeals = Object.values(data).reduce((sum, rows) => sum + rows.length, 0);

  const dealsMotionValue = useMotionValue(0);
  const displayDeals = useTransform(dealsMotionValue, (v) =>
    new Intl.NumberFormat("en-US").format(Math.round(v))
  );
  useEffect(() => {
    if (totalDeals > 0) {
      const controls = animate(dealsMotionValue, totalDeals, { duration: 0.8, ease: [0.25, 0.46, 0.45, 0.94] });
      return controls.stop;
    }
  }, [totalDeals]);

  const formatNumber = (num: number) => new Intl.NumberFormat("en-US").format(Math.round(num));

  const StatBox = ({ title, deals, id }: { title: string; deals: number | null; id: string }) => (
    <a href={`#liq-${id}`} className="rounded-lg border border-gray-200 bg-[#FAFAFA] overflow-hidden shadow-sm hover:border-orange-400">
      <div className="bg-[#EBF3FF] py-2 border-b border-gray-200">
        <h3 className="text-center font-bold text-[#0B2545] text-xs sm:text-sm uppercase tracking-wider">{title}</h3>
      </div>
      <div className="flex justify-between items-center py-2 px-4 bg-white">
        <span className="font-semibold text-gray-800 text-sm">Available Listings</span>
        <span className="text-gray-600 text-sm">{deals === null ? "Unavailable" : formatNumber(deals)}</span>
      </div>
    </a>
  );

  return (
    <section className="w-full bg-white pb-10 pt-14 md:pt-20 px-4">
      <div className="mx-auto max-w-[1400px]">
        <div className="text-center mb-10">
          <h1 style={{ fontFamily: font, fontWeight: 600, fontSize: "clamp(2rem, 4.5vw, 3.2rem)", color: "#1f2937", letterSpacing: "-0.03em", lineHeight: 1.15 }}>
            {title}
          </h1>
          <p className="mx-auto mt-4 max-w-lg" style={{ fontFamily: font, fontWeight: 500, fontSize: "1.05rem", color: "#6B7280", lineHeight: 1.5 }}>
            {description}
          </p>
        </div>

        <div className="max-w-5xl mx-auto mb-12 text-center flex flex-col items-center gap-6">
          <div className="flex items-center gap-2 px-6 py-2 bg-gray-50 border border-gray-100 rounded-full shadow-inner">
            <motion.span
              style={{ width: 8, height: 8, background: "#22c55e", borderRadius: "50%", display: "inline-block" }}
              animate={{ scale: [1, 1.3, 1], opacity: [1, 0.6, 1] }}
              transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
            />
            <motion.span className="text-gray-700 font-bold text-lg">{displayDeals}</motion.span>
            <span className="text-gray-500 font-medium">Active Listings</span>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5">
          <StatBox id="residential" title="Residential Modules" deals={unavailable.includes('residentialModules') ? null : data.residentialModules.length} />
          <StatBox id="ci" title="C&I Modules" deals={unavailable.includes('ciModules') ? null : data.ciModules.length} />
          <StatBox id="inverters" title="Inverters" deals={unavailable.includes('inverters') ? null : data.inverters.length} />
          <StatBox id="batteries" title="Batteries" deals={unavailable.includes('batteries') ? null : data.batteries.length} />
          <StatBox id="accessories" title="Accessories" deals={unavailable.includes('accessories') ? null : data.accessories.length} />
        </div>
      </div>
    </section>
  );
}

/* ════════════════════════════════════
   MODULES SECTION (shared for Residential & C&I)
   ════════════════════════════════════ */

function ModulesSection({ id, title, icon, data, categoryLabel }: {
  id: string; title: string; icon?: string; data: LiquidationModule[]; categoryLabel: string;
}) {
  const [expanded, setExpanded] = useState<string | null>(null);
  const [visibleCount, setVisibleCount] = useState(ITEMS_PER_PAGE);
  const [brandFilter, setBrandFilter] = useState("All");

  const brands = useMemo(() => [...new Set(data.map(r => r.brand))].sort(), [data]);
  const filtered = useMemo(() => brandFilter === "All" ? data : data.filter(r => r.brand === brandFilter), [data, brandFilter]);
  const visible = filtered.slice(0, visibleCount);
  const remaining = filtered.length - visibleCount;

  return (
    <section id={id} className="scroll-mt-[90px]">
      <SectionHeading title={title} icon={icon} />

      <div className="mb-6 rounded-xl p-4" style={{ background: "#FAFAFA", border: "1px solid #F3F4F6" }}>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          <FilterSelect label="Manufacturer" value={brandFilter} onChange={v => { setBrandFilter(v); setVisibleCount(ITEMS_PER_PAGE); }} options={brands} />
        </div>
        {brandFilter !== "All" && <ClearFiltersBtn onClick={() => { setBrandFilter("All"); setVisibleCount(ITEMS_PER_PAGE); }} />}
      </div>

      {filtered.length === 0 ? <EmptyState message="No modules match your filters." /> : (
        <div className="overflow-x-auto rounded-xl" style={{ border: "1px solid #E5E7EB" }}>
          <table className="w-full md:min-w-[900px]">
            <thead>
              <tr>
                <th style={{ ...thStyle, width: 30 }}></th>
                <th style={thStyle}>Manufacturer</th>
                <th style={thStyle}>Part Number</th>
                <th style={thStyle} className={H}>Power</th>
                <th style={thStyle} className={H}>Total Watts</th>
                <th style={thStyle}>Inquiry</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((r) => {
                const isExp = expanded === r.id;
                return (
                  <React.Fragment key={r.id}>
                    <tr className="transition-colors hover:bg-amber-50/40">
                      <td style={tdStyle}>
                        <ExpandBtn expanded={isExp}
                          onClick={() => setExpanded(isExp ? null : r.id)}
                          onExpand={() => track('product_expand', { name: `${r.brand} ${r.partNum}`, category: categoryLabel })}
                        />
                      </td>
                      <td style={tdStyle}>{r.brand}</td>
                      <td style={tdStyle}>{r.partNum}</td>
                      <td style={tdStyle} className={H}>{r.power}</td>
                      <td style={tdStyle} className={H}>{r.totalWatts}</td>
                      <td style={tdStyle}><InquireBtn trackingData={moduleInquiryData(r, categoryLabel)} /></td>
                    </tr>
                    <AnimatePresence>
                      {isExp && (
                        <tr key={r.id + "-d"}>
                          <td colSpan={6} style={{ padding: 0 }}>
                            <motion.div
                              initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }}
                              exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.18, ease: [0.4, 0, 0.2, 1] }}
                              style={{ overflow: "hidden" }}
                            >
                              <div style={{ padding: "16px 24px", background: "#FAFAFA", borderBottom: "1px solid #F3F4F6" }}>
                                <div className="grid grid-cols-2 gap-x-8 gap-y-3 md:flex md:flex-wrap md:gap-x-12 md:gap-y-3">
                                  <div className="md:hidden"><DetailItem label="Power" value={r.power} /></div>
                                  <div className="md:hidden"><DetailItem label="Total Watts" value={r.totalWatts} /></div>
                                  {r.notes && <DetailItem label="Notes" value={r.notes} />}
                                </div>
                              </div>
                            </motion.div>
                          </td>
                        </tr>
                      )}
                    </AnimatePresence>
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <SectionFooter filtered={filtered.length} total={data.length} />
      <ShowMoreButton onClick={() => setVisibleCount(v => v + ITEMS_PER_PAGE)} remaining={remaining} itemLabel="modules" />
    </section>
  );
}

/* ════════════════════════════════════
   EQUIPMENT SECTIONS
   ════════════════════════════════════ */

function EquipmentSection({ tab, data, initialBrand = 'All' }: { tab: "inverters" | "batteries" | "accessories"; data: LiquidationEquipment[]; initialBrand?: string }) {
  const title = { inverters: "Inverters", batteries: "Batteries", accessories: "Accessories" }[tab];
  const typeLabel = tab === "batteries" ? "Sector" : "Type";
  const field = { inverters: "power", batteries: "capacity", accessories: "notes" } as const;
  const detail = field[tab];
  const detailLabel = { power: "Power", capacity: "Capacity", notes: "Notes" }[detail];
  const [expanded, setExpanded] = useState<string | null>(null);
  const [visibleCount, setVisibleCount] = useState(initialBrand === 'Pegasus' ? Number.POSITIVE_INFINITY : ITEMS_PER_PAGE);
  const [brandFilter, setBrandFilter] = useState(initialBrand);
  const [typeFilter, setTypeFilter] = useState("All");

  const brands = useMemo(() => [...new Set(data.map(r => r.brand).filter(Boolean))].sort(), [data]);
  const types = useMemo(() => [...new Set(data.map(r => r.type).filter(Boolean))].sort(), [data]);
  const filtered = useMemo(() => data.filter(r => {
    if (brandFilter !== "All" && r.brand !== brandFilter) return false;
    if (typeFilter !== "All" && r.type !== typeFilter) return false;
    return true;
  }), [data, brandFilter, typeFilter]);
  const visible = filtered.slice(0, visibleCount);
  const remaining = filtered.length - visibleCount;
  const hasFilters = brandFilter !== "All" || typeFilter !== "All";

  return (
    <section id={`liq-${tab}`} className="scroll-mt-[90px]">
      <SectionHeading title={title} />
      {tab === 'accessories' && initialBrand !== 'Pegasus' && brands.includes('Pegasus') && (
        <p className="mb-5 text-sm text-gray-600">Browse <a className="font-semibold text-[#FF6B00] underline" href="/liquidation/accessories/pegasus">Pegasus liquidation accessories</a>.</p>
      )}

      <div className="mb-6 rounded-xl p-4" style={{ background: "#FAFAFA", border: "1px solid #F3F4F6" }}>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          <FilterSelect label="Manufacturer" value={brandFilter} onChange={v => { setBrandFilter(v); setVisibleCount(ITEMS_PER_PAGE); }} options={brands} />
          <FilterSelect label={typeLabel} value={typeFilter} onChange={v => { setTypeFilter(v); setVisibleCount(ITEMS_PER_PAGE); }} options={types} />
        </div>
        {hasFilters && <ClearFiltersBtn onClick={() => { setBrandFilter("All"); setTypeFilter("All"); setVisibleCount(ITEMS_PER_PAGE); }} />}
      </div>

      {filtered.length === 0 ? <EmptyState message={`No ${tab} match your filters.`} /> : (
        <div className="overflow-x-auto rounded-xl" style={{ border: "1px solid #E5E7EB" }}>
          <table className="w-full md:min-w-[900px]">
            <thead>
              <tr>
                <th style={{ ...thStyle, width: 30 }}></th>
                <th style={thStyle}>Manufacturer</th>
                <th style={thStyle}>Model</th>
                <th style={thStyle} className={H}>{typeLabel}</th>
                <th style={thStyle} className={H}>{detailLabel}</th>
                <th style={thStyle}>Inquiry</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((r) => {
                const isExp = expanded === r.id;
                return (
                  <React.Fragment key={r.id}>
                    <tr className="transition-colors hover:bg-amber-50/40">
                      <td style={tdStyle}>
                        <ExpandBtn expanded={isExp}
                          onClick={() => setExpanded(isExp ? null : r.id)}
                          onExpand={() => track('product_expand', { name: `${r.brand} ${r.model}`, category: `liquidation-${tab}` })}
                        />
                      </td>
                      <td style={tdStyle}>{r.brand}</td>
                      <td style={{ ...tdStyle, whiteSpace: "normal", overflowWrap: "anywhere", minWidth: 130 }}>{r.model}</td>
                      <td style={tdStyle} className={H}>{r.type}</td>
                      <td style={{ ...tdStyle, whiteSpace: "normal", maxWidth: 300 }} className={H}>{r[detail] || "—"}</td>
                      <td style={tdStyle}><InquireBtn trackingData={equipmentInquiryData(r, title)} /></td>
                    </tr>
                    <AnimatePresence>
                      {isExp && (
                        <tr key={r.id + "-d"}>
                          <td colSpan={6} style={{ padding: 0 }}>
                            <motion.div
                              initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }}
                              exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.18, ease: [0.4, 0, 0.2, 1] }}
                              style={{ overflow: "hidden" }}
                            >
                              <div style={{ padding: "16px 24px", background: "#FAFAFA", borderBottom: "1px solid #F3F4F6" }}>
                                <div className="grid grid-cols-2 gap-x-8 gap-y-3 md:flex md:flex-wrap md:gap-x-12 md:gap-y-3">
                                  <div className="md:hidden"><DetailItem label={typeLabel} value={r.type} /></div>
                                  <div className="md:hidden"><DetailItem label={detailLabel} value={r[detail] || "—"} /></div>
                                  {detail !== "notes" && r.notes && <DetailItem label="Notes" value={r.notes} />}
                                </div>
                              </div>
                            </motion.div>
                          </td>
                        </tr>
                      )}
                    </AnimatePresence>
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <SectionFooter filtered={filtered.length} total={data.length} />
      <ShowMoreButton onClick={() => setVisibleCount(v => v + ITEMS_PER_PAGE)} remaining={remaining} itemLabel={tab} />
    </section>
  );
}

/* ════════════════════════════════════
   MAIN PAGE
   ════════════════════════════════════ */

function UnavailableSection({ id, title }: { id: string; title: string }) {
  return (
    <section id={id} className="scroll-mt-[90px]">
      <SectionHeading title={title} />
      <p role="status">Listings are temporarily unavailable. <button className="underline" onClick={() => window.location.reload()}>Retry</button></p>
    </section>
  );
}

type FocusCategory = keyof LiquidationData;

export default function Liquidation({ scrollTo, focusCategory, brand }: { scrollTo?: string; focusCategory?: FocusCategory; brand?: string }) {
  const [unavailable, setUnavailable] = useState<FocusCategory[]>([]);
  const [data, setData] = useState<LiquidationData>({ residentialModules: [], ciModules: [], inverters: [], batteries: [], accessories: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const inquireOpenRef = useRef(false);

  useEffect(() => {
    _onInquireOpenChange = (v) => { inquireOpenRef.current = v; };
    return () => { _onInquireOpenChange = null; };
  }, []);

  useIdleEmailPrompt(profileOpen, setProfileOpen, inquireOpenRef);

  useEffect(() => {
    (async () => {
      try {
        const resp = await fetch('/api/liquidation');
        if (!resp.ok) throw new Error(`API ${resp.status}`);
        const { unavailable = [], ...inventory } = await resp.json();
        setUnavailable(unavailable);
        setData(inventory);
      } catch (err: any) {
        setError(err.message || 'Failed to load liquidation inventory');
      } finally {
        setLoading(false);
        const target = window.location.hash.slice(1) || scrollTo;
        if (target) {
          setTimeout(() => {
            const el = document.getElementById(target);
            if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }, 100);
        }
      }
    })();
    track('page_view', { page: 'liquidation', url: window.location.href, timestamp: new Date().toISOString() });
  }, []);

  return (
    <div className="min-h-screen bg-white" style={{ fontFamily: font }}>
      <Navbar />
      <LiquidationHero data={data} unavailable={unavailable}
        title={brand ? `${brand} Liquidation Accessories` : focusCategory ? ({ residentialModules: 'Residential Solar Module Liquidation', ciModules: 'Commercial Solar Module Liquidation', inverters: 'Liquidation Inverters', batteries: 'Liquidation Batteries', accessories: 'Liquidation Accessories' }[focusCategory]) : undefined}
        description={brand ? `Browse ${brand} accessories and racking components available through Sunhub. Inquire for current quantity, pricing, and availability.` : undefined} />

      <div className="mx-auto max-w-[1400px] px-5 py-10">
        {loading ? (
          <div className="flex flex-col items-center justify-center rounded-xl py-20" style={{ background: "#FAFAFA", border: "1px solid #F3F4F6" }}>
            <Loader2 className="h-10 w-10 animate-spin" style={{ color: "#FF6B00" }} />
            <p style={{ fontFamily: font, fontWeight: 500, fontSize: "0.9rem", color: "#6B7280", marginTop: 16 }}>Loading liquidation inventory…</p>
          </div>
        ) : error ? (
          <div className="flex flex-col items-center justify-center rounded-xl py-16" style={{ background: "#FEF2F2", border: "1px solid #FECACA" }}>
            <p style={{ fontFamily: font, fontWeight: 600, fontSize: "0.95rem", color: "#DC2626", marginBottom: 12 }}>Failed to load inventory</p>
            <p style={{ fontFamily: font, fontWeight: 400, fontSize: "0.82rem", color: "#9CA3AF", marginBottom: 16 }}>{error}</p>
            <button onClick={() => window.location.reload()}
              className="rounded-full px-6 py-2 transition-all hover:opacity-90"
              style={{ background: "#FF6B00", color: "#fff", fontFamily: font, fontWeight: 600, fontSize: "0.82rem" }}
            >Retry</button>
          </div>
        ) : (
          <div className="flex flex-col gap-20">
            {(!focusCategory || focusCategory === 'residentialModules') && (unavailable.includes('residentialModules')
              ? <UnavailableSection id="liq-residential" title="Residential Modules" />
              : <ModulesSection id="liq-residential" title="Residential Modules" categoryLabel="Liquidation - Residential Modules" data={data.residentialModules} />)}
            {(!focusCategory || focusCategory === 'ciModules') && (unavailable.includes('ciModules')
              ? <UnavailableSection id="liq-ci" title="C&I Modules" />
              : <ModulesSection id="liq-ci" title="C&I Modules" categoryLabel="Liquidation - C&I Modules" data={data.ciModules} />)}
            {(!focusCategory || focusCategory === 'inverters') && (unavailable.includes('inverters')
              ? <UnavailableSection id="liq-inverters" title="Inverters" />
              : <EquipmentSection tab="inverters" data={data.inverters} />)}
            {(!focusCategory || focusCategory === 'batteries') && (unavailable.includes('batteries')
              ? <UnavailableSection id="liq-batteries" title="Batteries" />
              : <EquipmentSection tab="batteries" data={data.batteries} />)}
            {(!focusCategory || focusCategory === 'accessories') && (unavailable.includes('accessories')
              ? <UnavailableSection id="liq-accessories" title="Accessories" />
              : <EquipmentSection tab="accessories" data={data.accessories} initialBrand={brand} />)}
          </div>
        )}
      </div>

      <Footer />
      <AnimatePresence>
        {profileOpen && <ProfilePopup onClose={() => setProfileOpen(false)} />}
      </AnimatePresence>
    </div>
  );
}
