const express = require('express');
const cors = require('cors');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
require('dotenv').config();
const pool = require('./db');
const auth = require('./authMiddleware');

const app = express();
app.use(cors());
app.use(express.json());

// 1. Auth: Register & Login
app.post('/api/auth/register', async (req, res) => {
  const { name, email, password, role } = req.body;
  try {
    const hash = await bcrypt.hash(password, 10);
    const result = await pool.query(
      'INSERT INTO users (name, email, password_hash, role) VALUES ($1, $2, $3, $4) RETURNING id, name, email, role',
      [name, email, hash, role || 'planner']
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body;
  try {
    const result = await pool.query('SELECT * FROM users WHERE email = $1', [email]);
    const user = result.rows[0];
    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }
    const token = jwt.sign({ id: user.id, name: user.name, role: user.role }, process.env.JWT_SECRET, { expiresIn: '1d' });
    res.json({
      token,
      user: { id: user.id, name: user.name, email: user.email, role: user.role },
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 2. Machine Master
app.get('/api/machines', auth, async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM machines WHERE user_id = $1 ORDER BY id ASC', [req.user.id]);
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/machines', auth, async (req, res) => {
  const { machine_code, machine_name, department, status } = req.body;
  try {
    const result = await pool.query(
      'INSERT INTO machines (user_id, machine_code, machine_name, department, status) VALUES ($1, $2, $3, $4, $5) RETURNING *',
      [req.user.id, machine_code, machine_name, department || 'Production', status || 'Operational']
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.patch('/api/machines/:id/status', auth, async (req, res) => {
  const { status } = req.body;
  try {
    const result = await pool.query(
      'UPDATE machines SET status = $1 WHERE id = $2 AND user_id = $3 RETURNING *',
      [status, req.params.id, req.user.id]
    );
    res.json(result.rows[0]);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// 3. Part Master (Dimensions, Tolerances & Cycle Time)
app.get('/api/parts', auth, async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM parts WHERE user_id = $1 ORDER BY id ASC', [req.user.id]);
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/parts', auth, async (req, res) => {
  const { part_number, part_name, material, dimensions, tolerance, cycle_time_mins } = req.body;
  try {
    const result = await pool.query(
      `INSERT INTO parts (user_id, part_number, part_name, material, dimensions, tolerance, cycle_time_mins)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
      [req.user.id, part_number, part_name, material || '', dimensions, tolerance || '±0.05mm', cycle_time_mins || 5.0]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// 4. Machine-Wise Daily Production Scheduling & Live Output Logging
app.get('/api/plans', auth, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT p.*, m.machine_code, m.machine_name, m.department,
              pt.part_number, pt.part_name, pt.dimensions, pt.tolerance, pt.cycle_time_mins
       FROM production_plans p
       JOIN machines m ON p.machine_id = m.id
       JOIN parts pt ON p.part_id = pt.id
       WHERE p.user_id = $1
       ORDER BY p.plan_date DESC, p.id DESC`,
      [req.user.id]
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/plans', auth, async (req, res) => {
  const { plan_date, shift, machine_id, part_id, target_qty } = req.body;
  try {
    // Check if machine is under maintenance
    const machCheck = await pool.query('SELECT status, machine_name FROM machines WHERE id = $1 AND user_id = $2', [machine_id, req.user.id]);
    if (machCheck.rows.length === 0) return res.status(404).json({ error: 'Machine not found' });
    if (machCheck.rows[0].status === 'Maintenance') {
      return res.status(400).json({ error: `${machCheck.rows[0].machine_name} is currently under Maintenance.` });
    }

    const result = await pool.query(
      `INSERT INTO production_plans (user_id, plan_date, shift, machine_id, part_id, target_qty, status)
       VALUES ($1, $2, $3, $4, $5, $6, 'Scheduled') RETURNING *`,
      [req.user.id, plan_date || new Date(), shift || 'Shift A (Morning)', machine_id, part_id, target_qty]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Log Produced & Rejected Units (Atomic Update)
app.patch('/api/plans/:id/log', auth, async (req, res) => {
  const { produced_qty, rejected_qty, status } = req.body;
  try {
    const result = await pool.query(
      `UPDATE production_plans
       SET produced_qty = $1, rejected_qty = $2, status = $3
       WHERE id = $4 AND user_id = $5 RETURNING *`,
      [Number(produced_qty), Number(rejected_qty || 0), status || 'In Progress', req.params.id, req.user.id]
    );
    res.json(result.rows[0]);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// 5. Production Efficiency & Machine Utilization Reports
app.get('/api/reports/efficiency', auth, async (req, res) => {
  try {
    const kpiRes = await pool.query(
      `SELECT
        COUNT(*) AS total_jobs,
        COALESCE(SUM(target_qty), 0) AS total_target,
        COALESCE(SUM(produced_qty), 0) AS total_produced,
        COALESCE(SUM(rejected_qty), 0) AS total_rejected
       FROM production_plans WHERE user_id = $1`,
      [req.user.id]
    );

    const machineBreakdown = await pool.query(
      `SELECT m.machine_code, m.machine_name, m.status,
              COALESCE(SUM(p.target_qty), 0) AS target_qty,
              COALESCE(SUM(p.produced_qty), 0) AS produced_qty,
              COALESCE(SUM(p.rejected_qty), 0) AS rejected_qty
       FROM machines m
       LEFT JOIN production_plans p ON m.id = p.machine_id
       WHERE m.user_id = $1
       GROUP BY m.id, m.machine_code, m.machine_name, m.status
       ORDER BY m.machine_code ASC`,
      [req.user.id]
    );

    res.json({
      summary: kpiRes.rows[0],
      machineBreakdown: machineBreakdown.rows,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`Production Planning Server running on port ${PORT}`));
