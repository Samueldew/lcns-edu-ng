import React, { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';

const SCHOOL_LOGO = 'https://liqwfikatnkndbdbdarx.supabase.co/storage/v1/object/public/uploads/school_logo_1791012211898.jpg';

// HOD — VIEW ONLY — Exam Officer is the ONLY approver for Course Registration
// HOD does NOT approve, does NOT change status. Status stays APPROVED.
export const CourseRegistrationApproval = ({ currentUser }: any) => {
  const [allRegs, setAllRegs] = useState<any[]>([]);
  const [filter, setFilter] = useState('APPROVED');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);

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
  shown.forEach((r: any) => {
    const k = `${r.matric_no}|${r.session}|${normSem(r.semester)}`;
    if (!grouped[k]) grouped[k] = [];
    grouped[k].push(r);
  });

  return (
    <div className="bg-white rounded-3xl border-2 border-blue-400 p-6 space-y-4">
      <div className="flex items-center gap-3 bg-blue-50 border-2 border-blue-300 p-4 rounded-xl">
        <img src={SCHOOL_LOGO} alt="LCNS Logo" className="w-14 h-14 object-contain" />
        <div>
          <h2 className="text-lg font-black text-blue-900">📚 Course Registration — HOD View Only</h2>
          <p className="text-xs font-bold mt-1">HOD does NOT approve course registration. ONLY Exam Officer approves. HOD only views here.</p>
          <p className="text-xs mt-1">Total: <b>{allRegs.length}</b> | Approved by Exam Officer: <b>{allRegs.filter((r: any) => r.status === 'APPROVED').length}</b> | Pending: <b>{allRegs.filter((r: any) => (r.status || 'PENDING') === 'PENDING').length}</b></p>
        </div>
      </div>

      <div className="flex gap-2 flex-wrap">
        <button onClick={loadRegs} className="px-4 py-2.5 bg-slate-900 text-white rounded-xl text-xs font-black">🔄 Refresh</button>
        {['APPROVED', 'PENDING', 'ALL'].map((f) => (
          <button key={f} onClick={() => setFilter(f)} className={`px-3 py-2 rounded-full text-xs font-black ${filter === f ? 'bg-blue-700 text-white' : 'bg-slate-100'}`}>{f} ({allRegs.filter((r: any) => f === 'ALL' || (r.status || 'PENDING') === f).length})</button>
        ))}
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search Matric / Name / Course" className="py-2 px-3 border rounded-xl text-xs font-bold outline-none flex-1 min-w-[200px]" />
      </div>

      {loading && <p className="text-xs font-bold">Loading...</p>}
      {Object.keys(grouped).length === 0 && !loading && <div className="p-8 text-center text-gray-500 text-sm">No registrations in {filter} yet.</div>}

      {Object.entries(grouped).map(([k, list]: any) => (
        <div key={k} className="border-2 rounded-2xl p-4">
          <p className="font-black text-sm">{getName(list[0])} - {list[0].matric_no} - {list[0].level} - {list[0].session} - {normSem(list[0].semester)} Semester</p>
          <p className="text-[11px] text-gray-500">Approved by Exam Officer: <b className="text-green-700">{list[0].approved_by || '-'}</b> {list[0].approved_at ? `on ${new Date(list[0].approved_at).toLocaleDateString()}` : ''}</p>
          {list.map((r: any) => (
            <div key={r.id} className="flex justify-between text-sm border-b py-1"><span>{r.course_code} - {r.course_title} ({r.credit_unit} CU)</span><span className={`font-black ${r.status === 'APPROVED' ? 'text-green-700' : 'text-amber-700'}`}>{r.status || 'PENDING'}</span></div>
          ))}
          <p className="text-[11px] text-blue-700 font-bold mt-2">👁️ HOD View Only — No approval needed from HOD. Registrar will print after Exam Officer approval.</p>
        </div>
      ))}
    </div>
  );
};

export default CourseRegistrationApproval;
