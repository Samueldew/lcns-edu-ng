import React, { useState, useEffect, useRef } from 'react';
import { supabase } from '../../lib/supabase';
import { User, BookOpen, Award, FileText } from 'lucide-react';

const COLLEGE_CONFIG = { CURRENT_SESSION: '2026/2027', COLLEGE_NAME: 'LABE College of Nursing Sciences, Gboko' } as any;
const StorageService = {
  getCurrentUser: () => { try { for (const k of ['lcns_erp_current_user', 'lcns_current_user', 'lcns_user']) { const v = localStorage.getItem(k); if (v) return JSON.parse(v); } return null; } catch { return null; } },
  getStudents: () => { try { return JSON.parse(localStorage.getItem('lcns_students') || '[]'); } catch { return []; } },
  getCourses: () => { try { return JSON.parse(localStorage.getItem('lcns_courses') || '[]'); } catch { return []; } },
  getResults: () => { try { return JSON.parse(localStorage.getItem('lcns_results') || '[]'); } catch { return []; } },
  getPayments: () => { try { return JSON.parse(localStorage.getItem('lcns_payments') || '[]'); } catch { return []; } },
} as any;
const ApiService = {
  calculateGPA: (matricNo: string, semester: string, session: string) => {
    try {
      const all = JSON.parse(localStorage.getItem('lcns_results') || '[]');
      const mine = all.filter((r: any) => r.matricNo === matricNo);
      let cu = 0, gp = 0;
      mine.forEach((r: any) => { const c = r.credit_unit || 3; const s = r.score || r.totalScore || 0; const p = s >= 70 ? 4 : s >= 60 ? 3 : s >= 50 ? 2 : s >= 40 ? 1 : 0; cu += c; gp += c * p; });
      return { gpa: cu > 0 ? gp / cu : 0 };
    } catch { return { gpa: 0 }; }
  },
} as any;

export const gradeSystem = (score: number) => {
  if (score >= 70) return { grade: 'A', point: 4, remark: 'Excellent' };
  if (score >= 60) return { grade: 'B', point: 3, remark: 'Very Good' };
  if (score >= 50) return { grade: 'C', point: 2, remark: 'Good' };
  if (score >= 40) return { grade: 'D', point: 1, remark: 'Pass' };
  return { grade: 'F', point: 0, remark: 'Fail - Carry Over' };
};

export const getClassOfDiploma = (cgpa: number) => {
  if (cgpa >= 3.5) return { class: 'DISTINCTION', color: 'bg-green-600 text-white', desc: 'Distinction 3.50-4.00' };
  if (cgpa >= 3.0) return { class: 'UPPER CREDIT', color: 'bg-blue-600 text-white', desc: 'Upper Credit 3.00-3.49' };
  if (cgpa >= 2.5) return { class: 'LOWER CREDIT', color: 'bg-yellow-500 text-black', desc: 'Lower Credit 2.50-2.99 - Qualified for HND' };
  if (cgpa >= 2.0) return { class: 'PASS', color: 'bg-orange-500 text-white', desc: 'Pass 2.00-2.49' };
  return { class: 'FAIL - SPILL OVER', color: 'bg-red-600 text-white', desc: 'Fail Below 2.00 - Spill Over' };
};

const useSenateRatification = (session: string, semester: string) => {
  const [senateData, setSenateData] = useState<any>(() => {
    try {
      const v = localStorage.getItem('lcns_senate_approved');
      if (v === 'true') return { approved: true, date: new Date().toISOString(), provostName: 'Provost', session, semester };
      const logs = JSON.parse(localStorage.getItem('lcns_audit_logs') || '[]');
      const ratLog = logs.find((l: any) => l.action === 'SENATE_RATIFICATION' || l.action?.includes('SENATE'));
      if (ratLog) return { approved: true, date: ratLog.timestamp || new Date().toISOString(), provostName: ratLog.user || 'Provost', session, semester };
      return { approved: false, date: '', provostName: '', session, semester };
    } catch { return { approved: false, date: '', provostName: '', session, semester }; }
  });
  useEffect(() => {
    const check = () => {
      try {
        const logs = JSON.parse(localStorage.getItem('lcns_audit_logs') || '[]');
        const ratLog = logs.find((l: any) => l.action === 'SENATE_RATIFICATION');
        if (ratLog) { setSenateData({ approved: true, date: ratLog.timestamp, provostName: ratLog.user || 'Provost', session, semester }); return; }
        const v = localStorage.getItem('lcns_senate_approved');
        if (v === 'true') setSenateData({ approved: true, date: new Date().toISOString(), provostName: 'Provost', session, semester });
      } catch {}
    };
    check(); window.addEventListener('storage', check); window.addEventListener('lcns_storage_update', check);
    const iv = setInterval(check, 3000);
    return () => { window.removeEventListener('storage', check); window.removeEventListener('lcns_storage_update', check); clearInterval(iv); };
  }, [session, semester]);
  return senateData;
};

const ApplicantDashboardCBT = ({ applicant }: { applicant: any }) => {
  const [showExam, setShowExam] = useState(false);
  const [selectedExam, setSelectedExam] = useState<any>(null);
  const [questions, setQuestions] = useState<any[]>(() => { try { const q1 = JSON.parse(localStorage.getItem('lcns_cbt_questions') || '[]'); const q2 = JSON.parse(localStorage.getItem('lcns_entrance_questions') || '[]'); return [...q1, ...q2]; } catch { return []; } });
  const [cbtExams, setCbtExams] = useState<any[]>(() => { try { const e1 = JSON.parse(localStorage.getItem('lcns_cbt_exams') || '[]'); const e2 = JSON.parse(localStorage.getItem('lcns_applicant_exams') || '[]'); return [...e1, ...e2]; } catch { return []; } });
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [timeLeft, setTimeLeft] = useState(2400);
  const [attempts, setAttempts] = useState<any[]>(() => { try { return JSON.parse(localStorage.getItem('lcns_cbt_attempts') || '[]'); } catch { return []; } });
  const [submitting, setSubmitting] = useState(false);
  useEffect(() => {
    const loadAll = async () => {
      try {
        const e1 = JSON.parse(localStorage.getItem('lcns_cbt_exams') || '[]'); const e2 = JSON.parse(localStorage.getItem('lcns_applicant_exams') || '[]'); setCbtExams([...e1, ...e2]);
        const q1 = JSON.parse(localStorage.getItem('lcns_cbt_questions') || '[]'); const q2 = JSON.parse(localStorage.getItem('lcns_entrance_questions') || '[]'); setQuestions([...q1, ...q2]);
        setAttempts(JSON.parse(localStorage.getItem('lcns_cbt_attempts') || '[]'));
        try { const { data } = await supabase.from('cbt_attempts').select('*').eq('student_email', (applicant.email || '').toLowerCase()); if (data && data.length > 0) setAttempts(data); } catch {}
      } catch {}
    };
    loadAll(); window.addEventListener('lcns_storage_update', loadAll);
    return () => window.removeEventListener('lcns_storage_update', loadAll);
  }, []);
  useEffect(() => {
    if (!showExam) return;
    setTimeLeft((selectedExam?.duration_minutes || 40) * 60);
    const iv = setInterval(() => setTimeLeft(t => { if (t <= 1) { clearInterval(iv); return 0; } return t - 1; }), 1000);
    return () => clearInterval(iv);
  }, [showExam, selectedExam]);
  const submitCbt = async () => {
    if (!selectedExam) return;
    if (!confirm('Submit CBT now? You cannot change answers after.')) return;
    setSubmitting(true);
    try {
      const examQs = questions.filter((q: any) => q.exam_id === selectedExam.id);
      const qs = examQs.length > 0 ? examQs : (selectedExam.questions || []);
      let score = 0; let total = 0;
      qs.forEach((q: any) => { const m = q.marks || 10; total += m; if (answers[q.id] === q.correct_option) score += m; });
      if (total === 0) total = 100;
      const cleanEmail = (applicant.email || '').toLowerCase();
      const row = { id: `ATT-${Date.now()}`, exam_id: selectedExam.id, exam_title: selectedExam.title, course_code: selectedExam.course_code, student_email: cleanEmail, student_name: applicant.fullName || applicant.name || '', matric_no: applicant.matricNo || applicant.matric_no || '', score, total_marks: total, answers, submitted_at: new Date().toISOString() };
      const { error } = await supabase.from('cbt_attempts').insert(row);
      if (error) alert('CBT backend save failed: ' + error.message);
      const all = JSON.parse(localStorage.getItem('lcns_cbt_attempts') || '[]'); localStorage.setItem('lcns_cbt_attempts', JSON.stringify([row, ...all]));
      setAttempts([row, ...attempts]);
      alert(`CBT Submitted! Score: ${score}/${total}`);
      window.dispatchEvent(new Event('lcns_storage_update')); setShowExam(false); setSelectedExam(null); setAnswers({});
    } catch (e: any) { alert('Submit failed: ' + e.message); }
    setSubmitting(false);
  };
  if (showExam && selectedExam) {
    const qs = questions.filter((q: any) => q.exam_id === selectedExam.id);
    const showQs = qs.length > 0 ? qs : (selectedExam.questions || []);
    const mins = Math.floor(timeLeft / 60); const secs = timeLeft % 60;
    return (
      <div className="bg-white rounded-3xl border-2 p-5 space-y-4">
        <div className="flex justify-between items-center"><div><h3 className="font-black">{selectedExam.title} - {selectedExam.course_code}</h3><p className="text-xs text-gray-500">Answer all questions, then Submit.</p></div><span className="bg-red-600 text-white px-3 py-1 rounded-full font-black text-sm">⏰ {mins}:{String(secs).padStart(2, '0')}</span></div>
        {showQs.map((q: any, idx: number) => (
          <div key={q.id || idx} className="border-2 rounded-2xl p-4 bg-slate-50">
            <p className="font-black text-sm">Q{idx + 1}. {q.question_text}</p>
            <div className="grid gap-2 mt-2">
              {['A', 'B', 'C', 'D'].map(opt => {
                const txt = q[`option_${opt.toLowerCase()}`]; if (!txt && opt !== 'A' && opt !== 'B') return null;
                return <label key={opt} className={`border-2 rounded-xl p-2.5 flex gap-2 cursor-pointer text-sm ${answers[q.id] === opt ? 'border-emerald-600 bg-emerald-50 font-bold' : 'bg-white'}`}><input type="radio" name={`q-${q.id}`} checked={answers[q.id] === opt} onChange={() => setAnswers({ ...answers, [q.id]: opt })} /> <b>{opt}.</b> {txt}</label>;
              })}
            </div>
          </div>
        ))}
        {showQs.length === 0 && <p className="text-center text-gray-500 py-6">No questions in this exam yet.</p>}
        <div className="flex gap-2"><button onClick={() => { setShowExam(false); setSelectedExam(null); }} className="flex-1 bg-slate-200 py-3 rounded-xl font-black">Cancel</button><button onClick={submitCbt} disabled={submitting} className="flex-1 bg-emerald-700 text-white py-3 rounded-xl font-black disabled:opacity-50">{submitting ? 'Submitting...' : 'SUBMIT CBT NOW'}</button></div>
      </div>
    );
  }
  return (
    <div className="bg-white rounded-3xl border-2 p-5">
      <h3 className="font-black">CBT Exams</h3>
      <p className="text-xs text-gray-500">When lecturer publishes a CBT, it appears here.</p>
      {cbtExams.filter((e: any) => e.is_published !== false).map((e: any) => {
        const done = attempts.find((a: any) => a.exam_id === e.id);
        return (
          <div key={e.id} className="border-2 rounded-2xl p-3 mt-2 flex justify-between items-center"><div><p className="font-black text-sm">{e.title} - {e.course_code}</p><p className="text-xs text-gray-500">{e.duration_minutes || 40} mins • {e.questions?.length || ''} Questions {done ? `• Submitted: ${done.score}/${done.total_marks}` : ''}</p></div>
          {done ? <span className="px-3 py-1.5 bg-emerald-100 text-emerald-800 rounded-xl text-xs font-black">Done {done.score}/{done.total_marks}</span> : <button onClick={() => { setSelectedExam(e); setShowExam(true); setAnswers({}); }} className="px-3 py-1.5 bg-emerald-700 text-white rounded-xl text-xs font-black">Start Exam</button>}</div>
        );
      })}
      {cbtExams.filter((e: any) => e.is_published !== false).length === 0 && <p className="text-center text-gray-500 py-4 text-sm">No CBT exam yet.</p>}
    </div>
  );
};

const StudentAssignments = ({ studentEmail, matricNo, studentName }: any) => {
  const [list, setList] = useState<any[]>([]); const [subs, setSubs] = useState<any[]>([]);
  const [answer, setAnswer] = useState<Record<string, string>>({}); const [file, setFile] = useState<Record<string, File | null>>({});
  const [loading, setLoading] = useState(false);
  const load = async () => {
    let a: any[] = []; try { const { data } = await supabase.from('assignments').select('*').order('created_at', { ascending: false }); if (data && data.length > 0) a = data; } catch {}
    if (a.length === 0) a = JSON.parse(localStorage.getItem('lcns_assignments') || '[]');
    setList(a);
    let s: any[] = []; try { const { data } = await supabase.from('assignment_submissions').select('*').eq('student_email', (studentEmail || '').toLowerCase()); if (data && data.length > 0) s = data; } catch {}
    if (s.length === 0) s = JSON.parse(localStorage.getItem('lcns_assignment_submissions') || '[]').filter((x: any) => (x.student_email || '').toLowerCase() === (studentEmail || '').toLowerCase());
    setSubs(s);
  };
  useEffect(() => { load(); const h = () => load(); window.addEventListener('lcns_storage_update', h); const iv = setInterval(load, 5000); return () => { window.removeEventListener('lcns_storage_update', h); clearInterval(iv); }; }, []);
  const submit = async (a: any) => {
    setLoading(true);
    try {
      let fileUrl = ''; let fileName = '';
      if (file[a.id]) { fileName = `${a.course_code}_${Date.now()}_${file[a.id]!.name.replace(/\s/g, '_')}`; const { error } = await supabase.storage.from('assignment_submissions').upload(fileName, file[a.id]!); if (error) { alert('File failed: ' + error.message); setLoading(false); return; } const { data: pub } = supabase.storage.from('assignment_submissions').getPublicUrl(fileName); fileUrl = pub.publicUrl; }
      const row = { id: `SUB-${Date.now()}`, assignment_id: a.id, assignment_title: a.title, course_code: a.course_code, student_email: (studentEmail || '').toLowerCase(), student_name: studentName, matric_no: matricNo, answer_text: answer[a.id] || '', file_url: fileUrl, file_name: fileName, status: 'SUBMITTED', submitted_at: new Date().toISOString() };
      const { error } = await supabase.from('assignment_submissions').insert(row); if (error) alert('Submit failed: ' + error.message);
      const all = JSON.parse(localStorage.getItem('lcns_assignment_submissions') || '[]'); localStorage.setItem('lcns_assignment_submissions', JSON.stringify([row, ...all]));
      alert('Assignment Submitted!'); window.dispatchEvent(new Event('lcns_storage_update')); load();
    } catch (e: any) { alert('Submit failed: ' + e.message); }
    setLoading(false);
  };
  return (
    <div className="bg-white rounded-3xl border-2 border-orange-300 p-5 space-y-3">
      <h3 className="font-black">My Assignments ({list.length})</h3>
      <p className="text-xs text-gray-500">Lecturer uploads assignment here. Download it, answer, submit.</p>
      {list.map((a: any) => { const mine = subs.find((s: any) => s.assignment_id === a.id); return (
        <div key={a.id} className="border-2 rounded-2xl p-4 space-y-2">
          <p className="font-black">{a.title} - {a.course_code} • {a.total_marks} marks • Due: {a.due_date || 'No date'}</p>
          <p className="text-xs text-gray-600">{a.instructions}</p>
          <p className="text-xs text-orange-700 font-bold">Lecturer: {a.lecturer_name}</p>
          {a.file_url && <a href={a.file_url} target="_blank" className="text-blue-700 underline text-xs font-black">Download Assignment File</a>}
          {mine ? <p className="bg-emerald-50 border border-emerald-300 p-2 rounded-xl text-xs font-black">Submitted • Status: {mine.status} {mine.score !== null && mine.score !== undefined ? `• Score: ${mine.score}/${a.total_marks}` : '• Awaiting grading'}</p> : (
            <div className="space-y-2"><textarea value={answer[a.id] || ''} onChange={e => setAnswer({ ...answer, [a.id]: e.target.value })} placeholder="Type your answer here..." className="w-full p-2 border-2 rounded-xl text-xs" rows={3} /><input type="file" onChange={e => setFile({ ...file, [a.id]: e.target.files?.[0] || null })} className="p-2 border-2 rounded-xl text-xs" /><button onClick={() => submit(a)} disabled={loading} className="w-full bg-orange-700 text-white py-2.5 rounded-xl font-black text-xs disabled:opacity-50">{loading ? 'Submitting...' : 'SUBMIT ASSIGNMENT'}</button></div>
          )}
        </div> ); })}
      {list.length === 0 && <p className="text-center text-gray-500 py-6 text-sm">No assignment yet.</p>}
    </div>
  );
};

const StudentCourseRegistration = ({ matricNo, studentName, studentEmail, level, session, semester, availableCourses, carryovers }: any) => {
  const [selected, setSelected] = useState<string[]>([]);
  const [myRegs, setMyRegs] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [syncMsg, setSyncMsg] = useState('');
  const isMine = (r: any) => (r.matric_no === matricNo || r.matricNo === matricNo || r.matric_number === matricNo || (r.email || r.student_email || '').toLowerCase() === (studentEmail || '').toLowerCase());
  const normalizeLocal = (local: any[]) => {
    const out: any[] = [];
    local.forEach((r: any) => {
      if (r.courses && Array.isArray(r.courses)) {
        r.courses.forEach((c: any) => out.push({ id: `REG-${Date.now()}-${c.code}-${Math.floor(Math.random()*1000)}`, matric_no: matricNo, student_name: studentName, student_email: (studentEmail||'').toLowerCase(), level, session: r.session || session, semester: r.semester || semester, course_code: c.code, course_title: c.title, credit_unit: c.units || 3, status: r.status === 'APPROVED' ? 'APPROVED' : 'PENDING', created_at: r.createdAt || new Date().toISOString() }));
      } else if (r.course_code) {
        out.push({ id: r.id || `REG-${Date.now()}-${r.course_code}`, matric_no: matricNo, student_name: studentName, student_email: (studentEmail||'').toLowerCase(), level, session: r.session || session, semester: r.semester || semester, course_code: r.course_code, course_title: r.course_title, credit_unit: r.credit_unit || 3, status: r.status || 'PENDING', created_at: r.created_at || new Date().toISOString() });
      }
    });
    return out;
  };
  const syncOldToBackend = async () => {
    try {
      const allLocal = JSON.parse(localStorage.getItem('lcns_course_registrations') || '[]');
      const mineLocal = allLocal.filter(isMine);
      if (mineLocal.length === 0) { setSyncMsg('No old local registration found on this phone.'); return; }
      const rows = normalizeLocal(mineLocal);
      // Only push rows for current session to avoid mixing old sessions
      const toPush = rows.filter((r: any) => r.session === session);
      if (toPush.length === 0) { setSyncMsg('Old registration is for a different session (' + (mineLocal[0]?.session || '') + '). Register again for ' + session); return; }
      const { data: existing } = await supabase.from('course_registrations').select('course_code').eq('matric_no', matricNo).eq('session', session);
      const existingCodes = (existing || []).map((x: any) => x.course_code);
      const fresh = toPush.filter((r: any) => !existingCodes.includes(r.course_code));
      if (fresh.length === 0) { setSyncMsg('Already synced - Exams Officer should see it. Ask him to refresh + filter ALL.'); await loadMine(); return; }
      const { error } = await supabase.from('course_registrations').insert(fresh);
      if (error) { if (error.code === '23505' || String(error.message).includes('duplicate')) setSyncMsg('Already in backend - Exams Officer should see it after refresh.'); else setSyncMsg('Sync failed: ' + error.message); return; }
      setSyncMsg(`Synced ${fresh.length} course(s) to backend! Exams Officer can now see you.`);
      await loadMine();
    } catch (e: any) { setSyncMsg('Sync failed: ' + e.message); }
  };
  const loadMine = async () => {
    try {
      const { data } = await supabase.from('course_registrations').select('*').eq('matric_no', matricNo).eq('session', session).order('created_at');
      if (data && data.length > 0) { setMyRegs(data); return; }
      const allLocal = JSON.parse(localStorage.getItem('lcns_course_registrations') || '[]');
      const mineLocal = allLocal.filter(isMine);
      if (mineLocal.length > 0) {
        const rows = normalizeLocal(mineLocal).filter((r: any) => r.session === session);
        if (rows.length > 0) {
          setMyRegs(rows);
          // AUTO-MIGRATE: backend empty but phone has it -> push it once
          try {
            const { error } = await supabase.from('course_registrations').insert(rows);
            if (!error) { setSyncMsg(`Auto-synced ${rows.length} old course(s) to backend - Exams Officer can now see you.`); const { data: fresh } = await supabase.from('course_registrations').select('*').eq('matric_no', matricNo).eq('session', session).order('created_at'); if (fresh && fresh.length > 0) setMyRegs(fresh); }
          } catch {}
          return;
        }
      }
      setMyRegs([]);
    } catch {
      try { const allLocal = JSON.parse(localStorage.getItem('lcns_course_registrations') || '[]'); setMyRegs(normalizeLocal(allLocal.filter(isMine)).filter((r: any) => r.session === session)); } catch {}
    }
  };
  useEffect(() => { loadMine(); const h = () => loadMine(); window.addEventListener('lcns_storage_update', h); const iv = setInterval(loadMine, 5000); return () => { window.removeEventListener('lcns_storage_update', h); clearInterval(iv); }; }, [matricNo, session, semester]);
  const toggle = (code: string) => setSelected(s => s.includes(code) ? s.filter(c => c !== code) : [...s, code]);
  const submitReg = async () => {
    if (selected.length === 0) return alert('Select at least 1 course');
    const alreadyCodes = myRegs.map((r: any) => r.course_code);
    const toRegister = selected.filter(code => !alreadyCodes.includes(code));
    if (toRegister.length === 0) return alert('You already registered all selected courses. No need to register again. Click SYNC button below to push old one to Exams Officer.');
    if (toRegister.length !== selected.length) alert(`Note: ${selected.length - toRegister.length} already registered - skipped, will not duplicate.`);
    setLoading(true);
    try {
      const rows = toRegister.map(code => {
        const c: any = availableCourses.find((x: any) => (x.course_code || x.code) === code) || (carryovers || []).find((x: any) => x.course_code === code) || {};
        return { id: `REG-${Date.now()}-${code}-${Math.floor(Math.random() * 1000)}`, matric_no: matricNo, student_name: studentName, student_email: (studentEmail || '').toLowerCase(), level, session, semester, course_code: code, course_title: c.course_title || c.title || code, credit_unit: c.credit_unit || c.unit || 3, status: 'PENDING', created_at: new Date().toISOString() };
      });
      try { const { error } = await supabase.from('course_registrations').insert(rows); if (error) { if (error.code === '23505' || String(error.message).includes('duplicate')) { alert('Already registered before - duplicate blocked. Click SYNC to push to Exams Officer.'); setLoading(false); return; } throw error; } } catch (e: any) { if (e.code === '23505' || String(e.message).includes('duplicate')) { alert('Already registered - duplicate blocked.'); setLoading(false); return; } console.log('supabase insert fallback', e); }
      const all = JSON.parse(localStorage.getItem('lcns_course_registrations') || '[]');
      const filteredAll = all.filter((r: any) => !(isMine(r) && rows.some((n: any) => n.course_code === (r.course_code || r.courses?.[0]?.code) && (r.session || session) === session)));
      localStorage.setItem('lcns_course_registrations', JSON.stringify([...rows, ...filteredAll]));
      alert('Registration submitted! Waiting for approval.');
      setSelected([]); loadMine(); window.dispatchEvent(new Event('lcns_storage_update'));
    } catch (e: any) { alert('Submit failed: ' + e.message); }
    setLoading(false);
  };
  const approved = myRegs.filter((r: any) => r.status === 'APPROVED');
  const pending = myRegs.filter((r: any) => r.status === 'PENDING');
  const rejected = myRegs.filter((r: any) => r.status === 'REJECTED');  const printApprovedForm = async () => {
    if (approved.length === 0) return alert('No approved course yet. Wait for HOD / Exam Officer.');
    const w = window.open('', '_blank'); if (!w) return;
    const rows = approved.map((r: any, i: number) => `<tr><td style="border:1px solid #000;padding:8px">${i + 1}</td><td style="border:1px solid #000;padding:8px;font-weight:bold">${r.course_code}</td><td style="border:1px solid #000;padding:8px">${r.course_title}</td><td style="border:1px solid #000;padding:8px;text-align:center">${r.credit_unit}</td><td style="border:1px solid #000;padding:8px;text-align:center">${r.status}</td></tr>`).join('');
    const totalCU = approved.reduce((a: number, r: any) => a + Number(r.credit_unit || 0), 0);
    const LOGO_URL = 'https://liqwfikatnkndbdbdarx.supabase.co/storage/v1/object/public/school-assets/logo-main-1792311488006.jpg';
    let logoDataUrl = '';
    try {
      const res = await fetch(LOGO_URL);
      if (res.ok) {
        const blob = await res.blob();
        logoDataUrl = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result as string);
          reader.onerror = () => resolve('');
          reader.readAsDataURL(blob);
        });
      }
    } catch {}
    const logoSrc = logoDataUrl || LOGO_URL;
    const logoHtml = `<img src="${logoSrc}" style="width:85px;height:85px;object-fit:contain" />`;
    w.document.write(`<html><head><title>Approved Course Form - ${matricNo}</title></head><body style="font-family:Arial;padding:30px">
      <div style="text-align:center;border-bottom:4px double #000;padding-bottom:10px">
        ${logoHtml}
        <h1 style="margin:5px 0;font-size:23px">LABE COLLEGE OF NURSING SCIENCES</h1>
        <h2 style="margin:0;font-size:16px">CATHOLIC DIOCESE OF GBOKO, BENUE STATE</h2>
        <p style="margin:5px 0;font-size:12px">P.M.B. 1955, Gboko, Benue State | Email: info@lcns.edu.ng | APPROVED COURSE REGISTRATION FORM</p>
      </div>
      <h3 style="text-align:center;text-decoration:underline">APPROVED COURSE REGISTRATION FORM - ${session} - ${semester} Semester</h3>
      <table style="width:100%;font-size:13px"><tr><td><b>Full Name:</b> ${studentName}</td><td><b>Matric No:</b> ${matricNo}</td></tr><tr><td><b>Level:</b> ${level}</td><td><b>Session / Semester:</b> ${session} / ${semester}</td></tr><tr><td><b>Status:</b> <span style="color:green;font-weight:bold">APPROVED</span></td><td><b>Approved By:</b> ${approved[0]?.approved_by || ''} (${approved[0]?.approved_by_role || ''})</td></tr></table>
      <table style="width:100%;border-collapse:collapse;margin-top:15px;font-size:13px"><thead><tr><th style="border:1px solid #000;padding:8px;background:#000;color:#fff">S/N</th><th style="border:1px solid #000;padding:8px;background:#000;color:#fff">Course Code</th><th style="border:1px solid #000;padding:8px;background:#000;color:#fff">Course Title</th><th style="border:1px solid #000;padding:8px;background:#000;color:#fff">Credit Unit</th><th style="border:1px solid #000;padding:8px;background:#000;color:#fff">Status</th></tr></thead><tbody>${rows}</tbody></table>
      <p><b>Total Credit Units Approved: ${totalCU}</b> | Total Courses Approved: ${approved.length}</p>
      <div style="display:flex;justify-content:space-between;margin-top:60px;font-size:13px"><div>_________________________<br/>Student Signature & Date</div><div>_________________________<br/>Exam Officer / HOD Signature & Date</div><div>_________________________<br/>Provost / Registrar Stamp</div></div>
      <p style="text-align:center;font-size:11px;margin-top:30px">This form must be printed, signed and submitted to Exam Officer. Without approval stamp, registration is not valid.</p>
      <script>setTimeout(()=>window.print(), 800)</script></body></html>`);
    w.document.close();
  };
  const allToShow = [...availableCourses, ...(carryovers || []).filter((c: any) => !availableCourses.find((x: any) => (x.course_code || x.code) === c.course_code))];
  return (
    <div className="bg-white rounded-3xl border-2 p-5 space-y-4">
      <h3 className="font-black">Course Registration - {session} - {semester} Semester</h3>
      <div className="bg-yellow-50 border-2 border-yellow-400 p-3 rounded-xl text-xs font-bold">Select your courses → Submit → Wait for Exam Officer / HOD to APPROVE → Then PRINT Approved Form and submit hard copy.</div>
      {syncMsg && <div className="bg-emerald-50 border-2 border-emerald-400 p-3 rounded-xl text-xs font-bold text-emerald-800">{syncMsg}</div>}
      {myRegs.length > 0 && <button onClick={syncOldToBackend} className="w-full bg-blue-900 text-white py-2.5 rounded-xl font-black text-xs">🔄 SYNC MY OLD REGISTRATION TO EXAMS OFFICER (If he cannot see you, click this)</button>}
      <div className="grid md:grid-cols-2 gap-2">
        {allToShow.map((c: any) => {
          const code = c.course_code || c.code; const already = myRegs.find((r: any) => r.course_code === code);
          const isCarry = (carryovers || []).some((x: any) => x.course_code === code);
          return <label key={code} className={`border-2 rounded-xl p-3 flex gap-2 cursor-pointer ${selected.includes(code) ? 'border-emerald-600 bg-emerald-50' : ''} ${isCarry ? 'border-red-300 bg-red-50' : ''}`}><input type="checkbox" checked={selected.includes(code)} disabled={!!already} onChange={() => toggle(code)} /><div><p className="font-black text-sm">{code} - {c.course_title || c.title} {isCarry ? 'CARRYOVER' : ''}</p><p className="text-[11px] text-gray-500">{c.credit_unit || 3} CU • {already ? `Already: ${already.status}` : 'Not registered'}</p></div></label>
        })}
      </div>
      {allToShow.length === 0 && <p className="text-center text-gray-500 text-sm py-4">No courses for your level yet.</p>}
      <button onClick={submitReg} disabled={loading} className="w-full bg-emerald-800 text-white py-3 rounded-xl font-black">{loading ? 'Submitting...' : 'SUBMIT REGISTRATION FOR APPROVAL'}</button>
      <div className="border-t pt-3">
        <h4 className="font-black text-sm">My Registration Status</h4>
        <p className="text-xs">Approved: {approved.length} | Pending: {pending.length} | Rejected: {rejected.length}</p>
        {myRegs.map((r: any) => (<div key={r.id} className="flex justify-between border rounded-xl p-2 mt-2 text-sm"><span><b>{r.course_code}</b> - {r.course_title}</span><span className={`font-black ${r.status === 'APPROVED' ? 'text-green-700' : r.status === 'REJECTED' ? 'text-red-700' : 'text-amber-700'}`}>{r.status} {r.approved_by ? `by ${r.approved_by}` : ''}</span></div>))}
        {approved.length > 0 && <button onClick={printApprovedForm} className="w-full mt-3 bg-blue-900 text-white py-3 rounded-xl font-black">PRINT APPROVED COURSE FORM (With School Name + Logo)</button>}
        {approved.length === 0 && <p className="text-xs text-gray-500 mt-2">Print button will appear only after approval.</p>}
      </div>
    </div>
  );
};

export const CourseApprovalPanel = ({ approverName, approverRole }: any) => {
  const [regs, setRegs] = useState<any[]>([]);
  const [filter, setFilter] = useState('PENDING');
  const load = async () => {
    try { const { data } = await supabase.from('course_registrations').select('*').order('created_at', { ascending: false }); if (data && data.length > 0) { setRegs(data); return; } } catch {}
    setRegs(JSON.parse(localStorage.getItem('lcns_course_registrations') || '[]'));
  };
  useEffect(() => { load(); const h = () => load(); window.addEventListener('lcns_storage_update', h); const iv = setInterval(load, 5000); return () => { window.removeEventListener('lcns_storage_update', h); clearInterval(iv); }; }, []);
  const act = async (list: any[], status: string) => {
    if (status === 'REJECTED' && !confirm('Reject this registration?')) return;
    for (const r of list) { try { await supabase.from('course_registrations').update({ status, approved_by: approverName, approved_by_role: approverRole, approved_at: new Date().toISOString() }).eq('id', r.id); } catch {} }
    const all = JSON.parse(localStorage.getItem('lcns_course_registrations') || '[]').map((x: any) => list.find((y: any) => y.id === x.id) ? { ...x, status, approved_by: approverName, approved_by_role: approverRole } : x);
    localStorage.setItem('lcns_course_registrations', JSON.stringify(all));
    setRegs((prev: any[]) => prev.map((x: any) => list.find((y: any) => y.id === x.id) ? { ...x, status, approved_by: approverName, approved_by_role: approverRole } : x));
    window.dispatchEvent(new Event('lcns_storage_update'));
    alert(status === 'APPROVED' ? 'Approved! Student can now print form.' : 'Rejected.');
  };
  const shown = regs.filter((r: any) => filter === 'ALL' || r.status === filter);
  const byStudent: any = {}; shown.forEach((r: any) => { const k = `${r.matric_no}-${r.session}-${r.semester}`; if (!byStudent[k]) byStudent[k] = []; byStudent[k].push(r); });
  return (
    <div className="bg-white rounded-3xl border-2 p-5 space-y-3">
      <h3 className="font-black">Course Registration Approvals - {approverRole}</h3>
      <div className="flex gap-2 flex-wrap">{['PENDING', 'APPROVED', 'REJECTED', 'ALL'].map(f => (<button key={f} onClick={() => setFilter(f)} className={`px-3 py-1.5 rounded-full text-xs font-black ${filter === f ? 'bg-blue-900 text-white' : 'bg-slate-100'}`}>{f} ({regs.filter((r: any) => f === 'ALL' || r.status === f).length})</button>))}</div>
      {Object.entries(byStudent).map(([k, list]: any) => (
        <div key={k} className="border-2 rounded-2xl p-3">
          <p className="font-black text-sm">{list[0].student_name} - {list[0].matric_no} - {list[0].level} - {list[0].session} - {list[0].semester}</p>
          {list.map((r: any) => (<div key={r.id} className="flex justify-between text-sm border-b py-1"><span>{r.course_code} - {r.course_title} ({r.credit_unit} CU)</span><span className="font-black">{r.status}</span></div>))}
          {list[0].status === 'PENDING' && <div className="flex gap-2 mt-2"><button onClick={() => act(list, 'APPROVED')} className="flex-1 bg-emerald-700 text-white py-2 rounded-xl font-black text-xs">APPROVE ALL ({list.length})</button><button onClick={() => act(list, 'REJECTED')} className="flex-1 bg-red-600 text-white py-2 rounded-xl font-black text-xs">REJECT ALL</button></div>}
          {list[0].status !== 'PENDING' && <p className="text-[11px] text-gray-500 mt-1">Action by: {list[0].approved_by} ({list[0].approved_by_role})</p>}
        </div>
      ))}
      {Object.keys(byStudent).length === 0 && <p className="text-center text-gray-500 py-6 text-sm">No registrations in {filter} yet.</p>}
    </div>
  );
};

export const StudentPortal: React.FC = () => {
  const safeCurrentUser = (() => {
    try {
      const keys = ['lcns_erp_current_user', 'lcns-current-user', 'lcns_current_user', 'lcns_user'];
      for (const k of keys) { const v = localStorage.getItem(k); if (v) { const p = JSON.parse(v); if (p && p.email) return p; } }
      return StorageService.getCurrentUser();
    } catch { return null; }
  })();
  const currentStudentMatric = safeCurrentUser?.matricNo || safeCurrentUser?.matric_no || safeCurrentUser?.matricNumber || 'LCNS/2026/ND/014';
  const students = StorageService.getStudents() || [];
  let student = students.find((s) => s.matricNo === currentStudentMatric) || students[0];
  if (!student) {
    student = { matricNo: currentStudentMatric, fullName: safeCurrentUser?.fullName || 'LCNS Student', level: safeCurrentUser?.level || 'ND1', program: safeCurrentUser?.department || 'Nursing Sciences', department: 'Nursing Sciences', email: safeCurrentUser?.email || 'student@lcns.edu.ng', photoUrl: safeCurrentUser?.photoUrl || '', status: 'ACTIVE', session: '2026/2027' } as any;
  }
  const allCourses = StorageService.getCourses() || [];
  const allResults = StorageService.getResults() || [];
  const allPayments = StorageService.getPayments() || [];
  const [activeTab, setActiveTab] = useState<'courses' | 'results' | 'fees' | 'idcard' | 'cbt' | 'transcript' | 'materials' | 'register' | 'assignments'>('courses');
  const [selectedSemester, setSelectedSemester] = useState<'First' | 'Second'>('First');
  const [selectedSession, setSelectedSession] = useState(COLLEGE_CONFIG.CURRENT_SESSION || '2026/2027');
  const [resultComputation, setResultComputation] = useState<any[]>(() => { try { return JSON.parse(localStorage.getItem('lcns_results') || '[]'); } catch { return []; } });
  const [supabaseCourses, setSupabaseCourses] = useState<any[]>([]);
  const [availableCourses, setAvailableCourses] = useState<any[]>([]);
  const [registeredCourses, setRegisteredCourses] = useState<any[]>(() => { try { return JSON.parse(localStorage.getItem(`lcns_course_reg_${currentStudentMatric}`) || '[]'); } catch { return []; } });
  const [backendRegistrations, setBackendRegistrations] = useState<any[]>([]);
  const [currentSessionPortal, setCurrentSessionPortal] = useState<string>(COLLEGE_CONFIG.CURRENT_SESSION || '2026/2027');
  const [studentRealLevel, setStudentRealLevel] = useState<any>({ level: student.level, semester: 'First' });
  const [myCarryovers, setMyCarryovers] = useState<any[]>([]);
  const [carryoverLoading, setCarryoverLoading] = useState(false);
  const loadMyCarryovers = async () => {
    setCarryoverLoading(true);
    try {
      const { data } = await supabase.from('student_results_workflow').select('*').eq('matric_no', currentStudentMatric).order('session', { ascending: true });
      const rows = data || [];
      const localRows = rows.length === 0 ? resultComputation.filter((r: any) => (r.matricNo === currentStudentMatric || r.matric_no === currentStudentMatric)).map((r: any) => ({ ...r, matric_no: r.matricNo || r.matric_no, course_code: r.courseCode || r.course_code, course_title: r.courseTitle || r.course_title, total_score: r.score || r.totalScore || r.total_score, grade: gradeSystem(r.score || r.totalScore || 0).grade, session: r.session || selectedSession, semester: r.semester || 'First' })) : [];
      const all = rows.length > 0 ? rows : localRows;
      const latest: Record<string, any> = {}; const history: Record<string, any[]> = {};
      all.forEach((r: any) => { const k = r.course_code; if (!history[k]) history[k] = []; history[k].push(r); if (!latest[k] || (r.session || '') >= (latest[k].session || '')) latest[k] = r; });
      const carry = Object.values(latest).filter((r: any) => (r.grade === 'F' || Number(r.total_score || 0) < 40)).map((r: any) => { const hist = history[r.course_code] || []; const failCount = hist.filter((h: any) => h.grade === 'F' || Number(h.total_score || 0) < 40).length; return { ...r, attempt: failCount, failedSessions: hist.filter((h: any) => h.grade === 'F' || Number(h.total_score || 0) < 40).map((h: any) => h.session), isCarryover: true }; });
      setMyCarryovers(carry);
    } catch (e) { console.log(e); }
    setCarryoverLoading(false);
  };
  useEffect(() => { loadMyCarryovers(); }, [currentStudentMatric]);
  useEffect(() => {
    const loadResults = () => { try { setResultComputation(JSON.parse(localStorage.getItem('lcns_results') || '[]')); } catch {} };
    loadResults(); window.addEventListener('lcns_storage_update', loadResults); window.addEventListener('storage', loadResults);
    return () => { window.removeEventListener('lcns_storage_update', loadResults); window.removeEventListener('storage', loadResults); };
  }, []);
  const [materials, setMaterials] = useState<any[]>([]);
  const [profilePic, setProfilePic] = useState<string>(() => localStorage.getItem(`lcns_pic_${(safeCurrentUser?.email || '').toLowerCase()}`) || localStorage.getItem('lcns_student_pic') || safeCurrentUser?.profile_pic || safeCurrentUser?.photo || (student as any)?.photoUrl || '');
  const [uploadingPic, setUploadingPic] = useState(false);
  const picInputRef = useRef<HTMLInputElement>(null);
  const getLecturerPic = (lecturerEmail: string) => {
    const all = JSON.parse(localStorage.getItem('lcns_users') || '[]');
    const lec = all.find((u: any) => (u.email || '').toLowerCase() === (lecturerEmail || '').toLowerCase());
    return lec?.profile_pic || lec?.photo || localStorage.getItem(`lcns_pic_${(lecturerEmail || '').toLowerCase()}`) || '';
  };
  const loadMaterials = async () => {
    try {
      let list: any[] = [];
      try { const { data } = await supabase.from('course_materials').select('*').order('created_at', { ascending: false }); if (data && data.length > 0) list = data; } catch {}
      if (list.length === 0) list = JSON.parse(localStorage.getItem('lcns_course_materials') || '[]');
      const myCodes = [...new Set([...(backendRegistrations || []).map((r: any) => r.course_code), ...(registeredCourses || []).map((r: any) => r.course_code || r.code)])];
      const filtered = myCodes.length > 0 ? list.filter((m: any) => myCodes.includes(m.course_code)) : list;
      setMaterials(filtered.map((m: any) => ({ ...m, lecturer_pic: getLecturerPic(m.lecturer_email) })));
    } catch {}
  };
  const handleProfilePicChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; if (!file) return;
    if (!file.type.startsWith('image/')) { alert('Choose an image'); return; }
    if (file.size > 5 * 1024 * 1024) { alert('Max 5MB'); return; }
    setUploadingPic(true);
    try {
      const cleanEmail = (safeCurrentUser?.email || student?.email || '').toLowerCase().trim();
      if (!cleanEmail) { alert('No email found. Logout and login again.'); setUploadingPic(false); return; }
      if (!supabase) { alert('Supabase not connected'); setUploadingPic(false); return; }
      const name = `${cleanEmail.replace(/[^a-z0-9]/gi, '_')}_${Date.now()}_${file.name.replace(/\s/g, '_')}`;
      const { error: upErr } = await supabase.storage.from('profile_pics').upload(name, file);
      if (upErr) { alert('Storage failed: ' + upErr.message); setUploadingPic(false); if (picInputRef.current) picInputRef.current.value = ''; return; }
      const { data: pub } = supabase.storage.from('profile_pics').getPublicUrl(name);
      const url = pub.publicUrl;
      setProfilePic(url);
      const key = `lcns_pic_${cleanEmail}`;
      localStorage.setItem(key, url); localStorage.setItem('lcns_student_pic', url);
      const allUsers = JSON.parse(localStorage.getItem('lcns_users') || '[]');
      localStorage.setItem('lcns_users', JSON.stringify(allUsers.map((u: any) => (u.email || '').toLowerCase() === cleanEmail ? { ...u, profile_pic: url, photo: url } : u)));
      ['lcns_erp_current_user', 'lcns_current_user', 'lcns_user'].forEach(k => { const v = localStorage.getItem(k); if (v) { try { const p = JSON.parse(v); if ((p.email || '').toLowerCase() === cleanEmail) localStorage.setItem(k, JSON.stringify({ ...p, profile_pic: url, photo: url })); } catch {} } });
      const { data, error } = await supabase.from('users').update({ profile_pic: url, photo: url }).eq('email', cleanEmail).select();
      if (error) { alert('Backend NOT saved: ' + error.message); }
      else if (!data || data.length === 0) { alert('Backend: 0 rows updated!'); }
      else { alert('Profile picture saved to BACKEND!'); }
      window.dispatchEvent(new Event('lcns_storage_update'));
    } catch (e: any) { alert('Upload failed: ' + e.message); }
    setUploadingPic(false);
    if (picInputRef.current) picInputRef.current.value = '';
  };
  const removeProfilePic = async () => {
    if (!confirm('Remove profile picture?')) return;
    const cleanEmail = (safeCurrentUser?.email || '').toLowerCase().trim();
    setProfilePic(''); localStorage.removeItem(`lcns_pic_${cleanEmail}`); localStorage.removeItem('lcns_student_pic');
    if (cleanEmail) { const { error } = await supabase.from('users').update({ profile_pic: null, photo: null }).eq('email', cleanEmail); if (error) alert('Remove failed: ' + error.message); }
    window.dispatchEvent(new Event('lcns_storage_update'));
  };
  useEffect(() => {
    loadMaterials();
    const h = () => loadMaterials();
    window.addEventListener('lcns_storage_update', h);
    const iv = setInterval(() => loadMaterials(), 10000);
    return () => { window.removeEventListener('lcns_storage_update', h); clearInterval(iv); };
  }, [backendRegistrations, registeredCourses]);
  useEffect(() => {
    async function loadAllBackend() {
      try {
        const { data: setting } = await supabase.from('college_settings').select('*').eq('setting_key', 'CURRENT_SESSION').single();
        const portalSession = setting?.setting_value || COLLEGE_CONFIG.CURRENT_SESSION || '2026/2027';
        setCurrentSessionPortal(portalSession); setSelectedSession(portalSession);
        const cleanEmail = (safeCurrentUser?.email || student.email || '').toLowerCase().trim();
        const { data: userData } = await supabase.from('users').select('level, current_semester, matric_no, profile_pic, photo').eq('email', cleanEmail).single();
        if (userData) {
          setStudentRealLevel({ level: userData.level || student.level, semester: userData.current_semester || 'First' });
          if (userData.level && userData.level !== student.level) { student.level = userData.level; }
          const backendPic = (userData as any).profile_pic || (userData as any).photo || '';
          if (backendPic && backendPic.startsWith('http')) { setProfilePic(backendPic); localStorage.setItem(`lcns_pic_${cleanEmail}`, backendPic); }
        }
        const myLevel = userData?.level || (student as any)?.level || 'ND1';
        const { data: assignmentsData } = await supabase.from('course_assignments').select('*');
        const assignmentsMap: any = {}; (assignmentsData || []).forEach((a: any) => { assignmentsMap[a.course_id] = a.lecturer_name; });
        const { data: coursesData } = await supabase.from('courses').select('*').order('course_code');
        if (coursesData && coursesData.length > 0) {
          const coursesWithLecturer = coursesData.map((c: any) => ({ ...c, course_title: c.course_title || c.title, title: c.course_title || c.title, course_code: c.course_code || c.code, code: c.course_code || c.code, credit_unit: c.credit_unit ?? c.unit ?? 3, units: c.credit_unit ?? c.unit ?? 3, lecturer_name: assignmentsMap[c.id] || c.lecturer_name || c.lecturer || 'Not Assigned Yet', lecturerName: assignmentsMap[c.id] || c.lecturer_name || 'Not Assigned Yet' }));
          setSupabaseCourses(coursesWithLecturer);
          const filtered = coursesWithLecturer.filter((c: any) => { const cLevel = (c.level || '').toUpperCase(); return cLevel === myLevel.toUpperCase(); });
          setAvailableCourses(filtered);
        }
        const { data: regData } = await supabase.from('course_registrations').select('*').eq('matric_no', currentStudentMatric).eq('session', portalSession);
        if (regData) setBackendRegistrations(regData);
      } catch (e) { console.log(e); }
    }
    loadAllBackend();
  }, []);
  const senate = useSenateRatification(selectedSession, selectedSemester);
  const isResultPublished = senate.approved;
  const studentMatricSafe = (student as any)?.matricNo || currentStudentMatric;
  const studentResults = allResults.filter((r) => r.matricNo === studentMatricSafe && r.semester === selectedSemester && r.session === selectedSession);
  const studentPayments = allPayments.filter((p) => p.matricOrFormNo === studentMatricSafe);
  const gpaData = (() => { try { return ApiService.calculateGPA(studentMatricSafe, selectedSemester, selectedSession); } catch { return { gpa: 0 } as any; } })();
  const calculateMyResult = (semester?: 'First' | 'Second') => {
    let filtered = resultComputation.filter((r: any) => r.matricNo === studentMatricSafe);
    if (semester) filtered = filtered.filter((r: any) => r.semester?.toUpperCase().startsWith(semester.toUpperCase().slice(0, 3)) || r.semester === semester);
    let totalCU = 0, totalGP = 0;
    filtered.forEach((r: any) => { const cu = r.credit_unit || 3; const pt = gradeSystem(r.score || r.totalScore || 0).point; totalCU += cu; totalGP += cu * pt; });
    return { gpa: totalCU > 0 ? totalGP / totalCU : 0, totalCU, totalGP, count: filtered.length };
  };
  const myCGPAData = (() => { const c = calculateMyResult(); return { cgpa: c.gpa, classification: getClassOfDiploma(c.gpa) }; })();
  const displayName = (student?.fullName || safeCurrentUser?.fullName || 'Student').toString().toUpperCase();
  const displayMatric = student?.matricNo || currentStudentMatric;
  const downloadResultCSV = () => {
    const studentMatricSafe2 = (student as any)?.matricNo || currentStudentMatric;
    let csv = 'Course,CA,Exam,Total,Grade\n';
    resultComputation.filter((r: any) => r.matricNo === studentMatricSafe2).forEach((r: any) => { csv += `"${r.course_code || r.courseCode}","${r.ca || ''}","${r.exam || ''}","${r.score || r.totalScore}","${r.grade || ''}"\n`; });
    const blob = new Blob([csv], { type: 'text/csv' }); const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = `${studentMatricSafe2}_Result_${currentSessionPortal}.csv`; document.body.appendChild(a); a.click(); document.body.removeChild(a);
  };
  return (
    <div className="space-y-8">
      <div className="bg-gradient-to-r from-emerald-950 via-emerald-900 to-slate-900 text-white rounded-3xl p-6 sm:p-8 shadow-xl border-2 border-amber-400">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <div className="relative shrink-0">
              {profilePic ? <img src={profilePic} alt="My Photo" className="w-16 h-16 rounded-2xl object-cover border-2 border-amber-400" /> : <div className="w-16 h-16 rounded-2xl bg-emerald-800 border-2 border-amber-400 flex items-center justify-center"><User className="w-8 h-8" /></div>}
              <button onClick={() => picInputRef.current?.click()} className="absolute -bottom-1 -right-1 w-6 h-6 bg-amber-400 text-black rounded-full flex items-center justify-center text-[10px] font-black">📷</button>
              <input ref={picInputRef} type="file" accept="image/*" onChange={handleProfilePicChange} className="hidden" />
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase tracking-widest text-amber-300 bg-emerald-800 px-3 py-1 rounded-full">Student • {studentRealLevel.level} {studentRealLevel.semester} • {studentMatricSafe} • {isResultPublished ? 'Published' : 'Awaiting Senate'} • CGPA {myCGPAData.cgpa.toFixed(2)} • Portal: {currentSessionPortal}</span>
              <h1 className="text-xl sm:text-2xl font-black uppercase mt-1.5">{displayName} - {currentSessionPortal} - {studentRealLevel.level} {studentRealLevel.semester}</h1>
              <p className="text-xs text-emerald-200">Matric: <strong className="text-white">{displayMatric}</strong> • {student.program} • Level: {studentRealLevel.level} {studentRealLevel.semester} Semester • CGPA: {myCGPAData.cgpa.toFixed(2)} • {myCGPAData.classification.class}</p>
              <div className="flex gap-2 mt-2 flex-wrap">
                <button onClick={() => picInputRef.current?.click()} className="px-3 py-1 bg-amber-400 text-black rounded-lg text-[11px] font-black">{uploadingPic ? 'Uploading...' : profilePic ? 'Change My Picture' : 'Upload My Picture'}</button>
                {profilePic && <button onClick={removeProfilePic} className="px-3 py-1 bg-red-500 text-white rounded-lg text-[11px] font-black">Remove Picture</button>}
              </div>
            </div>
          </div>
          <div className="bg-emerald-950/80 p-3.5 rounded-2xl border text-center">
            <span className="text-[10px] text-emerald-300 uppercase block font-bold">Current CGPA / Class - {currentSessionPortal}</span>
            <span className="text-2xl font-black text-amber-400">{myCGPAData.cgpa.toFixed(2)} / 4.00</span>
            <span className={`block text-[10px] px-2 py-0.5 rounded-full font-black mt-1 ${myCGPAData.classification.color}`}>{myCGPAData.classification.class}</span>
            <span className="block text-[9px] mt-1 bg-yellow-400 text-black px-1 rounded font-black">{currentSessionPortal} - {studentRealLevel.level} {studentRealLevel.semester}</span>
          </div>
        </div>
        <div className="mt-4 bg-white/10 p-2 rounded-xl text-[10px] flex flex-wrap gap-2">
          <span className="bg-emerald-700 px-2 py-1 rounded-full">Courses: {supabaseCourses.length} from Registrar Backend</span>
          <span className="bg-blue-700 px-2 py-1 rounded-full">Registered: {backendRegistrations.length} backend</span>
          <span className="bg-purple-700 px-2 py-1 rounded-full">Promotion: {studentRealLevel.level} {studentRealLevel.semester}</span>
          <span className="bg-amber-500 text-black px-2 py-1 rounded-full">Session: {currentSessionPortal}</span>
        </div>
        <div className="mt-4 pt-4 border-t border-emerald-800/80 flex flex-wrap gap-2 text-xs font-bold no-print">
          <button onClick={() => setActiveTab('courses')} className={`px-4 py-2 rounded-xl flex items-center gap-1.5 ${activeTab === 'courses' ? 'bg-amber-500 text-slate-950 ring-2 ring-white' : 'bg-emerald-900/80 text-emerald-100'}`}><BookOpen className="w-3.5 h-3.5" /><span>Courses - {availableCourses.length} - {currentSessionPortal}</span></button>
          <button onClick={() => setActiveTab('register')} className={`px-4 py-2 rounded-xl ${activeTab === 'register' ? 'bg-white text-emerald-950 ring-2 ring-amber-400' : 'bg-emerald-900/80 text-emerald-100'}`}>Register Courses</button>
          <button onClick={() => setActiveTab('results')} className={`px-4 py-2 rounded-xl flex items-center gap-1.5 ${activeTab === 'results' ? 'bg-amber-500 text-slate-950' : 'bg-emerald-900/80 text-emerald-100'}`}><Award className="w-3.5 h-3.5" /><span>Results - {currentSessionPortal}</span></button>
          <button onClick={() => setActiveTab('transcript')} className={`px-4 py-2 rounded-xl flex items-center gap-1.5 ${activeTab === 'transcript' ? 'bg-blue-600 text-white' : 'bg-blue-900/80 text-blue-100 border border-blue-400'}`}><FileText className="w-3.5 h-3.5" /><span>TRANSCRIPT - {currentSessionPortal}</span></button>
          <button onClick={() => setActiveTab('fees')} className={`px-4 py-2 rounded-xl ${activeTab === 'fees' ? 'bg-amber-500 text-slate-950' : 'bg-emerald-900/80 text-emerald-100'}`}>Fees - {currentSessionPortal}</button>
          <button onClick={() => setActiveTab('idcard')} className={`px-4 py-2 rounded-xl ${activeTab === 'idcard' ? 'bg-amber-500 text-slate-950' : 'bg-emerald-900/80 text-emerald-100'}`}>ID Card - {currentSessionPortal}</button>
          <button onClick={() => setActiveTab('cbt')} className={`px-4 py-2 rounded-xl ${activeTab === 'cbt' ? 'bg-yellow-400 text-[#0f2e1f]' : 'bg-red-900/80 text-yellow-100'}`}>CBT - {currentSessionPortal}</button>
          <button onClick={() => { setActiveTab('materials'); loadMaterials(); }} className={`px-4 py-2 rounded-xl flex items-center gap-1.5 ${activeTab === 'materials' ? 'bg-purple-600 text-white ring-2 ring-white' : 'bg-purple-900/80 text-purple-100'}`}><span>Materials ({materials.length}) - {currentSessionPortal}</span></button>
          <button onClick={() => setActiveTab('assignments')} className={`px-4 py-2 rounded-xl ${activeTab === 'assignments' ? 'bg-orange-400 text-black ring-2 ring-white' : 'bg-orange-900/80 text-orange-100'}`}>Assignments</button>
        </div>
      </div>
      {myCarryovers.length > 0 && (
        <div className="bg-red-50 border-2 border-red-400 rounded-3xl p-5 space-y-3">
          <h3 className="font-black text-red-900 text-base">MY CARRYOVERS - {myCarryovers.length} COURSE{myCarryovers.length > 1 ? 'S' : ''}</h3>
          {myCarryovers.map((c: any, i: number) => (
            <div key={i} className="flex justify-between bg-white border rounded-xl p-3 text-sm"><span className="font-bold">{c.course_code} - {c.course_title}</span><span className="font-black text-red-700">{c.total_score} - {c.grade} - Attempt {c.attempt}</span></div>
          ))}
        </div>
      )}
      {activeTab === 'register' && <StudentCourseRegistration matricNo={displayMatric} studentName={displayName} studentEmail={student.email} level={studentRealLevel.level} session={currentSessionPortal} semester={studentRealLevel.semester} availableCourses={availableCourses} carryovers={myCarryovers} />}
      {activeTab === 'courses' && (
        <div className="bg-white rounded-3xl border-2 p-5 space-y-3">
          <h3 className="font-black">Available Courses - {studentRealLevel.level} {studentRealLevel.semester} - {currentSessionPortal}</h3>
          {availableCourses.map((c: any) => (
            <div key={c.id || c.course_code} className="border-2 rounded-2xl p-3 flex justify-between items-center"><div><p className="font-black text-sm">{c.course_code} - {c.course_title}</p><p className="text-xs text-gray-500">{c.credit_unit} CU • Lecturer: {c.lecturer_name}</p></div><span className="text-xs font-bold bg-emerald-100 px-2 py-1 rounded-full">{c.level}</span></div>
          ))}
          {availableCourses.length === 0 && <p className="text-center text-gray-500 py-6 text-sm">No courses found for your level.</p>}
        </div>
      )}
      {activeTab === 'results' && (
        <div className="bg-white rounded-3xl border-2 p-5 space-y-3">
          <div className="flex justify-between"><h3 className="font-black">My Results - {currentSessionPortal}</h3><button onClick={downloadResultCSV} className="px-3 py-1.5 bg-blue-900 text-white rounded-xl text-xs font-bold">Download CSV</button></div>
          {!isResultPublished && <p className="text-xs font-bold text-red-600 bg-red-50 border border-red-300 p-2 rounded-xl">Results awaiting Senate Ratification.</p>}
          <div className="overflow-x-auto"><table className="w-full text-xs"><thead className="bg-slate-900 text-white"><tr><th className="p-2 text-left">Course</th><th className="p-2">Score</th><th className="p-2">Grade</th><th className="p-2">Remark</th></tr></thead><tbody>{resultComputation.filter((r: any) => r.matricNo === studentMatricSafe).map((r: any, i: number) => { const g = gradeSystem(r.score || r.totalScore || 0); return <tr key={i} className="border-b"><td className="p-2 font-bold">{r.course_code || r.courseCode} - {r.course_title || r.courseTitle}</td><td className="p-2 text-center font-black">{r.score || r.totalScore}</td><td className="p-2 text-center">{g.grade}</td><td className="p-2 text-center">{g.remark}</td></tr>; })}</tbody></table></div>
          {resultComputation.filter((r: any) => r.matricNo === studentMatricSafe).length === 0 && <p className="text-center text-gray-500 py-6 text-sm">No results yet.</p>}
        </div>
      )}
      {activeTab === 'transcript' && (
        <div className="bg-white rounded-3xl border-2 p-5">
          <div className="flex items-center gap-3">
            {profilePic ? <img src={profilePic} className="w-16 h-16 rounded-full object-cover border-2 border-blue-900" alt="" /> : <div className="w-16 h-16 rounded-full bg-blue-900 text-white flex items-center justify-center font-black text-xl">{displayName.charAt(0)}</div>}
            <div><h3 className="font-black">OFFICIAL ACADEMIC TRANSCRIPT</h3><p className="text-xs text-gray-500">LABE College of Nursing Sciences, Catholic Diocese of Gboko, Benue State</p></div>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2 text-[12px] border-2 border-black p-3 bg-gray-50"><div><b>Full Name:</b> <span className="uppercase font-bold">{displayName}</span></div><div><b>Matric No:</b> <b>{displayMatric}</b></div><div><b>Level:</b> {studentRealLevel.level}</div><div><b>CGPA:</b> <b className="text-blue-700 text-[14px]">{myCGPAData.cgpa.toFixed(2)}</b></div></div>
          <div className="mt-4"><button onClick={() => window.print()} className="bg-blue-900 text-white px-8 py-3 rounded font-bold">PRINT OFFICIAL TRANSCRIPT</button></div>
        </div>
      )}
      {activeTab === 'fees' && (
        <div className="bg-white rounded-3xl border-2 p-5">
          <h3 className="font-black">Fees - {currentSessionPortal}</h3>
          {studentPayments.map((p: any, i: number) => (<div key={i} className="border rounded-xl p-3 mt-2 flex justify-between text-sm"><span>{p.description || p.purpose || 'Payment'}</span><span className="font-black">₦{Number(p.amount || 0).toLocaleString()} - {p.status || 'Paid'}</span></div>))}
          {studentPayments.length === 0 && <p className="text-center text-gray-500 py-6 text-sm">No payment record yet.</p>}
        </div>
      )}
      {activeTab === 'idcard' && (
        <div className="bg-white rounded-3xl border-2 p-5 text-center">
          <h3 className="font-black">Student ID Card</h3>
          <div className="mx-auto mt-4 max-w-sm border-2 border-emerald-900 rounded-2xl p-4 bg-emerald-50">
            {profilePic ? <img src={profilePic} className="w-24 h-24 rounded-full object-cover mx-auto border-4 border-emerald-900" alt="" /> : <div className="w-24 h-24 rounded-full bg-emerald-800 mx-auto flex items-center justify-center text-white text-2xl font-black">{displayName.charAt(0)}</div>}
            <p className="font-black mt-2 uppercase">{displayName}</p>
            <p className="text-xs">{displayMatric} • {studentRealLevel.level} • {student.program}</p>
            <p className="text-[10px] mt-1 bg-emerald-900 text-white inline-block px-2 py-1 rounded">LABE COLLEGE OF NURSING SCIENCES, GBOKO</p>
            <div className="mt-3 flex justify-center gap-2"><button onClick={() => picInputRef.current?.click()} className="px-3 py-1.5 bg-amber-400 text-black rounded-lg text-[11px] font-black">{profilePic ? 'Change ID Picture' : 'Upload ID Picture'}</button><button onClick={() => window.print()} className="px-3 py-1.5 bg-emerald-900 text-white rounded-lg text-[11px] font-black">Print ID</button></div>
          </div>
        </div>
      )}
      {activeTab === 'cbt' && <ApplicantDashboardCBT applicant={{ matricNo: currentStudentMatric, matric_no: currentStudentMatric, fullName: displayName, name: displayName, email: student.email || safeCurrentUser?.email }} />}
      {activeTab === 'assignments' && <StudentAssignments studentEmail={student.email || safeCurrentUser?.email} matricNo={displayMatric} studentName={displayName} />}
      {activeTab === 'materials' && (
        <div className="bg-white rounded-3xl border-2 border-purple-300 p-5 space-y-3">
          <div className="flex justify-between items-center">
            <h3 className="font-black text-purple-900">Lecture Materials - Download PDF</h3>
            <button onClick={loadMaterials} className="px-4 py-2 bg-slate-900 text-white rounded-xl text-xs font-black">REFRESH</button>
          </div>
          <p className="text-xs text-gray-500">Only materials for your registered courses show here.</p>
          {materials.map((m: any) => (
            <div key={m.id} className="flex justify-between items-center border-2 rounded-2xl p-3 bg-slate-50 gap-3">
              <div className="flex items-center gap-3 min-w-0">
                {m.lecturer_pic ? <img src={m.lecturer_pic} className="w-12 h-12 rounded-full object-cover border-2 border-purple-300 shrink-0" alt="" /> : <div className="w-12 h-12 rounded-full bg-purple-200 flex items-center justify-center font-black shrink-0">{(m.lecturer_name || 'L').charAt(0)}</div>}
                <div className="min-w-0">
                  <p className="font-black text-sm truncate">{m.title}</p>
                  <p className="text-[11px] text-gray-600">{m.course_code} • {m.course_title || ''}</p>
                  <p className="text-[11px] text-purple-700 font-bold">Lecturer: {m.lecturer_name}</p>
                  <p className="text-[11px] text-gray-500">{m.file_name} • {m.file_size ? `${(m.file_size / 1024).toFixed(0)} KB` : ''} • {m.created_at ? new Date(m.created_at).toLocaleDateString() : ''}</p>
                </div>
              </div>
              <a href={m.file_url} target="_blank" rel="noreferrer" download className="px-4 py-2.5 bg-purple-700 text-white rounded-xl text-xs font-black shrink-0">DOWNLOAD PDF</a>
            </div>
          ))}
          {materials.length === 0 && <p className="text-center text-gray-500 py-8 text-sm">No materials yet.<br />When your lecturer uploads PDF, it will appear here.</p>}
        </div>
      )}
    </div>
  );
};
export default StudentPortal;
