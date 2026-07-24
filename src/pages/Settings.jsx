import React, { useState, useEffect } from 'react';
import { Settings as SettingsIcon, Plus, Edit2, Trash2, Save, X, Building2, Upload } from 'lucide-react';
import { insforge } from '../lib/insforge';
import './Pages.css';

// Max logo file size (stored inline as a data URI in the DB).
const MAX_LOGO_BYTES = 400 * 1024; // 400 KB

const Settings = () => {
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState(null);

  // Form State for Adding/Editing
  const [formData, setFormData] = useState({ name: '', description: '' });

  // Company profile (payslip) state
  const [company, setCompany] = useState({ company_name: '', company_address: '', logo_url: '' });
  const [companyLoading, setCompanyLoading] = useState(true);
  const [companySaving, setCompanySaving] = useState(false);
  const [companySaved, setCompanySaved] = useState(false);

  useEffect(() => {
    fetchDepartments();
    fetchCompany();
  }, []);

  const fetchCompany = async () => {
    try {
      setCompanyLoading(true);
      const { data, error } = await insforge.database
        .from('company_settings')
        .select('company_name, company_address, logo_url')
        .eq('id', 1)
        .single();
      if (error) throw error;
      if (data) {
        setCompany({
          company_name: data.company_name || '',
          company_address: data.company_address || '',
          logo_url: data.logo_url || ''
        });
      }
    } catch (error) {
      console.error('Error fetching company settings:', error.message);
    } finally {
      setCompanyLoading(false);
    }
  };

  const handleLogoChange = (e) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // allow re-selecting the same file later
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      alert('Please select an image file (PNG, JPG, or SVG).');
      return;
    }
    if (file.size > MAX_LOGO_BYTES) {
      alert('Logo is too large. Please use an image under 400 KB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setCompany(prev => ({ ...prev, logo_url: reader.result }));
      setCompanySaved(false);
    };
    reader.readAsDataURL(file);
  };

  const handleSaveCompany = async (e) => {
    e.preventDefault();
    try {
      setCompanySaving(true);
      setCompanySaved(false);
      const payload = {
        company_name: company.company_name.trim() || null,
        company_address: company.company_address.trim() || null,
        logo_url: company.logo_url || null,
        updated_at: new Date().toISOString()
      };
      const { error } = await insforge.database
        .from('company_settings')
        .update(payload)
        .eq('id', 1);
      if (error) throw error;
      setCompanySaved(true);
    } catch (error) {
      console.error('Error saving company settings:', error.message, error);
      alert('Failed to save company profile: ' + (error.message || JSON.stringify(error)));
    } finally {
      setCompanySaving(false);
    }
  };

  const fetchDepartments = async () => {
    try {
      setLoading(true);
      const { data, error } = await insforge
        .database.from('departments')
        .select('*')
        .order('name');
      
      if (error) throw error;
      setDepartments(data || []);
    } catch (error) {
      console.error('Error fetching departments:', error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleEdit = (dept) => {
    setEditingId(dept.id);
    setFormData({ name: dept.name, description: dept.description || '' });
  };

  const handleCancelEdit = () => {
    setEditingId(null);
    setFormData({ name: '', description: '' });
  };

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      if (editingId === 'new') {
        const { error } = await insforge.database.from('departments').insert([formData]);
        if (error) throw error;
      } else {
        const { error } = await insforge.database.from('departments')
          .update(formData)
          .eq('id', editingId);
        if (error) throw error;
      }
      handleCancelEdit();
      fetchDepartments();
    } catch (error) {
      console.error('Error saving department:', error.message, error);
      alert('Failed to save department: ' + (error.message || JSON.stringify(error)));
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Are you sure you want to delete this department?')) return;
    try {
      const { error } = await insforge.database.from('departments').delete().eq('id', id);
      if (error) throw error;
      fetchDepartments();
    } catch (error) {
      console.error('Error deleting department:', error.message, error);
      alert('Failed to delete department: ' + (error.message || JSON.stringify(error)));
    }
  };

  return (
    <div className="container animate-fade-in">
      <div className="page-header">
        <h1 className="page-title"><SettingsIcon size={24} style={{display: 'inline', marginRight: '0.5rem', verticalAlign: 'text-bottom'}}/> System Settings</h1>
      </div>

      {/* Company Profile (shown on the payslip PDF output) */}
      <div className="card" style={{marginBottom: '2rem'}}>
        <div className="flex justify-between items-center" style={{marginBottom: '1rem', borderBottom: '1px solid var(--border-color)', paddingBottom: '1rem'}}>
          <h2 className="card-title" style={{margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem'}}>
            <Building2 size={20} /> Company Profile (Payslip)
          </h2>
        </div>

        {companyLoading ? (
          <div style={{textAlign: 'center', padding: '2rem', color: 'var(--text-muted)'}}>Loading company profile...</div>
        ) : (
          <form onSubmit={handleSaveCompany}>
            <p style={{fontSize: '0.85rem', color: 'var(--text-muted)', marginTop: 0, marginBottom: '1rem'}}>
              These details appear on the header of every printed payslip.
            </p>
            <div className="form-row">
              <label className="form-label">Company Name</label>
              <input
                type="text"
                className="form-control"
                value={company.company_name}
                onChange={e => { setCompany({...company, company_name: e.target.value}); setCompanySaved(false); }}
                placeholder="e.g. PT. SAEKLINDO KARYA NUSANTARA"
              />
            </div>
            <div className="form-row">
              <label className="form-label">Company Address</label>
              <textarea
                className="form-control"
                rows={2}
                value={company.company_address}
                onChange={e => { setCompany({...company, company_address: e.target.value}); setCompanySaved(false); }}
                placeholder="Full company address..."
              />
            </div>
            <div className="form-row">
              <label className="form-label">Company Logo</label>
              <div style={{display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap'}}>
                <div style={{
                  width: '160px', height: '64px', border: '1px solid var(--border-color)', borderRadius: '8px',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff', overflow: 'hidden'
                }}>
                  {company.logo_url
                    ? <img src={company.logo_url} alt="Company logo" style={{maxHeight: '52px', maxWidth: '150px', objectFit: 'contain'}} />
                    : <span style={{fontSize: '0.75rem', color: 'var(--text-muted)'}}>No logo</span>}
                </div>
                <div style={{display: 'flex', gap: '0.5rem'}}>
                  <label className="btn btn-secondary" style={{cursor: 'pointer', margin: 0}}>
                    <Upload size={16} /> Upload Logo
                    <input type="file" accept="image/*" onChange={handleLogoChange} style={{display: 'none'}} />
                  </label>
                  {company.logo_url && (
                    <button type="button" className="btn btn-secondary" onClick={() => { setCompany({...company, logo_url: ''}); setCompanySaved(false); }}>
                      <Trash2 size={16} /> Remove
                    </button>
                  )}
                </div>
              </div>
              <span style={{fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.4rem', display: 'block'}}>
                PNG/JPG/SVG, max 400 KB. Leave empty to use the default logo.
              </span>
            </div>
            <div className="flex justify-end items-center gap-2" style={{marginTop: '1rem'}}>
              {companySaved && <span style={{fontSize: '0.85rem', color: 'var(--success)'}}>Saved.</span>}
              <button type="submit" className="btn btn-primary" disabled={companySaving}>
                <Save size={16} /> {companySaving ? 'Saving...' : 'Save Company Profile'}
              </button>
            </div>
          </form>
        )}
      </div>

      <div className="card" style={{marginBottom: '2rem'}}>
        <div className="flex justify-between items-center" style={{marginBottom: '1rem', borderBottom: '1px solid var(--border-color)', paddingBottom: '1rem'}}>
          <h2 className="card-title" style={{margin: 0}}>Department Configuration</h2>
          <button 
            className="btn btn-primary" 
            onClick={() => { setEditingId('new'); setFormData({name: '', description: ''}); }}
            disabled={editingId !== null}
          >
            <Plus size={16} /> Add Department
          </button>
        </div>

        {loading ? (
          <div style={{textAlign: 'center', padding: '2rem', color: 'var(--text-muted)'}}>Loading departments...</div>
        ) : (
          <div className="table-container">
            <table className="data-table">
              <thead>
                <tr>
                  <th style={{width: '30%'}}>Department Name</th>
                  <th style={{width: '50%'}}>Description</th>
                  <th style={{width: '20%', textAlign: 'right'}}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {editingId === 'new' && (
                  <tr>
                    <td>
                      <input 
                        type="text" 
                        className="form-control" 
                        placeholder="Name" 
                        value={formData.name} 
                        onChange={(e) => setFormData({...formData, name: e.target.value})}
                        autoFocus
                      />
                    </td>
                    <td>
                      <input 
                        type="text" 
                        className="form-control" 
                        placeholder="Description" 
                        value={formData.description} 
                        onChange={(e) => setFormData({...formData, description: e.target.value})}
                      />
                    </td>
                    <td style={{textAlign: 'right'}}>
                      <div className="flex justify-end gap-2">
                         <button className="btn btn-primary" onClick={handleSave} style={{padding: '0.4rem 0.75rem'}}><Save size={14}/></button>
                         <button className="btn btn-secondary" onClick={handleCancelEdit} style={{padding: '0.4rem 0.75rem'}}><X size={14}/></button>
                      </div>
                    </td>
                  </tr>
                )}
                
                {departments.map(dept => (
                  <tr key={dept.id}>
                    {editingId === dept.id ? (
                      <>
                        <td>
                          <input 
                            type="text" 
                            className="form-control" 
                            value={formData.name} 
                            onChange={(e) => setFormData({...formData, name: e.target.value})}
                          />
                        </td>
                        <td>
                          <input 
                            type="text" 
                            className="form-control" 
                            value={formData.description} 
                            onChange={(e) => setFormData({...formData, description: e.target.value})}
                          />
                        </td>
                        <td style={{textAlign: 'right'}}>
                           <div className="flex justify-end gap-2">
                             <button className="btn btn-primary" onClick={handleSave} style={{padding: '0.4rem 0.75rem'}}><Save size={14}/></button>
                             <button className="btn btn-secondary" onClick={handleCancelEdit} style={{padding: '0.4rem 0.75rem'}}><X size={14}/></button>
                          </div>
                        </td>
                      </>
                    ) : (
                      <>
                        <td><span className="font-medium">{dept.name}</span></td>
                        <td><span className="text-muted">{dept.description || '-'}</span></td>
                        <td style={{textAlign: 'right'}}>
                          <div className="flex justify-end gap-2">
                            <button className="btn-icon" onClick={() => handleEdit(dept)} title="Edit"><Edit2 size={18} /></button>
                            <button className="btn-icon" style={{color: 'var(--danger)'}} onClick={() => handleDelete(dept.id)} title="Delete"><Trash2 size={18} /></button>
                          </div>
                        </td>
                      </>
                    )}
                  </tr>
                ))}
                {departments.length === 0 && editingId !== 'new' && (
                  <tr><td colSpan="3" style={{textAlign: 'center', padding: '2rem'}}>No departments configured.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default Settings;
