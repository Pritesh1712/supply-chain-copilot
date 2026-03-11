import { useState, useRef, useEffect, useCallback } from "react";
import * as Papa from "papaparse";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from "recharts";

// ─────────────────────────────────────────────
// Constants
// ─────────────────────────────────────────────
const CHART_COLORS = ["#00FFB2", "#FF6B35", "#4ECDC4", "#f59e0b", "#A78BFA"];

const SUGGESTIONS = [
  "Which warehouse has the highest shipping delay?",
  "Which product ships fastest?",
  "Which orders were delayed more than 3 days?",
  "Supply chain health summary",
];

const SAMPLE_CSV = `Order_ID,Warehouse,Product,Order_Date,Ship_Date,Delivery_Date,Quantity,Weight_kg
ORD-001,Warehouse_A,Electronics,2024-01-02,2024-01-05,2024-01-08,10,2.5
ORD-002,Warehouse_B,Clothing,2024-01-03,2024-01-04,2024-01-07,25,1.2
ORD-003,Warehouse_C,Furniture,2024-01-04,2024-01-10,2024-01-15,5,45.0
ORD-004,Warehouse_A,Electronics,2024-01-05,2024-01-06,2024-01-09,8,3.1
ORD-005,Warehouse_B,Food,2024-01-06,2024-01-07,2024-01-09,100,5.5
ORD-006,Warehouse_C,Clothing,2024-01-07,2024-01-14,2024-01-18,15,2.0
ORD-007,Warehouse_A,Furniture,2024-01-08,2024-01-09,2024-01-13,3,60.0
ORD-008,Warehouse_B,Electronics,2024-01-09,2024-01-11,2024-01-14,12,4.2
ORD-009,Warehouse_C,Food,2024-01-10,2024-01-11,2024-01-13,80,8.0
ORD-010,Warehouse_A,Clothing,2024-01-11,2024-01-13,2024-01-16,30,3.5
ORD-011,Warehouse_B,Furniture,2024-01-12,2024-01-20,2024-01-25,7,70.0
ORD-012,Warehouse_C,Electronics,2024-01-13,2024-01-14,2024-01-17,20,5.0
ORD-013,Warehouse_A,Food,2024-01-14,2024-01-15,2024-01-17,60,12.0
ORD-014,Warehouse_B,Clothing,2024-01-15,2024-01-16,2024-01-19,18,2.8
ORD-015,Warehouse_C,Furniture,2024-01-16,2024-01-22,2024-01-27,4,55.0`;

// ─────────────────────────────────────────────
// Theme tokens
// ─────────────────────────────────────────────
const THEMES = {
  dark: {
    bg: "#080808", bg2: "#0f0f0f", border: "#1a1a1a", border2: "#222",
    text: "#e5e5e5", text2: "#aaa", text3: "#555",
    accent: "#00FFB2", accentBg: "#0a1a12",
    userBubble: "#00FFB20e", userBorder: "#00FFB233",
    botBubble: "#111", botBorder: "#1e1e1e",
    inputBg: "#111", chipBg: "#0f0f0f", chipBorder: "#1e1e1e", chipText: "#555",
    headerBg: "#080808", tableHover: "#111", scrollThumb: "#333",
  },
  light: {
    bg: "#f8fafc", bg2: "#fff", border: "#e2e8f0", border2: "#e2e8f0",
    text: "#0f172a", text2: "#64748b", text3: "#94a3b8",
    accent: "#0066cc", accentBg: "#eff6ff",
    userBubble: "#eff6ff", userBorder: "#bfdbfe",
    botBubble: "#fff", botBorder: "#e2e8f0",
    inputBg: "#fff", chipBg: "#f1f5f9", chipBorder: "#e2e8f0", chipText: "#64748b",
    headerBg: "#fff", tableHover: "#f8fafc", scrollThumb: "#cbd5e1",
  },
};

// ─────────────────────────────────────────────
// Data utilities
// ─────────────────────────────────────────────
const daysBetween = (a, b) => Math.round((new Date(b) - new Date(a)) / 86400000);

const groupBy = (arr, key) =>
  arr.reduce((acc, item) => ({ ...acc, [item[key]]: [...(acc[item[key]] || []), item] }), {});

const average = (arr, fn) =>
  +(arr.reduce((sum, item) => sum + fn(item), 0) / arr.length).toFixed(2);

const parseCSV = (rows) => {
  const orders = rows.map((r) => ({
    ...r,
    shipping_delay: daysBetween(r.Order_Date, r.Ship_Date),
    processing_time: daysBetween(r.Order_Date, r.Ship_Date),
    delivery_time: daysBetween(r.Order_Date, r.Delivery_Date),
  }));

  const warehouseStats = Object.entries(groupBy(orders, "Warehouse")).map(([name, items]) => ({
    name: name.replace("Warehouse_", "WH-"),
    fullName: name,
    avg_delay: average(items, (o) => o.shipping_delay),
    total_orders: items.length,
    delayed_3plus: items.filter((o) => o.shipping_delay > 3).length,
  }));

  const productStats = Object.entries(groupBy(orders, "Product")).map(([name, items]) => ({
    name,
    avg_delay: average(items, (o) => o.shipping_delay),
    total_orders: items.length,
  }));

  return {
    orders,
    warehouseStats,
    productStats,
    overall_avg_delay: average(orders, (o) => o.shipping_delay),
    delayed_orders: orders.filter((o) => o.shipping_delay > 3),
    total: orders.length,
  };
};

// Converts **bold** markdown and newlines to HTML
const renderMarkdown = (text, accentColor) =>
  text
    .replace(/\*\*(.*?)\*\*/g, `<strong style="color:${accentColor}">$1</strong>`)
    .replace(/\n/g, "<br/>");

// ─────────────────────────────────────────────
// Sub-components
// ─────────────────────────────────────────────
const ChartTooltip = ({ active, payload, label, theme }) => {
  if (!active || !payload?.length) return null;
  return (
    <div style={{
      background: theme.bg2, border: `1px solid ${theme.border2}`,
      borderRadius: 8, padding: "8px 12px",
      boxShadow: "0 4px 12px rgba(0,0,0,0.2)",
    }}>
      <p style={{ color: theme.text3, fontSize: 10, marginBottom: 4 }}>{label}</p>
      <p style={{ color: CHART_COLORS[0], fontSize: 13, fontWeight: 600 }}>
        {payload[0].value} days
      </p>
    </div>
  );
};

const KpiCard = ({ icon, label, value, color, theme }) => (
  <div style={{
    background: theme.bg2, border: `1px solid ${color}33`,
    borderRadius: 10, padding: 12, transition: "background 0.3s",
  }}>
    <div style={{ fontSize: 16, marginBottom: 3 }}>{icon}</div>
    <div style={{ fontSize: 20, fontWeight: 500, color, fontFamily: "'Syne',sans-serif" }}>{value}</div>
    <div style={{ fontSize: 9, color: theme.text3, textTransform: "uppercase", letterSpacing: 1 }}>{label}</div>
  </div>
);

// ─────────────────────────────────────────────
// Main App
// ─────────────────────────────────────────────
export default function App() {
  const [data, setData] = useState(null);
  const [messages, setMessages] = useState([{
    role: "assistant",
    content: "Welcome to **Supply Chain Copilot**! Sample dataset loaded. Ask me anything!",
  }]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [activeChart, setActiveChart] = useState("warehouse");
  const [activeTab, setActiveTab] = useState("chat");
  const [fileName, setFileName] = useState("sample_orders.csv");
  const [isDark, setIsDark] = useState(true);
  const [leftWidth, setLeftWidth] = useState(320);
  const [isDragging, setIsDragging] = useState(false);

  const theme = isDark ? THEMES.dark : THEMES.light;
  const chartData = activeChart === "warehouse" ? data?.warehouseStats : data?.productStats;

  const chatEndRef = useRef(null);
  const fileInputRef = useRef(null);

  // Load sample data on mount
  useEffect(() => {
    Papa.parse(SAMPLE_CSV, {
      header: true,
      skipEmptyLines: true,
      complete: ({ data: rows }) => setData(parseCSV(rows)),
    });
  }, []);

  // Auto-scroll chat to bottom
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // Resizable divider
  const handleDividerMouseDown = useCallback((e) => {
    e.preventDefault();
    setIsDragging(true);
    const startX = e.clientX;
    const startWidth = leftWidth;
    const onMove = (e) => setLeftWidth(Math.max(220, Math.min(520, startWidth + e.clientX - startX)));
    const onUp = () => {
      setIsDragging(false);
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  }, [leftWidth]);

  // CSV file loader
  const loadCSV = useCallback((file) => {
    if (!file) return;
    setFileName(file.name);
    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: ({ data: rows }) => {
        const parsed = parseCSV(rows);
        setData(parsed);
        setMessages((prev) => [...prev, {
          role: "assistant",
          content: `Loaded **${file.name}** — ${parsed.total} orders processed!`,
        }]);
      },
    });
  }, []);

  // Send message to AI
  const sendMessage = useCallback(async (text) => {
    const userMessage = text || input.trim();
    if (!userMessage || loading || !data) return;

    setInput("");
    setMessages((prev) => [...prev, { role: "user", content: userMessage }]);
    setLoading(true);

    const systemPrompt = `You are a Supply Chain AI Copilot. Answer with specific numbers, bullet points, and **bold** key findings.
Dataset: ${data.total} orders | avg delay: ${data.overall_avg_delay}d | late >3d: ${data.delayed_orders.length}
Warehouses: ${data.warehouseStats.map((w) => `${w.fullName}(avg:${w.avg_delay}d, orders:${w.total_orders}, late:${w.delayed_3plus})`).join(" | ")}
Products: ${data.productStats.map((p) => `${p.name}(avg:${p.avg_delay}d)`).join(" | ")}`;

    try {
      const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${import.meta.env.VITE_GROQ_API_KEY}`,
        },
        body: JSON.stringify({
          model: "llama-3.1-8b-instant",
          max_tokens: 1000,
          messages: [
            { role: "system", content: systemPrompt },
            ...messages.slice(-6).map((m) => ({ role: m.role, content: m.content })),
            { role: "user", content: userMessage },
          ],
        }),
      });
      const json = await response.json();
      const reply = json.choices?.[0]?.message?.content || "Sorry, couldn't process that.";
      setMessages((prev) => [...prev, { role: "assistant", content: reply }]);
    } catch {
      setMessages((prev) => [...prev, { role: "assistant", content: "Connection error. Please try again." }]);
    }

    setLoading(false);
  }, [input, loading, data, messages]);

  // ─── Render ───────────────────────────────
  return (
    <div style={{
      height: "100vh", display: "flex", flexDirection: "column",
      background: theme.bg, color: theme.text,
      fontFamily: "'DM Mono', monospace",
      overflow: "hidden",
      userSelect: isDragging ? "none" : "auto",
      transition: "background 0.3s, color 0.3s",
    }}>
      {/* Global styles */}
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Mono:wght@400;500&family=Syne:wght@800&display=swap');
        * { box-sizing: border-box; margin: 0; padding: 0; }
        ::-webkit-scrollbar { width: 4px; }
        ::-webkit-scrollbar-thumb { background: ${theme.scrollThumb}; border-radius: 2px; }
        @keyframes pulse { 0%,100%{opacity:1} 50%{opacity:.3} }
        @keyframes slideUp { from{opacity:0;transform:translateY(6px)} to{opacity:1;transform:translateY(0)} }
        .msg { animation: slideUp .25s ease; }
        button:focus { outline: none; }
        .msg { animation: slideUp .25s ease; }
        .chip:hover { background: ${theme.accentBg}!important; border-color: ${theme.accent}!important; color: ${theme.accent}!important; }
        .send-btn:hover:not(:disabled) { filter: brightness(1.1); }
        .upload-zone:hover { border-color: ${theme.accent}!important; background: ${theme.accentBg}!important; }
        .table-row:hover td { background: ${theme.tableHover}; }
      `}</style>

      {/* ── Header ── */}
      <header style={{
        padding: "12px 20px", flexShrink: 0,
        display: "flex", alignItems: "center", justifyContent: "space-between",
        background: theme.headerBg, borderBottom: `1px solid ${theme.border}`,
        boxShadow: isDark ? "none" : "0 1px 3px rgba(0,0,0,0.08)",
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{
            width: 34, height: 34, borderRadius: 8, fontSize: 16,
            background: "linear-gradient(135deg,#00FFB2,#0066FF)",
            display: "flex", alignItems: "center", justifyContent: "center",
          }}></div>
          <div>
            <div style={{ fontFamily: "'Syne',sans-serif", fontSize: 16, fontWeight: 800 }}>
              Supply Chain <span style={{ color: theme.accent }}>Copilot</span>
            </div>
            <div style={{ fontSize: 9, color: theme.text3, letterSpacing: 2, textTransform: "uppercase" }}>
              AI Logistics Intelligence
            </div>
          </div>
        </div>

        {/* Theme toggle */}
        <button
          onClick={() => setIsDark((prev) => !prev)}
          style={{
            display: "flex", alignItems: "center", gap: 6,
            background: isDark ? "#1a1a1a" : "#f1f5f9",
            border: `1px solid ${theme.border2}`, borderRadius: 20,
            padding: "5px 12px", cursor: "pointer", fontSize: 11,
            color: theme.text2, transition: "all 0.2s",
          }}
        >
          <span>{isDark ? "" : ""}</span>
          <span style={{ fontSize: 10, letterSpacing: 1 }}>{isDark ? "DARK" : "LIGHT"}</span>
          <div style={{
            width: 28, height: 16, borderRadius: 8, position: "relative",
            background: isDark ? "#333" : "#e2e8f0", transition: "background 0.2s",
          }}>
            <div style={{
              position: "absolute", top: 2, width: 12, height: 12, borderRadius: "50%",
              left: isDark ? 14 : 2,
              background: isDark ? "#00FFB2" : "#0066cc",
              transition: "left 0.2s",
            }} />
          </div>
        </button>
      </header>

      {/* ── Main Body ── */}
      <div style={{ flex: 1, display: "flex", overflow: "hidden" }}>

        {/* ── Left Panel (Dashboard) ── */}
        <div
          style={{
            width: leftWidth, minWidth: 220, maxWidth: 520, flexShrink: 0,
            borderRight: `1px solid ${theme.border}`,
            overflowY: "auto", display: "flex", flexDirection: "column", gap: 12, padding: 16,
          }}
          onDrop={(e) => { e.preventDefault(); loadCSV(e.dataTransfer.files[0]); }}
          onDragOver={(e) => e.preventDefault()}
        >
          {/* Upload zone */}
          <div
            className="upload-zone"
            onClick={() => fileInputRef.current?.click()}
            style={{
              cursor: "pointer", borderRadius: 12, textAlign: "center",
              border: `2px dashed ${theme.border2}`, padding: "18px 12px",
              display: "flex", flexDirection: "column", alignItems: "center", gap: 6,
              transition: "all 0.2s",
            }}
          >
            <div style={{ fontSize: 28 }}></div>
            <div style={{ fontSize: 13, fontWeight: 500, color: theme.text }}>Upload CSV</div>
            <div style={{ fontSize: 10, color: theme.text2 }}>{fileName} • {data?.total || 0} orders</div>
            <div style={{ fontSize: 10, color: theme.text3 }}>Click or drag & drop</div>
          </div>
          <input
            ref={fileInputRef} type="file" accept=".csv"
            style={{ display: "none" }}
            onChange={(e) => loadCSV(e.target.files[0])}
          />

          {data && (
            <>
              {/* KPI Cards */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                {[
                  { icon: "", label: "Orders",     value: data.total,                       color: "#00FFB2" },
                  { icon: "",  label: "Avg Delay",  value: `${data.overall_avg_delay}d`,     color: "#FF6B35" },
                  { icon: "", label: "Late 3d+",   value: data.delayed_orders.length,       color: "#f59e0b" },
                  { icon: "", label: "Warehouses",  value: data.warehouseStats.length,       color: "#A78BFA" },
                ].map((kpi) => <KpiCard key={kpi.label} {...kpi} theme={theme} />)}
              </div>

              {/* Chart type toggle */}
              <div style={{ display: "flex", gap: 6 }}>
                {["warehouse", "product"].map((type) => (
                  <button
                    key={type}
                    onClick={() => setActiveChart(type)}
                    style={{
                      flex: 1, padding: "7px", borderRadius: 8, cursor: "pointer",
                      fontSize: 10, textTransform: "uppercase", letterSpacing: 1,
                      transition: "all 0.2s",
                      background: activeChart === type ? theme.accentBg : theme.bg2,
                      border: `1px solid ${activeChart === type ? theme.accent : theme.border2}`,
                      color: activeChart === type ? theme.accent : theme.text3,
                    }}
                  >{type}</button>
                ))}
              </div>

              {/* Chart */}
              <div style={{
                background: theme.bg2, border: `1px solid ${theme.border}`,
                borderRadius: 10, padding: 14, transition: "background 0.3s",
              }}>
                <p style={{ color: theme.text3, fontSize: 9, marginBottom: 10, textTransform: "uppercase", letterSpacing: 2 }}>
                  Avg Delay by {activeChart === "warehouse" ? "Warehouse" : "Product"} (days)
                </p>
                <ResponsiveContainer width="100%" height={150}>
                  {activeChart === "warehouse" ? (
                    <BarChart data={chartData} margin={{ top: 5, right: 5, left: -25, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke={theme.border} />
                      <XAxis dataKey="name" tick={{ fill: theme.text3, fontSize: 10 }} />
                      <YAxis tick={{ fill: theme.text3, fontSize: 10 }} />
                      <Tooltip content={(props) => <ChartTooltip {...props} theme={theme} />} />
                      <Bar dataKey="avg_delay" radius={[4, 4, 0, 0]} maxBarSize={40}>
                        {chartData.map((_, i) => <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />)}
                      </Bar>
                    </BarChart>
                  ) : (
                    <BarChart data={chartData} layout="vertical" margin={{ top: 5, right: 5, left: 15, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke={theme.border} />
                      <XAxis type="number" tick={{ fill: theme.text3, fontSize: 10 }} />
                      <YAxis dataKey="name" type="category" tick={{ fill: theme.text3, fontSize: 10 }} width={75} />
                      <Tooltip content={(props) => <ChartTooltip {...props} theme={theme} />} />
                      <Bar dataKey="avg_delay" radius={[0, 4, 4, 0]} maxBarSize={30}>
                        {chartData.map((_, i) => <Cell key={i} fill={CHART_COLORS[(i + 1) % CHART_COLORS.length]} />)}
                      </Bar>
                    </BarChart>
                  )}
                </ResponsiveContainer>
              </div>

              {/* Warehouse breakdown table */}
              <div style={{
                background: theme.bg2, border: `1px solid ${theme.border}`,
                borderRadius: 10, padding: 14, transition: "background 0.3s",
              }}>
                <p style={{ color: theme.text3, fontSize: 9, marginBottom: 10, textTransform: "uppercase", letterSpacing: 2 }}>
                  Warehouse Breakdown
                </p>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 11 }}>
                  <thead>
                    <tr style={{ color: theme.text3, borderBottom: `1px solid ${theme.border}` }}>
                      {["WH", "Orders", "Avg", "Late"].map((h) => (
                        <th key={h} style={{ textAlign: h === "WH" ? "left" : "right", paddingBottom: 6, fontWeight: 400 }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {data.warehouseStats.map((w, i) => (
                      <tr key={w.name} className="table-row" style={{ borderBottom: `1px solid ${theme.border}`, transition: "background 0.15s" }}>
                        <td style={{ padding: "6px 0", color: CHART_COLORS[i % CHART_COLORS.length] }}>{w.name}</td>
                        <td style={{ textAlign: "right", color: theme.text2 }}>{w.total_orders}</td>
                        <td style={{ textAlign: "right", color: w.avg_delay > 4 ? "#FF6B35" : "#00c896" }}>{w.avg_delay}d</td>
                        <td style={{ textAlign: "right", color: "#f59e0b" }}>{w.delayed_3plus}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>

        {/* ── Resizable Divider ── */}
        <div
          onMouseDown={handleDividerMouseDown}
          onMouseEnter={(e) => (e.currentTarget.style.background = theme.accent)}
          onMouseLeave={(e) => { if (!isDragging) e.currentTarget.style.background = theme.border; }}
          style={{
            width: 5, flexShrink: 0, cursor: "col-resize", zIndex: 10,
            background: isDragging ? theme.accent : theme.border,
            transition: "background 0.15s",
            display: "flex", alignItems: "center", justifyContent: "center",
          }}
        />

        {/* ── Right Panel (Chat / Data) ── */}
        <div style={{ flex: 1, display: "flex", flexDirection: "column", overflow: "hidden", minWidth: 0 }}>

          {/* Tabs */}
          <div style={{ display: "flex", borderBottom: `1px solid ${theme.border}`, padding: "0 20px", gap: 20, flexShrink: 0 }}>
            {[
              { id: "chat", label: "Chat" },
              { id: "data", label: "Data" },
            ].map(({ id, label }) => (
              <button
                key={id}
                onClick={() => setActiveTab(id)}
                style={{
                  background: "none", border: "none", cursor: "pointer",
                  padding: "12px 0", fontSize: 11, textTransform: "uppercase", letterSpacing: 2,
                  color: activeTab === id ? theme.accent : theme.text3,
                  borderBottom: `2px solid ${activeTab === id ? theme.accent : "transparent"}`,
                  marginBottom: -1, transition: "color 0.2s",
                }}
              >{label}</button>
            ))}
          </div>

          {/* ── Chat Tab ── */}
          {activeTab === "chat" ? (
            <div style={{ flex: 1, display: "flex", flexDirection: "column", overflow: "hidden" }}>

              {/* Message list */}
              <div style={{ flex: 1, overflowY: "auto", padding: 16, display: "flex", flexDirection: "column", gap: 12 }}>
                {messages.map((msg, i) => (
                  <div
                    key={i}
                    className="msg"
                    style={{ display: "flex", gap: 8, alignItems: "flex-start", justifyContent: msg.role === "user" ? "flex-end" : "flex-start" }}
                  >
                    {msg.role === "assistant" && (
                      <div style={{
                        width: 26, height: 26, minWidth: 26, borderRadius: 7, fontSize: 12, marginTop: 2,
                        background: "linear-gradient(135deg,#00FFB2,#0066FF)",
                        display: "flex", alignItems: "center", justifyContent: "center",
                      }}></div>
                    )}
                    <div
                      style={{
                        maxWidth: "78%", fontSize: 12, lineHeight: 1.7, color: theme.text,
                        padding: "10px 14px", transition: "background 0.3s",
                        background: msg.role === "user" ? theme.userBubble : theme.botBubble,
                        border: `1px solid ${msg.role === "user" ? theme.userBorder : theme.botBorder}`,
                        borderRadius: msg.role === "user" ? "14px 14px 3px 14px" : "14px 14px 14px 3px",
                      }}
                      dangerouslySetInnerHTML={{ __html: renderMarkdown(msg.content, theme.accent) }}
                    />
                  </div>
                ))}

                {/* Loading indicator */}
                {loading && (
                  <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                    <div style={{
                      width: 26, height: 26, borderRadius: 7,
                      background: "linear-gradient(135deg,#00FFB2,#0066FF)",
                      display: "flex", alignItems: "center", justifyContent: "center",
                    }}></div>
                    <div style={{
                      display: "flex", gap: 4, padding: "12px 16px",
                      borderRadius: "14px 14px 14px 3px",
                      background: theme.botBubble, border: `1px solid ${theme.botBorder}`,
                    }}>
                      {[0, 1, 2].map((i) => (
                        <div key={i} style={{
                          width: 5, height: 5, borderRadius: "50%", background: theme.accent,
                          animation: "pulse 1.2s ease infinite", animationDelay: `${i * 0.2}s`,
                        }} />
                      ))}
                    </div>
                  </div>
                )}
                <div ref={chatEndRef} />
              </div>

              {/* Suggestion chips */}
              <div style={{ padding: "0 16px 10px", display: "flex", gap: 6, flexWrap: "wrap", flexShrink: 0 }}>
                {SUGGESTIONS.map((s) => (
                  <button
                    key={s}
                    className="chip"
                    onClick={() => sendMessage(s)}
                    style={{
                      background: theme.chipBg, border: `1px solid ${theme.chipBorder}`,
                      color: theme.chipText, padding: "4px 10px", borderRadius: 20,
                      fontSize: 10, cursor: "pointer", transition: "all 0.15s",
                    }}
                  >{s}</button>
                ))}
              </div>

              {/* Input bar */}
              <div style={{ padding: "12px 16px", borderTop: `1px solid ${theme.border}`, display: "flex", gap: 8, flexShrink: 0 }}>
                <input
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(); } }}
                  placeholder="Ask anything about your supply chain..."
                  disabled={loading}
                  style={{
                    flex: 1, borderRadius: 10, fontSize: 12,
                    background: theme.inputBg, border: `1px solid ${theme.border2}`,
                    color: theme.text, padding: "11px 14px",
                    fontFamily: "inherit", outline: "none",
                    transition: "background 0.3s, color 0.3s",
                  }}
                />
                <button
                  className="send-btn"
                  onClick={() => sendMessage()}
                  disabled={loading || !input.trim()}
                  style={{
                    background: theme.accent, border: "none", borderRadius: 10,
                    color: "#000", padding: "11px 18px", fontSize: 12, fontWeight: 500,
                    fontFamily: "inherit", cursor: loading ? "not-allowed" : "pointer",
                    opacity: loading ? 0.5 : 1, transition: "all 0.15s",
                  }}
                >Send →</button>
              </div>
            </div>

          ) : (
            /* ── Data Tab ── */
            <div style={{ flex: 1, overflowY: "auto", overflowX: "auto", padding: 16 }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 11 }}>
                <thead>
                  <tr style={{ borderBottom: `1px solid ${theme.border2}` }}>
                    {data?.orders[0] && Object.keys(data.orders[0]).map((col) => (
                      <th key={col} style={{
                        textAlign: "left", padding: "7px 10px", fontWeight: 400,
                        color: theme.text3, textTransform: "uppercase", letterSpacing: 1, whiteSpace: "nowrap",
                      }}>{col}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data?.orders.map((row, i) => (
                    <tr key={i} className="table-row" style={{ borderBottom: `1px solid ${theme.border}`, transition: "background 0.15s" }}>
                      {Object.entries(row).map(([col, val]) => (
                        <td key={col} style={{
                          padding: "7px 10px", whiteSpace: "nowrap",
                          color: col === "shipping_delay"
                            ? (Number(val) > 3 ? "#FF6B35" : "#00c896")
                            : col === "processing_time" ? "#A78BFA"
                            : theme.text2,
                        }}>{val}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}