import React, { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';

const SCHOOL_LOGO = 'https://liqwfikatnkndbdbdarx.supabase.co/storage/v1/object/public/school-assets/logo-main-1792311488006.jpg';

export const CourseRegistrationApproval = ({ currentUser }: any) => {
  const [allRegs, setAllRegs] = useState<any[]>([]);
  const [filter, setFilter] = useState('APPROVED');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);
  const loadRegs = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase.from('course_registrations').select('*').order('created_at', { ascending: false });
      if (error) throw error;
      setAllRegs(data || []);
    } catch (e: any) { alert('Failed to load: ' + e.message); }
    setLoading(false);
  };
  useEffect(() => { loadRegs(); }, []);
  const getName = (r: any) => r.student_name || r.full_name || r.name || '';
  const normSem = (s: any) => { const v = String(s || '').toLowerCase(); if (v.includes('second') || v.includes('2nd') || v === '2') return 'Second'; return 'First'; };
  const shown = allRegs.filter((r: any) => filter === 'ALL' || (r.status || 'PENDING') === filter).filter((r: any) => {
    if (!search) return true;
    const q = search.toLowerCase();
    return (r.matric_no || '').toLowerCase().includes(q) || getName(r).toLowerCase().includes(q) || (r.course_code || '').toLowerCase().includes(q);
  });
  const grouped: any = {};
  shown.forEach((r: any) => { const k = `${r.matric_no}|${r.session}|${normSem(r.semester)}`; if (!grouped[k]) grouped[k] = []; grouped[k].push(r); });
  return (
    <div className="bg-white rounded-3xl border-2 border-blue-400 p-6 space-y-4">
      <div className="flex items-center gap-3 bg-blue-50 border-2 border-blue-300 p-4 rounded-xl">
        {!logoFailed ? (
          <img src={SCHOOL_LOGO} alt="LCNS" crossOrigin="anonymous" referrerPolicy="no-referrer" onError={() => setLogoFailed(true)} style={{ width: 56, height: 56, minWidth: 56, minHeight: 56, objectFit: 'contain', display: 'block', background: '#fff', borderRadius: 9999, border: '2px solid #1e40af' }} />
        ) : (
          <div style={{ width: 56, height: 56, minWidth: 56, display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#065f46', color: '#fff', fontWeight: 900, fontSize: 12, borderRadius: 9999 }}>LCNS</div>
        )}
        <div>
          <h2 className="text-lg font-black text-blue-900">📚 Course Registration — HOD View Only</h2>
          <p className="text-xs font-bold mt-1">HOD does NOT approve. ONLY Exam Officer approves.</p>
          <p className="text-xs mt-1">Total: <b>{allRegs.length}</b> | Approved by Exam Officer: <b>{allRegs.filter((r: any) => r.status === 'APPROVED').length}</b></p>
        </div>
      </div>
      <div className="flex gap-2 flex-wrap">
        <button onClick={loadRegs} className="px-4 py-2.5 bg-slate-900 text-white rounded-xl text-xs font-black">🔄 Refresh</button>
        {['APPROVED', 'PENDING', 'ALL'].map((f) => (
          <button key={f} onClick={() => setFilter(f)} className={`px-3 py-2 rounded-full text-xs font-black ${filter === f ? 'bg-blue-700 text-white' : 'bg-slate-100'}`}>{f}</button>
        ))}
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search Matric / Name / Course" className="py-2 px-3 border rounded-xl text-xs font-bold outline-none flex-1 min-w-[200px]" />
      </div>
      {loading && <p className="text-xs font-bold">Loading...</p>}
      {Object.entries(grouped).map(([k, list]: any) => (
        <div key={k} className="border-2 rounded-2xl p-4">
          <p className="font-black text-sm">{getName(list[0])} - {list[0].matric_no} - {list[0].level} - {list[0].session} - {normSem(list[0].semester)} Semester</p>
          <p className="text-[11px] text-gray-500">Approved by Exam Officer: <b className="text-green-700">{list[0].approved_by || '-'}</b></p>
          {list.map((r: any) => (
            <div key={r.id} className="flex justify-between text-sm border-b py-1"><span>{r.course_code} - {r.course_title} ({r.credit_unit} CU)</span><span className={`font-black ${r.status === 'APPROVED' ? 'text-green-700' : 'text-amber-700'}`}>{r.status || 'PENDING'}</span></div>
          ))}
          <p className="text-[11px] text-blue-700 font-bold mt-2">👁️ HOD View Only — No approval needed from HOD.</p>
        </div>
      ))}
    </div>
  );
};
export default CourseRegistrationApproval;
