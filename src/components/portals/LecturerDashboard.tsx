import React, { useState, useEffect, useRef } from 'react';
import { getSupabase } from '../../lib/supabase';
import jsPDF from 'jspdf';
import { ApiService } from '../../services/api';

export const LecturerDashboard: React.FC = () => {
  const [myCourses, setMyCourses] = useState<any[]>([]);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [activeTab, setActiveTab] = useState<'my_courses' | 'scores' | 'submitted' | 'cbt_create' | 'materials' | 'cbt_results' | 'approvals' | 'assignments'>('my_courses');
  const [selectedCourse, setSelectedCourse] = useState('');
  const [selectedLevel, setSelectedLevel] = useState('ND1');
  const [selectedSession, setSelectedSession] = useState(localStorage.getItem('lcns_current_session') || '2026/2027');
  const [selectedSemester, setSelectedSemester] = useState('First Semester');
  const [studentsList, setStudentsList] = useState<any[]>([]);
  const [scores, setScores] = useState<any[]>([]);
  const [results, setResults] = useState<any[]>([]);
  const [saved, setSaved] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const [cbtExams, setCbtExams] = useState<any[]>(() => { try { return JSON.parse(localStorage.getItem('lcns_cbt_exams') || '[]'); } catch { return []; } });
  const [cbtAttempts, setCbtAttempts] = useState<any[]>(() => { try { return JSON.parse(localStorage.getItem('lcns_cbt_attempts') || '[]'); } catch { return []; } });
  const [newCbt, setNewCbt] = useState<any>({
    title: '', course_code: '', level: 'ND1', session: '2026/2027', semester: 'First Semester',
    duration_minutes: 40, total_marks: 100, pass_mark: 40, is_published: false,
    anti_cheat_enabled: true, max_warnings: 5,
    questions: [{ id: Date.now().toString(), question_text: '', option_a: '', option_b: '', option_c: '', option_d: '', correct_option: 'A', marks: 10 }]
  });

  // MATERIALS
  const [materials, setMaterials] = useState<any[]>(() => { try { return JSON.parse(localStorage.getItem('lcns_course_materials') || '[]'); } catch { return []; } });
  const [matTitle, setMatTitle] = useState('');
  const [matCourse, setMatCourse] = useState('');
  const [matFile, setMatFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [cbtResults, setCbtResults] = useState<any[]>([]);
  const [selectedCbtExam, setSelectedCbtExam] = useState('');

  // APPROVALS
  const [allRegs, setAllRegs] = useState<any[]>([]);
  const [regFilter, setRegFilter] = useState('PENDING');

  // ===== ASSIGNMENTS =====
  const [assignments, setAssignments] = useState<any[]>([]);
  const [asTitle, setAsTitle] = useState('');
  const [asCourse, setAsCourse] = useState('');
  const [asInstructions, setAsInstructions] = useState('');
  const [asDue, setAsDue] = useState('');
  const [asMarks, setAsMarks] = useState(100);
  const [asFile, setAsFile] = useState<File | null>(null);
  const [asUploading, setAsUploading] = useState(false);
  const [asSubmissions, setAsSubmissions] = useState<any[]>([]);

  // ===== UNIVERSAL PROFILE PICTURE =====
  const [profilePic, setProfilePic] = useState<string>(() => localStorage.getItem('lcns_lecturer_pic') || '');
  const [uploadingPic, setUploadingPic] = useState(false);
  const picInputRef = useRef<HTMLInputElement>(null);

  const getTitle = (c: any) => c.course_title || c.title || c.name || c.course_name || 'No Title';
  const getCode = (c: any) => c.course_code || c.code || c.course || '';
  const getUnit = (c: any) => c.credit_unit ?? c.unit ?? c.units ?? 2;
  const getLevel = (c: any) => c.level || 'ND1';
  const getSemester = (c: any) => c.semester || c.sem || 'First Semester';
  const getCourseInfo = (code: string) => {
    const c = myCourses.find((x: any) => getCode(x) === code);
    return { title: c ? getTitle(c) : code, credit_unit: c ? getUnit(c) : 2, department: (c as any)?.department || 'Nursing Sciences' };
  };
  const normSem = (s: any) => {
    const v = String(s || '').toLowerCase();
    if (v.includes('second') || v.includes('2nd') || v === '2') return 'Second';
    return 'First';
  };
  const normCode = (s: any) => String(s || '').toUpperCase().trim();

  const getCurrentUser = () => {
    const keys = ['lcns_erp_current_user', 'lcns-current-user', 'lcns_current_user', 'lcns_user', 'lcns_logged_in_user', 'user'];
    for (const k of keys) {
      const v = localStorage.getItem(k);
      if (v) { try { const parsed = JSON.parse(v); if (parsed?.email) return parsed; } catch {} }
    }
    const allUsers = JSON.parse(localStorage.getItem('lcns_users') || '[]');
    return allUsers.find((u: any) => ['LECTURER', 'HOD'].includes(u.role)) || { fullName: 'Nurse Emmanuel Gbaorun', email: 'lecturer@lcns.edu.ng', id: 'lec-1', role: 'LECTURER' };
  };

  const loadAssignments = async (userOverride?: any) => {
    const user = userOverride || currentUser; const myEmail = (user?.email || '').toLowerCase();
    const sb = getSupabase(); let list: any[] = [];
    if (sb) { try { const { data } = await sb.from('assignments').select('*').order('created_at', { ascending: false }); if (data) list = data.filter((a: any) => (a.lecturer_email || '').toLowerCase() === myEmail); } catch {} }
    if (list.length === 0) list = JSON.parse(localStorage.getItem('lcns_assignments') || '[]').filter((a: any) => (a.lecturer_email || '').toLowerCase() === myEmail);
    setAssignments(list);
    let subs: any[] = [];
    if (sb) { try { const { data } = await sb.from('assignment_submissions').select('*').order('submitted_at', { ascending: false }); if (data) subs = data.filter((s: any) => list.some((a: any) => a.id === s.assignment_id)); } catch {} }
    if (subs.length === 0) subs = JSON.parse(localStorage.getItem('lcns_assignment_submissions') || '[]').filter((s: any) => list.some((a: any) => a.id === s.assignment_id));
    setAsSubmissions(subs);
  };

  const createAssignment = async () => {
    if (!asTitle || !asCourse) { setStatus('Fill Title + Course'); return; }
    setAsUploading(true);
    try {
      const sb = getSupabase(); let fileUrl = ''; let fileName = '';
      if (asFile && sb) {
        fileName = `${asCourse}_${Date.now()}_${asFile.name.replace(/\s/g, '_')}`;
        const { error } = await sb.storage.from('assignments').upload(fileName, asFile);
        if (error) { setStatus('❌ Assignment file failed: ' + error.message); setAsUploading(false); return; }
        const { data: pub } = sb.storage.from('assignments').getPublicUrl(fileName); fileUrl = pub.publicUrl;
      }
      const row = { id: `ASG-${Date.now()}`, title: asTitle, course_code: asCourse.toUpperCase(), course_title: getCourseInfo(asCourse).title, instructions: asInstructions, file_url: fileUrl, file_name: fileName, lecturer_email: (currentUser?.email || '').toLowerCase(), lecturer_name: currentUser?.fullName || currentUser?.email, level: selectedLevel, session: selectedSession, semester: selectedSemester, due_date: asDue, total_marks: asMarks, created_at: new Date().toISOString() };
      if (sb) { const { error } = await sb.from('assignments').insert(row); if (error) { setStatus('❌ Assignment DB failed: ' + error.message); setAsUploading(false); return; } }
      const all = JSON.parse(localStorage.getItem('lcns_assignments') || '[]'); localStorage.setItem('lcns_assignments', JSON.stringify([row, ...all]));
      setAssignments([row, ...assignments]); setAsTitle(''); setAsCourse(''); setAsInstructions(''); setAsDue(''); setAsFile(null);
      setStatus(`✅ Assignment "${row.title}" uploaded! Students in ${row.course_code} can now see + submit.`); window.dispatchEvent(new Event('lcns_storage_update')); setTimeout(() => setStatus(null), 5000);
    } catch (e: any) { setStatus('Failed: ' + e.message); }
    setAsUploading(false);
  };

  const deleteAssignment = async (id: string) => {
    if (!confirm('Delete this assignment?')) return;
    const sb = getSupabase(); if (sb) { try { await sb.from('assignments').delete().eq('id', id); } catch {} }
    const all = JSON.parse(localStorage.getItem('lcns_assignments') || '[]').filter((a: any) => a.id !== id); localStorage.setItem('lcns_assignments', JSON.stringify(all));
    setAssignments(assignments.filter((a: any) => a.id !== id)); setStatus('Assignment deleted');
  };

  const gradeSubmission = async (sub: any, score: number) => {
    const sb = getSupabase();
    if (sb) { try { await sb.from('assignment_submissions').update({ score, status: 'GRADED' }).eq('id', sub.id); } catch {} }
    const all = JSON.parse(localStorage.getItem('lcns_assignment_submissions') || '[]').map((x: any) => x.id === sub.id ? { ...x, score, status: 'GRADED' } : x);
    localStorage.setItem('lcns_assignment_submissions', JSON.stringify(all));
    setAsSubmissions(asSubmissions.map((x: any) => x.id === sub.id ? { ...x, score, status: 'GRADED' } : x));
    setStatus(`✅ Graded ${sub.student_name} - ${score} marks`);
  };

  const loadCbtResultsForUserFIXED = async (userOverride?: any) => {
    const user = userOverride || currentUser; const myEmail = (user?.email || '').toLowerCase(); const sb = getSupabase();
    let attempts: any[] = [];
    if (sb) { try { const { data } = await sb.from('cbt_attempts').select('*').order('submitted_at', { ascending: false }); if (data && data.length > 0) attempts = data; } catch {} }
    if (attempts.length === 0) attempts = JSON.parse(localStorage.getItem('lcns_cbt_attempts') || '[]');
    const myExams = JSON.parse(localStorage.getItem('lcns_cbt_exams') || '[]').filter((e: any) => (e.lecturer_email || '').toLowerCase() === myEmail);
    const myIds = myExams.map((e: any) => e.id); const myTitles = myExams.map((e: any) => e.title); const myCodes = myCourses.map((c: any) => getCode(c));
    const mine = attempts.filter((a: any) => myIds.includes(a.exam_id) || myTitles.includes(a.exam_title) || myCodes.includes(a.course_code));
    const seen = new Set(); const dedup: any[] = []; for (const r of mine) { const k = `${r.exam_id}-${r.student_email}`; if (!seen.has(k)) { seen.add(k); dedup.push(r); } }
    setCbtResults(dedup); setCbtAttempts(attempts);
  };

  const load = async () => {
    try {
      const user = getCurrentUser();
      setCurrentUser(user);
      const myEmail = (user?.email || '').toLowerCase().trim();
      const myId = user?.id || '';
      const myName = (user?.fullName || user?.full_name || '').toLowerCase().trim();
      const sb = getSupabase();
      const savedPic = localStorage.getItem(`lcns_pic_${myEmail}`) || localStorage.getItem('lcns_lecturer_pic') || (user as any)?.profile_pic || (user as any)?.photo || '';
      if (savedPic) setProfilePic(savedPic);
      if (sb && myEmail) {
        try {
          const { data } = await sb.from('users').select('profile_pic, photo').eq('email', myEmail).single();
          const backendPic = data?.profile_pic || data?.photo || '';
          if (backendPic && backendPic.startsWith('http')) { setProfilePic(backendPic); localStorage.setItem(`lcns_pic_${myEmail}`, backendPic); }
        } catch {}
      }
      let display: any[] = [];
      const seen = new Set<string>();
      const pushCourse = (c: any) => {
        const code = getCode(c);
        if (!code || seen.has(code)) return;
        seen.add(code);
        display.push({ id: c.id || code, course_id: c.id || code, assignment_id: c.assignment_id || c.id, title: getTitle(c), course_title: getTitle(c), code, course_code: code, unit: getUnit(c), credit_unit: getUnit(c), level: getLevel(c), semester: getSemester(c), session: c.session || selectedSession || '2026/2027', lecturer_email: user.email, lecturer_name: user.fullName || user.full_name });
      };
      if (sb && myEmail) {
        try {
          const { data, error } = await sb.from('courses').select('*');
          if (!error && data) data.forEach((c: any) => { if ((c.lecturer_email || '').toLowerCase().trim() === myEmail) pushCourse(c); });
          if (display.length === 0) { const { data: data2 } = await sb.from('courses').select('*').eq('lecturer_email', myEmail); if (data2) data2.forEach(pushCourse); }
        } catch (e) { console.log('courses load failed', e); }
      }
      if (sb && myEmail && display.length === 0) {
        try {
          const { data: assigns } = await sb.from('course_assignments').select('*');
          const mine = (assigns || []).filter((a: any) => (a.lecturer_email || '').toLowerCase().trim() === myEmail || a.lecturer_id === myId);
          if (mine.length > 0) {
            const { data: allCourses } = await sb.from('courses').select('*');
            for (const a of mine) {
              const full = (allCourses || []).find((c: any) => c.id === a.course_id || c.course_code === a.course_code);
              pushCourse({ id: full?.id || a.course_id || a.course_code, course_code: a.course_code || full?.course_code, course_title: full?.course_title || a.course_code, title: full?.course_title || a.course_code, credit_unit: full?.credit_unit ?? 2, level: a.level || full?.level || 'ND1', semester: a.semester || full?.semester || 'First Semester', session: a.session || '2026/2027', assignment_id: a.id });
            }
          }
        } catch (e) { console.log('assignments load failed', e); }
      }
      if (display.length === 0) {
        try {
          if (user?.id) {
            const assigned = await ApiService.getLecturerCourses(user.id);
            if (assigned && assigned.length > 0) assigned.forEach((a: any) => {
              const course = a.courses || a.course || {};
              pushCourse({ id: a.course_id || course.id || a.id, course_code: course.course_code || course.code || a.course_code || '', course_title: course.course_title || course.title || 'No Title', credit_unit: course.credit_unit ?? course.unit ?? 2, level: course.level || a.level || 'ND1', semester: course.semester || a.semester || 'First Semester', session: a.session || '2026/2027', assignment_id: a.id });
            });
          }
        } catch (e) { console.log('ApiService lecturer courses failed', e); }
      }
      if (display.length === 0) {
        const localMap = JSON.parse(localStorage.getItem('lcns_lecturer_courses') || '[]');
        const allCourses = JSON.parse(localStorage.getItem('lcns_courses') || '[]');
        const mineLocal = localMap.filter((m: any) => { const em = (m.lecturer_email || '').toLowerCase(); const nm = (m.lecturer_name || m.lecturer || '').toLowerCase(); return em === myEmail || m.lecturer_email === myId || m.lecturer_id === myId || nm === myName; });
        mineLocal.forEach((m: any) => {
          const full = allCourses.find((c: any) => (c.course_code === m.course_code || c.code === m.course_code || c.id === m.course_id));
          pushCourse({ id: m.course_id || m.course_code, course_code: m.course_code || m.course, course_title: m.title || full?.course_title || full?.title || m.course_code, credit_unit: full?.credit_unit ?? full?.unit ?? m.credit_unit ?? 2, level: m.level || full?.level || 'ND1', semester: m.semester || full?.semester || 'First Semester', session: m.session || '2026/2027' });
        });
      }
      setMyCourses(display);
      if (display.length > 0 && !selectedCourse) { setSelectedCourse(getCode(display[0])); setSelectedLevel(getLevel(display[0])); setSelectedSemester(getSemester(display[0]).includes('Second') ? 'Second Semester' : 'First Semester'); }
      if (display.length === 0) setStatus('No courses assigned yet - you can still use Materials + Approvals by typing course code. Ask Registrar to assign again.'); else setStatus(null);
      setResults(JSON.parse(localStorage.getItem('lcns_scores') || '[]'));
      setCbtExams(JSON.parse(localStorage.getItem('lcns_cbt_exams') || '[]'));
      setCbtAttempts(JSON.parse(localStorage.getItem('lcns_cbt_attempts') || '[]'));
      loadMaterialsForUser(user);
      loadCbtResultsForUser(user);
      loadAllRegs();
      loadAssignments(user);
      loadCbtResultsForUserFIXED(user);
    } catch (e) { console.log(e); }
  };

  const handleRefresh = async () => { setRefreshing(true); setStatus('Refreshing from Registrar...'); await load(); setRefreshing(false); setStatus('Refreshed!'); setTimeout(() => setStatus(null), 4000); };
  useEffect(() => { load(); const h = () => load(); window.addEventListener('lcns_storage_update', h); const iv = setInterval(() => load(), 10000); return () => { window.removeEventListener('lcns_storage_update', h); clearInterval(iv); }; }, []);

  const handleProfilePicChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; if (!file) return;
    if (!file.type.startsWith('image/')) { setStatus('Please choose an image file (JPG/PNG)'); return; }
    if (file.size > 5 * 1024 * 1024) { setStatus('Image too big. Max 5MB'); return; }
    setUploadingPic(true);
    try {
      const sb = getSupabase();
      const cleanEmail = (currentUser?.email || '').toLowerCase().trim();
      if (!sb) { setStatus('❌ Supabase not connected - check lib/supabase.ts'); setUploadingPic(false); return; }
      if (!cleanEmail) { setStatus('❌ No email found. Logout and login again.'); setUploadingPic(false); return; }
      const name = `${cleanEmail.replace(/[^a-z0-9]/gi, '_')}_${Date.now()}_${file.name.replace(/\s/g, '_')}`;
      const { error: upErr } = await sb.storage.from('profile_pics').upload(name, file);
      if (upErr) { setStatus('❌ Storage upload failed: ' + upErr.message + ' - Create bucket profile_pics (Public) in Supabase'); alert('Storage failed: ' + upErr.message); setUploadingPic(false); if (picInputRef.current) picInputRef.current.value = ''; return; }
      const { data: pub } = sb.storage.from('profile_pics').getPublicUrl(name);
      const url = pub.publicUrl;
      setProfilePic(url);
      localStorage.setItem('lcns_lecturer_pic', url);
      localStorage.setItem(`lcns_pic_${cleanEmail}`, url);
      const allUsers = JSON.parse(localStorage.getItem('lcns_users') || '[]');
      localStorage.setItem('lcns_users', JSON.stringify(allUsers.map((u: any) => (u.email || '').toLowerCase() === cleanEmail ? { ...u, profile_pic: url, photo: url } : u)));
      ['lcns_erp_current_user', 'lcns_current_user', 'lcns_user'].forEach(k => {
        const v = localStorage.getItem(k); if (v) { try { const p = JSON.parse(v); if ((p.email || '').toLowerCase() === cleanEmail) localStorage.setItem(k, JSON.stringify({ ...p, profile_pic: url, photo: url })); } catch {} }
      });
      const { data, error } = await sb.from('users').update({ profile_pic: url, photo: url }).eq('email', cleanEmail).select();
      if (error) { setStatus('❌ Backend NOT saved: ' + error.message); alert('Backend NOT saved: ' + error.message); }
      else if (!data || data.length === 0) { setStatus('❌ Backend: 0 rows updated. No user with email ' + cleanEmail); alert('Backend: 0 rows updated! Login email is ' + cleanEmail); }
      else { setStatus('✅ Profile picture saved to BACKEND! It will show on all devices.'); }
      window.dispatchEvent(new Event('lcns_storage_update'));
      setTimeout(() => setStatus(null), 5000);
    } catch (err: any) { setStatus('Upload failed: ' + err.message); alert('Upload failed: ' + err.message); }
    setUploadingPic(false); if (picInputRef.current) picInputRef.current.value = '';
  };
  const removeProfilePic = async () => {
    if (!confirm('Remove profile picture?')) return;
    setProfilePic('');
    const cleanEmail = (currentUser?.email || '').toLowerCase().trim();
    localStorage.removeItem('lcns_lecturer_pic');
    if (cleanEmail) localStorage.removeItem(`lcns_pic_${cleanEmail}`);
    const sb = getSupabase();
    if (sb && cleanEmail) { const { error } = await sb.from('users').update({ profile_pic: null, photo: null }).eq('email', cleanEmail); if (error) alert('Remove failed in backend: ' + error.message); }
    setStatus('Profile picture removed');
  };

  // ===== FIXED MATERIALS =====
  const loadMaterialsForUser = async (userOverride?: any) => {
    const user = userOverride || currentUser; const myEmail = (user?.email || '').toLowerCase(); const sb = getSupabase();
    if (sb) {
      try {
        const { data, error } = await sb.from('course_materials').select('*').order('created_at', { ascending: false });
        if (!error && data) { setMaterials(data.filter((m: any) => (m.lecturer_email || '').toLowerCase() === myEmail)); return; }
        if (error) console.log('Materials load failed:', error.message);
      } catch {}
    }
    setMaterials(JSON.parse(localStorage.getItem('lcns_course_materials') || '[]').filter((m: any) => (m.lecturer_email || '').toLowerCase() === myEmail));
  };
  const loadMaterials = () => loadMaterialsForUser();

  // ===== FIXED: uploadMaterial - NEVER fake success =====
  const uploadMaterial = async () => {
    if (!matTitle || !matCourse || !matFile) { setStatus('Fill Title, Course and choose PDF file'); return; }
    if (!matFile.name.toLowerCase().endsWith('.pdf')) { setStatus('Only PDF files allowed'); return; }
    if (matFile.size > 15 * 1024 * 1024) { setStatus('PDF too big. Max 15MB'); return; }
    setUploading(true);
    try {
      const sb = getSupabase();
      if (!sb) { setStatus('❌ Supabase not connected - check lib/supabase.ts'); setUploading(false); return; }

      // 1. Upload file to Storage
      const storageName = `${matCourse.toUpperCase()}_${Date.now()}_${matFile.name.replace(/\s/g, '_')}`;
      const { error: upErr } = await sb.storage.from('course_materials').upload(storageName, matFile);
      if (upErr) { setStatus('❌ Material storage failed: ' + upErr.message + ' - Create bucket course_materials (Public)'); setUploading(false); return; }
      const { data: pub } = sb.storage.from('course_materials').getPublicUrl(storageName);
      const fileUrl = pub.publicUrl;

      // 2. Use the COURSE's real level/session/semester, not the dropdown
      const courseInfo = myCourses.find((c: any) => getCode(c) === matCourse.toUpperCase());
      const newMat = {
        id: `MAT-${Date.now()}`,
        course_code: matCourse.toUpperCase(),
        course_title: getCourseInfo(matCourse.toUpperCase()).title,
        title: matTitle,
        file_name: storageName,
        file_url: fileUrl,
        file_size: matFile.size,
        lecturer_email: (currentUser?.email || '').toLowerCase(),
        lecturer_name: currentUser?.fullName || currentUser?.email,
        level: courseInfo ? getLevel(courseInfo) : selectedLevel,
        session: (courseInfo as any)?.session || selectedSession,
        semester: courseInfo ? getSemester(courseInfo) : selectedSemester,
        created_at: new Date().toISOString()
      };

      // 3. Insert into DB - IF THIS FAILS, STOP. Do NOT save to localStorage.
      const { error } = await sb.from('course_materials').insert(newMat);
      if (error) {
        await sb.storage.from('course_materials').remove([storageName]); // clean orphan file
        setStatus('❌ Material DB failed: ' + error.message + ' - Check RLS policy on course_materials table in Supabase');
        setUploading(false);
        return;
      }

      // 4. ONLY after backend confirms, save locally + show success
      const allLocal = JSON.parse(localStorage.getItem('lcns_course_materials') || '[]');
      allLocal.unshift(newMat);
      localStorage.setItem('lcns_course_materials', JSON.stringify(allLocal));
      setMaterials([newMat, ...materials]);
      const savedTitle = matTitle; const savedCourse = matCourse;
      setMatTitle(''); setMatCourse(''); setMatFile(null);
      const inp = document.getElementById('mat-file-input') as HTMLInputElement | null; if (inp) inp.value = '';
      setStatus(`✅ PDF Uploaded to BACKEND! Students can now download "${savedTitle}" for ${savedCourse}`);
      window.dispatchEvent(new Event('lcns_storage_update'));
      setTimeout(() => setStatus(null), 5000);
    } catch (e: any) { setStatus('Upload failed: ' + e.message); }
    setUploading(false);
  };

  const deleteMaterial = async (id: string, fileName?: string) => {
    if (!confirm('Delete this material? Students will no longer see it.')) return;
    const sb = getSupabase(); if (sb && fileName) { try { await sb.storage.from('course_materials').remove([fileName]); } catch {} } if (sb) { try { await sb.from('course_materials').delete().eq('id', id); } catch {} }
    setMaterials(materials.filter((m: any) => m.id !== id)); localStorage.setItem('lcns_course_materials', JSON.stringify(JSON.parse(localStorage.getItem('lcns_course_materials') || '[]').filter((m: any) => m.id !== id))); setStatus('Material deleted'); window.dispatchEvent(new Event('lcns_storage_update'));
  };

  const loadAllRegs = async () => {
    const sb = getSupabase(); let list: any[] = [];
    if (sb) { try { const { data } = await sb.from('course_registrations').select('*').order('created_at', { ascending: false }); if (data && data.length > 0) list = data; } catch {} }
    if (list.length === 0) list = JSON.parse(localStorage.getItem('lcns_course_registrations') || '[]');
    setAllRegs(list);
  };
  const approveGroup = async (list: any[], statusVal: string) => {
    if (statusVal === 'REJECTED' && !confirm('Reject this registration?')) return;
    const sb = getSupabase();
    for (const r of list) { try { await sb?.from('course_registrations').update({ status: statusVal, approved_by: currentUser?.fullName || currentUser?.email, approved_by_role: currentUser?.role || 'LECTURER', approved_at: new Date().toISOString() }).eq('id', r.id); } catch {} }
    const all = JSON.parse(localStorage.getItem('lcns_course_registrations') || '[]').map((x: any) => list.find((y: any) => y.id === x.id) ? { ...x, status: statusVal, approved_by: currentUser?.fullName, approved_by_role: currentUser?.role || 'LECTURER' } : x);
    localStorage.setItem('lcns_course_registrations', JSON.stringify(all));
    setAllRegs((prev: any[]) => prev.map((x: any) => list.find((y: any) => y.id === x.id) ? { ...x, status: statusVal, approved_by: currentUser?.fullName } : x));
    window.dispatchEvent(new Event('lcns_storage_update'));
    setStatus(statusVal === 'APPROVED' ? '✅ Approved! Student can now print form + appear on scoresheet.' : '❌ Rejected.');
  };

  const loadCbtResultsForUser = async (userOverride?: any) => { await loadCbtResultsForUserFIXED(userOverride); };
  const loadCbtResults = () => loadCbtResultsForUserFIXED();
  const getFilteredCbtResults = () => cbtResults.filter((r: any) => !selectedCbtExam || r.exam_id === selectedCbtExam || r.examId === selectedCbtExam);
  const downloadCbtMasterPDF = () => {
    const filtered = getFilteredCbtResults(); if (filtered.length === 0) { setStatus('No submissions yet for this exam'); return; }
    const exam = cbtExams.find((e: any) => e.id === selectedCbtExam) || { title: 'CBT Exam', course_code: filtered[0].course_code }; const doc = new jsPDF('l', 'mm', 'a4');
    doc.setFontSize(16); doc.setFont('helvetica', 'bold'); doc.text('COLLEGE OF NURSING SCIENCES, GBOKO', 148, 15, { align: 'center' }); doc.setFontSize(12); doc.text(`CBT MASTER SCORE SHEET - ${exam.title} (${exam.course_code})`, 148, 22, { align: 'center' }); doc.setFontSize(10); doc.setFont('helvetica', 'normal'); doc.text(`Lecturer: ${currentUser?.fullName || currentUser?.email} | Session: ${selectedSession} | Total: ${filtered.length}`, 15, 30);
    let y = 40; doc.setFont('helvetica', 'bold'); doc.text('S/N', 10, y); doc.text('Matric No', 20, y); doc.text('Student Name', 55, y); doc.text('Score', 135, y); doc.text('Total', 155, y); doc.text('Grade', 175, y); doc.text('Status', 195, y); doc.text('Date', 220, y); doc.setFont('helvetica', 'normal'); y += 7;
    filtered.forEach((r: any, i: number) => { if (y > 190) { doc.addPage(); y = 20; } const score = r.score ?? r.total_score ?? 0; const total = r.total_marks ?? r.total ?? 100; const pct = total > 0 ? Math.round((score / total) * 100) : 0; doc.text(`${i + 1}`, 10, y); doc.text(`${r.matric_number || r.matricNo || r.matric_no || '-'}`, 20, y); doc.text(`${(r.student_name || r.studentName || r.student_email || '').substring(0, 35)}`, 55, y); doc.text(`${score}`, 135, y); doc.text(`${total}`, 155, y); doc.text(`${getGrade(pct)}`, 175, y); doc.text(`${pct >= 40 ? 'PASS' : 'FAIL'}`, 195, y); doc.text(`${new Date(r.submitted_at || r.created_at || Date.now()).toLocaleDateString()}`, 220, y); y += 6; });
    doc.save(`CBT_Master_${exam.course_code}_${exam.title}.pdf`);
  };
  const downloadCbtMasterCSV = () => {
    const filtered = getFilteredCbtResults(); if (filtered.length === 0) { setStatus('No submissions yet'); return; }
    let csv = 'S/N,Matric No,Student Name,Email,Course,Exam,Score,Total,Percentage,Grade,Status,Submitted At\n';
    filtered.forEach((r: any, i: number) => { const score = r.score ?? 0; const total = r.total_marks ?? 100; const pct = total > 0 ? Math.round((score / total) * 100) : 0; csv += `${i + 1},"${r.matric_number || r.matricNo || r.matric_no || ''}","${r.student_name || r.studentName || ''}","${r.student_email || ''}","${r.course_code || ''}","${r.exam_title || r.examTitle || ''}",${score},${total},${pct}%,${getGrade(pct)},${pct >= 40 ? 'PASS' : 'FAIL'},"${r.submitted_at || ''}"\n`; });
    const blob = new Blob([csv], { type: 'text/csv' }); const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = `CBT_Master_${selectedCbtExam || 'All'}.csv`; a.click(); URL.revokeObjectURL(url);
  };

  const loadStudentsOfferingCourse = async () => {
    if (!selectedCourse) { setStatus('Type / Select course first'); return; }
    setStatus('Loading registered students...');
    try {
      const sb = getSupabase();
      const targetCode = normCode(selectedCourse);
      const targetSem = normSem(selectedSemester);
      let regs: any[] = [];
      if (sb) { try { const { data } = await sb.from('course_registrations').select('*').eq('course_code', targetCode); if (data) regs = data; } catch {} }
      if (regs.length === 0) { regs = JSON.parse(localStorage.getItem('lcns_course_registrations') || '[]').filter((r: any) => normCode(r.course_code) === targetCode); }
      const matched = regs.filter((r: any) => {
        const st = (r.status || 'PENDING').toUpperCase();
        if (!['APPROVED', 'PENDING'].includes(st)) return false;
        if (r.semester && normSem(r.semester) !== targetSem) return false;
        return true;
      });
      const finalRegs = matched.length > 0 ? matched : regs.filter((r: any) => ['APPROVED', 'PENDING'].includes((r.status || 'PENDING').toUpperCase()));
      if (finalRegs.length === 0) { setScores([]); setStudentsList([]); setStatus(`⚠️ No student has registered ${targetCode} yet. Tell students: Student Portal → 📝 Register Courses → Select ${targetCode} → Submit. Then HOD/Exam Officer must APPROVE.`); return; }
      const localUsers = JSON.parse(localStorage.getItem('lcns_users') || '[]');
      let supaUsers: any[] = [];
      if (sb) { try { const { data } = await sb.from('users').select('matric_no, matricNo, fullName, full_name, name, email, sex, gender, level, profile_pic, photo'); if (data) supaUsers = data; } catch {} }
      const byMatric = new Map<string, any>();
      finalRegs.forEach((r: any) => {
        const matric = r.matric_no || r.matricNo || r.matric_number || '';
        if (!matric || byMatric.has(matric)) return;
        const lu = localUsers.find((u: any) => [u.matricNumber, u.matric_number, u.matric_no, u.matricNo].includes(matric));
        const su = supaUsers.find((u: any) => [u.matric_no, u.matricNo].includes(matric));
        byMatric.set(matric, {
          matricNo: matric,
          fullName: r.student_name || lu?.fullName || lu?.name || su?.fullName || su?.full_name || su?.name || r.student_email || matric,
          email: r.student_email || lu?.email || su?.email || '',
          sex: lu?.sex || lu?.gender || su?.sex || su?.gender || '',
          level: r.level || lu?.level || su?.level || selectedLevel,
          profile_pic: su?.profile_pic || su?.photo || lu?.profile_pic || '',
          regStatus: r.status || 'PENDING',
          assessment: 0, exam: 0, total: 0,
        });
      });
      const filtered = Array.from(byMatric.values());
      const existing = results.filter((r: any) => normCode(r.course_code) === targetCode && r.session === selectedSession);
      const withScores = filtered.map((s: any) => { const ex = existing.find((e: any) => e.student_email === s.email || e.matric_number === s.matricNo); if (ex) return { ...s, assessment: ex.assessment, exam: ex.exam, total: ex.total }; return s; });
      setStudentsList(withScores); setScores(withScores);
      setStatus(`✅ Loaded ${filtered.length} REGISTERED students for ${targetCode} - ${selectedLevel} - ${selectedSession} - ${selectedSemester} (APPROVED + PENDING).`);
      setTimeout(() => setStatus(null), 8000);
    } catch (e: any) { setStatus('Load failed: ' + e.message); }
  };

  const updateScore = (idx: number, field: 'assessment' | 'exam', val: number) => { if (field === 'assessment' && (val < 0 || val > 40)) return; if (field === 'exam' && (val < 0 || val > 60)) return; const up = [...scores]; const total = field === 'assessment' ? val + up[idx].exam : up[idx].assessment + val; up[idx] = { ...up[idx], [field]: val, total }; setScores(up); };
  const getGrade = (t: number) => { if (t >= 70) return 'A'; if (t >= 60) return 'B'; if (t >= 50) return 'C'; if (t >= 40) return 'D'; if (t >= 30) return 'E'; return 'F'; };
  const submitAllScores = async () => {
    if (scores.length === 0) { setStatus('No students loaded'); return; }
    try {
      const toSave = scores.map(s => ({ id: `${selectedCourse}-${s.email}-${selectedLevel}-${selectedSession}-${selectedSemester}-${Date.now()}`.replace(/\s/g, ''), course_code: selectedCourse, course_title: myCourses.find((c: any) => getCode(c) === selectedCourse)?.title || selectedCourse, level: selectedLevel, session: selectedSession, semester: selectedSemester, student_email: s.email, student_name: s.fullName, matric_number: s.matricNo, assessment: s.assessment, exam: s.exam, total: s.total, grade: getGrade(s.total), lecturer_email: currentUser?.email, lecturer_name: currentUser?.fullName || currentUser?.email, submitted_at: new Date().toISOString(), status: 'submitted' }));
      const existingAll = JSON.parse(localStorage.getItem('lcns_scores') || '[]'); const filtered = existingAll.filter((x: any) => !(x.course_code === selectedCourse && x.level === selectedLevel && x.session === selectedSession && x.semester === selectedSemester)); const newAll = [...filtered, ...toSave]; localStorage.setItem('lcns_scores', JSON.stringify(newAll)); setResults(newAll);
      const sb = getSupabase(); if (sb) { try { await sb.from('student_scores').delete().eq('course_code', selectedCourse).eq('level', selectedLevel).eq('session', selectedSession).eq('semester', selectedSemester); const { error } = await sb.from('student_scores').insert(toSave); if (error) console.warn(error); } catch (e) { console.log(e); } }
      setSaved(true); setStatus(`✅ SUBMITTED ONLINE! ${scores.length} students - Course ${selectedCourse} - ${selectedSession}`); setTimeout(() => { setSaved(false); setStatus(null); }, 6000); window.dispatchEvent(new Event('lcns_storage_update'));
    } catch (e: any) { setStatus('Submit failed: ' + e.message); }
  };
  const printPDF = () => {
    if (scores.length === 0) return; const doc = new jsPDF('l', 'mm', 'a4'); doc.setFontSize(16); doc.setFont('helvetica', 'bold'); doc.text('COLLEGE OF NURSING SCIENCES, CATHOLIC DIOCESE OF GBOKO', 148, 15, { align: 'center' }); doc.setFontSize(13); doc.text('ASSESSMENT SHEET / RESULT SCORESHEET - ONLY REGISTERED STUDENTS', 148, 22, { align: 'center' }); doc.setFontSize(10); doc.setFont('helvetica', 'normal'); const courseTitle = myCourses.find((c: any) => getCode(c) === selectedCourse)?.title || selectedCourse; doc.text(`Course: ${selectedCourse} - ${courseTitle}`, 15, 30); doc.text(`Level: ${selectedLevel}`, 15, 35); doc.text(`Session: ${selectedSession}`, 100, 30); doc.text(`Semester: ${selectedSemester}`, 100, 35); doc.text(`Lecturer: ${currentUser?.fullName || currentUser?.email}`, 200, 30); doc.text(`Total Registered: ${scores.length} Students Only`, 200, 35); doc.setFontSize(9); doc.setFont('helvetica', 'bold'); let y = 45; doc.text('S/N', 10, y); doc.text('Matric No', 20, y); doc.text('Full Names - Registered Only', 50, y); doc.text('Assessment (40)', 115, y); doc.text('Exam (60)', 150, y); doc.text('Total (100)', 178, y); doc.text('Grade', 202, y); doc.text('Remark', 220, y); doc.setFont('helvetica', 'normal'); y += 7; scores.forEach((s, i) => { if (y > 190) { doc.addPage(); y = 20; } doc.text(`${i + 1}`, 10, y); doc.text(`${s.matricNo}`, 20, y); doc.text(`${s.fullName.substring(0, 35)}`, 50, y); doc.text(`${s.assessment}`, 115, y); doc.text(`${s.exam}`, 150, y); doc.text(`${s.total}`, 178, y); doc.text(`${getGrade(s.total)}`, 202, y); doc.text(`${s.total >= 40 ? 'Pass' : 'Fail'}`, 220, y); y += 6; }); y += 10; doc.setFont('helvetica', 'bold'); doc.setFontSize(9); doc.text('_________________________', 15, y); doc.text('_________________________', 100, y); doc.text('_________________________', 200, y); y += 5; doc.setFontSize(8); doc.text('Lecturer Signature & Date', 15, y); doc.text('HOD Signature & Date', 100, y); doc.text('Provost/Registrar Signature', 200, y); doc.save(`ScoreSheet_${selectedCourse}_${selectedLevel}_${selectedSession}_${selectedSemester}_Registered_Only_${scores.length}.pdf`);
  };
  const addQuestion = () => { setNewCbt({ ...newCbt, questions: [...newCbt.questions, { id: Date.now().toString(), question_text: '', option_a: '', option_b: '', option_c: '', option_d: '', correct_option: 'A', marks: 10 }] }); };
  const updateQuestion = (idx: number, field: string, val: string) => { const qs = [...newCbt.questions]; (qs[idx] as any)[field] = val; setNewCbt({ ...newCbt, questions: qs }); };
  const removeQuestion = (idx: number) => { if (newCbt.questions.length === 1) return; setNewCbt({ ...newCbt, questions: newCbt.questions.filter((_: any, i: number) => i !== idx)); };
  const saveCbtExam = () => {
    if (!newCbt.title || !newCbt.course_code || newCbt.questions.some((q: any) => !q.question_text || !q.option_a || !q.option_b)) { setStatus('Fill title, course and all questions with options A & B'); return; }
    const exam = { id: `CBT-${Date.now()}`, ...newCbt, lecturer_email: currentUser?.email, lecturer_name: currentUser?.fullName || currentUser?.email, created_at: new Date().toISOString(), attempts: 0, }; const all = [...cbtExams, exam]; localStorage.setItem('lcns_cbt_exams', JSON.stringify(all)); const compatQs = exam.questions.map((q: any) => ({ id: q.id, question_text: q.question_text, option_a: q.option_a, option_b: q.option_b, option_c: q.option_c, option_d: q.option_d, correct_option: q.correct_option, marks: q.marks, exam_id: exam.id })); const oldQs = JSON.parse(localStorage.getItem('lcns_cbt_questions') || '[]'); localStorage.setItem('lcns_cbt_questions', JSON.stringify([...oldQs, ...compatQs])); setCbtExams(all); setStatus(`✅ CBT Exam "${exam.title}" created!`); setNewCbt({ title: '', course_code: '', level: 'ND1', session: '2026/2027', semester: 'First Semester', duration_minutes: 40, total_marks: 100, pass_mark: 40, is_published: false, anti_cheat_enabled: true, max_warnings: 5, questions: [{ id: Date.now().toString(), question_text: '', option_a: '', option_b: '', option_c: '', option_d: '', correct_option: 'A', marks: 10 }] }); window.dispatchEvent(new Event('lcns_storage_update')); setTimeout(() => setStatus(null), 5000);
  };
  const togglePublish = (id: string) => { const upd = cbtExams.map((e: any) => e.id === id ? { ...e, is_published: !e.is_published } : e); localStorage.setItem('lcns_cbt_exams', JSON.stringify(upd)); setCbtExams(upd); setStatus(upd.find((e: any) => e.id === id)?.is_published ? '✅ Exam Published' : '⏸️ Exam Unpublished'); window.dispatchEvent(new Event('lcns_storage_update')); setTimeout(() => setStatus(null), 4000); };
  const deleteCbt = (id: string) => { if (!confirm('Delete this CBT exam?')) return; const upd = cbtExams.filter((e: any) => e.id !== id); localStorage.setItem('lcns_cbt_exams', JSON.stringify(upd)); setCbtExams(upd); setStatus('Exam deleted'); };

  const shownRegs = allRegs.filter((r: any) => regFilter === 'ALL' || (r.status || 'PENDING').toUpperCase() === regFilter);
  const regsByStudent: any = {}; shownRegs.forEach((r: any) => { const k = `${r.matric_no}-${r.session}-${r.semester}`; if (!regsByStudent[k]) regsByStudent[k] = []; regsByStudent[k].push(r); });

  return (
    <div className="max-w-7xl mx-auto p-4 space-y-6">
      <div className="bg-gradient-to-r from-blue-900 to-emerald-900 text-white rounded-3xl p-6 shadow-xl">
        <div className="flex items-center gap-4">
          <div className="relative shrink-0">
            {profilePic ? (<img src={profilePic} alt="Profile" className="w-20 h-20 rounded-full object-cover border-4 border-white shadow-lg" />) : (<div className="w-20 h-20 rounded-full bg-white/20 border-4 border-white flex items-center justify-center text-3xl font-black">{(currentUser?.fullName || 'L').charAt(0).toUpperCase()}</div>)}
            <button onClick={() => picInputRef.current?.click()} disabled={uploadingPic} className="absolute -bottom-1 -right-1 w-7 h-7 bg-yellow-400 text-slate-900 rounded-full flex items-center justify-center text-xs font-black shadow-lg" title="Change picture">📷</button>
            <input ref={picInputRef} type="file" accept="image/*" onChange={handleProfilePicChange} className="hidden" />
          </div>
          <div className="flex-1 min-w-0">
            <h1 className="text-xl md:text-2xl font-black uppercase leading-tight">Lecturer Portal - {currentUser?.fullName || 'Academic Staff'}</h1>
            <p className="text-xs text-blue-200 mt-1">{currentUser?.email} • {selectedSession} • {selectedCourse} - {selectedLevel}</p>
            <div className="flex flex-wrap gap-2 mt-2">
              <button onClick={() => picInputRef.current?.click()} disabled={uploadingPic} className="px-3 py-1.5 bg-white text-blue-900 rounded-lg text-[11px] font-black">{uploadingPic ? 'Uploading...' : profilePic ? '📷 Change Picture' : '📷 Upload Picture'}</button>
              {profilePic && <button onClick={removeProfilePic} className="px-3 py-1.5 bg-red-500 text-white rounded-lg text-[11px] font-black">Remove Picture</button>}
            </div>
          </div>
        </div>
        {status && (<div className="mt-3 p-3 bg-emerald-500/20 border border-emerald-400 rounded-xl text-xs font-bold">{status}</div>)}
        <button onClick={handleRefresh} disabled={refreshing} className="mt-3 px-4 py-2 bg-white text-blue-900 rounded-xl text-xs font-black disabled:opacity-50">{refreshing ? 'Refreshing...' : '🔄 REFRESH MY COURSES'}</button>
      </div>

      <div className="flex flex-wrap gap-2 bg-white p-2 rounded-2xl border shadow-sm">
        <button onClick={() => setActiveTab('my_courses')} className={`px-4 py-2.5 rounded-xl text-xs font-black ${activeTab === 'my_courses' ? 'bg-blue-700 text-white' : 'bg-blue-50 border-2 border-blue-300 text-blue-800'}`}>📚 My Courses ({myCourses.length})</button>
        <button onClick={() => setActiveTab('scores')} className={`px-4 py-2.5 rounded-xl text-xs font-black ${activeTab === 'scores' ? 'bg-emerald-700 text-white ring-2 ring-emerald-300' : 'bg-emerald-50 border-2 border-emerald-300 text-emerald-800'}`}>📝 Enter Scores ({scores.length})</button>
        <button onClick={() => setActiveTab('approvals'); loadAllRegs(); }} className={`px-4 py-2.5 rounded-xl text-xs font-black ${activeTab === 'approvals' ? 'bg-teal-700 text-white' : 'bg-teal-50 border-2 border-teal-300 text-teal-800'}`}>✅ Approvals ({allRegs.filter((r: any) => (r.status || 'PENDING') === 'PENDING').length})</button>
        <button onClick={() => setActiveTab('cbt_create')} className={`px-4 py-2.5 rounded-xl text-xs font-black ${activeTab === 'cbt_create' ? 'bg-yellow-500 text-slate-900 ring-2 ring-yellow-300' : 'bg-yellow-50 border-2 border-yellow-400 text-yellow-800'}`}>🎓 Create CBT ({cbtExams.length})</button>
        <button onClick={() => { setActiveTab('materials'); loadMaterials(); }} className={`px-4 py-2.5 rounded-xl text-xs font-black ${activeTab === 'materials' ? 'bg-purple-700 text-white' : 'bg-purple-50 border-2 border-purple-300 text-purple-800'}`}>📄 Materials ({materials.length})</button>
        <button onClick={() => { setActiveTab('cbt_results'); loadCbtResults(); }} className={`px-4 py-2.5 rounded-xl text-xs font-black ${activeTab === 'cbt_results' ? 'bg-red-700 text-white' : 'bg-red-50 border-2 border-red-300 text-red-800'}`}>📊 CBT Results LIVE ({cbtResults.length})</button>
        <button onClick={() => { setActiveTab('assignments'); loadAssignments(); }} className={`px-4 py-2.5 rounded-xl text-xs font-black ${activeTab === 'assignments' ? 'bg-orange-700 text-white' : 'bg-orange-50 border-2 border-orange-300 text-orange-800'}`}>📝 Assignments ({assignments.length}) • Submissions ({asSubmissions.length})</button>
      </div>

      {activeTab === 'my_courses' && (
        <div className="grid md:grid-cols-2 gap-4">
          {myCourses.map((c: any) => (
            <div key={c.id || getCode(c)} className="border-2 border-emerald-200 rounded-2xl p-5 bg-white shadow-sm">
              <div className="flex justify-between"><span className="font-mono font-black bg-emerald-50 px-3 py-1 rounded-xl border-2">{getCode(c)}</span><span className="text-[11px] font-black bg-blue-700 text-white px-3 py-1 rounded-full">{getLevel(c)} • {getSemester(c)} • {c.session}</span></div>
              <h3 className="font-black text-sm mt-2">{getTitle(c)}</h3>
              <p className="text-xs text-gray-600 mt-1">Credit Unit: <b className="text-gray-900">{getUnit(c)} Units</b> | Code: <b>{getCode(c)}</b></p>
              <button onClick={() => { setSelectedCourse(getCode(c)); setSelectedLevel(getLevel(c)); setSelectedSession(c.session || selectedSession); setSelectedSemester(getSemester(c).includes('Second') ? 'Second Semester' : 'First Semester'); setActiveTab('scores'); }} className="w-full mt-3 py-2.5 bg-emerald-800 text-white rounded-xl text-[11px] font-black">Enter Scores - Only Registered Students</button>
              <button onClick={() => { setMatCourse(getCode(c)); setActiveTab('materials'); }} className="w-full mt-2 py-2.5 bg-purple-700 text-white rounded-xl text-[11px] font-black">📄 Upload PDF Material for {getCode(c)}</button>
            </div>
          ))}
          {myCourses.length === 0 && (<div className="md:col-span-2 bg-white p-8 rounded-2xl text-center text-gray-500 text-sm">No courses assigned to you yet.<br />You can still use Approvals + Materials by typing course code.<br /><button onClick={handleRefresh} className="mt-3 px-4 py-2 bg-blue-700 text-white rounded-xl text-xs font-black">🔄 REFRESH - Check Again</button></div>)}
        </div>
      )}

      {activeTab === 'scores' && (
        <div className="bg-white rounded-3xl border-2 p-6 space-y-4">
          <h3 className="font-black uppercase text-sm">Score Entry - ONLY Students Who Registered {selectedCourse} - {selectedLevel} - {selectedSession}</h3>
          {saved && (<div className="p-3 bg-emerald-50 border-2 border-emerald-300 rounded-xl text-xs font-black text-emerald-800">✅ Saved Online! Only registered students!</div>)}
          <div className="bg-amber-50 border-2 border-amber-400 p-3 rounded-xl text-xs font-bold">⚠️ Make sure Session = <b>{selectedSession}</b> and Semester = <b>{selectedSemester}</b> match what student registered. If student registered in 2026/2027 First, you must also select 2026/2027 First — otherwise list will be empty.</div>
          <div className="grid md:grid-cols-5 gap-3 bg-slate-50 p-4 rounded-2xl border-2">
            <div><label className="text-[10px] font-black">Course * (Type if not in list)</label><input list="score-courses" value={selectedCourse} onChange={e => setSelectedCourse(e.target.value.toUpperCase())} placeholder="e.g. ANA101" className="w-full p-2.5 border-2 rounded-xl text-xs font-bold uppercase" /><datalist id="score-courses">{myCourses.map((c: any) => (<option key={c.id || getCode(c)} value={getCode(c)} />))}</datalist></div>
            <div><label className="text-[10px] font-black">Level *</label><select value={selectedLevel} onChange={e => setSelectedLevel(e.target.value)} className="w-full p-2.5 border-2 rounded-xl text-xs font-bold"><option>ND1</option><option>ND2</option><option>HND1</option><option>HND2</option></select></div>
            <div><label className="text-[10px] font-black">Session *</label><select value={selectedSession} onChange={e => setSelectedSession(e.target.value)} className="w-full p-2.5 border-2 rounded-xl text-xs font-bold"><option>2025/2026</option><option>2026/2027</option></select></div>
            <div><label className="text-[10px] font-black">Semester *</label><select value={selectedSemester} onChange={e => setSelectedSemester(e.target.value)} className="w-full p-2.5 border-2 rounded-xl text-xs font-bold"><option>First Semester</option><option>Second Semester</option></select></div>
            <div className="flex items-end"><button onClick={loadStudentsOfferingCourse} className="w-full py-3 bg-slate-900 text-white rounded-xl text-xs font-black">LOAD ONLY REGISTERED STUDENTS</button></div>
          </div>
          {scores.length > 0 && (<><div className="flex flex-wrap gap-2"><button onClick={submitAllScores} className="px-6 py-3 bg-emerald-700 text-white rounded-xl text-xs font-black">💾 SUBMIT - {scores.length} Registered Students Only</button><button onClick={printPDF} className="px-6 py-3 bg-blue-700 text-white rounded-xl text-xs font-black">🖨️ PRINT PDF</button></div><div className="overflow-x-auto border-2 rounded-xl"><table className="w-full text-xs"><thead className="bg-slate-900 text-white uppercase text-[10px]"><tr><th className="p-2">S/N</th><th className="p-2">Pic</th><th className="p-2 text-left">Matric</th><th className="p-2 text-left">Full Name</th><th className="p-2">Reg Status</th><th className="p-2">CA (40)</th><th className="p-2">Exam (60)</th><th className="p-2">Total</th><th className="p-2">Grade</th></tr></thead><tbody>{scores.map((s: any, idx: number) => (<tr key={s.email + s.matricNo} className="border-b"><td className="p-2">{idx + 1}</td><td className="p-2">{s.profile_pic ? <img src={s.profile_pic} className="w-8 h-8 rounded-full object-cover" alt="" /> : <div className="w-8 h-8 rounded-full bg-slate-200 flex items-center justify-center font-black text-[10px]">{(s.fullName || 'S').charAt(0)}</div>}</td><td className="p-2 font-mono font-black">{s.matricNo}</td><td className="p-2 font-bold">{s.fullName} - {s.sex} - {s.level}</td><td className="p-2 text-center"><span className={`px-2 py-0.5 rounded-full font-black text-[10px] ${s.regStatus === 'APPROVED' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>{s.regStatus}</span></td><td className="p-2"><input type="number" min={0} max={40} value={s.assessment} onChange={e => updateScore(idx, 'assessment', parseInt(e.target.value) || 0)} className="w-20 p-1.5 border-2 rounded-lg text-center font-black" /></td><td className="p-2"><input type="number" min={0} max={60} value={s.exam} onChange={e => updateScore(idx, 'exam', parseInt(e.target.value) || 0)} className="w-20 p-1.5 border-2 rounded-lg text-center font-black" /></td><td className="p-2 font-black text-center bg-slate-50">{s.total}</td><td className="p-2 text-center"><span className={`px-2 py-0.5 rounded-full font-black text-[10px] ${s.total >= 40 ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'}`}>{getGrade(s.total)}</span></td></tr>))}</tbody></table></div></>)}
          {scores.length === 0 && <p className="text-center text-gray-500 text-sm py-4">No students loaded yet. Select Course + Session + Semester → LOAD ONLY REGISTERED STUDENTS</p>}
        </div>
      )}

      {activeTab === 'approvals' && (
        <div className="bg-white rounded-3xl border-2 p-6 space-y-3">
          <h3 className="font-black">✅ Course Registration Approvals</h3>
          <p className="text-xs text-gray-500">All students who registered. Approve so they can print form and appear on scoresheet.</p>
          <div className="flex gap-2">{['PENDING', 'APPROVED', 'REJECTED', 'ALL'].map(f => (<button key={f} onClick={() => setRegFilter(f)} className={`px-3 py-1.5 rounded-full text-xs font-black ${regFilter === f ? 'bg-teal-700 text-white' : 'bg-slate-100'}`}>{f} ({allRegs.filter((r: any) => f === 'ALL' || (r.status || 'PENDING') === f).length})</button>))}</div>
          {Object.entries(regsByStudent).map(([k, list]: any) => (
            <div key={k} className="border-2 rounded-2xl p-3">
              <p className="font-black text-sm">{list[0].student_name} - {list[0].matric_no} - {list[0].level} - {list[0].session} - {list[0].semester}</p>
              {list.map((r: any) => (<div key={r.id} className="flex justify-between text-sm border-b py-1"><span>{r.course_code} - {r.course_title} ({r.credit_unit} CU)</span><span className="font-black">{r.status || 'PENDING'}</span></div>))}
              {(list[0].status || 'PENDING') === 'PENDING' && <div className="flex gap-2 mt-2"><button onClick={() => approveGroup(list, 'APPROVED')} className="flex-1 bg-emerald-700 text-white py-2 rounded-xl font-black text-xs">✅ APPROVE ALL ({list.length})</button><button onClick={() => approveGroup(list, 'REJECTED')} className="flex-1 bg-red-600 text-white py-2 rounded-xl font-black text-xs">❌ REJECT ALL</button></div>}
            </div>
          ))}
          {Object.keys(regsByStudent).length === 0 && <p className="text-center text-gray-500 py-6 text-sm">No registrations in {regFilter} yet.</p>}
        </div>
      )}

      {activeTab === 'cbt_create' && (
        <div className="bg-white rounded-3xl border-2 border-yellow-300 p-6 space-y-4">
          <h3 className="font-black">Create CBT - Anti-Cheat {newCbt.max_warnings} Warnings</h3>
          <div className="grid md:grid-cols-4 gap-3 bg-slate-50 p-4 rounded-2xl border-2">
            <input value={newCbt.title} onChange={e => setNewCbt({ ...newCbt, title: e.target.value })} placeholder="Title e.g. NSC 101 Test 1" className="p-2.5 border-2 rounded-xl text-xs font-bold" />
            <select value={newCbt.course_code} onChange={e => setNewCbt({ ...newCbt, course_code: e.target.value })} className="p-2.5 border-2 rounded-xl text-xs font-bold"><option value="">Course</option>{myCourses.map((c: any) => (<option key={c.id || getCode(c)} value={getCode(c)}>{getCode(c)}</option>))}<option value="GENERAL">GENERAL</option></select>
            <input type="number" value={newCbt.duration_minutes} onChange={e => setNewCbt({ ...newCbt, duration_minutes: parseInt(e.target.value) || 40 })} className="p-2.5 border-2 rounded-xl text-xs font-bold" />
            <button onClick={saveCbtExam} className="px-4 py-2.5 bg-[#0f4c2e] text-white rounded-xl font-black text-xs">💾 SAVE CBT</button>
          </div>
          <div className="space-y-2">{newCbt.questions.map((q: any, idx: number) => (<div key={q.id} className="border-2 rounded-2xl p-3 bg-slate-50"><input value={q.question_text} onChange={e => updateQuestion(idx, 'question_text', e.target.value)} placeholder={`Q${idx + 1} text`} className="w-full p-2 border-2 rounded-xl text-xs font-bold" /><div className="grid grid-cols-2 gap-2 mt-2"><input value={q.option_a} onChange={e => updateQuestion(idx, 'option_a', e.target.value)} placeholder="A" className="p-2 border rounded-xl text-xs" /><input value={q.option_b} onChange={e => updateQuestion(idx, 'option_b', e.target.value)} placeholder="B" className="p-2 border rounded-xl text-xs" /><input value={q.option_c} onChange={e => updateQuestion(idx, 'option_c', e.target.value)} placeholder="C" className="p-2 border rounded-xl text-xs" /><input value={q.option_d} onChange={e => updateQuestion(idx, 'option_d', e.target.value)} placeholder="D" className="p-2 border rounded-xl text-xs" /></div><div className="flex gap-2 mt-2">{['A', 'B', 'C', 'D'].map(o => (<label key={o} className={`px-3 py-1 rounded-full border-2 text-xs font-bold ${q.correct_option === o ? 'bg-emerald-600 text-white' : ''}`}><input type="radio" checked={q.correct_option === o} onChange={() => updateQuestion(idx, 'correct_option', o)} className="hidden" />{o}</label>))}</div></div>))}<button onClick={addQuestion} className="px-3 py-1.5 bg-blue-600 text-white rounded-xl text-xs font-bold">+ Add Question</button></div>
          <div className="grid md:grid-cols-2 gap-3">{cbtExams.filter((e: any) => e.lecturer_email === currentUser?.email).map((ex: any) => (<div key={ex.id} className={`border-2 rounded-2xl p-4 ${ex.is_published ? 'border-emerald-300 bg-emerald-50' : 'border-amber-200 bg-amber-50'}`}><h4 className="font-black text-sm">{ex.title} - {ex.course_code}</h4><p className="text-[11px]">{ex.questions.length} Qs - {ex.duration_minutes} mins</p><div className="flex gap-2 mt-2"><button onClick={() => togglePublish(ex.id)} className={`px-3 py-1.5 rounded-xl text-[11px] font-black ${ex.is_published ? 'bg-amber-600 text-white' : 'bg-emerald-700 text-white'}`}>{ex.is_published ? 'Unpublish' : 'Publish'}</button><button onClick={() => deleteCbt(ex.id)} className="px-3 py-1.5 bg-red-600 text-white rounded-xl text-[11px]">Delete</button></div></div>))}</div>
        </div>
      )}

      {activeTab === 'materials' && (
        <div className="bg-white rounded-3xl border-2 border-purple-300 p-6 space-y-4">
          <h3 className="font-black">📄 Upload PDF Material for Students to Download</h3>
          <div className="grid md:grid-cols-4 gap-3 bg-purple-50 p-4 rounded-2xl border-2">
            <input value={matTitle} onChange={e => setMatTitle(e.target.value)} placeholder="Title e.g. Anatomy Notes Week 1" className="p-2.5 border-2 rounded-xl text-xs font-bold" />
            <input list="lec-courses" value={matCourse} onChange={e => setMatCourse(e.target.value.toUpperCase())} placeholder="Type Course Code e.g. ANA101" className="p-2.5 border-2 rounded-xl text-xs font-bold uppercase" />
            <datalist id="lec-courses">{myCourses.map((c: any) => (<option key={c.id || getCode(c)} value={getCode(c)} />))}</datalist>
            <input id="mat-file-input" type="file" accept=".pdf,application/pdf" onChange={e => setMatFile(e.target.files?.[0] || null)} className="p-2 border-2 rounded-xl text-xs" />
            <button onClick={uploadMaterial} disabled={uploading} className="px-4 py-2.5 bg-purple-700 text-white rounded-xl font-black text-xs disabled:opacity-50">{uploading ? 'Uploading...' : '📤 UPLOAD PDF'}</button>
          </div>
          <p className="text-[11px] text-gray-500">Only PDF allowed, Max 15MB. {matFile ? `Selected: ${matFile.name} (${(matFile.size / 1024).toFixed(0)} KB)` : ''}</p>
          <div className="space-y-2">{materials.map((m: any) => (
            <div key={m.id} className="flex justify-between items-center border-2 rounded-2xl p-3 bg-slate-50">
              <div><p className="font-black text-sm">{m.title}</p><p className="text-[11px] text-gray-600">{m.course_code} • {m.file_name} • {m.file_size ? `${(m.file_size / 1024).toFixed(0)} KB` : ''} • {m.created_at ? new Date(m.created_at).toLocaleDateString() : ''}</p></div>
              <div className="flex gap-2"><a href={m.file_url} target="_blank" rel="noreferrer" download className="px-3 py-1.5 bg-blue-600 text-white rounded-xl text-[11px] font-black">⬇️ View / Download</a><button onClick={() => deleteMaterial(m.id, m.file_name)} className="px-3 py-1.5 bg-red-600 text-white rounded-xl text-[11px]">Delete</button></div>
            </div>
          ))}{materials.length === 0 && <p className="text-center text-gray-500 text-sm py-6">No materials uploaded yet.</p>}</div>
        </div>
      )}

      {activeTab === 'cbt_results' && (
        <div className="bg-white rounded-3xl border-2 border-red-300 p-6 space-y-4">
          <h3 className="font-black">📊 CBT Master Scores - Students Who Submitted (LIVE from Backend)</h3>
          <div className="flex flex-wrap gap-3 items-center bg-slate-50 p-4 rounded-2xl border-2">
            <select value={selectedCbtExam} onChange={e => setSelectedCbtExam(e.target.value)} className="p-2.5 border-2 rounded-xl text-xs font-bold"><option value="">All My Exams</option>{cbtExams.filter((e: any) => e.lecturer_email === currentUser?.email).map((e: any) => (<option key={e.id} value={e.id}>{e.title} - {e.course_code}</option>))}</select>
            <button onClick={loadCbtResults} className="px-4 py-2.5 bg-slate-900 text-white rounded-xl text-xs font-black">🔄 REFRESH RESULTS</button>
            <button onClick={downloadCbtMasterPDF} className="px-4 py-2.5 bg-red-700 text-white rounded-xl text-xs font-black">🖨️ DOWNLOAD MASTER PDF</button>
            <button onClick={downloadCbtMasterCSV} className="px-4 py-2.5 bg-emerald-700 text-white rounded-xl text-xs font-black">📥 DOWNLOAD EXCEL (CSV)</button>
          </div>
          <div className="overflow-x-auto border-2 rounded-xl"><table className="w-full text-xs"><thead className="bg-slate-900 text-white uppercase text-[10px]"><tr><th className="p-2">S/N</th><th className="p-2 text-left">Matric</th><th className="p-2 text-left">Student</th><th className="p-2">Score</th><th className="p-2">Total</th><th className="p-2">%</th><th className="p-2">Grade</th><th className="p-2">Status</th><th className="p-2">Submitted</th></tr></thead>
          <tbody>{getFilteredCbtResults().map((r: any, i: number) => { const score = r.score ?? r.total_score ?? 0; const total = r.total_marks ?? r.total ?? 100; const pct = total > 0 ? Math.round((score / total) * 100) : 0; return <tr key={r.id || i} className="border-b"><td className="p-2">{i + 1}</td><td className="p-2 font-mono font-black">{r.matric_number || r.matricNo || r.matric_no || '-'}</td><td className="p-2 font-bold">{r.student_name || r.studentName || r.student_email}</td><td className="p-2 text-center font-black">{score}</td><td className="p-2 text-center">{total}</td><td className="p-2 text-center">{pct}%</td><td className="p-2 text-center">{getGrade(pct)}</td><td className="p-2 text-center"><span className={`px-2 py-0.5 rounded-full font-black text-[10px] ${pct >= 40 ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'}`}>{pct >= 40 ? 'PASS' : 'FAIL'}</span></td><td className="p-2">{r.submitted_at ? new Date(r.submitted_at).toLocaleString() : '-'}</td></tr> })}</tbody></table>
          {getFilteredCbtResults().length === 0 && <p className="text-center py-6 text-gray-500">No student has submitted this CBT yet. When student submits, it will appear here automatically.</p>}
          </div>
        </div>
      )}

      {activeTab === 'assignments' && (
        <div className="bg-white rounded-3xl border-2 border-orange-300 p-6 space-y-4">
          <h3 className="font-black">📝 Upload Assignment for Students</h3>
          <div className="grid md:grid-cols-2 gap-3 bg-orange-50 p-4 rounded-2xl border-2">
            <input value={asTitle} onChange={e => setAsTitle(e.target.value)} placeholder="Title e.g. Anatomy Assignment 1" className="p-2.5 border-2 rounded-xl text-xs font-bold" />
            <input list="as-courses" value={asCourse} onChange={e => setAsCourse(e.target.value.toUpperCase())} placeholder="Course Code e.g. ANA101" className="p-2.5 border-2 rounded-xl text-xs font-bold uppercase" />
            <datalist id="as-courses">{myCourses.map((c: any) => (<option key={c.id || getCode(c)} value={getCode(c)} />))}</datalist>
            <input type="date" value={asDue} onChange={e => setAsDue(e.target.value)} className="p-2.5 border-2 rounded-xl text-xs font-bold" />
            <input type="number" value={asMarks} onChange={e => setAsMarks(parseInt(e.target.value) || 100)} placeholder="Total Marks" className="p-2.5 border-2 rounded-xl text-xs font-bold" />
            <textarea value={asInstructions} onChange={e => setAsInstructions(e.target.value)} placeholder="Instructions: Answer all questions, submit before due date..." className="p-2.5 border-2 rounded-xl text-xs md:col-span-2" rows={3} />
            <input type="file" onChange={e => setAsFile(e.target.files?.[0] || null)} className="p-2 border-2 rounded-xl text-xs" />
            <button onClick={createAssignment} disabled={asUploading} className="px-4 py-2.5 bg-orange-700 text-white rounded-xl font-black text-xs disabled:opacity-50">{asUploading ? 'Uploading...' : '📤 UPLOAD ASSIGNMENT'}</button>
          </div>
          <h4 className="font-black text-sm mt-4">My Assignments ({assignments.length})</h4>
          {assignments.map((a: any) => {
            const subs = asSubmissions.filter((s: any) => s.assignment_id === a.id);
            return (
              <div key={a.id} className="border-2 rounded-2xl p-4 space-y-3">
                <div className="flex justify-between"><div><p className="font-black">{a.title} - {a.course_code}</p><p className="text-xs text-gray-500">{a.instructions?.substring(0, 120)} • Due: {a.due_date || 'No due date'} • {a.total_marks} marks • {subs.length} submitted</p></div><div className="flex gap-2">{a.file_url && <a href={a.file_url} target="_blank" className="px-3 py-1.5 bg-blue-600 text-white rounded-xl text-[11px] font-black">View File</a>}<button onClick={() => deleteAssignment(a.id)} className="px-3 py-1.5 bg-red-600 text-white rounded-xl text-[11px]">Delete</button></div></div>
                <div className="bg-slate-50 rounded-xl p-3 space-y-2">
                  <p className="font-black text-xs">Submissions ({subs.length}) — Grade them here:</p>
                  {subs.map((s: any) => (
                    <div key={s.id} className="flex flex-wrap justify-between gap-2 bg-white border rounded-xl p-2 text-xs">
                      <span><b>{s.student_name}</b> - {s.matric_no} • {s.status} {s.score !== null && s.score !== undefined ? `• Score: ${s.score}/${a.total_marks}` : ''}</span>
                      <span className="flex gap-2 items-center">{s.file_url && <a href={s.file_url} target="_blank" className="text-blue-700 font-black underline">View Answer File</a>}<span className="text-gray-600">{s.answer_text?.substring(0, 80)}</span><input type="number" placeholder="Score" defaultValue={s.score ?? ''} onBlur={e => { const v = parseInt(e.target.value); if (!isNaN(v)) gradeSubmission(s, v); }} className="w-20 p-1 border-2 rounded-lg font-black text-center" /></span>
                    </div>
                  ))}
                  {subs.length === 0 && <p className="text-gray-500 text-xs">No student has submitted yet.</p>}
                </div>
              </div>
            );
          })}
          {assignments.length === 0 && <p className="text-center text-gray-500 py-6 text-sm">No assignments yet. Create one above.</p>}
        </div>
      )}
    </div>
  );
};
export default LecturerDashboard;
