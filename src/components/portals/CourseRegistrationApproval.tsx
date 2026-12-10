// ===== REGISTRAR PRINT APPROVED — WITH NEW WORKING LOGO + EXAM OFFICER NAME — COPY ALL =====
const RegistrarApprovedCoursePrint = () => {
  const [allRegs, setAllRegs] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [selectedStudent, setSelectedStudent] = useState<any>(null);
  const [filterSession, setFilterSession] = useState('ALL');
  const SCHOOL_LOGO = 'https://liqwfikatnkndbdbdarx.supabase.co/storage/v1/object/public/uploads/school_logo_NEW_2024.jpg.jpg';

  const loadApproved = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase.from('course_registrations').select('*').eq('status', 'APPROVED').order('created_at', { ascending: false });
      if (error) throw error;
      setAllRegs(data || []);
    } catch {
      const local = JSON.parse(localStorage.getItem('lcns_course_registrations') || '[]');
      setAllRegs(local.filter((r: any) => r.status === 'APPROVED'));
    }
    setLoading(false);
  };
  useEffect(() => { loadApproved(); }, []);

  const getName = (r: any) => r.student_name || r.full_name || r.name || '';
  const normSem = (s: any) => { const v = String(s || '').toLowerCase(); if (v.includes('second') || v.includes('2nd') || v === '2') return 'Second'; return 'First'; };

  const grouped: any[] = (() => {
    const map: any = {};
    allRegs.forEach((r: any) => {
      const key = `${r.matric_no}|${r.session}|${normSem(r.semester)}`;
      if (!map[key]) map[key] = { key, matric_no: r.matric_no, name: getName(r), level: r.level, session: r.session, semester: normSem(r.semester), approved_by: r.approved_by, approved_by_role: r.approved_by_role, approved_at: r.approved_at, courses: [] };
      map[key].courses.push(r);
    });
    return Object.values(map);
  })();

  const sessions = ['ALL', ...Array.from(new Set(allRegs.map((r: any) => r.session).filter(Boolean)))];
  const filtered = grouped.filter((g: any) => {
    if (filterSession !== 'ALL' && g.session !== filterSession) return false;
    if (!search) return true;
    const q = search.toLowerCase();
    return (g.matric_no || '').toLowerCase().includes(q) || (g.name || '').toLowerCase().includes(q);
  });

  if (selectedStudent) {
    const totalUnits = selectedStudent.courses.reduce((sum: number, c: any) => sum + Number(c.credit_unit || 3), 0);
    const examOfficerName = selectedStudent.approved_by || selectedStudent.courses[0]?.approved_by || 'EXAM OFFICER';
    const approvedDate = selectedStudent.approved_at || selectedStudent.courses[0]?.approved_at;
    return (
      <div>
        <style>{`@media print { body * { visibility: hidden; } #registrar-approved-print, #registrar-approved-print * { visibility: visible; } #registrar-approved-print { position: absolute; left: 0; top: 0; width: 100%; padding: 20px; } #registrar-approved-print img { visibility: visible !important; display: block !important; } .no-print { display: none !important; } }`}</style>
        <div className="no-print flex gap-2 mb-4">
          <button onClick={() => setSelectedStudent(null)} className="px-4 py-2 bg-slate-200 rounded-xl text-xs font-black">← Back to List</button>
          <button onClick={() => window.print()} className="px-4 py-2 bg-slate-900 text-white rounded-xl text-xs font-black">🖨️ Print / Save as PDF</button>
        </div>

        <div id="registrar-approved-print" className="bg-white border-2 p-6 max-w-[800px] mx-auto text-slate-900">
          {/* ===== HEADER WITH NEW WORKING LOGO ===== */}
          <div className="flex items-center justify-center gap-4 border-b-4 border-emerald-800 pb-3" style={{ printColorAdjust: 'exact', WebkitPrintColorAdjust: 'exact' }}>
            <img src={SCHOOL_LOGO} alt="LCNS Logo" style={{ width: 80, height: 80, objectFit: 'contain', display: 'block' }} crossOrigin="anonymous" />
            <div className="text-center">
              <h1 className="text-xl font-black uppercase leading-tight">Labe College of Nursing Sciences</h1>
              <p className="text-xs">Catholic Diocese of Gboko, Benue State — P.M.B. 1955, Gboko</p>
              <p className="text-xs font-bold mt-1">APPROVED COURSE REGISTRATION FORM</p>
            </div>
            <img src={SCHOOL_LOGO} alt="LCNS Logo" style={{ width: 80, height: 80, objectFit: 'contain', display: 'block' }} crossOrigin="anonymous" />
          </div>

          <div className="text-center mt-3">
            <span className="inline-block px-4 py-1 bg-green-600 text-white text-[11px] font-black rounded-full">✅ APPROVED BY EXAM OFFICER</span>
          </div>

          <div className="grid grid-cols-2 gap-2 mt-4 text-xs border p-3 rounded">
            <p><b>Full Name:</b> {selectedStudent.name}</p>
            <p><b>Matric No:</b> {selectedStudent.matric_no}</p>
            <p><b>Level:</b> {selectedStudent.level}</p>
            <p><b>Session:</b> {selectedStudent.session}</p>
            <p><b>Semester:</b> {selectedStudent.semester} Semester</p>
            <p><b>Total Courses:</b> {selectedStudent.courses.length} | <b>Total Units:</b> {totalUnits}</p>
          </div>

          <div className="mt-4 bg-green-50 border-2 border-green-600 rounded-xl p-3 text-xs">
            <p className="font-black text-green-900 text-sm">✅ APPROVED BY EXAM OFFICER</p>
            <div className="grid grid-cols-2 gap-2 mt-2">
              <p><b>Exam Officer Name:</b> <span className="font-black uppercase text-[13px]">{examOfficerName}</span></p>
              <p><b>Role:</b> {selectedStudent.approved_by_role || 'EXAM_OFFICER'}</p>
              <p><b>Approved Date:</b> {approvedDate ? new Date(approvedDate).toLocaleDateString() : '-'}</p>
              <p><b>Status:</b> <span className="font-black text-green-700">APPROVED</span></p>
            </div>
          </div>

          <table className="w-full text-xs mt-4 border">
            <thead className="bg-emerald-900 text-white"><tr><th className="p-2 text-left">S/N</th><th className="p-2 text-left">Course Code</th><th className="p-2 text-left">Course Title</th><th className="p-2">Credit Unit</th><th className="p-2">Status</th></tr></thead>
            <tbody>{selectedStudent.courses.map((c: any, i: number) => (<tr key={c.id || i} className="border-b"><td className="p-2">{i + 1}</td><td className="p-2 font-mono font-bold">{c.course_code}</td><td className="p-2">{c.course_title}</td><td className="p-2 text-center">{c.credit_unit || 3}</td><td className="p-2 text-center font-black text-green-700">APPROVED</td></tr>))}</tbody>
          </table>

          <p className="text-[11px] mt-3">This certifies that the above courses have been approved by the Exam Officer named above. Student is eligible to sit for examinations in the listed courses for this session/semester.</p>

          <div className="grid grid-cols-3 gap-4 mt-10 text-xs text-center">
            <div><div className="border-t-2 border-slate-900 pt-1 mt-10"><b>Student Signature</b><br />{selectedStudent.name}<br />Date: ___________</div></div>
            <div><div className="border-t-2 border-slate-900 pt-1 mt-10"><b>Exam Officer</b><br /><span className="font-black uppercase">{examOfficerName}</span><br />Date: ___________</div></div>
            <div><div className="border-t-2 border-slate-900 pt-1 mt-10"><b>Registrar</b><br />Date: ___________</div></div>
          </div>

          <p className="text-[10px] text-center mt-6 text-slate-500">Generated from LCNS ERP — Registrar Approved Courses Print — {new Date().toLocaleString()}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-3xl border-2 border-emerald-400 p-6 space-y-4">
      <div className="bg-emerald-50 border-2 border-emerald-300 p-4 rounded-xl">
        <h2 className="text-lg font-black text-emerald-900">📄 Approved Courses — Print (Registrar)</h2>
        <p className="text-xs font-bold mt-1">Only courses APPROVED by Exam Officer show here. Print form has School Logo + Exam Officer Name.</p>
        <p className="text-xs mt-1">Total Approved Students: <b>{grouped.length}</b> | Total Approved Courses: <b>{allRegs.length}</b></p>
      </div>
      <div className="flex gap-2 flex-wrap">
        <button onClick={loadApproved} className="px-4 py-2.5 bg-slate-900 text-white rounded-xl text-xs font-black">🔄 Refresh Approved</button>
        <select value={filterSession} onChange={e => setFilterSession(e.target.value)} className="px-3 py-2.5 border-2 rounded-xl text-xs font-black"><option value="ALL">All Sessions</option>{sessions.filter(s => s !== 'ALL').map((s: any) => <option key={s} value={s}>{s}</option>)}</select>
        <div className="flex items-center gap-2 bg-slate-50 border rounded-xl px-3 flex-1 min-w-[200px]"><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search Matric / Name" className="py-2 text-xs font-bold outline-none bg-transparent w-full" /></div>
      </div>
      {loading && <p className="text-xs font-bold">Loading approved...</p>}
      {!loading && filtered.length === 0 && <div className="p-8 text-center text-gray-500 text-sm">No APPROVED registrations yet.<br />Exam Officer must APPROVE first.</div>}
      <div className="space-y-3">{filtered.map((g: any) => (
        <div key={g.key} className="border-2 rounded-2xl p-4">
          <div className="flex justify-between items-start gap-2">
            <div><p className="font-black text-sm">{g.name} — {g.matric_no}</p><p className="text-xs text-gray-500">{g.level} • {g.session} • {g.semester} Semester</p><p className="text-xs font-bold text-green-700 mt-1">✅ Approved by: {g.approved_by || 'EXAM OFFICER'}</p><p className="text-xs mt-1">{g.courses.map((c: any) => c.course_code).join(', ')}</p></div>
            <button onClick={() => setSelectedStudent(g)} className="px-4 py-2 bg-emerald-700 text-white rounded-xl text-xs font-black shrink-0">🖨️ Print / PDF ({g.courses.length})</button>
          </div>
        </div>))}
      </div>
    </div>
  );
};
