import React, { useState, useEffect, useMemo } from 'react';
import { Search, Plus, Edit2, Trash2, Download, X, Printer, Calculator, Wallet } from 'lucide-react';
import { insforge } from '../lib/insforge';
import './Pages.css';

const MONTHS = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

const EARNING_FIELDS = ['basic_salary', 'position_allowance', 'overtime_allowance', 'bpjs_allowance'];
const DEDUCTION_FIELDS = ['deduction_kasbon', 'deduction_training', 'deduction_tax', 'deduction_other'];

const emptyForm = {
  employee_id: '',
  work_days: 0,
  present_days: 0,
  sick_days: 0,
  permit_days: 0,
  absent_days: 0,
  overtime_hours: 0,
  overtime_days: 0,
  basic_salary: 0,
  position_allowance: 0,
  overtime_allowance: 0,
  bpjs_allowance: 0,
  deduction_kasbon: 0,
  deduction_training: 0,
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

const Payroll = () => {
  const now = new Date();
  const [periodMonth, setPeriodMonth] = useState(now.getMonth() + 1);
  const [periodYear, setPeriodYear] = useState(now.getFullYear());

  const [records, setRecords] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  // Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formData, setFormData] = useState(emptyForm);

  useEffect(() => {
    fetchEmployees();
  }, []);

  useEffect(() => {
    fetchPayroll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [periodMonth, periodYear]);

  const fetchEmployees = async () => {
    try {
      const { data, error } = await insforge.database
        .from('employees')
        .select('id, name, position, department, salary, status')
        .order('name');
      if (error) throw error;
      if (data) setEmployees(data);
    } catch (e) {
      console.error('Error fetching employees:', e.message);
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

  // Employees still available to add for this period (no existing record)
  const availableEmployees = useMemo(() => {
    const used = new Set(records.map(r => String(r.employee_id)));
    return employees.filter(e => !used.has(String(e.id)));
  }, [employees, records]);

  // --- Derived totals for the form ---
  const formEarnings = sumFields(formData, EARNING_FIELDS);
  const formDeductions = sumFields(formData, DEDUCTION_FIELDS);
  const formNet = formEarnings - formDeductions;

  const rowTotals = (r) => {
    const earnings = sumFields(r, EARNING_FIELDS);
    const deductions = sumFields(r, DEDUCTION_FIELDS);
    return { earnings, deductions, net: earnings - deductions };
  };

  const periodTotals = useMemo(() => {
    return records.reduce((acc, r) => {
      const t = rowTotals(r);
      acc.earnings += t.earnings;
      acc.deductions += t.deductions;
      acc.net += t.net;
      return acc;
    }, { earnings: 0, deductions: 0, net: 0 });
  }, [records]);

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
      // Auto-prefill basic salary from employee master when picking an employee
      if (field === 'employee_id') {
        // Auto-isi Gaji Pokok dari data karyawan (employees.salary) saat personil dipilih.
        const emp = employeeById[String(value)];
        if (emp && emp.salary != null && emp.salary !== '') {
          next.basic_salary = emp.salary;
        }
      }
      return next;
    });
  };

  // Tunjangan Lembur otomatis berbasis jam lembur.
  // Rumus umum Indonesia: upah/jam = gaji pokok / 173.
  const handleAutoOvertime = () => {
    const hourly = num(formData.basic_salary) / 173;
    const estimate = Math.round(hourly * num(formData.overtime_hours));
    setFormData(prev => ({ ...prev, overtime_allowance: estimate }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!formData.employee_id) {
      alert('Silakan pilih personil terlebih dahulu.');
      return;
    }
    // Keterangan wajib jika Potongan Lain-lain > 0
    if (num(formData.deduction_other) > 0 && !formData.deduction_other_notes.trim()) {
      alert('Keterangan Potongan Lain-lain wajib diisi jika nilainya lebih dari 0.');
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
      deduction_kasbon: num(formData.deduction_kasbon),
      deduction_training: num(formData.deduction_training),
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
      alert('Gagal menyimpan rekap gaji: ' + error.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (record) => {
    if (!window.confirm(`Hapus rekap gaji untuk "${getEmpName(record.employee_id)}" periode ${MONTHS[periodMonth - 1]} ${periodYear}?`)) return;
    try {
      const { error } = await insforge.database.from('payroll').delete().eq('id', record.id);
      if (error) throw error;
      fetchPayroll();
    } catch (error) {
      console.error('Error deleting payroll:', error.message);
      alert('Gagal menghapus rekap gaji: ' + error.message);
    }
  };

  // --- Export CSV ---
  const handleExportCSV = () => {
    if (records.length === 0) {
      alert('Tidak ada data untuk diekspor.');
      return;
    }
    const headers = [
      'Nama', 'Periode', 'Hari Kerja', 'Hadir', 'Sakit', 'Izin', 'Alpha', 'Jam Lembur', 'Hari Lembur',
      'Gaji Pokok', 'Tunjangan Jabatan', 'Tunjangan Lembur', 'Tunjangan BPJS', 'Total Pendapatan',
      'Potongan Kasbon', 'Potongan Pelatihan', 'Potongan PPH21', 'Potongan Lain-lain', 'Keterangan Lain-lain',
      'Total Potongan', 'Gaji Bersih (THP)'
    ];
    const rows = records.map(r => {
      const t = rowTotals(r);
      return [
        getEmpName(r.employee_id), `${MONTHS[periodMonth - 1]} ${periodYear}`,
        r.work_days, r.present_days, r.sick_days, r.permit_days, r.absent_days, r.overtime_hours, r.overtime_days,
        r.basic_salary, r.position_allowance, r.overtime_allowance, r.bpjs_allowance, t.earnings,
        r.deduction_kasbon, r.deduction_training, r.deduction_tax, r.deduction_other, r.deduction_other_notes || '',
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
    link.setAttribute('download', `rekap_gaji_${MONTHS[periodMonth - 1]}_${periodYear}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // --- Payslip (dipakai untuk cetak satu maupun massal) ---
  const slipStyles = `
    body{font-family:Arial,Helvetica,sans-serif;color:#1f2937;margin:0;padding:0}
    .slip{padding:32px;max-width:640px;margin:0 auto;box-sizing:border-box}
    .slip + .slip{border-top:1px dashed #cbd5e1}
    h1{font-size:20px;margin:0 0 4px} .muted{color:#6b7280;font-size:13px}
    .meta{margin:16px 0;font-size:14px} .meta div{margin-bottom:2px}
    table{width:100%;border-collapse:collapse;margin-top:8px;font-size:14px}
    td{padding:6px 8px;border-bottom:1px solid #e5e7eb}
    .section-title{margin-top:24px;font-weight:700;font-size:15px;border-bottom:2px solid #2563eb;padding-bottom:4px}
    .total td{font-weight:700;border-bottom:none}
    .net{margin-top:24px;padding:14px 16px;background:#eff6ff;border:1px solid #bfdbfe;border-radius:8px;display:flex;justify-content:space-between;font-size:16px;font-weight:700}
    .toolbar{padding:16px 32px;background:#fff;border-bottom:1px solid #e5e7eb}
    @media print{.toolbar{display:none} .slip{page-break-after:always} .slip:last-child{page-break-after:auto} .slip + .slip{border-top:none}}
  `;

  const buildSlip = (record) => {
    const emp = employeeById[String(record.employee_id)] || {};
    const t = rowTotals(record);
    const earningsRows = [
      ['Gaji Pokok', record.basic_salary],
      ['Tunjangan Jabatan', record.position_allowance],
      ['Tunjangan Lembur', record.overtime_allowance],
      ['Tunjangan BPJS', record.bpjs_allowance]
    ];
    const deductionRows = [
      ['Potongan Kasbon', record.deduction_kasbon],
      ['Potongan Pelatihan', record.deduction_training],
      ['Potongan Pajak (PPH21)', record.deduction_tax],
      ['Potongan Lain-lain', record.deduction_other]
    ];
    const tr = (label, val) => `<tr><td>${label}</td><td style="text-align:right">${formatRp(val)}</td></tr>`;
    return `<div class="slip">
      <h1>Slip Gaji Karyawan</h1>
      <div class="muted">Pagawe HR — Periode ${MONTHS[periodMonth - 1]} ${periodYear}</div>
      <div class="meta">
        <div><strong>Nama:</strong> ${getEmpName(record.employee_id)}</div>
        <div><strong>Jabatan:</strong> ${emp.position || '-'}</div>
        <div><strong>Departemen:</strong> ${emp.department || '-'}</div>
        <div><strong>Absensi:</strong> Hadir ${record.present_days} / ${record.work_days} hari kerja
          &middot; Sakit ${record.sick_days} &middot; Izin ${record.permit_days} &middot; Alpha ${record.absent_days}
          &middot; Lembur ${record.overtime_hours} jam</div>
      </div>
      <div class="section-title">Pendapatan</div>
      <table>${earningsRows.map(r => tr(r[0], r[1])).join('')}
        <tr class="total"><td>Total Pendapatan</td><td style="text-align:right">${formatRp(t.earnings)}</td></tr></table>
      <div class="section-title">Potongan</div>
      <table>${deductionRows.map(r => tr(r[0], r[1])).join('')}
        ${num(record.deduction_other) > 0 ? `<tr><td colspan="2" class="muted">Ket: ${record.deduction_other_notes || '-'}</td></tr>` : ''}
        <tr class="total"><td>Total Potongan</td><td style="text-align:right">${formatRp(t.deductions)}</td></tr></table>
      <div class="net"><span>Gaji Bersih (Take Home Pay)</span><span>${formatRp(t.net)}</span></div>
    </div>`;
  };

  const openPrintWindow = (title, bodyHtml) => {
    const w = window.open('', '_blank');
    if (!w) {
      alert('Popup diblokir. Izinkan popup untuk mencetak slip gaji.');
      return;
    }
    w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${title}</title><style>${slipStyles}</style></head><body>
      <div class="toolbar"><button onclick="window.print()">Cetak / Print</button></div>
      ${bodyHtml}
      </body></html>`);
    w.document.close();
  };

  const handlePrintSlip = (record) => {
    openPrintWindow(`Slip Gaji - ${getEmpName(record.employee_id)}`, buildSlip(record));
  };

  // Cetak semua slip pada periode terpilih (mengikuti filter pencarian) dalam satu dokumen.
  const handlePrintAll = () => {
    const list = records.filter(r =>
      getEmpName(r.employee_id).toLowerCase().includes(searchTerm.toLowerCase())
    );
    if (list.length === 0) {
      alert('Tidak ada slip untuk dicetak pada periode ini.');
      return;
    }
    openPrintWindow(
      `Slip Gaji - ${MONTHS[periodMonth - 1]} ${periodYear} (${list.length} personil)`,
      list.map(buildSlip).join('')
    );
  };

  const filteredRecords = records.filter(r =>
    getEmpName(r.employee_id).toLowerCase().includes(searchTerm.toLowerCase())
  );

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
          <h1 className="page-title">Absensi &amp; Rekap Gaji</h1>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <button className="btn btn-secondary" onClick={handlePrintAll} disabled={records.length === 0}>
              <Printer size={18} />
              Cetak Semua Slip
            </button>
            <button className="btn btn-secondary" onClick={handleExportCSV}>
              <Download size={18} />
              Export CSV
            </button>
            <button className="btn btn-primary" onClick={() => handleOpenModal()}>
              <Plus size={18} />
              Tambah Rekap Gaji
            </button>
          </div>
        </div>

        {/* Period selector + search */}
        <div className="actions-bar">
          <div className="search-container">
            <Search size={18} className="search-icon" />
            <input
              type="text"
              placeholder="Cari personil berdasarkan nama..."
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
          </div>
        </div>

        {/* Summary cards */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '1rem', marginBottom: '1.5rem' }}>
          <div style={{ backgroundColor: 'white', borderRadius: '12px', padding: '1.25rem', border: '1px solid #e5e7eb' }}>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '0.25rem' }}>Personil Diproses</div>
            <div style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--text-main)' }}>{records.length}</div>
          </div>
          <div style={{ backgroundColor: 'white', borderRadius: '12px', padding: '1.25rem', border: '1px solid #e5e7eb' }}>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '0.25rem' }}>Total Pendapatan</div>
            <div style={{ fontSize: '1.35rem', fontWeight: 700, color: 'var(--success)' }}>{formatRp(periodTotals.earnings)}</div>
          </div>
          <div style={{ backgroundColor: 'white', borderRadius: '12px', padding: '1.25rem', border: '1px solid #e5e7eb' }}>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '0.25rem' }}>Total Potongan</div>
            <div style={{ fontSize: '1.35rem', fontWeight: 700, color: 'var(--danger)' }}>{formatRp(periodTotals.deductions)}</div>
          </div>
          <div style={{ backgroundColor: 'white', borderRadius: '12px', padding: '1.25rem', border: '1px solid #e5e7eb' }}>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '0.25rem' }}>Total Gaji Bersih</div>
            <div style={{ fontSize: '1.35rem', fontWeight: 700, color: 'var(--primary-blue)' }}>{formatRp(periodTotals.net)}</div>
          </div>
        </div>

        {/* Table */}
        <div className="table-container">
          <table className="data-table">
            <thead>
              <tr>
                <th>Personil</th>
                <th>Absensi (Hadir/Kerja)</th>
                <th style={{ textAlign: 'right' }}>Total Pendapatan</th>
                <th style={{ textAlign: 'right' }}>Total Potongan</th>
                <th style={{ textAlign: 'right' }}>Gaji Bersih (THP)</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan="6" style={{ textAlign: 'center', padding: '2rem' }}>Memuat data rekap gaji...</td></tr>
              ) : filteredRecords.length === 0 ? (
                <tr><td colSpan="6" style={{ textAlign: 'center', padding: '2rem' }}>
                  Belum ada rekap gaji untuk periode {MONTHS[periodMonth - 1]} {periodYear}.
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
                      <span className="font-medium">{r.present_days}/{r.work_days} hari</span>
                      {num(r.overtime_hours) > 0 && (
                        <span className="text-muted" style={{ display: 'block', fontSize: '0.8rem' }}>Lembur {r.overtime_hours} jam</span>
                      )}
                    </td>
                    <td style={{ textAlign: 'right', color: 'var(--success)', fontWeight: 500 }}>{formatRp(t.earnings)}</td>
                    <td style={{ textAlign: 'right', color: 'var(--danger)', fontWeight: 500 }}>{formatRp(t.deductions)}</td>
                    <td style={{ textAlign: 'right', fontWeight: 700 }}>{formatRp(t.net)}</td>
                    <td style={{ textAlign: 'right' }}>
                      <div className="flex items-center gap-2" style={{ justifyContent: 'flex-end' }}>
                        <button className="btn-icon" title="Cetak Slip Gaji" onClick={() => handlePrintSlip(r)}><Printer size={18} /></button>
                        <button className="btn-icon" title="Edit" onClick={() => handleOpenModal(r)}><Edit2 size={18} /></button>
                        <button className="btn-icon" style={{ color: 'var(--danger)' }} title="Hapus" onClick={() => handleDelete(r)}><Trash2 size={18} /></button>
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
              <h2>{editingId ? 'Edit Rekap Gaji' : 'Tambah Rekap Gaji'} — {MONTHS[periodMonth - 1]} {periodYear}</h2>
              <button className="btn-close" onClick={() => setIsModalOpen(false)}><X size={20} /></button>
            </div>

            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, overflow: 'hidden' }}>
              <div className="modal-body">
                {/* Employee selector */}
                <div className="form-row">
                  <label className="form-label">Personil *</label>
                  {editingId ? (
                    <input type="text" className="form-control" value={getEmpName(formData.employee_id)} disabled />
                  ) : (
                    <select
                      className="form-control"
                      value={formData.employee_id}
                      onChange={e => handleFieldChange('employee_id', e.target.value)}
                      required
                    >
                      <option value="">-- Pilih Personil --</option>
                      {availableEmployees.map(emp => (
                        <option key={emp.id} value={emp.id}>{emp.name} — {emp.position}</option>
                      ))}
                    </select>
                  )}
                </div>

                {/* Section A: Ringkasan Absensi */}
                <SectionTitle>A. Ringkasan Absensi</SectionTitle>
                <div style={grid3}>
                  <NumField label="Jumlah Hari Kerja" value={formData.work_days} onChange={v => handleFieldChange('work_days', v)} />
                  <NumField label="Hadir" value={formData.present_days} onChange={v => handleFieldChange('present_days', v)} />
                  <NumField label="Sakit" value={formData.sick_days} onChange={v => handleFieldChange('sick_days', v)} />
                  <NumField label="Izin" value={formData.permit_days} onChange={v => handleFieldChange('permit_days', v)} />
                  <NumField label="Alpha" value={formData.absent_days} onChange={v => handleFieldChange('absent_days', v)} />
                  <div />
                  <NumField label="Total Jam Lembur" value={formData.overtime_hours} onChange={v => handleFieldChange('overtime_hours', v)} step="0.5" />
                  <NumField label="Hari Lembur" value={formData.overtime_days} onChange={v => handleFieldChange('overtime_days', v)} step="0.5" />
                </div>

                {/* Section B: Pendapatan */}
                <SectionTitle>B. Komponen Pendapatan (Earnings)</SectionTitle>
                <div style={grid2}>
                  <NumField label="Gaji Pokok" value={formData.basic_salary} onChange={v => handleFieldChange('basic_salary', v)} rp />
                  <NumField label="Tunjangan Jabatan" value={formData.position_allowance} onChange={v => handleFieldChange('position_allowance', v)} rp />
                  <div>
                    <label className="form-label" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span>Tunjangan Lembur</span>
                      <button type="button" onClick={handleAutoOvertime} title="Hitung otomatis dari jam lembur (gaji pokok / 173 × jam)"
                        style={autoBtnStyle}>
                        <Calculator size={13} /> Auto
                      </button>
                    </label>
                    <input type="number" min="0" className="form-control" value={formData.overtime_allowance}
                      onChange={e => handleFieldChange('overtime_allowance', e.target.value)} />
                  </div>
                  <NumField label="Tunjangan BPJS" value={formData.bpjs_allowance} onChange={v => handleFieldChange('bpjs_allowance', v)} rp />
                </div>

                {/* Section C: Potongan */}
                <SectionTitle>C. Komponen Potongan (Deductions)</SectionTitle>
                <div style={grid2}>
                  <NumField label="Potongan Kasbon" value={formData.deduction_kasbon} onChange={v => handleFieldChange('deduction_kasbon', v)} rp />
                  <NumField label="Potongan Pelatihan" value={formData.deduction_training} onChange={v => handleFieldChange('deduction_training', v)} rp />
                  <NumField label="Potongan Pajak (PPH21)" value={formData.deduction_tax} onChange={v => handleFieldChange('deduction_tax', v)} rp />
                  <NumField label="Potongan Lain-lain" value={formData.deduction_other} onChange={v => handleFieldChange('deduction_other', v)} rp />
                </div>
                {num(formData.deduction_other) > 0 && (
                  <div className="form-row">
                    <label className="form-label" style={{ color: 'var(--danger)' }}>
                      Keterangan Potongan Lain-lain * (wajib diisi)
                    </label>
                    <textarea
                      className="form-control"
                      placeholder='Contoh: "Denda keterlambatan 3x", "Ganti rugi seragam hilang"'
                      value={formData.deduction_other_notes}
                      onChange={e => handleFieldChange('deduction_other_notes', e.target.value)}
                    />
                  </div>
                )}

                {/* Live totals */}
                <div style={totalsBox}>
                  <div style={totalItem}>
                    <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>Total Pendapatan</span>
                    <span style={{ color: 'var(--success)', fontWeight: 700 }}>{formatRp(formEarnings)}</span>
                  </div>
                  <div style={totalItem}>
                    <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>Total Potongan</span>
                    <span style={{ color: 'var(--danger)', fontWeight: 700 }}>{formatRp(formDeductions)}</span>
                  </div>
                  <div style={{ ...totalItem, borderLeft: '1px solid var(--border-color)', paddingLeft: '1rem' }}>
                    <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>Gaji Bersih (THP)</span>
                    <span style={{ color: 'var(--primary-blue)', fontWeight: 700, fontSize: '1.05rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                      <Wallet size={16} /> {formatRp(formNet)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setIsModalOpen(false)}>Batal</button>
                <button type="submit" className="btn btn-primary" disabled={isSubmitting}>
                  {isSubmitting ? 'Menyimpan...' : 'Simpan Rekap Gaji'}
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
  display: 'flex', gap: '1.5rem', marginTop: '0.5rem', padding: '1rem 1.25rem',
  backgroundColor: '#f9fafb', borderRadius: '10px', border: '1px solid var(--border-color)'
};
const totalItem = { display: 'flex', flexDirection: 'column', gap: '0.15rem' };

const SectionTitle = ({ children }) => (
  <div style={{
    fontWeight: 700, fontSize: '0.9rem', color: 'var(--text-main)', margin: '1.25rem 0 0.75rem',
    paddingBottom: '0.4rem', borderBottom: '2px solid var(--primary-blue)'
  }}>{children}</div>
);

const NumField = ({ label, value, onChange, rp, step }) => (
  <div className="form-row" style={{ marginBottom: '0.5rem' }}>
    <label className="form-label">{label}{rp && <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}> (Rp)</span>}</label>
    <input
      type="number"
      min="0"
      step={step || '1'}
      className="form-control"
      value={value}
      onChange={e => onChange(e.target.value)}
    />
  </div>
);

export default Payroll;
