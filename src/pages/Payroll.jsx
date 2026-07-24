import React, { useState, useEffect, useMemo } from 'react';
import { Search, Plus, Edit2, Trash2, Download, X, Printer, Calculator, Wallet, FileDown } from 'lucide-react';
import { insforge } from '../lib/insforge';
import './Pages.css';

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

const DEFAULT_WORK_DAYS = 26;

const EARNING_FIELDS = ['basic_salary', 'position_allowance', 'overtime_allowance', 'bpjs_allowance', 'other_allowance'];
const DEDUCTION_FIELDS = ['deduction_kasbon', 'deduction_training', 'deduction_bpjs', 'deduction_attendance', 'deduction_tax', 'deduction_other'];

// --- PPh 21 monthly withholding via TER (Tarif Efektif Rata-rata) ---
// PP 58/2023 & PMK 168/2023. Used for the monthly masa (Jan–Nov). The last
// masa (December) must be recomputed annually with the progressive Pasal 17
// rates — that is NOT covered by this monthly auto-calculation.
//
// Map PTKP status -> TER category.
const PTKP_TO_TER = {
  'TK/0': 'A', 'TK/1': 'A', 'K/0': 'A',
  'TK/2': 'B', 'TK/3': 'B', 'K/1': 'B', 'K/2': 'B',
  'K/3': 'C'
};

// TER tables: each entry is [upperBoundInclusive (monthly gross Rp), rate].
// A bracket matches when gross <= upperBound. The last entry uses Infinity.
const TER_TABLES = {
  A: [
    [5400000, 0], [5650000, 0.0025], [5950000, 0.005], [6300000, 0.0075], [6750000, 0.01],
    [7500000, 0.0125], [8550000, 0.015], [9650000, 0.0175], [10050000, 0.02], [10350000, 0.0225],
    [10700000, 0.025], [11050000, 0.03], [11600000, 0.035], [12500000, 0.04], [13750000, 0.05],
    [15100000, 0.06], [16950000, 0.07], [19750000, 0.08], [24150000, 0.09], [26450000, 0.10],
    [28000000, 0.11], [30050000, 0.12], [32400000, 0.13], [35400000, 0.14], [39100000, 0.15],
    [43850000, 0.16], [47800000, 0.17], [51400000, 0.18], [56300000, 0.19], [62200000, 0.20],
    [68600000, 0.21], [77500000, 0.22], [89000000, 0.23], [103000000, 0.24], [125000000, 0.25],
    [157000000, 0.26], [206000000, 0.27], [337000000, 0.28], [454000000, 0.29], [550000000, 0.30],
    [695000000, 0.31], [910000000, 0.32], [1400000000, 0.33], [Infinity, 0.34]
  ],
  B: [
    [6200000, 0], [6500000, 0.0025], [6850000, 0.005], [7300000, 0.0075], [9200000, 0.01],
    [10750000, 0.015], [11250000, 0.02], [11600000, 0.025], [12600000, 0.03], [13600000, 0.04],
    [14950000, 0.05], [16400000, 0.06], [18450000, 0.07], [21850000, 0.08], [26000000, 0.09],
    [27700000, 0.10], [29350000, 0.11], [31450000, 0.12], [33950000, 0.13], [37100000, 0.14],
    [41100000, 0.15], [45800000, 0.16], [49500000, 0.17], [53800000, 0.18], [58500000, 0.19],
    [64000000, 0.20], [71000000, 0.21], [80000000, 0.22], [93000000, 0.23], [109000000, 0.24],
    [129000000, 0.25], [163000000, 0.26], [211000000, 0.27], [374000000, 0.28], [459000000, 0.29],
    [555000000, 0.30], [704000000, 0.31], [957000000, 0.32], [1405000000, 0.33], [Infinity, 0.34]
  ],
  C: [
    [6600000, 0], [6950000, 0.0025], [7350000, 0.005], [7800000, 0.0075], [8850000, 0.01],
    [9800000, 0.0125], [10950000, 0.015], [11200000, 0.0175], [12050000, 0.02], [12950000, 0.03],
    [14150000, 0.04], [15550000, 0.05], [17050000, 0.06], [19500000, 0.07], [22700000, 0.08],
    [26600000, 0.09], [28100000, 0.10], [30100000, 0.11], [32600000, 0.12], [35400000, 0.13],
    [38900000, 0.14], [43000000, 0.15], [47400000, 0.16], [51200000, 0.17], [55800000, 0.18],
    [60400000, 0.19], [66700000, 0.20], [74500000, 0.21], [83200000, 0.22], [95600000, 0.23],
    [110000000, 0.24], [134000000, 0.25], [169000000, 0.26], [221000000, 0.27], [390000000, 0.28],
    [463000000, 0.29], [561000000, 0.30], [709000000, 0.31], [965000000, 0.32], [1419000000, 0.33],
    [Infinity, 0.34]
  ]
};

const terRate = (ptkpStatus, monthlyGross) => {
  const category = PTKP_TO_TER[ptkpStatus] || 'A';
  const table = TER_TABLES[category];
  for (const [upper, rate] of table) {
    if (monthlyGross <= upper) return rate;
  }
  return 0.34;
};

// Annual PTKP amount (Rp) by status — used by the December recalculation.
const PTKP_AMOUNTS = {
  'TK/0': 54000000, 'TK/1': 58500000, 'TK/2': 63000000, 'TK/3': 67500000,
  'K/0': 58500000, 'K/1': 63000000, 'K/2': 67500000, 'K/3': 72000000
};

// Progressive annual PPh 21 (Pasal 17 ayat 1a UU PPh) on taxable income (PKP).
const progressivePph21 = (pkp) => {
  const brackets = [
    [60000000, 0.05], [250000000, 0.15], [500000000, 0.25], [5000000000, 0.30], [Infinity, 0.35]
  ];
  let tax = 0, prev = 0;
  for (const [cap, rate] of brackets) {
    if (pkp > cap) { tax += (cap - prev) * rate; prev = cap; }
    else { tax += (pkp - prev) * rate; break; }
  }
  return tax;
};

const emptyForm = {
  project_id: '', // filter helper only — not stored in the payroll table
  employee_id: '',
  work_days: DEFAULT_WORK_DAYS,
  present_days: 0, // auto-computed = work_days - sick - permit - absent
  sick_days: 0,
  permit_days: 0,
  absent_days: 0,
  overtime_hours: 0,
  overtime_days: 0,
  basic_salary: 0,
  position_allowance: 0,
  overtime_allowance: 0,
  bpjs_allowance: 0,
  other_allowance: 0,
  deduction_kasbon: 0,
  deduction_training: 0,
  deduction_bpjs: 0,
  deduction_attendance: 0, // auto-computed from permit + absent
  deduction_tax: 0,
  deduction_other: 0,
  deduction_other_notes: ''
};

const num = (v) => {
  const n = Number(v);
  return isNaN(n) ? 0 : n;
};

const formatRp = (v) => 'Rp ' + num(v).toLocaleString('id-ID');

const sumFields = (obj, fields) => fields.reduce((acc, f) => acc + num(obj[f]), 0);

// Taxable gross for PPh 21 = total earnings minus the attendance deduction
// (unpaid sick/permit/absent days), floored at 0.
const taxableGross = (obj) => Math.max(0, sumFields(obj, EARNING_FIELDS) - num(obj.deduction_attendance));

const Payroll = () => {
  const now = new Date();
  const [periodMonth, setPeriodMonth] = useState(now.getMonth() + 1);
  const [periodYear, setPeriodYear] = useState(now.getFullYear());

  const [records, setRecords] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [projects, setProjects] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [companySettings, setCompanySettings] = useState(null);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [projectFilter, setProjectFilter] = useState(''); // '', '__head_office__', or a project id

  // Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formData, setFormData] = useState(emptyForm);
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  useEffect(() => {
    fetchEmployees();
    fetchProjects();
    fetchAssignments();
    fetchCompanySettings();
  }, []);

  useEffect(() => {
    fetchPayroll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [periodMonth, periodYear]);

  // Auto-compute Present days and the attendance deduction from the inputs.
  // Present = Work Days − Sick − Permit − Absent.
  // Attendance Deduction = (Basic Salary ÷ Work Days) × (Permit + Absent). Sick is not deducted.
  useEffect(() => {
    const workDays = num(formData.work_days);
    const present = Math.max(
      0,
      workDays - num(formData.sick_days) - num(formData.permit_days) - num(formData.absent_days)
    );
    const attendanceDeduction = workDays > 0
      ? Math.round((num(formData.basic_salary) / workDays) * (num(formData.permit_days) + num(formData.absent_days)))
      : 0;
    setFormData(prev => {
      if (num(prev.present_days) === present && num(prev.deduction_attendance) === attendanceDeduction) return prev;
      return { ...prev, present_days: present, deduction_attendance: attendanceDeduction };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formData.work_days, formData.sick_days, formData.permit_days, formData.absent_days, formData.basic_salary]);

  const fetchEmployees = async () => {
    try {
      const { data, error } = await insforge.database
        .from('employees')
        .select('id, name, email, position, department, salary, position_allowance, bpjs_allowance, other_allowance, bpjs_deduction, bank_name, bank_account, ptkp_status, status')
        .order('name');
      if (error) throw error;
      if (data) setEmployees(data);
    } catch (e) {
      console.error('Error fetching employees:', e.message);
    }
  };

  const fetchProjects = async () => {
    try {
      const { data, error } = await insforge.database
        .from('projects')
        .select('id, project_name')
        .eq('status', 'Active')
        .order('project_name');
      if (error) throw error;
      if (data) setProjects(data);
    } catch (e) {
      console.error('Error fetching projects:', e.message);
    }
  };

  const fetchAssignments = async () => {
    try {
      const { data, error } = await insforge.database
        .from('project_assignments')
        .select('employee_id, project_id');
      if (error) throw error;
      if (data) setAssignments(data);
    } catch (e) {
      console.error('Error fetching assignments:', e.message);
    }
  };

  const fetchCompanySettings = async () => {
    try {
      const { data, error } = await insforge.database
        .from('company_settings')
        .select('company_name, company_address, logo_url')
        .eq('id', 1)
        .single();
      if (error) throw error;
      if (data) setCompanySettings(data);
    } catch (e) {
      console.error('Error fetching company settings:', e.message);
    }
  };

  const fetchPayroll = async () => {
    try {
      setLoading(true);
      const { data, error } = await insforge.database
        .from('payroll')
        .select('*')
        .eq('period_month', periodMonth)
        .eq('period_year', periodYear);
      if (error) throw error;
      setRecords(data || []);
    } catch (e) {
      console.error('Error fetching payroll:', e.message);
      setRecords([]);
    } finally {
      setLoading(false);
    }
  };

  const employeeById = useMemo(() => {
    const map = {};
    employees.forEach(e => { map[String(e.id)] = e; });
    return map;
  }, [employees]);

  const getEmpName = (id) => employeeById[String(id)]?.name || 'Unknown';

  // employee_id -> Set of project_ids they are assigned to (for the project filter).
  const projectsByEmployee = useMemo(() => {
    const map = {};
    assignments.forEach(a => {
      const k = String(a.employee_id);
      (map[k] || (map[k] = new Set())).add(String(a.project_id));
    });
    return map;
  }, [assignments]);

  // Does a payroll record match the current project filter?
  const matchesProjectFilter = (record) => {
    if (!projectFilter) return true;
    const set = projectsByEmployee[String(record.employee_id)];
    if (projectFilter === '__head_office__') return !set || set.size === 0;
    return set ? set.has(String(projectFilter)) : false;
  };

  // Employees still available to add for this period (no existing record),
  // optionally narrowed to those assigned to the selected project.
  const availableEmployees = useMemo(() => {
    const used = new Set(records.map(r => String(r.employee_id)));
    // Only active employees without an existing record for this period.
    let list = employees.filter(e => !used.has(String(e.id)) && e.status === 'Active');
    if (formData.project_id === '__head_office__') {
      // Head Office = employees not assigned to any project.
      const assignedIds = new Set(assignments.map(a => String(a.employee_id)));
      list = list.filter(e => !assignedIds.has(String(e.id)));
    } else if (formData.project_id) {
      const assignedIds = new Set(
        assignments
          .filter(a => String(a.project_id) === String(formData.project_id))
          .map(a => String(a.employee_id))
      );
      list = list.filter(e => assignedIds.has(String(e.id)));
    }
    return list;
  }, [employees, records, assignments, formData.project_id]);

  // --- Derived totals for the form ---
  const formEarnings = sumFields(formData, EARNING_FIELDS);
  const formDeductions = sumFields(formData, DEDUCTION_FIELDS);
  const formNet = formEarnings - formDeductions;

  const rowTotals = (r) => {
    const earnings = sumFields(r, EARNING_FIELDS);
    const deductions = sumFields(r, DEDUCTION_FIELDS);
    return { earnings, deductions, net: earnings - deductions };
  };

  // Records shown after the search + project filters. The summary cards and
  // period totals are based on this so they reflect the selected project only.
  const filteredRecords = records.filter(r =>
    getEmpName(r.employee_id).toLowerCase().includes(searchTerm.toLowerCase()) &&
    matchesProjectFilter(r)
  );

  const periodTotals = useMemo(() => {
    return filteredRecords.reduce((acc, r) => {
      const t = rowTotals(r);
      acc.earnings += t.earnings;
      acc.deductions += t.deductions;
      acc.net += t.net;
      return acc;
    }, { earnings: 0, deductions: 0, net: 0 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filteredRecords]);

  // --- Modal handlers ---
  const handleOpenModal = (record = null) => {
    if (record) {
      setEditingId(record.id);
      setFormData({ ...emptyForm, ...record });
    } else {
      setEditingId(null);
      setFormData({ ...emptyForm });
    }
    setIsModalOpen(true);
  };

  const handleFieldChange = (field, value) => {
    setFormData(prev => {
      const next = { ...prev, [field]: value };
      // Changing the project filter clears the selected employee (the list changes).
      if (field === 'project_id') {
        next.employee_id = '';
      }
      // Auto-fill earnings from the employee master on selection:
      // Basic Salary (employees.salary), Position Allowance, and BPJS Allowance.
      if (field === 'employee_id') {
        const emp = employeeById[String(value)];
        if (emp) {
          if (emp.salary != null && emp.salary !== '') next.basic_salary = emp.salary;
          if (emp.position_allowance != null && emp.position_allowance !== '') next.position_allowance = emp.position_allowance;
          if (emp.bpjs_allowance != null && emp.bpjs_allowance !== '') next.bpjs_allowance = emp.bpjs_allowance;
          if (emp.other_allowance != null && emp.other_allowance !== '') next.other_allowance = emp.other_allowance;
          if (emp.bpjs_deduction != null && emp.bpjs_deduction !== '') next.deduction_bpjs = emp.bpjs_deduction;
        }
      }
      return next;
    });
  };

  // Overtime allowance auto-calculated from overtime hours AND overtime days.
  //   hourly wage = basic salary / 173  (common Indonesian formula)
  //   daily wage  = basic salary / work days
  //   allowance   = hourly * overtime hours + daily * overtime days
  const handleAutoOvertime = () => {
    const basic = num(formData.basic_salary);
    const workDays = num(formData.work_days) || DEFAULT_WORK_DAYS;
    const hourly = basic / 173;
    const daily = workDays > 0 ? basic / workDays : 0;
    const estimate = Math.round(hourly * num(formData.overtime_hours) + daily * num(formData.overtime_days));
    setFormData(prev => ({ ...prev, overtime_allowance: estimate }));
  };

  // PPh 21 auto-calculation. Month-aware per PMK 168/2023:
  //   Jan–Nov  -> monthly TER: PPh21 = effective rate × monthly gross.
  //   December -> annual recalculation (Pasal 17): annual PPh21 − amount already
  //               withheld Jan–Nov. Monthly gross = all earnings.
  const handleAutoTax = async () => {
    if (!formData.employee_id) {
      alert('Please select an employee first.');
      return;
    }
    const emp = employeeById[String(formData.employee_id)];
    const ptkp = emp?.ptkp_status || 'TK/0';
    // Gross base is earnings minus the attendance deduction.
    const gross = taxableGross(formData);

    // Jan–Nov: monthly TER.
    if (periodMonth !== 12) {
      const rate = terRate(ptkp, gross);
      setFormData(prev => ({ ...prev, deduction_tax: Math.round(gross * rate) }));
      return;
    }

    // December: annual progressive recalculation. Pull the Jan–Nov records for
    // this employee/year (gross earned + PPh21 already withheld).
    try {
      const { data, error } = await insforge.database
        .from('payroll')
        .select('*')
        .eq('employee_id', formData.employee_id)
        .eq('period_year', periodYear)
        .neq('period_month', 12);
      if (error) throw error;
      const prior = data || [];
      const priorGross = prior.reduce((a, r) => a + taxableGross(r), 0);
      const priorTax = prior.reduce((a, r) => a + num(r.deduction_tax), 0);

      const annualGross = priorGross + gross; // + December taxable gross from the form
      const biayaJabatan = Math.min(0.05 * annualGross, 6000000); // 5%, max Rp 6jt/yr
      const neto = annualGross - biayaJabatan; // pension/JHT not subtracted (by choice)
      const ptkpAmount = PTKP_AMOUNTS[ptkp] || PTKP_AMOUNTS['TK/0'];
      const pkp = Math.max(0, Math.floor((neto - ptkpAmount) / 1000) * 1000); // round down to 1000
      const annualTax = Math.round(progressivePph21(pkp));
      const decemberTax = annualTax - priorTax;

      const summary =
        'December — annual PPh 21 recalculation (Pasal 17):\n' +
        `• Months found Jan–Nov: ${prior.length}\n` +
        `• Annual gross: ${formatRp(annualGross)}\n` +
        `• Biaya jabatan: ${formatRp(Math.round(biayaJabatan))}\n` +
        `• PTKP (${ptkp}): ${formatRp(ptkpAmount)}\n` +
        `• PKP: ${formatRp(pkp)}\n` +
        `• Annual PPh 21: ${formatRp(annualTax)}\n` +
        `• Withheld Jan–Nov: ${formatRp(priorTax)}\n` +
        `• December PPh 21: ${formatRp(decemberTax)}\n\n` +
        (decemberTax < 0
          ? 'Result is negative (over-withheld → to be refunded). It will be set to 0; handle the refund separately.\n\n'
          : '') +
        'Apply this to the Tax (PPh 21) field?';
      if (!window.confirm(summary)) return;
      setFormData(prev => ({ ...prev, deduction_tax: Math.max(0, decemberTax) }));
    } catch (e) {
      console.error('December recalculation failed:', e.message);
      alert('Failed to load Jan–Nov payroll for the annual recalculation: ' + e.message);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!formData.employee_id) {
      alert('Please select an employee first.');
      return;
    }
    // Notes are required when Other Deduction > 0
    if (num(formData.deduction_other) > 0 && !formData.deduction_other_notes.trim()) {
      alert('Other Deduction Notes are required when the amount is greater than 0.');
      return;
    }

    const payload = {
      employee_id: formData.employee_id,
      period_month: periodMonth,
      period_year: periodYear,
      work_days: num(formData.work_days),
      present_days: num(formData.present_days),
      sick_days: num(formData.sick_days),
      permit_days: num(formData.permit_days),
      absent_days: num(formData.absent_days),
      overtime_hours: num(formData.overtime_hours),
      overtime_days: num(formData.overtime_days),
      basic_salary: num(formData.basic_salary),
      position_allowance: num(formData.position_allowance),
      overtime_allowance: num(formData.overtime_allowance),
      bpjs_allowance: num(formData.bpjs_allowance),
      other_allowance: num(formData.other_allowance),
      deduction_kasbon: num(formData.deduction_kasbon),
      deduction_training: num(formData.deduction_training),
      deduction_bpjs: num(formData.deduction_bpjs),
      deduction_attendance: num(formData.deduction_attendance),
      deduction_tax: num(formData.deduction_tax),
      deduction_other: num(formData.deduction_other),
      deduction_other_notes: num(formData.deduction_other) > 0 ? formData.deduction_other_notes.trim() : null
    };

    try {
      setIsSubmitting(true);
      if (editingId) {
        const { error } = await insforge.database.from('payroll').update(payload).eq('id', editingId);
        if (error) throw error;
      } else {
        const { error } = await insforge.database.from('payroll').insert([payload]);
        if (error) throw error;
      }
      setIsModalOpen(false);
      fetchPayroll();
    } catch (error) {
      console.error('Error saving payroll:', error.message);
      alert('Failed to save payroll: ' + error.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (record) => {
    if (!window.confirm(`Delete payroll for "${getEmpName(record.employee_id)}" for the period ${MONTHS[periodMonth - 1]} ${periodYear}?`)) return;
    try {
      const { error } = await insforge.database.from('payroll').delete().eq('id', record.id);
      if (error) throw error;
      fetchPayroll();
    } catch (error) {
      console.error('Error deleting payroll:', error.message);
      alert('Failed to delete payroll: ' + error.message);
    }
  };

  // --- Export CSV ---
  const handleExportCSV = () => {
    if (records.length === 0) {
      alert('No data to export.');
      return;
    }
    const headers = [
      'Name', 'Period', 'Work Days', 'Present', 'Sick', 'Permit', 'Absent', 'Overtime Hours', 'Overtime Days',
      'Basic Salary', 'Position Allowance', 'Overtime Allowance', 'BPJS Allowance', 'Other Allowance', 'Total Earnings',
      'Cash Advance', 'Training Deduction', 'BPJS Deduction', 'Attendance Deduction', 'Tax (PPH21)', 'Other Deduction', 'Other Deduction Notes',
      'Total Deductions', 'Net Pay (THP)'
    ];
    const rows = records.map(r => {
      const t = rowTotals(r);
      return [
        getEmpName(r.employee_id), `${MONTHS[periodMonth - 1]} ${periodYear}`,
        r.work_days, r.present_days, r.sick_days, r.permit_days, r.absent_days, r.overtime_hours, r.overtime_days,
        r.basic_salary, r.position_allowance, r.overtime_allowance, r.bpjs_allowance, r.other_allowance, t.earnings,
        r.deduction_kasbon, r.deduction_training, r.deduction_bpjs, r.deduction_attendance, r.deduction_tax, r.deduction_other, r.deduction_other_notes || '',
        t.deductions, t.net
      ];
    });
    const csv = [headers, ...rows]
      .map(row => row.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `payroll_${MONTHS[periodMonth - 1]}_${periodYear}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // --- Payslip (used for single and bulk print) ---
  // Company profile shown on every payslip header.
  const COMPANY = {
    name: 'PT. SAEKLINDO KARYA NUSANTARA',
    address: 'Ruko Sentra Kranji Baru, Jl. Bintara Raya No.12F Kranji, Bekasi Barat – Kota Bekasi'
  };
  // Clean, minimalist SYSTEM font stack (Segoe UI on Windows). We intentionally
  // avoid a loaded web font here: html2canvas mis-measures whitespace advance in
  // some web-font files (Inter woff/woff2), which collapsed the spaces between
  // words in the generated PDF. Locally-installed system fonts render correctly.
  const FONT_STACK = `'Segoe UI',system-ui,-apple-system,'Helvetica Neue',Arial,sans-serif`;
  const slipStyles = `
    *{box-sizing:border-box}
    body{font-family:${FONT_STACK};color:#1f2937;margin:0;padding:0}
    .slip{padding:36px 40px;max-width:820px;margin:0 auto;font-family:${FONT_STACK};-webkit-font-smoothing:antialiased}
    .slip + .slip{page-break-before:always}
    .ps-head{display:flex;align-items:center;justify-content:space-between;gap:16px;margin-bottom:8px}
    .ps-title{flex:1;text-align:center;font-size:26px;font-weight:800;margin:0;color:#111827}
    .ps-company{font-size:18px;font-weight:800;color:#1d4ed8;max-width:240px;line-height:1.15}
    .ps-logo img{height:44px;width:auto;max-width:220px;object-fit:contain;display:block}
    hr.ps-rule{border:none;border-top:2px solid #111827;margin:14px 0}
    .ps-section{font-size:17px;font-weight:800;margin:0 0 10px;color:#111827}
    .kv{display:grid;grid-template-columns:150px 12px 1fr;font-size:13.5px;margin-bottom:6px}
    .kv .k{color:#111827}
    .emp-grid{display:grid;grid-template-columns:1fr 1fr;column-gap:40px}
    hr.ps-thin{border:none;border-top:1px solid #cbd5e1;margin:14px 0}
    .ed-wrap{display:flex;gap:0;margin-top:4px}
    .ed-col{flex:1;padding:0 26px}
    .ed-col.left{padding-left:0;border-right:1.5px solid #93c5fd}
    .ed-col.right{padding-right:0}
    .ed-title{font-size:17px;font-weight:800;margin:0 0 12px;color:#111827}
    .ed-row{display:flex;justify-content:space-between;font-size:13.5px;margin-bottom:9px}
    .ed-row .amt{white-space:nowrap;padding-left:16px}
    .ed-note{font-size:11.5px;color:#6b7280;margin:-4px 0 9px}
    .ed-total{display:flex;justify-content:space-between;align-items:baseline;font-size:18px;font-weight:800;margin-top:26px}
    .net{margin-top:22px;padding:16px 22px;background:#e8f2fe;border-radius:12px;display:flex;justify-content:space-between;align-items:center;font-size:18px;font-weight:800;color:#111827}
    .ps-foot{margin-top:28px;padding-top:12px;border-top:1px solid #e5e7eb;text-align:center;font-size:11px;font-style:italic;color:#9ca3af}
    .toolbar{padding:16px 32px;background:#fff;border-bottom:1px solid #e5e7eb}
    .toolbar button{padding:8px 18px;font-size:14px;font-weight:600;color:#fff;background:#1d4ed8;border:none;border-radius:8px;cursor:pointer}
    @media print{.toolbar{display:none} .slip{padding:24px 28px}}
  `;

  const buildSlip = (record) => {
    const emp = employeeById[String(record.employee_id)] || {};
    const t = rowTotals(record);
    const pagaweLogo = `${window.location.origin}/logo-slip.png`;
    // Company profile comes from System Settings, falling back to the defaults.
    const companyName = companySettings?.company_name || COMPANY.name;
    const companyAddress = companySettings?.company_address || COMPANY.address;
    const companyLogo = companySettings?.logo_url || '';
    const companyMark = companyLogo
      ? `<div class="ps-logo"><img src="${companyLogo}" alt="Company logo" onerror="this.parentNode.style.display='none'" /></div>`
      : `<div class="ps-company">${companyName}</div>`;
    const account = emp.bank_account
      ? `${emp.bank_name ? emp.bank_name + ' - ' : ''}${emp.bank_account}`
      : '-';
    const attendance = `${record.present_days}/${record.work_days} days` +
      (num(record.overtime_hours) > 0 ? ` · OT ${record.overtime_hours} hrs` : '');
    const earningsRows = [
      ['Basic Salary', record.basic_salary],
      ['Position Allowance', record.position_allowance],
      ['Overtime Allowance', record.overtime_allowance],
      ['BPJS Allowance', record.bpjs_allowance],
      ['Other Allowance', record.other_allowance]
    ];
    const deductionRows = [
      ['Cash Advance', record.deduction_kasbon],
      ['Training Deduction', record.deduction_training],
      ['BPJS Deduction', record.deduction_bpjs],
      ['Attendance Deduction', record.deduction_attendance],
      ['Tax (PPh 21)', record.deduction_tax],
      ['Other Deduction', record.deduction_other]
    ];
    const kv = (k, v) => `<div class="kv"><span class="k">${k}</span><span>:</span><span>${v}</span></div>`;
    const edRow = ([label, val]) => `<div class="ed-row"><span>${label}</span><span class="amt">${formatRp(val)}</span></div>`;
    return `<div class="slip">
      <div class="ps-head">
        ${companyMark}
        <h1 class="ps-title">Employee Payslip</h1>
        <div class="ps-logo"><img src="${pagaweLogo}" alt="Pagawe" onerror="this.parentNode.style.display='none'" /></div>
      </div>
      <hr class="ps-rule" />

      <div class="ps-section">Company Profile</div>
      ${kv('Company Name', companyName)}
      ${kv('Company Address', companyAddress)}
      <hr class="ps-thin" />

      <div class="ps-section">Employee</div>
      <div class="emp-grid">
        <div>
          ${kv('Name', getEmpName(record.employee_id))}
          ${kv('Position', emp.position || '-')}
          ${kv('Department', emp.department || '-')}
          ${kv('Attendance', attendance)}
        </div>
        <div>
          ${kv('Period', `${MONTHS[periodMonth - 1]} ${periodYear}`)}
          ${kv('Account Number', account)}
          ${kv('Email', emp.email || '-')}
        </div>
      </div>
      <hr class="ps-thin" />

      <div class="ed-wrap">
        <div class="ed-col left">
          <div class="ed-title">Earnings</div>
          ${earningsRows.map(edRow).join('')}
          <div class="ed-total"><span>Total Earnings</span><span>${formatRp(t.earnings)}</span></div>
        </div>
        <div class="ed-col right">
          <div class="ed-title">Deductions</div>
          ${deductionRows.map(edRow).join('')}
          ${num(record.deduction_other) > 0 ? `<div class="ed-note">Note: ${record.deduction_other_notes || '-'}</div>` : ''}
          <div class="ed-total"><span>Total Deductions</span><span>${formatRp(t.deductions)}</span></div>
        </div>
      </div>

      <div class="net"><span>Net Pay (Take Home Pay)</span><span>${formatRp(t.net)}</span></div>
      <div class="ps-foot">This payslip was automatically generated by Pagawe. No signature is required.</div>
    </div>`;
  };

  const openPrintWindow = (title, bodyHtml) => {
    const w = window.open('', '_blank');
    if (!w) {
      alert('Popup blocked. Please allow popups to print payslips.');
      return;
    }
    w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${title}</title><style>${slipStyles}</style></head><body>
      <div class="toolbar"><button onclick="window.print()">Print</button></div>
      ${bodyHtml}
      </body></html>`);
    w.document.close();
  };

  // Print all payslips for the selected period (respecting the search filter) in one document.
  const handlePrintAll = () => {
    const list = records.filter(r =>
      getEmpName(r.employee_id).toLowerCase().includes(searchTerm.toLowerCase()) &&
      matchesProjectFilter(r)
    );
    if (list.length === 0) {
      alert('No payslips to print for this period.');
      return;
    }
    openPrintWindow(
      `Payslips - ${MONTHS[periodMonth - 1]} ${periodYear} (${list.length} employees)`,
      list.map(buildSlip).join('')
    );
  };

  // --- Download payslip(s) as a colored PDF (matches the on-screen preview) ---
  // Renders the slip HTML to canvas so background colors (e.g. the Net Pay bar)
  // are preserved — unlike the browser's "Print to PDF" which drops them.
  const downloadPayslipPdf = async (filename, bodyHtml) => {
    setDownloadingPdf(true);
    // Keep the <style> as a sibling and capture a dedicated content root.
    // If html2canvas captures a node whose first child is a <style> element it
    // measures zero height and the PDF comes out blank — so wrap the slips.
    const container = document.createElement('div');
    container.style.cssText = 'position:fixed;left:-10000px;top:0;width:820px;background:#ffffff';
    // html2canvas compresses the advance width of some word-boundary spaces
    // (collapsing "Overtime Allowance" -> "OvertimeAllowance"). A small
    // word-spacing, scoped to the PDF render only, evens them back out. The
    // native Print popup does not need it, so it is not in slipStyles.
    container.innerHTML = `<style>${slipStyles}
      .pdf-root .slip{word-spacing:0.18em}</style><div class="pdf-root" style="background:#ffffff">${bodyHtml}</div>`;
    document.body.appendChild(container);
    const target = container.querySelector('.pdf-root');
    try {
      // Wait for logos to finish loading so they are captured in the canvas.
      await Promise.all(
        Array.from(target.querySelectorAll('img')).map(img =>
          img.complete ? Promise.resolve() : new Promise(res => { img.onload = img.onerror = res; })
        )
      );
      const html2pdf = (await import('html2pdf.js')).default;
      await html2pdf().set({
        margin: 0,
        filename,
        image: { type: 'jpeg', quality: 0.98 },
        html2canvas: { scale: 2, useCORS: true, backgroundColor: '#ffffff' },
        jsPDF: { unit: 'pt', format: 'a4', orientation: 'portrait' },
        pagebreak: { mode: ['css', 'legacy'] }
      }).from(target).save();
    } catch (err) {
      console.error('Error generating PDF:', err);
      alert('Failed to generate PDF: ' + (err?.message || err));
    } finally {
      document.body.removeChild(container);
      setDownloadingPdf(false);
    }
  };

  const handleDownloadSlip = (record) => {
    downloadPayslipPdf(
      `Payslip - ${getEmpName(record.employee_id)} - ${MONTHS[periodMonth - 1]} ${periodYear}.pdf`,
      buildSlip(record)
    );
  };

  const handleDownloadAll = () => {
    if (filteredRecords.length === 0) {
      alert('No payslips to download for this period.');
      return;
    }
    downloadPayslipPdf(
      `Payslips - ${MONTHS[periodMonth - 1]} ${periodYear}.pdf`,
      filteredRecords.map(buildSlip).join('')
    );
  };

  const yearOptions = [];
  for (let y = now.getFullYear() + 1; y >= 2022; y--) yearOptions.push(y);

  const getInitials = (name) => {
    if (!name) return '?';
    return name.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase();
  };

  return (
    <>
      <div className="container animate-fade-in">
        <div className="page-header">
          <h1 className="page-title">Attendance &amp; Payroll</h1>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <button className="btn btn-secondary" onClick={handlePrintAll} disabled={records.length === 0}>
              <Printer size={18} />
              Print All Slips
            </button>
            <button className="btn btn-secondary" onClick={handleDownloadAll} disabled={records.length === 0 || downloadingPdf}>
              <FileDown size={18} />
              {downloadingPdf ? 'Preparing...' : 'Download All PDF'}
            </button>
            <button className="btn btn-secondary" onClick={handleExportCSV}>
              <Download size={18} />
              Export CSV
            </button>
            <button className="btn btn-primary" onClick={() => handleOpenModal()}>
              <Plus size={18} />
              Add Payroll
            </button>
          </div>
        </div>

        {/* Period selector + search */}
        <div className="actions-bar">
          <div className="search-container">
            <Search size={18} className="search-icon" />
            <input
              type="text"
              placeholder="Search employees by name..."
              className="search-input"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
          <div className="filters-container">
            <select className="filter-select" value={periodMonth} onChange={e => setPeriodMonth(Number(e.target.value))}>
              {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
            </select>
            <select className="filter-select" value={periodYear} onChange={e => setPeriodYear(Number(e.target.value))}>
              {yearOptions.map(y => <option key={y} value={y}>{y}</option>)}
            </select>
            <select className="filter-select" value={projectFilter} onChange={e => setProjectFilter(e.target.value)}>
              <option value="">All Projects</option>
              <option value="__head_office__">Head Office</option>
              {projects.map(p => (
                <option key={p.id} value={p.id}>{p.project_name}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Summary cards */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '1rem', marginBottom: '1.5rem' }}>
          <div style={{ backgroundColor: 'white', borderRadius: '12px', padding: '1.25rem', border: '1px solid #e5e7eb' }}>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '0.25rem' }}>Employees Processed</div>
            <div style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--text-main)' }}>{filteredRecords.length}</div>
          </div>
          <div style={{ backgroundColor: 'white', borderRadius: '12px', padding: '1.25rem', border: '1px solid #e5e7eb' }}>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '0.25rem' }}>Total Earnings</div>
            <div style={{ fontSize: '1.35rem', fontWeight: 700, color: 'var(--success)', whiteSpace: 'nowrap' }}>{formatRp(periodTotals.earnings)}</div>
          </div>
          <div style={{ backgroundColor: 'white', borderRadius: '12px', padding: '1.25rem', border: '1px solid #e5e7eb' }}>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '0.25rem' }}>Total Deductions</div>
            <div style={{ fontSize: '1.35rem', fontWeight: 700, color: 'var(--danger)', whiteSpace: 'nowrap' }}>{formatRp(periodTotals.deductions)}</div>
          </div>
          <div style={{ backgroundColor: 'white', borderRadius: '12px', padding: '1.25rem', border: '1px solid #e5e7eb' }}>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '0.25rem' }}>Total Net Pay</div>
            <div style={{ fontSize: '1.35rem', fontWeight: 700, color: 'var(--primary-blue)', whiteSpace: 'nowrap' }}>{formatRp(periodTotals.net)}</div>
          </div>
        </div>

        {/* Table */}
        <div className="table-container">
          <table className="data-table">
            <thead>
              <tr>
                <th>Employee</th>
                <th>Attendance (Present/Work)</th>
                <th style={{ textAlign: 'right' }}>Total Earnings</th>
                <th style={{ textAlign: 'right' }}>Total Deductions</th>
                <th style={{ textAlign: 'right' }}>Net Pay (THP)</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan="6" style={{ textAlign: 'center', padding: '2rem' }}>Loading payroll data...</td></tr>
              ) : filteredRecords.length === 0 ? (
                <tr><td colSpan="6" style={{ textAlign: 'center', padding: '2rem' }}>
                  No payroll records for {MONTHS[periodMonth - 1]} {periodYear}.
                </td></tr>
              ) : filteredRecords.map(r => {
                const t = rowTotals(r);
                return (
                  <tr key={r.id}>
                    <td>
                      <div className="user-info">
                        <div className="avatar">{getInitials(getEmpName(r.employee_id))}</div>
                        <div className="user-details">
                          <span className="font-medium">{getEmpName(r.employee_id)}</span>
                          <span className="user-email">{employeeById[String(r.employee_id)]?.position || '-'}</span>
                        </div>
                      </div>
                    </td>
                    <td>
                      <span className="font-medium">{r.present_days}/{r.work_days} days</span>
                      {num(r.overtime_hours) > 0 && (
                        <span className="text-muted" style={{ display: 'block', fontSize: '0.8rem' }}>Overtime {r.overtime_hours} hrs</span>
                      )}
                    </td>
                    <td style={{ textAlign: 'right', color: 'var(--success)', fontWeight: 500, whiteSpace: 'nowrap' }}>{formatRp(t.earnings)}</td>
                    <td style={{ textAlign: 'right', color: 'var(--danger)', fontWeight: 500, whiteSpace: 'nowrap' }}>{formatRp(t.deductions)}</td>
                    <td style={{ textAlign: 'right', fontWeight: 700, whiteSpace: 'nowrap' }}>{formatRp(t.net)}</td>
                    <td style={{ textAlign: 'right' }}>
                      <div className="flex items-center gap-2" style={{ justifyContent: 'flex-end' }}>
                        <button className="btn-icon" title="Download PDF" onClick={() => handleDownloadSlip(r)} disabled={downloadingPdf}><FileDown size={18} /></button>
                        <button className="btn-icon" title="Edit" onClick={() => handleOpenModal(r)}><Edit2 size={18} /></button>
                        <button className="btn-icon" style={{ color: 'var(--danger)' }} title="Delete" onClick={() => handleDelete(r)}><Trash2 size={18} /></button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add/Edit Modal */}
      {isModalOpen && (
        <div className="modal-overlay" onClick={() => setIsModalOpen(false)}>
          <div className="modal-content" style={{ maxWidth: '760px' }} onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h2>{editingId ? 'Edit Payroll' : 'Add Payroll'} — {MONTHS[periodMonth - 1]} {periodYear}</h2>
              <button className="btn-close" onClick={() => setIsModalOpen(false)}><X size={20} /></button>
            </div>

            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, overflow: 'hidden' }}>
              <div className="modal-body">
                {/* Project filter + Employee selector */}
                {editingId ? (
                  <div className="form-row">
                    <label className="form-label">Employee</label>
                    <input type="text" className="form-control" value={getEmpName(formData.employee_id)} disabled />
                  </div>
                ) : (
                  <>
                    <div className="form-row">
                      <label className="form-label">Project</label>
                      <select
                        className="form-control"
                        value={formData.project_id}
                        onChange={e => handleFieldChange('project_id', e.target.value)}
                      >
                        <option value="">-- All Assignments --</option>
                        <option value="__head_office__">Head Office</option>
                        {projects.map(p => (
                          <option key={p.id} value={p.id}>{p.project_name}</option>
                        ))}
                      </select>
                      <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                        Filter the employees below by project, or Head Office for non-project staff (optional).
                      </span>
                    </div>
                    <div className="form-row">
                      <label className="form-label">Employee *</label>
                      <select
                        className="form-control"
                        value={formData.employee_id}
                        onChange={e => handleFieldChange('employee_id', e.target.value)}
                        required
                      >
                        <option value="">-- Select Employee --</option>
                        {availableEmployees.map(emp => (
                          <option key={emp.id} value={emp.id}>{emp.name} — {emp.position}</option>
                        ))}
                      </select>
                      {formData.project_id && availableEmployees.length === 0 && (
                        <span style={{ fontSize: '0.75rem', color: 'var(--danger)' }}>
                          No available employees for this selection in this period.
                        </span>
                      )}
                    </div>
                  </>
                )}

                {/* Section A: Attendance Summary */}
                <SectionTitle>A. Attendance Summary</SectionTitle>
                <div style={grid3}>
                  <NumField label="Work Days" value={formData.work_days} onChange={v => handleFieldChange('work_days', v)} hint="Default 26, editable" />
                  <NumField label="Present (auto)" value={formData.present_days} readOnly hint="Work Days − Sick − Permit − Absent" />
                  <div />
                  <NumField label="Sick" value={formData.sick_days} onChange={v => handleFieldChange('sick_days', v)} />
                  <NumField label="Permit" value={formData.permit_days} onChange={v => handleFieldChange('permit_days', v)} />
                  <NumField label="Absent" value={formData.absent_days} onChange={v => handleFieldChange('absent_days', v)} />
                  <NumField label="Overtime Hours" value={formData.overtime_hours} onChange={v => handleFieldChange('overtime_hours', v)} step="0.5" />
                  <NumField label="Overtime Days" value={formData.overtime_days} onChange={v => handleFieldChange('overtime_days', v)} step="0.5" />
                </div>

                {/* Section B: Earnings */}
                <SectionTitle>B. Earnings</SectionTitle>
                <div style={grid2}>
                  <NumField label="Basic Salary" value={formData.basic_salary} onChange={v => handleFieldChange('basic_salary', v)} rp />
                  <NumField label="Position Allowance" value={formData.position_allowance} onChange={v => handleFieldChange('position_allowance', v)} rp />
                  <div>
                    <label className="form-label" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span>Overtime Allowance</span>
                      <button type="button" onClick={handleAutoOvertime} title="Auto: (Basic Salary ÷ 173 × Overtime Hours) + (Basic Salary ÷ Work Days × Overtime Days)"
                        style={autoBtnStyle}>
                        <Calculator size={13} /> Auto
                      </button>
                    </label>
                    <input type="number" min="0" className="form-control" value={formData.overtime_allowance}
                      onChange={e => handleFieldChange('overtime_allowance', e.target.value)} />
                  </div>
                  <NumField label="BPJS Allowance" value={formData.bpjs_allowance} onChange={v => handleFieldChange('bpjs_allowance', v)} rp />
                  <NumField label="Other Allowance" value={formData.other_allowance} onChange={v => handleFieldChange('other_allowance', v)} rp />
                </div>

                {/* Section C: Deductions */}
                <SectionTitle>C. Deductions</SectionTitle>
                <div style={grid2}>
                  <NumField label="Cash Advance" value={formData.deduction_kasbon} onChange={v => handleFieldChange('deduction_kasbon', v)} rp />
                  <NumField label="Training Deduction" value={formData.deduction_training} onChange={v => handleFieldChange('deduction_training', v)} rp />
                  <NumField label="BPJS Deduction" value={formData.deduction_bpjs} onChange={v => handleFieldChange('deduction_bpjs', v)} rp />
                  <NumField label="Attendance Deduction" value={formData.deduction_attendance} rp readOnly hint="Auto: (Basic Salary ÷ Work Days) × (Permit + Absent)" />
                  <div>
                    <label className="form-label" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span>Tax (PPh 21)<span style={{ color: 'var(--text-muted)', fontWeight: 400 }}> (Rp)</span></span>
                      <button type="button" onClick={handleAutoTax}
                        title="Auto: TER (PMK 168/2023) effective rate × (earnings − attendance deduction), based on the employee's PTKP status"
                        style={autoBtnStyle}>
                        <Calculator size={13} /> Auto
                      </button>
                    </label>
                    <input type="number" min="0" className="form-control" value={formData.deduction_tax}
                      onChange={e => handleFieldChange('deduction_tax', e.target.value)} />
                    <span style={{ display: 'block', fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                      {formData.employee_id
                        ? (periodMonth === 12
                            ? `Annual recalculation (Pasal 17) · PTKP ${employeeById[String(formData.employee_id)]?.ptkp_status || 'TK/0'}`
                            : `TER ${PTKP_TO_TER[employeeById[String(formData.employee_id)]?.ptkp_status || 'TK/0']} · PTKP ${employeeById[String(formData.employee_id)]?.ptkp_status || 'TK/0'} · monthly (Jan–Nov)`)
                        : (periodMonth === 12
                            ? 'December: annual (Pasal 17) recalculation — select an employee'
                            : 'Monthly TER method — select an employee to auto-calculate')}
                    </span>
                  </div>
                  <NumField label="Other Deduction" value={formData.deduction_other} onChange={v => handleFieldChange('deduction_other', v)} rp />
                </div>
                <div className="form-row">
                  <label className="form-label" style={{ color: num(formData.deduction_other) > 0 ? 'var(--danger)' : undefined }}>
                    Other Deduction Notes{num(formData.deduction_other) > 0 ? ' * (required)' : ' (required when Other Deduction > 0)'}
                  </label>
                  <textarea
                    className="form-control"
                    placeholder='e.g. "Late penalty 3x", "Replacement for lost uniform"'
                    value={formData.deduction_other_notes}
                    onChange={e => handleFieldChange('deduction_other_notes', e.target.value)}
                  />
                </div>

                {/* Live totals */}
                <div style={totalsBox}>
                  <div style={totalItem}>
                    <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>Total Earnings</span>
                    <span style={{ color: 'var(--success)', fontWeight: 700, whiteSpace: 'nowrap' }}>{formatRp(formEarnings)}</span>
                  </div>
                  <div style={totalItem}>
                    <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>Total Deductions</span>
                    <span style={{ color: 'var(--danger)', fontWeight: 700, whiteSpace: 'nowrap' }}>{formatRp(formDeductions)}</span>
                  </div>
                  <div style={{ ...totalItem, borderLeft: '1px solid var(--border-color)', paddingLeft: '1rem' }}>
                    <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>Net Pay (THP)</span>
                    <span style={{ color: 'var(--primary-blue)', fontWeight: 700, fontSize: '1.05rem', display: 'flex', alignItems: 'center', gap: '0.35rem', whiteSpace: 'nowrap' }}>
                      <Wallet size={16} style={{ flexShrink: 0 }} /> {formatRp(formNet)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setIsModalOpen(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={isSubmitting}>
                  {isSubmitting ? 'Saving...' : 'Save Payroll'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
};

// --- Small presentational helpers ---
const grid2 = { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' };
const grid3 = { display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '1rem' };
const autoBtnStyle = {
  display: 'inline-flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.7rem', fontWeight: 600,
  color: 'var(--primary-blue)', background: 'none', border: '1px solid var(--primary-blue)',
  borderRadius: '6px', padding: '0.15rem 0.4rem', cursor: 'pointer'
};
const totalsBox = {
  display: 'flex', flexWrap: 'wrap', gap: '1.5rem', marginTop: '0.5rem', padding: '1rem 1.25rem',
  backgroundColor: '#f9fafb', borderRadius: '10px', border: '1px solid var(--border-color)'
};
const totalItem = { display: 'flex', flexDirection: 'column', gap: '0.15rem' };

const SectionTitle = ({ children }) => (
  <div style={{
    fontWeight: 700, fontSize: '0.9rem', color: 'var(--text-main)', margin: '1.25rem 0 0.75rem',
    paddingBottom: '0.4rem', borderBottom: '2px solid var(--primary-blue)'
  }}>{children}</div>
);

const NumField = ({ label, value, onChange, rp, step, readOnly, hint }) => (
  <div className="form-row" style={{ marginBottom: '0.5rem' }}>
    <label className="form-label">{label}{rp && <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}> (Rp)</span>}</label>
    <input
      type="number"
      min="0"
      step={step || '1'}
      className="form-control"
      value={value}
      readOnly={readOnly}
      disabled={readOnly}
      onChange={readOnly ? undefined : e => onChange(e.target.value)}
      style={readOnly ? { backgroundColor: '#f3f4f6', color: 'var(--text-muted)' } : undefined}
    />
    {hint && <span style={{ display: 'block', fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>{hint}</span>}
  </div>
);

export default Payroll;
