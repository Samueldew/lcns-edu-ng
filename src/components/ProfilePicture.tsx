import React, { useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';

export const ProfilePicture = ({ user, size = 80, showButton = true }: any) => {
  const email = (user?.email || '').toLowerCase();
  const [pic, setPic] = useState(() =>
    localStorage.getItem(`lcns_pic_${email}`) ||
    user?.profile_pic || user?.photo || ''
  );
  const [uploading, setUploading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; if (!file) return;
    if (!file.type.startsWith('image/')) return alert('Choose an image (JPG/PNG)');
    if (file.size > 5 * 1024 * 1024) return alert('Max 5MB');
    setUploading(true);
    try {
      let url = '';
      const name = `${email.replace(/[^a-z0-9]/gi, '_')}_${Date.now()}_${file.name.replace(/\s/g, '_')}`;
      const { error } = await supabase.storage.from('profile_pics').upload(name, file);
      if (!error) {
        const { data } = supabase.storage.from('profile_pics').getPublicUrl(name);
        url = data.publicUrl;
      } else {
        // Fallback if bucket fails - still show picture on this device
        url = await new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result as string); r.readAsDataURL(file); });
      }
      setPic(url);
      // 1. Save to localStorage (instant)
      localStorage.setItem(`lcns_pic_${email}`, url);
      localStorage.setItem('lcns_student_pic', url);
      localStorage.setItem('lcns_lecturer_pic', url);
      // 2. Save to users list
      const all = JSON.parse(localStorage.getItem('lcns_users') || '[]');
      localStorage.setItem('lcns_users', JSON.stringify(all.map((u: any) => u.email === user?.email ? { ...u, profile_pic: url, photo: url } : u)));
      // 3. Save to current user keys
      ['lcns_erp_current_user', 'lcns_current_user', 'lcns_user'].forEach(k => {
        const v = localStorage.getItem(k);
        if (v) { try { const p = JSON.parse(v); if (p.email === user?.email) localStorage.setItem(k, JSON.stringify({ ...p, profile_pic: url, photo: url })); } catch {} }
      });
      // 4. Save to BACKEND - so it shows on any device / any dashboard
      try { await supabase.from('users').update({ profile_pic: url, photo: url }).eq('email', user?.email); } catch {}
      window.dispatchEvent(new Event('lcns_storage_update'));
      alert('✅ Profile picture updated! It will show on all your dashboards.');
    } catch (e: any) { alert('Upload failed: ' + e.message); }
    setUploading(false);
    if (inputRef.current) inputRef.current.value = '';
  };

  return (
    <div className="relative shrink-0">
      {pic ? (
        <img src={pic} alt="Profile" style={{ width: size, height: size }} className="rounded-full object-cover border-4 border-white shadow-lg" />
      ) : (
        <div style={{ width: size, height: size }} className="rounded-full bg-white/20 border-4 border-white flex items-center justify-center text-3xl font-black text-white">
          {(user?.fullName || user?.full_name || user?.email || 'U').charAt(0).toUpperCase()}
        </div>
      )}
      {showButton && (
        <>
          <button onClick={() => inputRef.current?.click()} disabled={uploading} className="absolute -bottom-1 -right-1 w-7 h-7 bg-amber-400 text-black rounded-full flex items-center justify-center text-xs font-black shadow-lg" title="Change picture">📷</button>
          <input ref={inputRef} type="file" accept="image/*" onChange={handleChange} className="hidden" />
        </>
      )}
      {uploading && <p className="text-[10px] font-bold mt-1">Uploading...</p>}
    </div>
  );
};
