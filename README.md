# ProdPlan — Shop-Floor Production Planning & Efficiency Dashboard

🔗 **Live Demo:** [https://vercel.app](https://production-planning-dashboard.vercel.app/)  
*(Note: Hosted on Render's free tier—please allow ~30 seconds for the backend server to wake up on the initial login request.)*

A full-stack Manufacturing Execution & Production Planning Dashboard built with **React**, **Node.js**, **Express**, and **PostgreSQL**. Engineered from real-world manufacturing operations experience to digitize machine-wise daily scheduling, part dimension specifications, shift output logging, and efficiency/yield reporting.

## Key Features
* **Machine Master & Maintenance Guardrails:** Tracks shop-floor machines (`Operational` vs. `Maintenance`) and blocks scheduling runs on machines undergoing maintenance.
* **Engineering Part Specifications:** Stores part numbers, material grades (`SS-304`, `Al-6061`), critical dimensions, tolerances (`±0.05mm`), and standard cycle times.
* **Machine-Wise Daily & Shift Scheduling:** Assigns daily production targets across shifts (`Shift A`, `Shift B`, `Shift C`) and tracks real-time progress.
* **Live Output, Scrap & Efficiency Analytics:** Calculates **Line Efficiency %** (`Produced / Target`) and **First-Pass Quality Yield %** per shift and per machine.
