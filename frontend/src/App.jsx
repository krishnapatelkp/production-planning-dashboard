import React, { useState, useEffect } from "react";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000/api";
const el = React.createElement;

export default function App() {
  const [token, setToken] = useState(localStorage.getItem("prod_token") || "");
  const [user, setUser] = useState(JSON.parse(localStorage.getItem("prod_user") || "null"));
  const [isRegister, setIsRegister] = useState(false);
  const [authForm, setAuthForm] = useState({ name: "", email: "", password: "", role: "planner" });
  const [error, setError] = useState("");
  const [activeTab, setActiveTab] = useState("schedule");
  const [machines, setMachines] = useState([]);
  const [parts, setParts] = useState([]);
  const [plans, setPlans] = useState([]);
  const [efficiency, setEfficiency] = useState({
    summary: { total_jobs: 0, total_target: 0, total_produced: 0, total_rejected: 0 },
    machineBreakdown: [],
  });
  const [machForm, setMachForm] = useState({ machine_code: "", machine_name: "", department: "CNC Machining", status: "Operational" });
  const [partForm, setPartForm] = useState({ part_number: "", part_name: "", material: "SS-304", dimensions: "", tolerance: "±0.05mm", cycle_time_mins: 5 });
  const [planForm, setPlanForm] = useState({ plan_date: new Date().toISOString().split("T")[0], shift: "Shift A (Morning)", machine_id: "", part_id: "", target_qty: 100 });
  const [logModal, setLogModal] = useState({ open: false, plan: null, produced_qty: 0, rejected_qty: 0, status: "In Progress" });

  const headers = { "Content-Type": "application/json", Authorization: "Bearer " + token };

  const fetchAll = async () => {
    if (!token) return;
    try {
      const [machRes, partRes, planRes, effRes] = await Promise.all([
        fetch(API_URL + "/machines", { headers }),
        fetch(API_URL + "/parts", { headers }),
        fetch(API_URL + "/plans", { headers }),
        fetch(API_URL + "/reports/efficiency", { headers }),
      ]);
      if (machRes.status === 401) return handleLogout();
      setMachines(await machRes.json());
      setParts(await partRes.json());
      setPlans(await planRes.json());
      setEfficiency(await effRes.json());
    } catch (err) {
      setError("Cannot connect to backend. Ensure backend is running and Port 5000 is Public.");
    }
  };

  useEffect(() => { fetchAll(); }, [token]);
  const handleAuth = async (e) => {
    e.preventDefault();
    setError("");
    try {
      const res = await fetch(API_URL + (isRegister ? "/auth/register" : "/auth/login"), {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(authForm),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Authentication failed");
      if (isRegister) { setIsRegister(false); alert("Account created! Please log in."); }
      else { localStorage.setItem("prod_token", data.token); localStorage.setItem("prod_user", JSON.stringify(data.user)); setToken(data.token); setUser(data.user); }
    } catch (err) { setError(err.message); }
  };

  const handleLogout = () => { localStorage.removeItem("prod_token"); localStorage.removeItem("prod_user"); setToken(""); setUser(null); };

  const handleAddMachine = async (e) => {
    e.preventDefault(); setError("");
    try {
      const res = await fetch(API_URL + "/machines", { method: "POST", headers, body: JSON.stringify(machForm) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setMachForm({ machine_code: "", machine_name: "", department: "CNC Machining", status: "Operational" }); fetchAll();
    } catch (err) { setError(err.message); }
  };

  const toggleMachineStatus = async (m) => {
    const nextStatus = m.status === "Operational" ? "Maintenance" : "Operational";
    await fetch(API_URL + "/machines/" + m.id + "/status", { method: "PATCH", headers, body: JSON.stringify({ status: nextStatus }) });
    fetchAll();
  };

  const handleAddPart = async (e) => {
    e.preventDefault(); setError("");
    try {
      const res = await fetch(API_URL + "/parts", { method: "POST", headers, body: JSON.stringify(partForm) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setPartForm({ part_number: "", part_name: "", material: "SS-304", dimensions: "", tolerance: "±0.05mm", cycle_time_mins: 5 }); fetchAll();
    } catch (err) { setError(err.message); }
  };

  const handleCreatePlan = async (e) => {
    e.preventDefault(); setError("");
    try {
      const res = await fetch(API_URL + "/plans", { method: "POST", headers, body: JSON.stringify(planForm) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setPlanForm({ ...planForm, target_qty: 100 }); fetchAll();
    } catch (err) { setError(err.message); }
  };

  const handleLogOutput = async (e) => {
    e.preventDefault(); setError("");
    try {
      const res = await fetch(API_URL + "/plans/" + logModal.plan.id + "/log", {
        method: "PATCH", headers, body: JSON.stringify({ produced_qty: logModal.produced_qty, rejected_qty: logModal.rejected_qty, status: logModal.status }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setLogModal({ open: false, plan: null, produced_qty: 0, rejected_qty: 0, status: "In Progress" }); fetchAll();
    } catch (err) { setError(err.message); }
  };
  const totalTarget = Number(efficiency.summary?.total_target || 0);
  const totalProduced = Number(efficiency.summary?.total_produced || 0);
  const totalRejected = Number(efficiency.summary?.total_rejected || 0);
  const overallEfficiency = totalTarget > 0 ? ((totalProduced / totalTarget) * 100).toFixed(1) : "0.0";
  const qualityYield = totalProduced + totalRejected > 0 ? ((totalProduced / (totalProduced + totalRejected)) * 100).toFixed(1) : "100.0";

  if (!token) {
    return el("div", { style: styles.authWrap },
      el("div", { style: styles.authCard },
        el("h2", { style: { margin: "0 0 6px" } }, "ProdPlan MES"),
        el("p", { style: { color: "#64748b", marginBottom: 18 } }, isRegister ? "Create Planner Account" : "Sign in to Shop-Floor Control"),
        error && el("div", { style: styles.errBox }, error),
        el("form", { onSubmit: handleAuth, style: styles.stack },
          isRegister && el("input", { style: styles.input, placeholder: "Full Name", required: true, value: authForm.name, onChange: (e) => setAuthForm({ ...authForm, name: e.target.value }) }),
          el("input", { style: styles.input, type: "email", placeholder: "Email Address", required: true, value: authForm.email, onChange: (e) => setAuthForm({ ...authForm, email: e.target.value }) }),
          el("input", { style: styles.input, type: "password", placeholder: "Password", required: true, value: authForm.password, onChange: (e) => setAuthForm({ ...authForm, password: e.target.value }) }),
          isRegister && el("select", { style: styles.input, value: authForm.role, onChange: (e) => setAuthForm({ ...authForm, role: e.target.value }) },
            el("option", { value: "planner" }, "Production Planner"),
            el("option", { value: "supervisor" }, "Shift Supervisor")
          ),
          el("button", { style: styles.primaryBtn, type: "submit" }, isRegister ? "Register" : "Login")
        ),
        el("p", { style: { marginTop: 14, fontSize: 14, textAlign: "center" } },
          isRegister ? "Already have an account? " : "New planner? ",
          el("span", { style: styles.link, onClick: () => setIsRegister(!isRegister) }, isRegister ? "Login" : "Register")
        )
      )
    );
  }

  return el("div", { style: styles.page },
    el("header", { style: styles.navbar },
      el("h2", { style: { margin: 0 } }, "ProdPlan — Shop-Floor Production Planning"),
      el("div", { style: { display: "flex", alignItems: "center", gap: 16 } },
        el("span", null, user?.name + " (" + user?.role + ")"),
        el("button", { style: styles.secBtn, onClick: handleLogout }, "Logout")
      )
    ),
    el("main", { style: styles.container },
      error && el("div", { style: styles.errBox }, error),
      el("div", { style: styles.kpiGrid },
        el("div", { style: styles.kpiCard }, el("span", { style: styles.kpiLabel }, "Planned vs Produced"), el("h2", { style: styles.kpiVal }, totalProduced.toLocaleString() + " / " + totalTarget.toLocaleString())),
        el("div", { style: { ...styles.kpiCard, borderLeft: "4px solid #2563eb" } }, el("span", { style: styles.kpiLabel }, "Line Efficiency"), el("h2", { style: { ...styles.kpiVal, color: "#2563eb" } }, overallEfficiency + "%")),
        el("div", { style: { ...styles.kpiCard, borderLeft: "4px solid #16a34a" } }, el("span", { style: styles.kpiLabel }, "First-Pass Quality Yield"), el("h2", { style: { ...styles.kpiVal, color: "#16a34a" } }, qualityYield + "%")),
        el("div", { style: { ...styles.kpiCard, borderLeft: "4px solid #ef4444" } }, el("span", { style: styles.kpiLabel }, "Total Scrap / Rejected"), el("h2", { style: { ...styles.kpiVal, color: "#ef4444" } }, totalRejected.toLocaleString() + " pcs"))
      ),
      el("div", { style: styles.tabs },
        el("button", { style: activeTab === "schedule" ? styles.activeTab : styles.tab, onClick: () => setActiveTab("schedule") }, "Daily Schedule (" + plans.length + ")"),
        el("button", { style: activeTab === "machines" ? styles.activeTab : styles.tab, onClick: () => setActiveTab("machines") }, "Machines (" + machines.length + ")"),
        el("button", { style: activeTab === "parts" ? styles.activeTab : styles.tab, onClick: () => setActiveTab("parts") }, "Parts & Dimensions (" + parts.length + ")"),
        el("button", { style: activeTab === "reports" ? styles.activeTab : styles.tab, onClick: () => setActiveTab("reports") }, "Efficiency Report")
      ),
      activeTab === "schedule" && el(React.Fragment, null,
        el("form", { onSubmit: handleCreatePlan, style: styles.card },
          el("h3", { style: { marginTop: 0 } }, "+ Schedule Machine Production Run"),
          el("div", { style: styles.rowGrid },
            el("input", { style: styles.input, type: "date", required: true, value: planForm.plan_date, onChange: (e) => setPlanForm({ ...planForm, plan_date: e.target.value }) }),
            el("select", { style: styles.input, value: planForm.shift, onChange: (e) => setPlanForm({ ...planForm, shift: e.target.value }) }, el("option", null, "Shift A (Morning)"), el("option", null, "Shift B (Afternoon)"), el("option", null, "Shift C (Night)")),
            el("select", { style: styles.input, required: true, value: planForm.machine_id, onChange: (e) => setPlanForm({ ...planForm, machine_id: e.target.value }) }, el("option", { value: "" }, "-- Select Machine --"), machines.map((m) => el("option", { key: m.id, value: m.id }, m.machine_code + " - " + m.machine_name + " (" + m.status + ")"))),
            el("select", { style: styles.input, required: true, value: planForm.part_id, onChange: (e) => setPlanForm({ ...planForm, part_id: e.target.value }) }, el("option", { value: "" }, "-- Select Part --"), parts.map((pt) => el("option", { key: pt.id, value: pt.id }, pt.part_number + " - " + pt.part_name + " [" + pt.dimensions + "]"))),
            el("input", { style: styles.input, type: "number", min: "1", required: true, placeholder: "Target Qty", value: planForm.target_qty, onChange: (e) => setPlanForm({ ...planForm, target_qty: e.target.value }) }),
            el("button", { style: styles.primaryBtn, type: "submit" }, "Assign Plan")
          )
        ),
        el("div", { style: styles.tableWrap },
          el("table", { style: styles.table },
            el("thead", null, el("tr", { style: styles.thRow }, ["Date & Shift", "Machine", "Part & Dimensions", "Target", "Produced / Scrap", "Efficiency", "Status", "Action"].map((h) => el("th", { key: h, style: styles.th }, h)))),
            el("tbody", null, plans.map((p) => {
              const eff = p.target_qty > 0 ? ((p.produced_qty / p.target_qty) * 100).toFixed(0) : 0;
              return el("tr", { key: p.id, style: styles.tr },
                el("td", { style: styles.td }, new Date(p.plan_date).toLocaleDateString(), el("br"), el("small", { style: { color: "#64748b" } }, p.shift)),
                el("td", { style: styles.td }, el("code", null, p.machine_code), " - " + p.machine_name),
                el("td", { style: styles.td }, el("strong", null, p.part_number), " - " + p.part_name, el("br"), el("small", { style: { color: "#2563eb" } }, p.dimensions + " (" + p.tolerance + ")")),
                el("td", { style: styles.td }, el("strong", null, p.target_qty)),
                el("td", { style: styles.td }, el("span", { style: { color: "#16a34a", fontWeight: 600 } }, p.produced_qty), " / ", el("span", { style: { color: "#ef4444" } }, p.rejected_qty)),
                el("td", { style: styles.td }, el("strong", null, eff + "%")),
                el("td", { style: styles.td }, el("span", { style: p.status === "Completed" ? styles.badgeOk : styles.badgeWarn }, p.status)),
                el("td", { style: styles.td }, el("button", { style: styles.logBtn, onClick: () => setLogModal({ open: true, plan: p, produced_qty: p.produced_qty, rejected_qty: p.rejected_qty, status: p.status }) }, "Log Output"))
              );
            }))
          )
        )
      ),
      activeTab === "machines" && el(React.Fragment, null,
        el("form", { onSubmit: handleAddMachine, style: styles.card },
          el("h3", { style: { marginTop: 0 } }, "+ Register Shop-Floor Machine"),
          el("div", { style: styles.rowGrid },
            el("input", { style: styles.input, placeholder: "Machine Code (e.g. CNC-01)", required: true, value: machForm.machine_code, onChange: (e) => setMachForm({ ...machForm, machine_code: e.target.value }) }),
            el("input", { style: styles.input, placeholder: "Machine Name (e.g. Haas VF-2)", required: true, value: machForm.machine_name, onChange: (e) => setMachForm({ ...machForm, machine_name: e.target.value }) }),
            el("input", { style: styles.input, placeholder: "Department (e.g. Milling, Press)", value: machForm.department, onChange: (e) => setMachForm({ ...machForm, department: e.target.value }) }),
            el("select", { style: styles.input, value: machForm.status, onChange: (e) => setMachForm({ ...machForm, status: e.target.value }) }, el("option", { value: "Operational" }, "Operational"), el("option", { value: "Maintenance" }, "Maintenance")),
            el("button", { style: styles.primaryBtn, type: "submit" }, "Add Machine")
          )
        ),
        el("div", { style: styles.tableWrap },
          el("table", { style: styles.table },
            el("thead", null, el("tr", { style: styles.thRow }, ["Code", "Machine Name", "Department", "Status", "Toggle Status"].map((h) => el("th", { key: h, style: styles.th }, h)))),
            el("tbody", null, machines.map((m) => el("tr", { key: m.id, style: styles.tr },
              el("td", { style: styles.td }, el("code", null, m.machine_code)),
              el("td", { style: styles.td }, el("strong", null, m.machine_name)),
              el("td", { style: styles.td }, m.department),
              el("td", { style: styles.td }, el("span", { style: m.status === "Operational" ? styles.badgeOk : styles.badgeDanger }, m.status)),
              el("td", { style: styles.td }, el("button", { style: styles.secBtn, onClick: () => toggleMachineStatus(m) }, "Switch Status"))
            )))
          )
        )
      ),
      activeTab === "parts" && el(React.Fragment, null,
        el("form", { onSubmit: handleAddPart, style: styles.card },
          el("h3", { style: { marginTop: 0 } }, "+ Add Part Specification & Dimensions"),
          el("div", { style: styles.rowGrid },
            el("input", { style: styles.input, placeholder: "Part # (e.g. PT-402)", required: true, value: partForm.part_number, onChange: (e) => setPartForm({ ...partForm, part_number: e.target.value }) }),
            el("input", { style: styles.input, placeholder: "Part Name (e.g. Shaft Housing)", required: true, value: partForm.part_name, onChange: (e) => setPartForm({ ...partForm, part_name: e.target.value }) }),
            el("input", { style: styles.input, placeholder: "Material (e.g. SS-304)", value: partForm.material, onChange: (e) => setPartForm({ ...partForm, material: e.target.value }) }),
            el("input", { style: styles.input, placeholder: "Dimensions (e.g. 120x45x12 mm)", required: true, value: partForm.dimensions, onChange: (e) => setPartForm({ ...partForm, dimensions: e.target.value }) }),
            el("input", { style: styles.input, placeholder: "Tolerance (e.g. ±0.05mm)", value: partForm.tolerance, onChange: (e) => setPartForm({ ...partForm, tolerance: e.target.value }) }),
            el("input", { style: styles.input, type: "number", step: "0.1", placeholder: "Cycle Time (mins)", value: partForm.cycle_time_mins, onChange: (e) => setPartForm({ ...partForm, cycle_time_mins: e.target.value }) }),
            el("button", { style: styles.primaryBtn, type: "submit" }, "Save Part")
          )
        ),
        el("div", { style: styles.tableWrap },
          el("table", { style: styles.table },
            el("thead", null, el("tr", { style: styles.thRow }, ["Part #", "Part Name", "Material", "Dimensions", "Tolerance", "Cycle Time"].map((h) => el("th", { key: h, style: styles.th }, h)))),
            el("tbody", null, parts.map((pt) => el("tr", { key: pt.id, style: styles.tr },
              el("td", { style: styles.td }, el("code", null, pt.part_number)),
              el("td", { style: styles.td }, el("strong", null, pt.part_name)),
              el("td", { style: styles.td }, pt.material || "-"),
              el("td", { style: styles.td }, el("strong", null, pt.dimensions)),
              el("td", { style: styles.td }, pt.tolerance),
              el("td", { style: styles.td }, pt.cycle_time_mins + " mins")
            )))
          )
        )
      ),
      activeTab === "reports" && el("div", { style: styles.tableWrap },
        el("table", { style: styles.table },
          el("thead", null, el("tr", { style: styles.thRow }, ["Machine Code", "Machine Name", "Current Status", "Total Target", "Total Produced", "Rejected", "Machine Efficiency"].map((h) => el("th", { key: h, style: styles.th }, h)))),
          el("tbody", null, (efficiency.machineBreakdown || []).map((mb, i) => {
            const mEff = Number(mb.target_qty) > 0 ? ((Number(mb.produced_qty) / Number(mb.target_qty)) * 100).toFixed(1) : "0.0";
            return el("tr", { key: i, style: styles.tr },
              el("td", { style: styles.td }, el("code", null, mb.machine_code)),
              el("td", { style: styles.td }, el("strong", null, mb.machine_name)),
              el("td", { style: styles.td }, el("span", { style: mb.status === "Operational" ? styles.badgeOk : styles.badgeDanger }, mb.status)),
              el("td", { style: styles.td }, mb.target_qty),
              el("td", { style: styles.td }, mb.produced_qty),
              el("td", { style: styles.td }, mb.rejected_qty),
              el("td", { style: styles.td }, el("strong", null, mEff + "%"))
            );
          }))
        )
      )
    ),
    el("footer", { style: { textAlign: "center", padding: "24px 16px", marginTop: "40px", borderTop: "1px solid #e2e8f0", color: "#64748b", fontSize: "13px" } },
      "Built by ", el("strong", { style: { color: "#0f172a" } }, "Krishna Kumar Patel"), " • ",
      el("a", { href: "https://github.com", target: "_blank", rel: "noopener noreferrer", style: { color: "#2563eb", textDecoration: "none", fontWeight: 500 } }, "GitHub (@krishnapatelkp)")
    ),
    logModal.open && el("div", { style: styles.overlay },
      el("div", { style: styles.modal },
        el("h3", { style: { marginTop: 0 } }, "Log Shift Output — " + logModal.plan?.machine_code),
        el("p", { style: { color: "#64748b", fontSize: 13 } }, "Part: " + logModal.plan?.part_number + " (" + logModal.plan?.dimensions + ") • Target: " + logModal.plan?.target_qty + " pcs"),
        el("form", { onSubmit: handleLogOutput, style: styles.stack },
          el("label", { style: { fontSize: 13, fontWeight: 600 } }, "Good Units Produced"),
          el("input", { style: styles.input, type: "number", min: "0", required: true, value: logModal.produced_qty, onChange: (e) => setLogModal({ ...logModal, produced_qty: e.target.value }) }),
          el("label", { style: { fontSize: 13, fontWeight: 600 } }, "Rejected / Scrap Units"),
          el("input", { style: styles.input, type: "number", min: "0", required: true, value: logModal.rejected_qty, onChange: (e) => setLogModal({ ...logModal, rejected_qty: e.target.value }) }),
          el("label", { style: { fontSize: 13, fontWeight: 600 } }, "Run Status"),
          el("select", { style: styles.input, value: logModal.status, onChange: (e) => setLogModal({ ...logModal, status: e.target.value }) }, el("option", { value: "Scheduled" }, "Scheduled"), el("option", { value: "In Progress" }, "In Progress"), el("option", { value: "Completed" }, "Completed")),
          el("div", { style: { display: "flex", gap: 10, marginTop: 6 } }, el("button", { style: styles.primaryBtn, type: "submit" }, "Update Output"), el("button", { style: styles.secBtn, type: "button", onClick: () => setLogModal({ ...logModal, open: false }) }, "Cancel"))
        )
      )
    )
  );
}

const styles = {
  page: { fontFamily: "system-ui, sans-serif", background: "#f8fafc", minHeight: "100vh", color: "#0f172a" },
  navbar: { background: "#0f172a", color: "#fff", padding: "16px 32px", display: "flex", justifyContent: "space-between", alignItems: "center" },
  container: { maxWidth: 1140, margin: "0 auto", padding: "24px 16px" },
  authWrap: { display: "flex", justifyContent: "center", alignItems: "center", minHeight: "100vh", background: "#f1f5f9", fontFamily: "system-ui, sans-serif" },
  authCard: { background: "#fff", padding: 32, borderRadius: 12, boxShadow: "0 4px 12px rgba(0,0,0,0.08)", width: 360 },
  stack: { display: "flex", flexDirection: "column", gap: 10 },
  rowGrid: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 10 },
  input: { padding: "10px 12px", borderRadius: 6, border: "1px solid #cbd5e1", fontSize: 14 },
  primaryBtn: { background: "#2563eb", color: "#fff", border: "none", padding: "10px 16px", borderRadius: 6, cursor: "pointer", fontWeight: 600 },
  secBtn: { background: "#475569", color: "#fff", border: "none", padding: "8px 14px", borderRadius: 6, cursor: "pointer", fontSize: 13 },
  logBtn: { background: "#0284c7", color: "#fff", border: "none", padding: "6px 12px", borderRadius: 4, cursor: "pointer", fontSize: 12, fontWeight: 600 },
  link: { color: "#2563eb", cursor: "pointer", fontWeight: 600 },
  errBox: { background: "#fee2e2", color: "#b91c1c", padding: 12, borderRadius: 6, marginBottom: 16, fontSize: 14 },
  kpiGrid: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 16, marginBottom: 20 },
  kpiCard: { background: "#fff", padding: 20, borderRadius: 10, boxShadow: "0 1px 3px rgba(0,0,0,0.08)" },
  kpiLabel: { fontSize: 12, color: "#64748b", textTransform: "uppercase", fontWeight: 600 },
  kpiVal: { margin: "8px 0 0", fontSize: 24 },
  tabs: { display: "flex", gap: 8, marginBottom: 16, flexWrap: "wrap" },
  tab: { padding: "8px 16px", border: "1px solid #cbd5e1", background: "#fff", borderRadius: 6, cursor: "pointer" },
  activeTab: { padding: "8px 16px", border: "1px solid #2563eb", background: "#2563eb", color: "#fff", borderRadius: 6, cursor: "pointer", fontWeight: 600 },
  card: { background: "#fff", padding: 20, borderRadius: 10, marginBottom: 20, boxShadow: "0 1px 3px rgba(0,0,0,0.08)" },
  tableWrap: { background: "#fff", borderRadius: 10, overflowX: "auto", boxShadow: "0 1px 3px rgba(0,0,0,0.08)" },
  table: { width: "100%", borderCollapse: "collapse", textAlign: "left" },
  thRow: { background: "#f1f5f9", borderBottom: "1px solid #e2e8f0" },
  th: { padding: "12px 16px", fontSize: 13, color: "#475569" },
  tr: { borderBottom: "1px solid #f1f5f9" },
  td: { padding: "12px 16px", fontSize: 14 },
  badgeOk: { background: "#dcfce7", color: "#166534", padding: "4px 10px", borderRadius: 99, fontSize: 12, fontWeight: 600 },
  badgeWarn: { background: "#fef3c7", color: "#92400e", padding: "4px 10px", borderRadius: 99, fontSize: 12, fontWeight: 600 },
  badgeDanger: { background: "#fee2e2", color: "#991b1b", padding: "4px 10px", borderRadius: 99, fontSize: 12, fontWeight: 600 },
  overlay: { position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", display: "flex", justifyContent: "center", alignItems: "center" },
  modal: { background: "#fff", padding: 24, borderRadius: 12, width: 380 },
};
