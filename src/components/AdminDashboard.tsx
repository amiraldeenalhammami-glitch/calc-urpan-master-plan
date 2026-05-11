import React, { useState, useEffect } from 'react';
import { db, auth } from '../lib/firebase';
import { collection, query, getDocs, doc, updateDoc, setDoc, deleteDoc } from 'firebase/firestore';
import { UserProfile, OperationType } from '../lib/types';
import { handleFirestoreError } from '../lib/error-handler';
import { Shield, Plus, CheckCircle, XCircle, Search, Mail, Key, UserPlus, Loader2, BarChart3, Settings2, Trash2, ShieldAlert } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface AdminDashboardProps {
  profile: UserProfile;
  onBack: () => void;
}

export default function AdminDashboard({ profile, onBack }: AdminDashboardProps) {
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [isAdding, setIsAdding] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState<{uid: string, name: string} | null>(null);
  
  // New User Form State
  const [newData, setNewData] = useState({
    email: '',
    fullName: '',
    role: 'user' as 'user' | 'subadmin' | 'admin',
    projectLimit: 5,
    status: 'active' as 'active' | 'pending'
  });

  const fetchUsers = async () => {
    if (!auth.currentUser) return;
    setLoading(true);
    const path = 'users';
    try {
      const snap = await getDocs(collection(db, path));
      const list = snap.docs.map(d => ({ uid: d.id, ...d.data() } as UserProfile));
      setUsers(list);
    } catch (e) {
      handleFirestoreError(e, OperationType.GET, path);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  const updateUserField = async (uid: string, field: string, value: any) => {
    const path = `users/${uid}`;
    try {
      await updateDoc(doc(db, 'users', uid), { [field]: value });
      fetchUsers();
    } catch (e) {
      handleFirestoreError(e, OperationType.UPDATE, path);
    }
  };

  const deleteUser = async () => {
    if (!deleteConfirm) return;
    setLoading(true);
    const path = `users/${deleteConfirm.uid}`;
    try {
      await deleteDoc(doc(db, 'users', deleteConfirm.uid));
      setDeleteConfirm(null);
      fetchUsers();
    } catch (e) {
      handleFirestoreError(e, OperationType.DELETE, path);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateUser = async () => {
    if (!newData.email.trim() || !newData.fullName.trim()) {
      alert('يرجى ملء البيانات');
      return;
    }
    
    setLoading(true);
    // Use email as ID (sanitized) to avoid duplicates and make it easier to find
    const docId = newData.email.toLowerCase().replace(/[^a-z0-9]/g, '_');
    const path = `users/${docId}`;
    try {
      await setDoc(doc(db, 'users', docId), {
        ...newData,
        email: newData.email.toLowerCase(),
        uid: docId,
        createdAt: new Date().toISOString(),
        manualEntry: true
      });
      setIsAdding(false);
      setNewData({ email: '', fullName: '', role: 'user', projectLimit: 5, status: 'active' });
      fetchUsers();
    } catch (e) {
      handleFirestoreError(e, OperationType.CREATE, path);
    } finally {
      setLoading(false);
    }
  };

  const sortedUsers = [...users].sort((a, b) => {
    // Super Admin (admin role) always first
    if (a.role === 'admin' && b.role !== 'admin') return -1;
    if (a.role !== 'admin' && b.role === 'admin') return 1;
    
    // Then Sub Admins
    if (a.role === 'subadmin' && b.role !== 'subadmin') return -1;
    if (a.role !== 'subadmin' && b.role === 'subadmin') return 1;
    
    return 0;
  });

  const filteredUsers = sortedUsers.filter(u => 
    u.email?.toLowerCase().includes(search.toLowerCase()) || 
    u.fullName?.toLowerCase().includes(search.toLowerCase())
  );

  const isSuperAdmin = profile.role === 'admin';

  return (
    <div className="min-h-screen bg-[#F0F2F5] flex flex-col font-sans" dir="rtl">
      <header className="p-6 bg-slate-900 border-b border-white/5 flex items-center justify-between sticky top-0 z-50 text-white shadow-2xl">
        <div className="flex items-center gap-4">
            <button onClick={onBack} className="w-10 h-10 bg-white/10 rounded-xl flex items-center justify-center hover:bg-white/20 transition-all">
                <Shield size={20} className={isSuperAdmin ? "text-amber-400" : "text-indigo-400"} />
            </button>
            <div className="flex flex-col">
                <h1 className="text-xl font-black tracking-tighter">
                    {isSuperAdmin ? 'إدارة المنظومة (سوبر أدمن)' : 'إدارة المشتركين (مساعد مشرف)'}
                </h1>
                <span className="text-[10px] font-bold text-slate-400 opacity-60">مرحباً: {profile.fullName || profile.email}</span>
            </div>
        </div>
        <button 
          onClick={() => setIsAdding(true)}
          className="bg-indigo-500 text-white px-6 py-2.5 rounded-xl text-xs font-black shadow-lg shadow-indigo-500/20 hover:bg-indigo-400 transition-all flex items-center gap-2"
        >
          <UserPlus size={16} />
          إضافة مشترك جديد
        </button>
      </header>

      <main className="flex-1 p-8 max-w-7xl mx-auto w-full space-y-12 mb-20">
         {/* Stats */}
         <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
            <AdminStat label="المشتركين النشطين" value={users.filter(u => u.status === 'active').length} color="emerald" icon={<CheckCircle size={20}/>} />
            <AdminStat label="بانتظار التفعيل" value={users.filter(u => u.status === 'pending').length} color="amber" icon={<Loader2 size={20}/>} />
            <AdminStat label="المشرفين" value={users.filter(u => u.role !== 'user').length} color="indigo" icon={<Shield size={20}/>} />
            <AdminStat label="إجمالي الحسابات" value={users.length} color="slate" icon={<BarChart3 size={20}/>} />
         </div>

         {/* Search & List */}
         <div className="bg-white rounded-[3rem] shadow-2xl border border-slate-200 overflow-hidden">
            <div className="p-8 border-b border-slate-100 flex flex-col lg:row justify-between items-center gap-6">
                <div className="flex items-center gap-4">
                    <div className="w-12 h-12 bg-slate-50 rounded-2xl flex items-center justify-center text-slate-400">
                        <Settings2 size={24} />
                    </div>
                    <div>
                        <h3 className="text-xl font-black text-indigo-950 tracking-tighter">قاعدة بيانات المشتركين</h3>
                        <p className="text-xs text-slate-400 font-bold">إدارة الصلاحيات، الحدود، وحالة التفعيل</p>
                    </div>
                </div>
                <div className="relative w-full max-w-md">
                    <Search className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                    <input 
                       placeholder="بحث بالاسم أو الإيميل..."
                       value={search}
                       onChange={e => setSearch(e.target.value)}
                       className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-12 py-3.5 text-sm font-bold text-slate-800 focus:border-indigo-400 focus:bg-white transition-all outline-none"
                    />
                </div>
            </div>

            <div className="overflow-x-auto no-scrollbar">
                <table className="w-full text-right font-sans">
                    <thead className="bg-slate-50/50 text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] border-b border-slate-100">
                        <tr>
                            <th className="px-8 py-5">المشترك</th>
                            <th className="px-8 py-5">الحالة</th>
                            <th className="px-8 py-5">الصلاحية</th>
                            <th className="px-8 py-5">الحد الأقصى (مشاريع)</th>
                            <th className="px-8 py-5">تعديل كلمة السر</th>
                            <th className="px-8 py-5 text-center">إجراءات</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-50">
                        {loading ? (
                            <tr><td colSpan={6} className="py-20 text-center"><Loader2 className="w-8 h-8 animate-spin mx-auto text-indigo-600" /></td></tr>
                        ) : filteredUsers.map(user => (
                            <tr 
                                key={user.uid} 
                                className={user.role === 'admin' 
                                    ? "bg-amber-50/50 hover:bg-amber-100/50 transition-colors border-l-4 border-l-amber-400" 
                                    : "hover:bg-slate-50/80 transition-colors"
                                }
                            >
                                <td className="px-8 py-6">
                                    <div className="flex items-center gap-3">
                                        <div className={user.role === 'admin' ? "w-11 h-11 bg-amber-500 text-white rounded-xl flex items-center justify-center shadow-lg" : "w-11 h-11 bg-white border border-slate-100 rounded-xl flex items-center justify-center text-indigo-600 shadow-sm"}>
                                            <Mail size={18} />
                                        </div>
                                        <div>
                                            <div className="flex items-center gap-2">
                                                <p className="text-sm font-black text-indigo-950">{user.fullName || 'بدون اسم'}</p>
                                                {user.role === 'admin' && <span className="text-[8px] bg-amber-200 text-amber-700 px-1.5 py-0.5 rounded-md font-black">SUPER</span>}
                                            </div>
                                            <p className="text-[10px] font-bold text-slate-400">{user.email}</p>
                                        </div>
                                    </div>
                                </td>
                                <td className="px-8 py-6">
                                    <button 
                                        onClick={() => updateUserField(user.uid, 'status', user.status === 'active' ? 'pending' : 'active')}
                                        disabled={!isSuperAdmin && user.role !== 'user'}
                                        className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-[10px] font-black border transition-all disabled:opacity-50 ${
                                            user.status === 'active' ? 'bg-emerald-50 text-emerald-600 border-emerald-100' : 'bg-amber-50 text-amber-600 border-amber-100'
                                        }`}
                                    >
                                        <span className={`w-1.5 h-1.5 rounded-full animate-pulse ${user.status === 'active' ? 'bg-emerald-600' : 'bg-amber-600'}`} />
                                        {user.status === 'active' ? 'مفعل' : 'معلق'}
                                    </button>
                                </td>
                                <td className="px-8 py-6">
                                    <select 
                                        value={user.role}
                                        disabled={!isSuperAdmin}
                                        onChange={(e) => updateUserField(user.uid, 'role', e.target.value)}
                                        className={user.role === 'admin' ? "bg-transparent text-[10px] font-black text-amber-600 outline-none cursor-pointer" : "bg-transparent text-[10px] font-black text-slate-600 focus:outline-none cursor-pointer"}
                                    >
                                        <option value="user">مشترك عادي</option>
                                        <option value="subadmin">مساعد مشرف</option>
                                        {isSuperAdmin && <option value="admin">سوبر أدمن</option>}
                                    </select>
                                </td>
                                <td className="px-8 py-6">
                                    <div className="flex items-center gap-3">
                                        <input 
                                            type="number"
                                            value={user.projectLimit || 0}
                                            onChange={(e) => {
                                                const val = parseInt(e.target.value);
                                                updateUserField(user.uid, 'projectLimit', isNaN(val) ? 0 : val);
                                            }}
                                            disabled={!isSuperAdmin && user.role !== 'user'}
                                            className="w-16 bg-slate-100 border-none rounded-lg px-2 py-1 text-xs font-black text-center focus:ring-1 focus:ring-indigo-300 disabled:opacity-50"
                                            min={0}
                                            max={1000}
                                        />
                                        <span className="text-[10px] font-bold text-slate-400">مشروع</span>
                                    </div>
                                </td>
                                <td className="px-8 py-6">
                                    <button 
                                        onClick={() => updateUserField(user.uid, 'canResetPassword', !user.canResetPassword)}
                                        disabled={!isSuperAdmin && user.role !== 'user'}
                                        className={`px-3 py-1.5 rounded-xl text-[10px] font-black border transition-all disabled:opacity-50 ${
                                            user.canResetPassword ? 'bg-indigo-600 text-white border-indigo-700' : 'bg-slate-100 text-slate-400 border-slate-200'
                                        }`}
                                    >
                                        {user.canResetPassword ? 'مسموح بالتعديل' : 'ممنوع التعديل'}
                                    </button>
                                </td>
                                <td className="px-8 py-6 text-center">
                                    <div className="flex items-center justify-center gap-2">
                                        <button 
                                            onClick={() => setDeleteConfirm({ uid: user.uid, name: user.fullName || user.email })}
                                            disabled={!isSuperAdmin && user.role !== 'user'}
                                            className="w-10 h-10 rounded-xl bg-rose-50 text-rose-400 flex items-center justify-center hover:bg-rose-100 hover:text-rose-600 transition-all disabled:opacity-30"
                                        >
                                            <Trash2 size={18} />
                                        </button>
                                    </div>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
         </div>
      </main>

      {/* Add User Modal */}
      <AnimatePresence>
        {isAdding && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-6">
             <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setIsAdding(false)} className="absolute inset-0 bg-slate-900/60 backdrop-blur-md" />
             <motion.div initial={{ scale: 0.9, opacity: 0, y: 20 }} animate={{ scale: 1, opacity: 1, y: 0 }} exit={{ scale: 0.9, opacity: 0, y: 20 }} className="relative bg-white w-full max-w-xl rounded-[3rem] shadow-2xl p-10 space-y-8 overflow-hidden">
                <div className="absolute top-0 right-0 p-32 bg-indigo-50/50 rounded-full blur-3xl -mr-32 -mt-32" />
                
                <div className="text-center space-y-2 relative z-10">
                     <div className="w-16 h-16 bg-indigo-600 text-white rounded-2xl flex items-center justify-center mx-auto shadow-xl mb-4">
                        <UserPlus size={32} />
                     </div>
                     <h3 className="text-2xl font-black text-indigo-950 tracking-tighter">إضافة مشترك جديد يدوياً</h3>
                     <p className="text-slate-500 font-medium text-sm">سيتم ترخيص حساب هذا الشخص بالبيانات المحددة فور تسجيل دخوله.</p>
                </div>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5 relative z-10">
                    <InputGroup label="الاسم الكامل" placeholder="م. حسام علي" value={newData.fullName} onChange={(v:any)=>setNewData({...newData, fullName: v})} />
                    <InputGroup label="البريد الإلكتروني" placeholder="name@email.com" type="email" value={newData.email} onChange={(v:any)=>setNewData({...newData, email: v})} />
                    <div className="space-y-2">
                        <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest px-2">الصلاحية</label>
                        <select 
                            value={newData.role}
                            disabled={!isSuperAdmin}
                            onChange={(e:any)=>setNewData({...newData, role: e.target.value})}
                            className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-6 py-4 text-sm font-bold text-slate-800 focus:border-indigo-400 transition-all outline-none disabled:bg-slate-100 disabled:text-slate-400"
                        >
                            <option value="user">مشترك عادي</option>
                            {isSuperAdmin && (
                                <>
                                    <option value="subadmin">مساعد مشرف</option>
                                    <option value="admin">سوبر أدمن</option>
                                </>
                            )}
                        </select>
                    </div>
                    <InputGroup 
                        label="عدد المشاريع المسموحة" 
                        type="number" 
                        value={newData.projectLimit} 
                        onChange={(v:any) => {
                            const val = parseInt(v);
                            setNewData({...newData, projectLimit: isNaN(val) ? 0 : val});
                        }} 
                    />
                </div>

                <div className="flex gap-4 pt-4 relative z-10">
                    <button 
                        onClick={handleCreateUser} 
                        disabled={loading}
                        className="flex-1 bg-indigo-600 text-white py-5 rounded-2xl font-black shadow-xl shadow-indigo-100 hover:bg-indigo-700 transition-all flex items-center justify-center gap-2"
                    >
                        {loading ? <Loader2 className="animate-spin" /> : 'ترخيص وتفعيل الحساب'}
                    </button>
                    <button onClick={() => setIsAdding(false)} className="px-8 bg-slate-100 text-slate-500 rounded-2xl font-black transition-all hover:bg-slate-200">
                        إلغاء
                    </button>
                </div>
             </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Delete Confirmation Modal */}
      <AnimatePresence>
        {deleteConfirm && (
          <div className="fixed inset-0 z-[120] flex items-center justify-center p-6">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setDeleteConfirm(null)} className="absolute inset-0 bg-slate-900/80 backdrop-blur-sm" />
            <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.9, opacity: 0 }} className="relative bg-white w-full max-w-md rounded-[2.5rem] shadow-2xl p-10 text-center space-y-6">
                <div className="w-20 h-20 bg-rose-50 text-rose-500 rounded-3xl flex items-center justify-center mx-auto mb-2 shadow-inner">
                    <ShieldAlert size={40} />
                </div>
                <div className="space-y-2">
                    <h3 className="text-2xl font-black text-indigo-950 tracking-tighter">هل أنت متأكد من الحذف؟</h3>
                    <p className="text-slate-500 text-sm font-medium leading-relaxed">
                        أنت على وشك حذف حساب <span className="font-black text-indigo-600">{deleteConfirm.name}</span> بشكل نهائي من قاعدة البيانات. لا يمكن التراجع عن هذا الإجراء.
                    </p>
                </div>
                <div className="flex gap-3 pt-4">
                    <button 
                        onClick={deleteUser}
                        disabled={loading}
                        className="flex-1 bg-rose-600 text-white py-4 rounded-2xl font-black text-sm shadow-xl shadow-rose-100 hover:bg-rose-700 transition-all disabled:opacity-50 flex items-center justify-center gap-2"
                    >
                        {loading ? <Loader2 className="animate-spin" size={18} /> : 'نعم، احذف نهائياً'}
                    </button>
                    <button 
                        onClick={() => setDeleteConfirm(null)}
                        className="flex-1 bg-slate-100 text-slate-500 py-4 rounded-2xl font-black text-sm hover:bg-slate-200 transition-all"
                    >
                        إلغاء العملية
                    </button>
                </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

function AdminStat({ label, value, color, icon }: any) {
    const colors: any = {
        emerald: 'bg-emerald-50 text-emerald-600 border-emerald-100',
        amber: 'bg-amber-50 text-amber-600 border-amber-100',
        indigo: 'bg-indigo-50 text-indigo-600 border-indigo-100',
        slate: 'bg-slate-50 text-slate-600 border-slate-100'
    };
    return (
        <div className={`p-8 rounded-[3rem] border ${colors[color]} shadow-sm group hover:shadow-xl transition-all`}>
            <div className="flex justify-between items-start mb-4">
                <p className="text-[10px] font-black uppercase tracking-[0.2em] opacity-60">{label}</p>
                <div className="opacity-40 group-hover:scale-110 transition-transform">{icon}</div>
            </div>
            <p className="text-4xl font-black tracking-tighter tabular-nums">{value}</p>
        </div>
    );
}

function InputGroup({ label, placeholder, type = "text", value, onChange }: any) {
    return (
        <div className="space-y-2">
            <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest px-2">{label}</label>
            <input 
                type={type}
                placeholder={placeholder}
                value={value}
                onChange={e => onChange(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-6 py-4 text-sm font-bold text-slate-800 outline-none focus:border-indigo-400 transition-all"
            />
        </div>
    );
}
