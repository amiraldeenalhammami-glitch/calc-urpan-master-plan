import React, { useState, useEffect } from 'react';
import { db, auth } from '../lib/firebase';
import { collection, query, where, getDocs, addDoc, serverTimestamp, orderBy, deleteDoc, doc } from 'firebase/firestore';
import { User } from 'firebase/auth';
import { UserProject, UserProfile, OperationType } from '../lib/types';
import { handleFirestoreError } from '../lib/error-handler';
import { 
  Plus, 
  LayoutGrid, 
  List, 
  Trash2, 
  Calendar, 
  FileText, 
  LogOut, 
  Shield, 
  Calculator,
  FolderOpen,
  ShieldAlert,
  Loader2
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface DashboardProps {
  user: User;
  profile: UserProfile;
  onProjectSelect: (project: UserProject) => void;
  onAdminClick: () => void;
}

export default function Dashboard({ user, profile, onProjectSelect, onAdminClick }: DashboardProps) {
  const [projects, setProjects] = useState<UserProject[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [isCreating, setIsCreating] = useState(false);
  const [createLoading, setCreateLoading] = useState(false);
  const [newProjectName, setNewProjectName] = useState('');
  const [deleteConfirm, setDeleteConfirm] = useState<{id: string, name: string} | null>(null);

  const fetchProjects = async () => {
    setLoading(true);
    const path = 'projects';
    try {
      const q = query(
        collection(db, path), 
        where('userId', '==', user.uid)
      );
      const snap = await getDocs(q);
      const list = snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as UserProject));
      
      list.sort((a, b) => {
        const timeA = a.createdAt?.toMillis ? a.createdAt.toMillis() : 0;
        const timeB = b.createdAt?.toMillis ? b.createdAt.toMillis() : 0;
        return timeB - timeA;
      });
      setProjects(list);
    } catch (e) {
      handleFirestoreError(e, OperationType.GET, path);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProjects();
  }, [user.uid]);

  const handleCreate = async () => {
    if (!newProjectName.trim() || createLoading) return;
    
    const isSuperAdmin = profile.role === 'admin';
    const limit = profile.projectLimit || 5;

    // Super Admin ignores limits
    if (!isSuperAdmin && projects.length >= limit) {
      alert(`لقد وصلت للحد الأقصى للمشاريع (${limit} مشروع)`);
      return;
    }

    setCreateLoading(true);
    const { INITIAL_STATE } = await import('../lib/constants');
    const path = `projects`;

    try {
      await addDoc(collection(db, path), {
        name: newProjectName,
        userId: user.uid,
        state: INITIAL_STATE,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
      setIsCreating(false);
      setNewProjectName('');
      await fetchProjects();
    } catch (e) {
      handleFirestoreError(e, OperationType.CREATE, path);
    } finally {
      setCreateLoading(false);
    }
  };

  const handleDelete = async (id: string, name: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setDeleteConfirm({ id, name });
  };

  const confirmDelete = async () => {
    if (!deleteConfirm) return;
    setLoading(true);
    const path = `projects/${deleteConfirm.id}`;
    try {
      await deleteDoc(doc(db, 'projects', deleteConfirm.id));
      setDeleteConfirm(null);
      fetchProjects();
    } catch (e) {
      handleFirestoreError(e, OperationType.DELETE, path);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F0F2F5] flex flex-col font-sans" dir="rtl">
      <header className="p-6 bg-white border-b border-slate-200 flex items-center justify-between sticky top-0 z-50 shadow-sm">
        <div className="flex items-center gap-10">
            <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-indigo-600 rounded-xl flex items-center justify-center text-white shadow-lg">
                    <FileText size={22} />
                </div>
                <h1 className="text-xl font-black text-indigo-950">داشبورد الدراسات العمرانية</h1>
            </div>
            <div className="hidden md:flex items-center gap-4 text-[10px] font-black text-slate-400 uppercase tracking-widest">
                <span className="flex items-center gap-2 bg-slate-50 px-3 py-1 rounded-full border border-slate-100">
                    <LayoutGrid size={12} />
                    {projects.length} / {profile.projectLimit || 5} مشروع
                </span>
                <span className={`flex items-center gap-2 px-3 py-1 rounded-full border ${
                    profile.status === 'active' ? 'bg-emerald-50 text-emerald-600 border-emerald-100' : 'bg-amber-50 text-amber-600 border-amber-100'
                }`}>
                    {profile.status === 'active' ? 'حساب مفعّل' : 'بانتظار التفعيل'}
                </span>
                {profile.role === 'admin' && (
                    <span className="bg-amber-50 text-amber-600 px-3 py-1 rounded-full border border-amber-100 animate-pulse">
                        سوبر أدمن
                    </span>
                )}
            </div>
        </div>

        <div className="flex items-center gap-4">
           {(profile.role === 'admin' || profile.role === 'subadmin') && (
             <button 
                onClick={onAdminClick}
                className="flex items-center gap-2 bg-amber-50 text-amber-600 px-4 py-2 rounded-xl text-xs font-black border border-amber-100 hover:bg-amber-100 transition-all"
             >
                <Shield size={16} />
                لوحة الإدارة
             </button>
           )}
           <div className="w-px h-6 bg-slate-200" />
           <div className="flex bg-slate-100 p-1 rounded-xl shadow-inner">
             <button onClick={() => setViewMode('grid')} className={`p-2 rounded-lg transition-all ${viewMode === 'grid' ? 'bg-white shadow-sm text-indigo-600' : 'text-slate-400'}`}>
                <LayoutGrid size={16} />
             </button>
             <button onClick={() => setViewMode('list')} className={`p-2 rounded-lg transition-all ${viewMode === 'list' ? 'bg-white shadow-sm text-indigo-600' : 'text-slate-400'}`}>
                <List size={16} />
             </button>
           </div>
           <button onClick={() => auth.signOut()} className="p-2 text-slate-400 hover:text-rose-600 transition-colors">
              <LogOut size={20} />
           </button>
           <div className="flex items-center gap-3 bg-white px-4 py-1.5 rounded-2xl border border-slate-200 shadow-sm transition-all hover:border-indigo-200">
                <div className="w-8 h-8 bg-indigo-50 rounded-lg flex items-center justify-center text-indigo-600 font-black text-xs uppercase">
                    {user.email?.charAt(0)}
                </div>
                <div className="hidden sm:block text-right">
                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-tighter leading-none mb-1">الحساب المفعّل</p>
                    <p className="text-[11px] font-black text-slate-800 truncate max-w-[120px] leading-none">{user.email}</p>
                </div>
           </div>
        </div>
      </header>

      <main className="flex-1 p-8 max-w-7xl mx-auto w-full">
         <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6 mb-12">
            <div>
                <h2 className="text-3xl font-black text-indigo-950 tracking-tighter">مشاريعك الحالية</h2>
                <p className="text-slate-500 font-medium">اختر دراسة جدوى لمتابعة العمل أو أنشئ مشروعاً جديداً.</p>
            </div>
            <button 
                onClick={() => setIsCreating(true)}
                className="bg-indigo-600 text-white px-8 py-4 rounded-[1.5rem] font-black text-sm shadow-xl shadow-indigo-100 hover:bg-indigo-700 transition-all flex items-center gap-3 transform hover:-translate-y-1 active:scale-95"
            >
                <Plus size={20} />
                بدء مشروع جديد
            </button>
         </div>

         {loading ? (
             <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                {[1,2,3].map(i => <div key={i} className="h-48 bg-white/50 rounded-[2.5rem] animate-pulse border border-slate-200" />)}
             </div>
         ) : projects.length === 0 ? (
             <div className="py-24 text-center space-y-6 bg-white/40 rounded-[3rem] border border-dashed border-slate-300">
                <div className="w-24 h-24 bg-white rounded-full flex items-center justify-center mx-auto text-slate-300 shadow-sm">
                    <FolderOpen size={48} />
                </div>
                <div className="space-y-2">
                    <h3 className="text-xl font-black text-slate-800">لا توجد مشاريع مضافة</h3>
                    <p className="text-slate-500 font-medium max-w-md mx-auto">ابدأ بإنشاء أول دراسة جدوى عمرانية لك بالنقر على "بدء مشروع جديد".</p>
                </div>
             </div>
         ) : (
             <div className={viewMode === 'grid' ? "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-8" : "space-y-4"}>
                {projects.map(project => (
                    <ProjectCard 
                        key={project.id} 
                        project={project} 
                        viewMode={viewMode}
                        onSelect={() => onProjectSelect(project)}
                        onDelete={(id, name, e) => handleDelete(id, name, e)}
                    />
                ))}
             </div>
         )}
      </main>

      <AnimatePresence>
        {isCreating && (
            <div className="fixed inset-0 z-[100] flex items-center justify-center p-6">
                 <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setIsCreating(false)} className="absolute inset-0 bg-indigo-950/40 backdrop-blur-sm" />
                 <motion.div initial={{ scale: 0.9, opacity: 0, y: 20 }} animate={{ scale: 1, opacity: 1, y: 0 }} exit={{ scale: 0.9, opacity: 0, y: 20 }} className="relative bg-white w-full max-w-md rounded-[2.5rem] shadow-2xl p-10 space-y-8">
                    <div className="text-center space-y-2">
                         <h3 className="text-2xl font-black text-indigo-950">تسمية المشروع</h3>
                         <p className="text-slate-500 font-medium text-sm">أدخل اسماً يميز هذه الدراسة العمرانية.</p>
                    </div>
                    <div className="space-y-2">
                        <input 
                            autoFocus
                            placeholder="مثل: دراسة مشروع السكن العائلي - دمشق"
                            value={newProjectName}
                            onChange={(e) => setNewProjectName(e.target.value)}
                            onKeyDown={(e) => e.key === 'Enter' && handleCreate()}
                            className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-6 py-4 text-sm font-bold text-slate-800 outline-none focus:border-indigo-400 focus:bg-white transition-all text-center"
                        />
                    </div>
                    <div className="flex gap-3">
                        <button 
                            disabled={createLoading}
                            onClick={handleCreate} 
                            className="flex-1 bg-indigo-600 text-white py-4 rounded-2xl font-black shadow-lg shadow-indigo-100 hover:bg-indigo-700 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                        >
                            {createLoading ? <Loader2 className="animate-spin" size={18} /> : 'إنشاء وحفظ'}
                        </button>
                        <button onClick={() => setIsCreating(false)} className="px-6 bg-slate-100 text-slate-500 rounded-2xl font-black transition-all hover:bg-slate-200">
                            إلغاء
                        </button>
                    </div>
                 </motion.div>
            </div>
        )}

        {deleteConfirm && (
          <div className="fixed inset-0 z-[120] flex items-center justify-center p-6">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setDeleteConfirm(null)} className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm" />
            <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.9, opacity: 0 }} className="relative bg-white w-full max-w-md rounded-[2.5rem] shadow-2xl p-10 text-center space-y-6">
                <div className="w-20 h-20 bg-rose-50 text-rose-500 rounded-3xl flex items-center justify-center mx-auto mb-2 shadow-inner">
                    <ShieldAlert size={40} />
                </div>
                <div className="space-y-2">
                    <h3 className="text-2xl font-black text-indigo-950 tracking-tighter">هل أنت متأكد من حذف المشروع؟</h3>
                    <p className="text-slate-500 text-sm font-medium leading-relaxed">
                        أنت على وشك حذف مشروع <span className="font-black text-indigo-600">{deleteConfirm.name}</span> بشكل نهائي. لا يمكن التراجع عن هذا الإجراء وسيتم مسح كافة البيانات.
                    </p>
                </div>
                <div className="flex gap-3 pt-4">
                    <button 
                        onClick={confirmDelete}
                        disabled={loading}
                        className="flex-1 bg-rose-600 text-white py-4 rounded-2xl font-black text-sm shadow-xl shadow-rose-100 hover:bg-rose-700 transition-all disabled:opacity-50 flex items-center justify-center gap-2"
                    >
                        {loading ? <Loader2 className="animate-spin" size={18} /> : 'نعم، احذف نهائياً'}
                    </button>
                    <button 
                        onClick={() => setDeleteConfirm(null)}
                        className="flex-1 bg-slate-100 text-slate-500 py-4 rounded-2xl font-black text-sm hover:bg-slate-200 transition-all"
                    >
                        إلغاء
                    </button>
                </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

function ProjectCard({ project, onSelect, onDelete, viewMode }: { project: UserProject, onSelect: () => void, onDelete: (id: string, name: string, e: React.MouseEvent) => void, viewMode: 'grid' | 'list', key?: any }) {
    const formattedDate = project.createdAt?.toDate ? new Date(project.createdAt.toDate()).toLocaleDateString('ar-SA') : '...';
    
    if (viewMode === 'list') {
        return (
            <div 
                onClick={onSelect}
                className="group bg-white p-6 rounded-[2rem] border border-slate-200 flex items-center justify-between hover:border-indigo-400 hover:shadow-xl transition-all cursor-pointer"
            >
                <div className="flex items-center gap-6">
                    <div className="w-12 h-12 bg-indigo-50 rounded-xl flex items-center justify-center text-indigo-600 transition-colors group-hover:bg-indigo-600 group-hover:text-white">
                        <Calculator size={24} />
                    </div>
                    <div>
                        <h4 className="font-black text-indigo-950 text-lg">{project.name}</h4>
                        <div className="flex items-center gap-4 mt-1">
                             <div className="flex items-center gap-1.5 text-[10px] font-bold text-slate-400 uppercase tracking-widest"><Calendar size={10}/> {formattedDate}</div>
                             <div className="text-[10px] font-bold text-indigo-400 bg-indigo-50 px-2 rounded-full uppercase tracking-widest">{project.state.landArea.toLocaleString()} م²</div>
                        </div>
                    </div>
                </div>
                <button onClick={(e) => onDelete(project.id, project.name, e)} className="p-3 text-slate-300 hover:text-rose-600 transition-colors opacity-0 group-hover:opacity-100">
                    <Trash2 size={20} />
                </button>
            </div>
        );
    }

    return (
        <motion.div 
            whileHover={{ y: -5 }}
            onClick={onSelect}
            className="group bg-white p-8 rounded-[3rem] border border-slate-200 flex flex-col hover:border-indigo-400 shadow-sm hover:shadow-2xl transition-all cursor-pointer relative overflow-hidden"
        >
            <div className="absolute top-0 right-0 p-12 bg-indigo-50 rounded-full -mr-16 -mt-16 opacity-30 group-hover:bg-indigo-600 group-hover:opacity-10 transition-all" />
            
            <div className="flex justify-between items-start mb-6 relative">
                 <div className="w-14 h-14 bg-indigo-50 rounded-2xl flex items-center justify-center text-indigo-600 transition-colors group-hover:bg-indigo-600 group-hover:text-white shadow-lg">
                    <Calculator size={28} />
                 </div>
                 <button onClick={(e) => onDelete(project.id, project.name, e)} className="p-2 text-slate-300 hover:text-rose-600 transition-colors opacity-0 group-hover:opacity-100">
                    <Trash2 size={20} />
                 </button>
            </div>

            <div className="flex-1 relative">
                <h4 className="font-black text-indigo-950 text-xl leading-tight mb-2 group-hover:text-indigo-600 transition-colors">{project.name}</h4>
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest flex items-center gap-1.5 mb-6">
                    <Calendar size={10} />
                    تم التحديث: {formattedDate}
                </p>
                
                <div className="grid grid-cols-2 gap-3 pb-2">
                    <div className="bg-slate-50 p-3 rounded-2xl border border-slate-100">
                        <p className="text-[8px] font-black text-slate-400 uppercase mb-1">المساحة</p>
                        <p className="text-xs font-black text-indigo-900">{project.state.landArea.toLocaleString()} <span className="text-[8px]">م²</span></p>
                    </div>
                    <div className="bg-slate-50 p-3 rounded-2xl border border-slate-100">
                        <p className="text-[8px] font-black text-slate-400 uppercase mb-1">الطوابق</p>
                        <p className="text-xs font-black text-indigo-900">{project.state.floors} <span className="text-[8px]">طوابق</span></p>
                    </div>
                </div>
            </div>

            <div className="mt-8 flex justify-between items-center relative pt-6 border-t border-slate-100">
                <div className="flex items-center gap-1">
                    <div className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-pulse" />
                    <span className="text-[9px] font-black text-emerald-600 uppercase tracking-widest">مفعل</span>
                </div>
                <div className="text-indigo-600 flex items-center gap-1">
                    <span className="text-[10px] font-black">فتح الدراسة</span>
                    <Plus size={14} />
                </div>
            </div>
        </motion.div>
    );
}
