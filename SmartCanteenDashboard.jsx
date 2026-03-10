import { useState, useEffect, useCallback } from "react";
import {
  LineChart, Line, BarChart, Bar, XAxis, YAxis,
  CartesianGrid, Tooltip, ResponsiveContainer, Legend,
  RadarChart, Radar, PolarGrid, PolarAngleAxis, AreaChart, Area
} from "recharts";

// ── Anthropic API helper ──────────────────────────────────────────────────────
async function callClaudeForPrediction(params) {
  const { day, meal, weather, event, history } = params;

  const prompt = `You are a canteen demand prediction AI. Based on historical canteen data, predict meal demand.

Context:
- Day: ${day}
- Meal time: ${meal}
- Weather: ${weather}
- Special event: ${event}
- Recent average demand (last 7 days): ${history ? Math.round(history.reduce((a,b) => a+b,0)/history.length) : "unknown"} meals

Historical context:
- Weekday lunch peaks: ~280-320 meals
- Weekend drops: 40-50% less than weekdays
- Rainy weather increases demand by ~15%
- Special events (Fest) increase by ~30-40%, Holidays drop by ~60%
- Breakfast: typically 100-150, Lunch: 250-320, Dinner: 170-220 on weekdays

Respond with ONLY a JSON object, no markdown, no explanation:
{
  "predicted_demand": <integer>,
  "waste_risk": "<Low|Medium|High>",
  "confidence": <0.0-1.0>,
  "insight": "<one sentence insight about this prediction>",
  "inventory": {
    "Rice (kg)": <number>,
    "Vegetables (kg)": <number>,
    "Proteins (kg)": <number>,
    "Bread (units)": <integer>
  },
  "weekly_trend": [
    {"day":"Mon","Breakfast":<int>,"Lunch":<int>,"Dinner":<int>},
    {"day":"Tue","Breakfast":<int>,"Lunch":<int>,"Dinner":<int>},
    {"day":"Wed","Breakfast":<int>,"Lunch":<int>,"Dinner":<int>},
    {"day":"Thu","Breakfast":<int>,"Lunch":<int>,"Dinner":<int>},
    {"day":"Fri","Breakfast":<int>,"Lunch":<int>,"Dinner":<int>},
    {"day":"Sat","Breakfast":<int>,"Lunch":<int>,"Dinner":<int>},
    {"day":"Sun","Breakfast":<int>,"Lunch":<int>,"Dinner":<int>}
  ]
}`;

  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "claude-sonnet-4-20250514",
      max_tokens: 1000,
      messages: [{ role: "user", content: prompt }]
    })
  });

  const data = await response.json();
  const text = data.content.map(i => i.text || "").join("");
  const clean = text.replace(/```json|```/g, "").trim();
  return JSON.parse(clean);
}

// ── Seed historical data ──────────────────────────────────────────────────────
const generateHistory = () => {
  const days = ["Mon","Tue","Wed","Thu","Fri","Sat","Sun"];
  const months = ["Jan","Feb","Mar","Apr","May","Jun"];
  return months.map(m => ({
    month: m,
    Breakfast: 110 + Math.floor(Math.random()*30),
    Lunch: 260 + Math.floor(Math.random()*60),
    Dinner: 180 + Math.floor(Math.random()*40),
  }));
};

const INITIAL_HISTORY = generateHistory();

const DEMO_PREDICTIONS = [
  { day:"Monday",   meal:"Lunch",     weather:"Sunny", event:"None",        demand:287, risk:"Medium", time:"09:14" },
  { day:"Tuesday",  meal:"Dinner",    weather:"Rainy", event:"None",        demand:214, risk:"Low",    time:"08:55" },
  { day:"Friday",   meal:"Lunch",     weather:"Sunny", event:"Sports Day",  demand:361, risk:"High",   time:"Yesterday" },
  { day:"Saturday", meal:"Breakfast", weather:"Cold",  event:"Holiday",     demand:58,  risk:"Low",    time:"Yesterday" },
];

// ── Color palette & constants ─────────────────────────────────────────────────
const C = {
  bg: "#0B1220",
  surface: "#111827",
  card: "#161F2E",
  border: "#1E2D42",
  accent: "#F59E0B",
  accentDim: "rgba(245,158,11,0.12)",
  cyan: "#22D3EE",
  green: "#10B981",
  red: "#EF4444",
  purple: "#A78BFA",
  text: "#E2E8F0",
  muted: "#64748B",
  subtext: "#94A3B8",
};

const riskConfig = {
  Low:    { color: C.green,  bg: "rgba(16,185,129,0.12)",  label:"Low Risk" },
  Medium: { color: C.accent, bg: "rgba(245,158,11,0.12)",  label:"Med Risk" },
  High:   { color: C.red,    bg: "rgba(239,68,68,0.12)",   label:"High Risk" },
};

// ── Styled Primitives ─────────────────────────────────────────────────────────
const Card = ({ children, style, className="" }) => (
  <div className={className} style={{
    background: C.card, border: `1px solid ${C.border}`,
    borderRadius: 14, padding: "20px 24px", ...style
  }}>{children}</div>
);

const Tag = ({ color, bg, children }) => (
  <span style={{
    display:"inline-block", padding:"3px 10px", borderRadius:99,
    background: bg, color, fontSize:12, fontWeight:600, letterSpacing:"0.05em"
  }}>{children}</span>
);

const Divider = () => (
  <div style={{ width:"100%", height:1, background: C.border, margin:"20px 0" }}/>
);

// ── Custom Tooltip ─────────────────────────────────────────────────────────────
const CustomTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  return (
    <div style={{
      background: C.card, border:`1px solid ${C.border}`,
      borderRadius:10, padding:"10px 16px", fontSize:13
    }}>
      <div style={{ color: C.subtext, marginBottom:6, fontWeight:600 }}>{label}</div>
      {payload.map(p => (
        <div key={p.name} style={{ color: p.color, marginBottom:2 }}>
          {p.name}: <strong>{p.value}</strong>
        </div>
      ))}
    </div>
  );
};

// ══════════════════════════════════════════════════════════════════════════════
// LOGIN PAGE
// ══════════════════════════════════════════════════════════════════════════════
const LoginPage = ({ onLogin }) => {
  const [email, setEmail] = useState("manager@canteen.io");
  const [pass, setPass]   = useState("admin123");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleLogin = async () => {
    setLoading(true);
    setError("");
    await new Promise(r => setTimeout(r, 900));
    if (email && pass) onLogin({ name:"Alex Morgan", role:"Canteen Manager", email });
    else setError("Please enter credentials");
    setLoading(false);
  };

  return (
    <div style={{
      minHeight:"100vh", background: C.bg,
      display:"flex", alignItems:"center", justifyContent:"center",
      fontFamily:"'DM Mono', 'Courier New', monospace",
      position:"relative", overflow:"hidden"
    }}>
      {/* Animated grid background */}
      <div style={{
        position:"absolute", inset:0, opacity:0.04,
        backgroundImage:`linear-gradient(${C.accent} 1px, transparent 1px), linear-gradient(90deg, ${C.accent} 1px, transparent 1px)`,
        backgroundSize:"40px 40px"
      }}/>
      {/* Glow orb */}
      <div style={{
        position:"absolute", top:"20%", left:"20%", width:400, height:400,
        borderRadius:"50%", background:`radial-gradient(circle, ${C.accentDim} 0%, transparent 70%)`,
        filter:"blur(60px)", pointerEvents:"none"
      }}/>

      <div style={{ width:420, position:"relative", zIndex:1 }}>
        {/* Logo */}
        <div style={{ textAlign:"center", marginBottom:36 }}>
          <div style={{
            display:"inline-flex", alignItems:"center", justifyContent:"center",
            width:64, height:64, borderRadius:16,
            background:`linear-gradient(135deg, ${C.accent}, #D97706)`,
            marginBottom:16, boxShadow:`0 0 30px ${C.accentDim}`
          }}>
            <span style={{ fontSize:28 }}>🍽️</span>
          </div>
          <div style={{ color: C.accent, fontSize:22, fontWeight:700, letterSpacing:"0.05em" }}>
            CANTEEN<span style={{ color:C.cyan }}>AI</span>
          </div>
          <div style={{ color: C.muted, fontSize:13, marginTop:4, letterSpacing:"0.1em" }}>
            DEMAND INTELLIGENCE PLATFORM
          </div>
        </div>

        <Card style={{ padding:"32px 36px" }}>
          <div style={{ color: C.text, fontSize:20, fontWeight:700, marginBottom:6 }}>
            Manager Login
          </div>
          <div style={{ color: C.muted, fontSize:13, marginBottom:28 }}>
            Sign in to access your canteen dashboard
          </div>

          {[
            { label:"Email Address", val:email, set:setEmail, type:"email" },
            { label:"Password",      val:pass,  set:setPass,  type:"password" },
          ].map(({ label, val, set, type }) => (
            <div key={label} style={{ marginBottom:18 }}>
              <label style={{ color: C.subtext, fontSize:12, letterSpacing:"0.08em", display:"block", marginBottom:8 }}>
                {label.toUpperCase()}
              </label>
              <input
                type={type} value={val} onChange={e => set(e.target.value)}
                style={{
                  width:"100%", padding:"12px 14px", borderRadius:10,
                  background: C.surface, border:`1px solid ${C.border}`,
                  color: C.text, fontSize:14, outline:"none", boxSizing:"border-box",
                  fontFamily:"inherit"
                }}
              />
            </div>
          ))}

          {error && (
            <div style={{ color: C.red, fontSize:13, marginBottom:16 }}>{error}</div>
          )}

          <button onClick={handleLogin} disabled={loading} style={{
            width:"100%", padding:"14px", borderRadius:10, border:"none",
            background: loading ? C.border : `linear-gradient(135deg, ${C.accent}, #D97706)`,
            color: loading ? C.muted : "#000", fontSize:14, fontWeight:700,
            cursor: loading ? "not-allowed" : "pointer", letterSpacing:"0.05em",
            transition:"all 0.2s"
          }}>
            {loading ? "AUTHENTICATING..." : "SIGN IN →"}
          </button>

          <div style={{
            marginTop:20, padding:"12px 14px", borderRadius:10,
            background: C.accentDim, border:`1px solid rgba(245,158,11,0.2)`,
            fontSize:12, color: C.subtext, lineHeight:1.6
          }}>
            <strong style={{ color: C.accent }}>Demo credentials:</strong><br/>
            Email: manager@canteen.io &nbsp;|&nbsp; Pass: admin123
          </div>
        </Card>
      </div>
    </div>
  );
};

// ══════════════════════════════════════════════════════════════════════════════
// MAIN DASHBOARD
// ══════════════════════════════════════════════════════════════════════════════
export default function App() {
  const [user, setUser] = useState(null);
  const [activeTab, setActiveTab] = useState("dashboard");
  const [predicting, setPredicting] = useState(false);
  const [prediction, setPrediction] = useState(null);
  const [history] = useState(INITIAL_HISTORY);
  const [recentPreds, setRecentPreds] = useState(DEMO_PREDICTIONS);
  const [weeklyData, setWeeklyData] = useState(null);
  const [addingData, setAddingData] = useState(false);
  const [newRecord, setNewRecord] = useState({ date:"", day:"Monday", meal:"Lunch", weather:"Sunny", event:"None", orders:"" });
  const [recordSaved, setRecordSaved] = useState(false);

  const [form, setForm] = useState({
    day: "Monday", meal: "Lunch", weather: "Sunny", event: "None"
  });

  const handlePredict = useCallback(async () => {
    setPredicting(true);
    setPrediction(null);
    try {
      const demands = recentPreds.map(p => p.demand);
      const result = await callClaudeForPrediction({ ...form, history: demands });
      setPrediction(result);
      setWeeklyData(result.weekly_trend);
      setRecentPreds(prev => [{
        day: form.day, meal: form.meal, weather: form.weather,
        event: form.event, demand: result.predicted_demand,
        risk: result.waste_risk, time: "Just now"
      }, ...prev.slice(0, 6)]);
    } catch (e) {
      console.error(e);
    }
    setPredicting(false);
  }, [form, recentPreds]);

  const handleSaveRecord = async () => {
    setAddingData(true);
    await new Promise(r => setTimeout(r, 700));
    setRecordSaved(true);
    setAddingData(false);
    setTimeout(() => setRecordSaved(false), 3000);
  };

  if (!user) return <LoginPage onLogin={setUser} />;

  const totalWeekly = weeklyData
    ? weeklyData.reduce((s, d) => s + d.Breakfast + d.Lunch + d.Dinner, 0)
    : 3240;
  const avgDaily = Math.round(totalWeekly / 7);
  const peakDay = weeklyData
    ? weeklyData.reduce((max, d) =>
        d.Breakfast + d.Lunch + d.Dinner > max.total
          ? { day: d.day, total: d.Breakfast + d.Lunch + d.Dinner }
          : max, { day:"Fri", total:0 })
    : { day:"Friday", total:780 };

  const statCards = [
    { label:"Predicted (Today)", value: prediction?.predicted_demand ?? 287, unit:"meals",
      color: C.accent, icon:"🍽️", sub: "Current prediction" },
    { label:"Weekly Total",      value: totalWeekly,                          unit:"meals",
      color: C.cyan,  icon:"📊", sub: "Across all meals" },
    { label:"Avg Daily Load",    value: avgDaily,                             unit:"meals/day",
      color: C.green, icon:"📈", sub: "Rolling average" },
    { label:"Peak Day",          value: peakDay.day,                          unit:"",
      color: C.purple,icon:"⚡", sub: `~${peakDay.total || 780} meals` },
  ];

  const navItems = [
    { id:"dashboard",  label:"Dashboard",   icon:"⬛" },
    { id:"predict",    label:"Predict",     icon:"🤖" },
    { id:"forecast",   label:"Forecast",    icon:"📅" },
    { id:"analytics",  label:"Analytics",   icon:"📊" },
    { id:"admin",      label:"Admin",       icon:"⚙️" },
  ];

  // ── SIDEBAR ────────────────────────────────────────────────────────────────
  const Sidebar = () => (
    <div style={{
      width:220, background: C.surface, borderRight:`1px solid ${C.border}`,
      display:"flex", flexDirection:"column", height:"100vh",
      position:"sticky", top:0, flexShrink:0
    }}>
      {/* Logo */}
      <div style={{ padding:"24px 20px", borderBottom:`1px solid ${C.border}` }}>
        <div style={{ display:"flex", alignItems:"center", gap:10 }}>
          <div style={{
            width:36, height:36, borderRadius:10,
            background:`linear-gradient(135deg, ${C.accent}, #D97706)`,
            display:"flex", alignItems:"center", justifyContent:"center", fontSize:18
          }}>🍽️</div>
          <div>
            <div style={{ color: C.text, fontWeight:700, fontSize:14, letterSpacing:"0.05em" }}>
              CANTEEN<span style={{ color:C.cyan }}>AI</span>
            </div>
            <div style={{ color: C.muted, fontSize:10, letterSpacing:"0.08em" }}>DEMAND PREDICTOR</div>
          </div>
        </div>
      </div>

      {/* Nav */}
      <nav style={{ padding:"16px 12px", flex:1 }}>
        {navItems.map(item => (
          <button key={item.id} onClick={() => setActiveTab(item.id)} style={{
            width:"100%", display:"flex", alignItems:"center", gap:10,
            padding:"10px 12px", borderRadius:10, marginBottom:4, border:"none",
            background: activeTab===item.id ? C.accentDim : "transparent",
            color: activeTab===item.id ? C.accent : C.subtext,
            fontSize:14, fontWeight: activeTab===item.id ? 600 : 400,
            cursor:"pointer", textAlign:"left",
            borderLeft: activeTab===item.id ? `3px solid ${C.accent}` : "3px solid transparent",
            transition:"all 0.15s"
          }}>
            <span style={{ fontSize:16 }}>{item.icon}</span>
            {item.label}
          </button>
        ))}
      </nav>

      {/* User info */}
      <div style={{
        padding:"16px 20px", borderTop:`1px solid ${C.border}`,
        display:"flex", alignItems:"center", gap:10
      }}>
        <div style={{
          width:34, height:34, borderRadius:"50%",
          background:`linear-gradient(135deg, ${C.accent}, ${C.cyan})`,
          display:"flex", alignItems:"center", justifyContent:"center",
          color:"#000", fontWeight:700, fontSize:13
        }}>
          {user.name.split(" ").map(n => n[0]).join("")}
        </div>
        <div style={{ flex:1, overflow:"hidden" }}>
          <div style={{ color: C.text, fontSize:13, fontWeight:600,
            overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>
            {user.name}
          </div>
          <div style={{ color: C.muted, fontSize:11 }}>{user.role}</div>
        </div>
        <button onClick={() => setUser(null)} style={{
          background:"none", border:"none", color: C.muted,
          cursor:"pointer", fontSize:18, padding:0
        }} title="Logout">↩</button>
      </div>
    </div>
  );

  // ── TOP BAR ────────────────────────────────────────────────────────────────
  const TopBar = () => (
    <div style={{
      padding:"16px 28px", borderBottom:`1px solid ${C.border}`,
      display:"flex", alignItems:"center", justifyContent:"space-between",
      background: C.surface
    }}>
      <div>
        <div style={{ color: C.text, fontSize:18, fontWeight:700 }}>
          {navItems.find(n => n.id === activeTab)?.label}
        </div>
        <div style={{ color: C.muted, fontSize:12 }}>
          {new Date().toLocaleDateString("en-US", { weekday:"long", year:"numeric", month:"long", day:"numeric" })}
        </div>
      </div>
      <div style={{ display:"flex", gap:10, alignItems:"center" }}>
        <div style={{
          display:"flex", alignItems:"center", gap:6, padding:"6px 14px",
          borderRadius:99, background:"rgba(16,185,129,0.12)", border:`1px solid ${C.green}`
        }}>
          <div style={{ width:7, height:7, borderRadius:"50%", background: C.green,
            boxShadow:`0 0 8px ${C.green}` }}/>
          <span style={{ color: C.green, fontSize:12, fontWeight:600 }}>AI Model Active</span>
        </div>
        <div style={{
          padding:"6px 14px", borderRadius:99,
          background: C.accentDim, border:`1px solid rgba(245,158,11,0.3)`,
          color: C.accent, fontSize:12, fontWeight:600
        }}>
          v2.1.0
        </div>
      </div>
    </div>
  );

  // ── DASHBOARD TAB ──────────────────────────────────────────────────────────
  const DashboardTab = () => (
    <div style={{ padding:"24px 28px" }}>
      {/* Stat cards */}
      <div style={{ display:"grid", gridTemplateColumns:"repeat(4,1fr)", gap:16, marginBottom:24 }}>
        {statCards.map(card => (
          <Card key={card.label} style={{ padding:"20px 22px" }}>
            <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start" }}>
              <div>
                <div style={{ color: C.muted, fontSize:11, letterSpacing:"0.08em", marginBottom:8 }}>
                  {card.label.toUpperCase()}
                </div>
                <div style={{ fontSize:30, fontWeight:800, color: card.color, lineHeight:1 }}>
                  {card.value}
                </div>
                <div style={{ color: C.muted, fontSize:11, marginTop:6 }}>
                  {card.unit && <span style={{ color: C.subtext }}>{card.unit}</span>}
                  {" "}{card.sub}
                </div>
              </div>
              <div style={{
                fontSize:28, width:48, height:48, borderRadius:12,
                background: card.color+"20",
                display:"flex", alignItems:"center", justifyContent:"center"
              }}>
                {card.icon}
              </div>
            </div>
          </Card>
        ))}
      </div>

      {/* Charts row */}
      <div style={{ display:"grid", gridTemplateColumns:"2fr 1fr", gap:16, marginBottom:24 }}>
        {/* Monthly trend */}
        <Card>
          <div style={{ color: C.text, fontWeight:700, fontSize:15, marginBottom:4 }}>
            Monthly Demand Trend
          </div>
          <div style={{ color: C.muted, fontSize:12, marginBottom:20 }}>
            Breakfast / Lunch / Dinner — rolling 6 months
          </div>
          <ResponsiveContainer width="100%" height={220}>
            <AreaChart data={history} margin={{ top:5, right:10, left:-20, bottom:0 }}>
              <defs>
                {[
                  { id:"b", color: C.purple },
                  { id:"l", color: C.cyan   },
                  { id:"d", color: C.accent },
                ].map(({ id, color }) => (
                  <linearGradient key={id} id={`g${id}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%"  stopColor={color} stopOpacity={0.25}/>
                    <stop offset="95%" stopColor={color} stopOpacity={0}/>
                  </linearGradient>
                ))}
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke={C.border} />
              <XAxis dataKey="month" stroke={C.muted} tick={{ fontSize:11 }} />
              <YAxis stroke={C.muted} tick={{ fontSize:11 }} />
              <Tooltip content={<CustomTooltip/>} />
              <Area type="monotone" dataKey="Breakfast" stroke={C.purple} fill="url(#gb)" strokeWidth={2} dot={false} />
              <Area type="monotone" dataKey="Lunch"     stroke={C.cyan}   fill="url(#gl)" strokeWidth={2} dot={false} />
              <Area type="monotone" dataKey="Dinner"    stroke={C.accent} fill="url(#gd)" strokeWidth={2} dot={false} />
              <Legend wrapperStyle={{ fontSize:12, color: C.subtext }} />
            </AreaChart>
          </ResponsiveContainer>
        </Card>

        {/* Recent predictions */}
        <Card>
          <div style={{ color: C.text, fontWeight:700, fontSize:15, marginBottom:4 }}>
            Recent Predictions
          </div>
          <div style={{ color: C.muted, fontSize:12, marginBottom:16 }}>Last 7 forecasts</div>
          <div style={{ display:"flex", flexDirection:"column", gap:10 }}>
            {recentPreds.slice(0, 5).map((p, i) => {
              const rc = riskConfig[p.risk] || riskConfig.Medium;
              return (
                <div key={i} style={{
                  display:"flex", alignItems:"center", justifyContent:"space-between",
                  padding:"10px 12px", borderRadius:10,
                  background: C.surface, border:`1px solid ${C.border}`
                }}>
                  <div>
                    <div style={{ color: C.text, fontSize:13, fontWeight:600 }}>
                      {p.day} · {p.meal}
                    </div>
                    <div style={{ color: C.muted, fontSize:11 }}>
                      {p.weather} · {p.event}
                    </div>
                  </div>
                  <div style={{ textAlign:"right" }}>
                    <div style={{ color: C.accent, fontWeight:700, fontSize:16 }}>{p.demand}</div>
                    <Tag color={rc.color} bg={rc.bg}>{p.risk}</Tag>
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      </div>

      {/* Waste alerts */}
      <Card>
        <div style={{ color: C.text, fontWeight:700, fontSize:15, marginBottom:4 }}>
          🔔 Food Waste Alerts
        </div>
        <div style={{ color: C.muted, fontSize:12, marginBottom:16 }}>
          AI-powered alerts based on demand vs capacity
        </div>
        <div style={{ display:"grid", gridTemplateColumns:"repeat(3,1fr)", gap:12 }}>
          {[
            { title:"High Demand Friday",  desc:"Friday lunch predicted at 350+. Prepare 20% extra inventory.", type:"High",   icon:"⚡" },
            { title:"Weekend Surplus Risk", desc:"Saturday/Sunday demand drops ~45%. Scale back purchases.",    type:"Medium", icon:"⚠️" },
            { title:"Rainy Day Spike",      desc:"Rainy weather correlates with +15% indoor dining demand.",   type:"Low",    icon:"🌧️" },
          ].map(({ title, desc, type, icon }) => {
            const rc = riskConfig[type];
            return (
              <div key={title} style={{
                padding:"16px", borderRadius:12,
                background: rc.bg, border:`1px solid ${rc.color}40`
              }}>
                <div style={{ display:"flex", alignItems:"center", gap:8, marginBottom:8 }}>
                  <span style={{ fontSize:18 }}>{icon}</span>
                  <Tag color={rc.color} bg="transparent">{type} Risk</Tag>
                </div>
                <div style={{ color: C.text, fontWeight:600, fontSize:14, marginBottom:4 }}>{title}</div>
                <div style={{ color: C.muted, fontSize:12, lineHeight:1.5 }}>{desc}</div>
              </div>
            );
          })}
        </div>
      </Card>
    </div>
  );

  // ── PREDICT TAB ────────────────────────────────────────────────────────────
  const PredictTab = () => (
    <div style={{ padding:"24px 28px" }}>
      <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:20 }}>
        {/* Form */}
        <Card>
          <div style={{ color: C.text, fontWeight:700, fontSize:16, marginBottom:4 }}>
            🤖 Demand Prediction
          </div>
          <div style={{ color: C.muted, fontSize:12, marginBottom:24 }}>
            Enter parameters to get an AI-powered forecast
          </div>

          {[
            { label:"Day of Week", key:"day", options:["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"] },
            { label:"Meal Time",   key:"meal",    options:["Breakfast","Lunch","Dinner"] },
            { label:"Weather",     key:"weather", options:["Sunny","Cloudy","Rainy","Cold","Hot"] },
            { label:"Special Event", key:"event", options:["None","Holiday","Sports Day","Exam Week","Fest"] },
          ].map(({ label, key, options }) => (
            <div key={key} style={{ marginBottom:18 }}>
              <label style={{ color: C.subtext, fontSize:11, letterSpacing:"0.08em", display:"block", marginBottom:8 }}>
                {label.toUpperCase()}
              </label>
              <select value={form[key]} onChange={e => setForm(f => ({ ...f, [key]: e.target.value }))} style={{
                width:"100%", padding:"11px 14px", borderRadius:10,
                background: C.surface, border:`1px solid ${C.border}`,
                color: C.text, fontSize:14, outline:"none",
                fontFamily:"inherit", cursor:"pointer"
              }}>
                {options.map(o => <option key={o} value={o}>{o}</option>)}
              </select>
            </div>
          ))}

          <button onClick={handlePredict} disabled={predicting} style={{
            width:"100%", padding:"14px", borderRadius:10, border:"none",
            background: predicting ? C.border : `linear-gradient(135deg, ${C.accent}, #D97706)`,
            color: predicting ? C.muted : "#000", fontSize:14, fontWeight:700,
            cursor: predicting ? "not-allowed" : "pointer", letterSpacing:"0.05em",
            transition:"all 0.2s", marginTop:4
          }}>
            {predicting ? "⏳  AI ANALYZING..." : "🎯  PREDICT DEMAND"}
          </button>
        </Card>

        {/* Result */}
        <div style={{ display:"flex", flexDirection:"column", gap:16 }}>
          {prediction ? (
            <>
              {/* Main result */}
              <Card style={{
                background: `linear-gradient(135deg, ${C.card}, ${C.surface})`,
                border: `1px solid ${C.accent}40`,
                textAlign:"center", padding:"32px"
              }}>
                <div style={{ color: C.muted, fontSize:12, letterSpacing:"0.1em", marginBottom:8 }}>
                  PREDICTED DEMAND
                </div>
                <div style={{
                  fontSize:72, fontWeight:900, color: C.accent, lineHeight:1,
                  textShadow:`0 0 40px ${C.accentDim}`
                }}>
                  {prediction.predicted_demand}
                </div>
                <div style={{ color: C.subtext, fontSize:16, marginTop:4 }}>meals</div>

                <div style={{ marginTop:20, display:"flex", justifyContent:"center", gap:10 }}>
                  <Tag color={riskConfig[prediction.waste_risk]?.color} bg={riskConfig[prediction.waste_risk]?.bg}>
                    {prediction.waste_risk} Waste Risk
                  </Tag>
                  <Tag color={C.cyan} bg="rgba(34,211,238,0.12)">
                    {Math.round(prediction.confidence * 100)}% Confidence
                  </Tag>
                </div>

                <div style={{
                  marginTop:20, padding:"12px 16px", borderRadius:10,
                  background: C.accentDim, border:`1px solid rgba(245,158,11,0.2)`,
                  color: C.subtext, fontSize:13, lineHeight:1.6, textAlign:"left"
                }}>
                  💡 {prediction.insight}
                </div>
              </Card>

              {/* Inventory suggestions */}
              <Card>
                <div style={{ color: C.text, fontWeight:700, fontSize:14, marginBottom:16 }}>
                  📦 Inventory Suggestions
                </div>
                <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:10 }}>
                  {Object.entries(prediction.inventory).map(([item, qty]) => (
                    <div key={item} style={{
                      padding:"12px 14px", borderRadius:10,
                      background: C.surface, border:`1px solid ${C.border}`
                    }}>
                      <div style={{ color: C.muted, fontSize:11 }}>{item}</div>
                      <div style={{ color: C.cyan, fontWeight:700, fontSize:20 }}>{qty}</div>
                    </div>
                  ))}
                </div>
              </Card>
            </>
          ) : (
            <Card style={{ display:"flex", alignItems:"center", justifyContent:"center",
              minHeight:300, flexDirection:"column", gap:16
            }}>
              <div style={{ fontSize:48, opacity:0.3 }}>🤖</div>
              <div style={{ color: C.muted, fontSize:14, textAlign:"center", lineHeight:1.6 }}>
                Configure parameters on the left<br/>and click Predict to get your<br/>AI-powered forecast
              </div>
            </Card>
          )}
        </div>
      </div>
    </div>
  );

  // ── FORECAST TAB ───────────────────────────────────────────────────────────
  const ForecastTab = () => {
    const data = weeklyData || [
      { day:"Mon", Breakfast:128, Lunch:285, Dinner:195 },
      { day:"Tue", Breakfast:122, Lunch:275, Dinner:188 },
      { day:"Wed", Breakfast:135, Lunch:298, Dinner:202 },
      { day:"Thu", Breakfast:118, Lunch:268, Dinner:185 },
      { day:"Fri", Breakfast:148, Lunch:342, Dinner:228 },
      { day:"Sat", Breakfast:82,  Lunch:168, Dinner:132 },
      { day:"Sun", Breakfast:75,  Lunch:155, Dinner:120 },
    ];

    const totals = data.map(d => ({ day: d.day, total: d.Breakfast + d.Lunch + d.Dinner }));

    return (
      <div style={{ padding:"24px 28px", display:"flex", flexDirection:"column", gap:20 }}>
        <Card>
          <div style={{ color: C.text, fontWeight:700, fontSize:15, marginBottom:4 }}>
            📅 Weekly Meal Forecast
          </div>
          <div style={{ color: C.muted, fontSize:12, marginBottom:20 }}>
            {weeklyData ? "AI-generated forecast based on your last prediction" : "Default weekly estimate — run a prediction to update"}
          </div>
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={data} margin={{ top:5, right:10, left:-20, bottom:0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={C.border} />
              <XAxis dataKey="day" stroke={C.muted} tick={{ fontSize:12 }} />
              <YAxis stroke={C.muted} tick={{ fontSize:12 }} />
              <Tooltip content={<CustomTooltip/>} />
              <Bar dataKey="Breakfast" fill={C.purple}  radius={[4,4,0,0]} />
              <Bar dataKey="Lunch"     fill={C.cyan}    radius={[4,4,0,0]} />
              <Bar dataKey="Dinner"    fill={C.accent}  radius={[4,4,0,0]} />
              <Legend wrapperStyle={{ fontSize:12, color: C.subtext }} />
            </BarChart>
          </ResponsiveContainer>
        </Card>

        <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:20 }}>
          {/* Total per day */}
          <Card>
            <div style={{ color: C.text, fontWeight:700, fontSize:15, marginBottom:20 }}>
              Daily Total Load
            </div>
            <div style={{ display:"flex", flexDirection:"column", gap:10 }}>
              {totals.map(({ day, total }) => {
                const max = Math.max(...totals.map(t => t.total));
                const pct = (total / max) * 100;
                return (
                  <div key={day}>
                    <div style={{ display:"flex", justifyContent:"space-between", marginBottom:5 }}>
                      <span style={{ color: C.subtext, fontSize:13 }}>{day}</span>
                      <span style={{ color: C.text, fontWeight:600, fontSize:13 }}>{total} meals</span>
                    </div>
                    <div style={{ height:6, borderRadius:99, background: C.border }}>
                      <div style={{
                        height:"100%", borderRadius:99, width:`${pct}%`,
                        background: pct>85 ? C.red : pct>65 ? C.accent : C.green,
                        transition:"width 0.6s ease"
                      }}/>
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>

          {/* Peak times */}
          <Card>
            <div style={{ color: C.text, fontWeight:700, fontSize:15, marginBottom:20 }}>
              Peak Demand Summary
            </div>
            {[
              { label:"Busiest Day",    value: totals.reduce((m,d) => d.total>m.total?d:m).day, color: C.red },
              { label:"Quietest Day",   value: totals.reduce((m,d) => d.total<m.total?d:m).day, color: C.green },
              { label:"Peak Meal Time", value: "Lunch",     color: C.cyan },
              { label:"Weekly Total",   value: `${totals.reduce((s,d) => s+d.total,0)} meals`, color: C.accent },
              { label:"Daily Average",  value: `${Math.round(totals.reduce((s,d) => s+d.total,0)/7)} meals`, color: C.purple },
            ].map(({ label, value, color }) => (
              <div key={label} style={{
                display:"flex", justifyContent:"space-between", alignItems:"center",
                padding:"10px 0", borderBottom:`1px solid ${C.border}`
              }}>
                <span style={{ color: C.muted, fontSize:13 }}>{label}</span>
                <span style={{ color, fontWeight:700, fontSize:14 }}>{value}</span>
              </div>
            ))}
          </Card>
        </div>
      </div>
    );
  };

  // ── ANALYTICS TAB ──────────────────────────────────────────────────────────
  const AnalyticsTab = () => {
    const radarData = [
      { metric:"Accuracy",    value:92 },
      { metric:"Coverage",    value:87 },
      { metric:"Timeliness",  value:95 },
      { metric:"Efficiency",  value:78 },
      { metric:"Reliability", value:89 },
    ];

    const mealDist = [
      { meal:"Breakfast", count:38, color: C.purple },
      { meal:"Lunch",     count:47, color: C.cyan   },
      { meal:"Dinner",    count:15, color: C.accent  },
    ];

    return (
      <div style={{ padding:"24px 28px", display:"flex", flexDirection:"column", gap:20 }}>
        {/* KPI row */}
        <div style={{ display:"grid", gridTemplateColumns:"repeat(4,1fr)", gap:16 }}>
          {[
            { label:"Model Accuracy",    value:"91.4%",  icon:"🎯", color: C.green  },
            { label:"Predictions Made",  value:"1,247",  icon:"🤖", color: C.cyan   },
            { label:"Avg Error (MAE)",   value:"18 meals",icon:"📐", color: C.accent },
            { label:"Data Records",      value:"2,190",  icon:"🗃️", color: C.purple },
          ].map(k => (
            <Card key={k.label} style={{ padding:"18px 20px" }}>
              <div style={{ display:"flex", gap:10, alignItems:"center" }}>
                <div style={{ fontSize:24 }}>{k.icon}</div>
                <div>
                  <div style={{ color: k.color, fontSize:22, fontWeight:800 }}>{k.value}</div>
                  <div style={{ color: C.muted, fontSize:11 }}>{k.label}</div>
                </div>
              </div>
            </Card>
          ))}
        </div>

        <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:20 }}>
          {/* Radar */}
          <Card>
            <div style={{ color: C.text, fontWeight:700, fontSize:15, marginBottom:20 }}>
              Model Performance Radar
            </div>
            <ResponsiveContainer width="100%" height={260}>
              <RadarChart data={radarData}>
                <PolarGrid stroke={C.border} />
                <PolarAngleAxis dataKey="metric" tick={{ fill: C.muted, fontSize:12 }} />
                <Radar dataKey="value" stroke={C.accent} fill={C.accentDim} fillOpacity={0.6} />
              </RadarChart>
            </ResponsiveContainer>
          </Card>

          {/* Meal distribution */}
          <Card>
            <div style={{ color: C.text, fontWeight:700, fontSize:15, marginBottom:20 }}>
              Meal Time Distribution
            </div>
            {mealDist.map(({ meal, count, color }) => (
              <div key={meal} style={{ marginBottom:22 }}>
                <div style={{ display:"flex", justifyContent:"space-between", marginBottom:8 }}>
                  <span style={{ color: C.subtext, fontSize:14 }}>{meal}</span>
                  <span style={{ color, fontWeight:700, fontSize:14 }}>{count}%</span>
                </div>
                <div style={{ height:10, borderRadius:99, background: C.border }}>
                  <div style={{
                    height:"100%", borderRadius:99, width:`${count}%`,
                    background: `linear-gradient(90deg, ${color}, ${color}88)`,
                    transition:"width 0.8s ease"
                  }}/>
                </div>
              </div>
            ))}

            <Divider />

            <div style={{ color: C.text, fontWeight:700, fontSize:14, marginBottom:14 }}>
              Feature Importances (RF Model)
            </div>
            {[
              { feature:"Meal Time",    importance:0.42, color: C.cyan   },
              { feature:"Day of Week",  importance:0.28, color: C.accent },
              { feature:"Special Event",importance:0.18, color: C.red    },
              { feature:"Weather",      importance:0.12, color: C.purple },
            ].map(({ feature, importance, color }) => (
              <div key={feature} style={{ marginBottom:10 }}>
                <div style={{ display:"flex", justifyContent:"space-between", marginBottom:5 }}>
                  <span style={{ color: C.subtext, fontSize:12 }}>{feature}</span>
                  <span style={{ color, fontWeight:600, fontSize:12 }}>{(importance*100).toFixed(0)}%</span>
                </div>
                <div style={{ height:5, borderRadius:99, background: C.border }}>
                  <div style={{
                    height:"100%", borderRadius:99, width:`${importance*100}%`,
                    background: color, transition:"width 0.8s ease"
                  }}/>
                </div>
              </div>
            ))}
          </Card>
        </div>
      </div>
    );
  };

  // ── ADMIN TAB ──────────────────────────────────────────────────────────────
  const AdminTab = () => (
    <div style={{ padding:"24px 28px" }}>
      <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:20 }}>
        {/* Add data form */}
        <Card>
          <div style={{ color: C.text, fontWeight:700, fontSize:16, marginBottom:4 }}>
            ➕ Add Historical Record
          </div>
          <div style={{ color: C.muted, fontSize:12, marginBottom:24 }}>
            Submit actual demand data to improve model accuracy
          </div>

          {[
            { label:"Date",          key:"date",    type:"date",   options:null },
            { label:"Day of Week",   key:"day",     type:"select", options:["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"] },
            { label:"Meal Time",     key:"meal",    type:"select", options:["Breakfast","Lunch","Dinner"] },
            { label:"Weather",       key:"weather", type:"select", options:["Sunny","Cloudy","Rainy","Cold","Hot"] },
            { label:"Special Event", key:"event",   type:"select", options:["None","Holiday","Sports Day","Exam Week","Fest"] },
            { label:"Actual Orders", key:"orders",  type:"number", options:null },
          ].map(({ label, key, type, options }) => (
            <div key={key} style={{ marginBottom:16 }}>
              <label style={{ color: C.subtext, fontSize:11, letterSpacing:"0.08em", display:"block", marginBottom:8 }}>
                {label.toUpperCase()}
              </label>
              {type === "select" ? (
                <select value={newRecord[key]} onChange={e => setNewRecord(r => ({ ...r, [key]: e.target.value }))} style={{
                  width:"100%", padding:"11px 14px", borderRadius:10,
                  background: C.surface, border:`1px solid ${C.border}`,
                  color: C.text, fontSize:14, outline:"none", fontFamily:"inherit"
                }}>
                  {options.map(o => <option key={o} value={o}>{o}</option>)}
                </select>
              ) : (
                <input type={type} value={newRecord[key]}
                  onChange={e => setNewRecord(r => ({ ...r, [key]: e.target.value }))}
                  placeholder={type === "number" ? "e.g. 245" : ""}
                  style={{
                    width:"100%", padding:"11px 14px", borderRadius:10,
                    background: C.surface, border:`1px solid ${C.border}`,
                    color: C.text, fontSize:14, outline:"none",
                    fontFamily:"inherit", boxSizing:"border-box"
                  }}
                />
              )}
            </div>
          ))}

          <button onClick={handleSaveRecord} disabled={addingData} style={{
            width:"100%", padding:"13px", borderRadius:10, border:"none",
            background: recordSaved ? `rgba(16,185,129,0.2)` :
                        addingData  ? C.border :
                        `linear-gradient(135deg, ${C.cyan}, #0891B2)`,
            color: recordSaved ? C.green : addingData ? C.muted : "#000",
            fontSize:14, fontWeight:700, cursor: addingData ? "not-allowed" : "pointer",
            letterSpacing:"0.05em", transition:"all 0.3s", border: recordSaved ? `1px solid ${C.green}` : "none"
          }}>
            {recordSaved ? "✅  RECORD SAVED!" : addingData ? "SAVING..." : "💾  SAVE RECORD"}
          </button>
        </Card>

        {/* System info */}
        <div style={{ display:"flex", flexDirection:"column", gap:16 }}>
          <Card>
            <div style={{ color: C.text, fontWeight:700, fontSize:15, marginBottom:16 }}>
              🔧 System Configuration
            </div>
            {[
              { key:"ML Algorithm",      val:"Random Forest Regressor" },
              { key:"Estimators",        val:"200 trees" },
              { key:"Max Depth",         val:"12" },
              { key:"Training Records",  val:"2,000" },
              { key:"Feature Count",     val:"4 features" },
              { key:"Backend",           val:"Python Flask" },
              { key:"Database",          val:"MongoDB" },
              { key:"API Version",       val:"v1.0.0" },
            ].map(({ key, val }) => (
              <div key={key} style={{
                display:"flex", justifyContent:"space-between",
                padding:"9px 0", borderBottom:`1px solid ${C.border}`
              }}>
                <span style={{ color: C.muted, fontSize:13 }}>{key}</span>
                <span style={{ color: C.text, fontSize:13, fontWeight:600 }}>{val}</span>
              </div>
            ))}
          </Card>

          <Card style={{
            background: "linear-gradient(135deg, rgba(245,158,11,0.05), rgba(34,211,238,0.05))",
            border: `1px solid ${C.accent}30`
          }}>
            <div style={{ color: C.accent, fontWeight:700, fontSize:15, marginBottom:12 }}>
              🚀 Backend Setup Guide
            </div>
            {[
              "pip install -r requirements.txt",
              "python seed_db.py",
              "python train_model.py",
              "python app.py",
            ].map((cmd, i) => (
              <div key={i} style={{
                display:"flex", gap:10, alignItems:"center", marginBottom:8
              }}>
                <span style={{
                  width:20, height:20, borderRadius:"50%",
                  background: C.accentDim, color: C.accent,
                  display:"flex", alignItems:"center", justifyContent:"center",
                  fontSize:11, fontWeight:700, flexShrink:0
                }}>{i+1}</span>
                <code style={{
                  background: C.surface, border:`1px solid ${C.border}`,
                  padding:"5px 10px", borderRadius:7,
                  color: C.cyan, fontSize:12, flex:1
                }}>{cmd}</code>
              </div>
            ))}
          </Card>
        </div>
      </div>
    </div>
  );

  // ── TAB CONTENT MAP ────────────────────────────────────────────────────────
  const tabContent = {
    dashboard: <DashboardTab />,
    predict:   <PredictTab />,
    forecast:  <ForecastTab />,
    analytics: <AnalyticsTab />,
    admin:     <AdminTab />,
  };

  return (
    <div style={{
      display:"flex", minHeight:"100vh", background: C.bg,
      fontFamily:"'DM Mono', 'Courier New', monospace", color: C.text
    }}>
      <style>{`
        * { box-sizing: border-box; margin: 0; padding: 0; }
        ::-webkit-scrollbar { width: 6px; }
        ::-webkit-scrollbar-track { background: ${C.bg}; }
        ::-webkit-scrollbar-thumb { background: ${C.border}; border-radius: 3px; }
        select option { background: ${C.card}; }
        @keyframes pulse { 0%,100%{opacity:1} 50%{opacity:0.5} }
        @keyframes fadeIn { from{opacity:0;transform:translateY(8px)} to{opacity:1;transform:translateY(0)} }
      `}</style>

      <Sidebar />

      <div style={{ flex:1, display:"flex", flexDirection:"column", overflow:"auto" }}>
        <TopBar />
        <div style={{ flex:1, overflow:"auto", animation:"fadeIn 0.3s ease" }}>
          {tabContent[activeTab]}
        </div>
      </div>
    </div>
  );
}
