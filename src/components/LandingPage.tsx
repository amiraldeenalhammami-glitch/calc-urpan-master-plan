import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Calculator, MessageCircle, ArrowRight, ShieldCheck, Database, Layout, User, Mail, Phone, Building, Key, Download, Facebook, Globe, ExternalLink, ChevronLeft, CheckCircle2, AlertTriangle, Loader2, RefreshCw } from 'lucide-react';
import { auth, db } from '../lib/firebase';
import { signInWithPopup, GoogleAuthProvider, createUserWithEmailAndPassword, signInWithEmailAndPassword, sendPasswordResetEmail } from 'firebase/auth';
import { doc, setDoc, getDoc, updateDoc, collection, query, where, getDocs } from 'firebase/firestore';

export default function LandingPage({ onLoginSuccess }: { onLoginSuccess: () => void }) {
  const [showModal, setShowModal] = useState(false);
  const [step, setStep] = useState(1); // 1: Form, 2: Success
  const [isLoginMode, setIsLoginMode] = useState(false);
  const [isResetMode, setIsResetMode] = useState(false);
  const [loading, setLoading] = useState(false);
  const [canResetNow, setCanResetNow] = useState(false);
  const [masterCode, setMasterCode] = useState('');
  const [targetUid, setTargetUid] = useState('');
  
  // Form State
  const [formData, setFormData] = useState({
    fullName: '',
    email: '',
    phone: '',
    company: '',
    password: ''
  });

  const [error, setError] = useState('');
  const checkResetStatus = async () => {
    const emailToSearch = formData.email ? formData.email.toLowerCase().trim() : "";
    if (!emailToSearch || !emailToSearch.includes('@')) {
        setError('يرجى إدخال بريد إلكتروني صحيح أولاً');
        return;
    }
    setLoading(true);
    setError('');
    try {
        // 1. Check if document exists with docId (some are set this way)
        const docId = emailToSearch.replace(/[^a-z0-9]/g, '_');
        const userRef = doc(db, 'users', docId);
        const userDoc = await getDoc(userRef);
        
        let targetDocData = null;
        let targetId = null;

        if (userDoc.exists()) {
            targetDocData = userDoc.data();
            targetId = userDoc.id;
        } else {
            // 2. Search collection by email field
            const usersRef = collection(db, 'users');
            const qLow = query(usersRef, where('email', '==', emailToSearch));
            const qSnapLow = await getDocs(qLow);
            
            if (!qSnapLow.empty) {
                targetDocData = qSnapLow.docs[0].data();
                targetId = qSnapLow.docs[0].id;
            }
        }
        
        if (!targetDocData) {
            setError('عذراً، هذا البريد غير مسجل في النظام (تأكد من كتابته بشكل صحيح)');
        } else {
            setTargetUid(targetId!);
            if (targetDocData.canResetPassword) {
                setCanResetNow(true);
                setError('');
            } else {
                setError('لا يمكنك تغيير الكلمة حالياً، يرجى التواصل معنا عبر واتساب م. أمير للحصول على إذن التعديل الفوري');
            }
        }
    } catch (e: any) {
        console.error("Firebase Search Error:", e);
        setError('تعذر التحقق من حالة الحساب، يرجى المحاولة لاحقاً');
    } finally {
        setLoading(false);
    }
  };

  const handleManualReset = async () => {
    if (masterCode !== 'PPP111') {
        setError('رمز التحقق الذي أدخلته غير صحيح، يرجى التأكد منه من المهندس أمير');
        return;
    }
    setLoading(true);
    try {
        await sendPasswordResetEmail(auth, formData.email.toLowerCase().trim());
        if (targetUid) {
            await updateDoc(doc(db, 'users', targetUid), { canResetPassword: false });
        }
        setError('تم إرسال رابط التغيير لبريدك الإلكتروني بنجاح');
        setCanResetNow(false);
        setMasterCode('');
        // After success, maybe go back to login
        setTimeout(() => setIsResetMode(false), 3000);
    } catch (e) {
        setError('فشل إرسال الرابط');
    } finally {
        setLoading(false);
    }
  };

  const loginWithGoogle = async () => {
    setLoading(true);
    setError('');
    try {
      const provider = new GoogleAuthProvider();
      await signInWithPopup(auth, provider);
      onLoginSuccess();
    } catch (err: any) {
      console.error("Google Login Error:", err);
      if (err.code === 'auth/popup-blocked') {
        setError('عذراً، قام المتصفح بحظر نافذة تسجيل الدخول. يرجى السماح بالنوافذ المنبثقة (Pop-ups) لهذا الموقع وحاول مجدداً.');
      } else if (err.code === 'auth/cancelled-popup-request') {
        setError('يوجد طلب تسجيل دخول قيد المعالجة حالياً، يرجى الانتظار.');
      } else if (err.code === 'auth/popup-closed-by-user') {
        setError('لقد تم إغلاق نافذة تسجيل الدخول قبل إكمال العملية. يرجى المحاولة مرة أخرى.');
      } else if (err.code === 'auth/network-request-failed') {
        setError('فشل الاتصال بالشبكة، يرجى التحقق من اتصالك بالإنترنت.');
      } else {
        setError('فشل تسجيل الدخول عبر غوغل، يرجى المحاولة لاحقاً أو استخدام البريد الإلكتروني.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleAuth = async () => {
    if (!formData.email || !formData.password) {
      setError('يرجى ملء كافة الخانات المطلوبة');
      return;
    }
    
    setLoading(true);
    setError('');
    const normalizedEmail = formData.email.toLowerCase().trim();
    
    try {
      if (isLoginMode) {
        // Login Flow
        await signInWithEmailAndPassword(auth, normalizedEmail, formData.password);
        onLoginSuccess();
      } else {
        // Register Flow
        if (!formData.fullName) {
          setError('يرجى إدخال الاسم الكامل');
          setLoading(false);
          return;
        }

        const userCredential = await createUserWithEmailAndPassword(auth, normalizedEmail, formData.password);
        const user = userCredential.user;
        
        // Check for existing profile (manual entry by admin)
        const userRef = doc(db, 'users', user.uid);
        const profileSnap = await getDoc(userRef);
        
        if (profileSnap.exists()) {
            await updateDoc(userRef, {
                uid: user.uid,
                fullName: formData.fullName,
                phone: formData.phone,
                company: formData.company,
                canResetPassword: false
            });
        } else {
            // Create new profile
            await setDoc(userRef, {
                uid: user.uid,
                email: normalizedEmail,
                fullName: formData.fullName,
                phone: formData.phone,
                company: formData.company,
                role: 'user',
                status: 'pending',
                projectLimit: 5,
                createdAt: new Date().toISOString()
            });
        }
        
        setStep(2);
      }
    } catch (err: any) {
        if (err.code === 'auth/email-already-in-use') {
            setError('عذراً، هذا الحساب مسجل بالفعل في النظام. يرجى تسجيل الدخول أو استعادة كلمة المرور إذا فقدتها.');
        } else if (err.code === 'auth/invalid-email') {
            setError('البريد الإلكتروني المدخل غير صالح، يرجى كتابته بشكل صحيح');
        } else if (err.code === 'auth/weak-password') {
            setError('كلمة المرور ضعيفة جداً، يرجى اختيار كلمة مرور قوية (6 خانات على الأقل)');
        } else if (err.code === 'auth/user-not-found' || err.code === 'auth/wrong-password' || err.code === 'auth/invalid-credential') {
            setError('البريد الإلكتروني أو كلمة المرور غير صحيحة، يرجى التحقق من بياناتك');
        } else {
            setError('حدث خطأ غير متوقع أثناء المعالجة، يرجى المحاولة لاحقاً أو التواصل مع الدعم');
        }
    } finally {
      setLoading(false);
    }
  };

  const downloadQR = () => {
    const link = document.createElement('a');
    link.href = "https://drive.google.com/uc?export=download&id=1zoKFfi5dQxO5mWO9Q-0amM5WmUaJgvbK";
    link.download = 'ShamCash_QR.jpg';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] selection:bg-indigo-600 selection:text-white overflow-x-hidden font-sans text-slate-900" dir="rtl">
      {/* Navbar */}
      <nav className="sticky top-0 z-[60] bg-white/80 backdrop-blur-md border-b border-slate-200 px-8 py-4 flex justify-between items-center">
        <div className="flex items-center gap-4">
          <motion.div 
            whileHover={{ rotate: 10 }}
            className="w-12 h-12 bg-indigo-600 rounded-2xl flex items-center justify-center text-white shadow-xl shadow-indigo-200"
          >
            <Calculator size={28} />
          </motion.div>
          <div className="flex flex-col">
            <span className="font-black text-xl text-indigo-950 tracking-tighter">حاسبة التخطيط الذكية</span>
            <span className="text-[9px] font-bold text-indigo-600 uppercase tracking-[0.2em]">Smarter Urban Planning</span>
          </div>
        </div>
        <div className="flex items-center gap-4">
          <button 
            onClick={() => {
                setIsLoginMode(true);
                setStep(1);
                setShowModal(true);
            }}
            className="hidden md:flex items-center gap-2 bg-slate-100 hover:bg-slate-200 text-slate-700 px-6 py-2.5 rounded-xl text-sm font-black transition-all"
          >
            <User size={16} />
            تسجيل الدخول
          </button>
          <button 
            onClick={() => {
                setIsLoginMode(false);
                setStep(1);
                setShowModal(true);
            }}
            className="bg-indigo-600 text-white px-8 py-2.5 rounded-xl text-sm font-black shadow-lg shadow-indigo-100 hover:bg-indigo-700 transition-all"
          >
            اشترك الآن
          </button>
        </div>
      </nav>

      {/* Hero Section */}
      <section className="relative max-w-7xl mx-auto px-8 pt-24 pb-40 grid lg:grid-cols-2 gap-24 items-center">
        <div className="absolute top-0 right-0 -mr-20 -mt-20 w-96 h-96 bg-indigo-100 rounded-full blur-3xl opacity-50" />
        
        <motion.div 
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          className="space-y-10 relative z-10"
        >
          <div className="inline-flex items-center gap-3 px-5 py-2 bg-white rounded-full border border-slate-200 shadow-sm">
            <span className="w-2 h-2 bg-indigo-500 rounded-full animate-pulse" />
            <span className="text-[11px] font-black text-slate-500 uppercase tracking-widest">الإصدار v4.2 المعتمد دولياً</span>
          </div>
          
          <h1 className="text-6xl lg:text-8xl font-black text-indigo-950 leading-[0.95] tracking-tighter">
            ارسم مستقبلك <br/>
            <span className="text-indigo-600">بهندسة ذكية</span>
          </h1>
          
          <p className="text-xl text-slate-500 font-medium leading-relaxed max-w-lg">
            منصة "حاسبة التخطيط" هي رفيقك الأول في تحليل العقارات، تخطيط الكتل، وضمان الربحية القصوى لكل متر مربع.
          </p>

          <div className="flex flex-col sm:flex-row gap-5 pt-4">
            <button 
              onClick={() => setShowModal(true)}
              className="bg-indigo-600 text-white px-12 py-6 rounded-[2.5rem] font-black text-xl shadow-2xl shadow-indigo-200 hover:bg-indigo-700 transition-all flex items-center justify-center gap-4 transform hover:-translate-y-1 active:scale-95"
            >
              ابدأ اشتراكك الآن
              <ArrowRight size={24} />
            </button>
            
            <a 
              href="https://www.facebook.com/amir.aldeen.alhammami?mibextid=ZbWKwL"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-4 p-5 bg-white rounded-[2.5rem] border border-slate-200 shadow-sm hover:shadow-md transition-all group"
            >
                <div className="w-12 h-12 bg-indigo-50 rounded-full flex items-center justify-center text-indigo-600 font-black group-hover:bg-indigo-600 group-hover:text-white transition-colors">م.</div>
                <div className="text-right">
                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-tighter">المبتكر والمخطط</p>
                    <p className="text-base font-black text-indigo-950 group-hover:text-indigo-600 transition-colors">أمير الدين الحمامي</p>
                </div>
            </a>
          </div>
        </motion.div>
        
        <motion.div 
          initial={{ opacity: 0, rotate: 10, y: 50 }}
          animate={{ opacity: 1, rotate: 0, y: 0 }}
          transition={{ delay: 0.2, type: 'spring' }}
          className="relative hidden lg:block"
        >
          <div className="absolute inset-0 bg-gradient-to-br from-indigo-500 to-purple-600 blur-[80px] rounded-full opacity-10 animate-pulse" />
          
          <div className="relative group perspective-1000">
            <div className="bg-white p-2 rounded-[3.5rem] shadow-[0_50px_100px_-20px_rgba(49,46,129,0.15)] border border-white transition-transform duration-700 hover:rotate-2">
                <div className="bg-slate-900 aspect-square rounded-[3rem] overflow-hidden relative group-hover:scale-[0.98] transition-transform duration-700 shadow-inner border border-slate-800">
                    <img 
                        src="https://images.unsplash.com/photo-1503387762-592dee58c460?q=80&w=2070&auto=format&fit=crop" 
                        alt="Building Analysis System V4.2" 
                        className="w-full h-full object-cover opacity-90 group-hover:scale-110 transition-transform duration-[2000ms]"
                        onError={(e: any) => {
                            e.target.src = "https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?q=80&w=2070&auto=format&fit=crop";
                        }}
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-900 via-transparent to-transparent opacity-60" />
                    <div className="absolute bottom-12 left-0 right-0 text-center px-8 z-20">
                        <p className="text-white/60 font-black text-xs uppercase tracking-[0.5em] mb-4">Building Analysis System v4.2</p>
                        <div className="h-1 bg-indigo-500 w-24 mx-auto rounded-full mb-6" />
                        <p className="text-white text-3xl font-black tracking-tighter leading-tight">دقة هندسية <br/> لإدارة استثماراتك</p>
                    </div>
                </div>
            </div>

            {/* Floating Stats */}
            <motion.div 
                animate={{ y: [0, -10, 0] }}
                transition={{ duration: 4, repeat: Infinity }}
                className="absolute -top-6 -right-6 bg-white p-6 rounded-3xl shadow-xl border border-slate-100"
            >
                <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-emerald-50 rounded-xl flex items-center justify-center text-emerald-600">
                        <ShieldCheck size={20} />
                    </div>
                    <div>
                        <p className="text-[10px] font-black text-slate-400 uppercase">دقة الحسابات</p>
                        <p className="text-lg font-black text-indigo-950">100%</p>
                    </div>
                </div>
            </motion.div>

            <motion.div 
                animate={{ y: [0, 10, 0] }}
                transition={{ duration: 5, repeat: Infinity, delay: 1 }}
                className="absolute -bottom-8 -left-8 bg-white p-6 rounded-3xl shadow-xl border border-slate-100"
            >
                <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-amber-50 rounded-xl flex items-center justify-center text-amber-600">
                        <Database size={20} />
                    </div>
                    <div>
                        <p className="text-[10px] font-black text-slate-400 uppercase">قاعدة البيانات</p>
                        <p className="text-lg font-black text-indigo-950">Cloud Sync</p>
                    </div>
                </div>
            </motion.div>
          </div>
        </motion.div>
      </section>

      {/* Social Bar */}
      <section className="bg-white border-y border-slate-200 py-12">
        <div className="max-w-7xl mx-auto px-8 flex flex-wrap justify-center gap-12 lg:gap-24 opacity-60 grayscale hover:grayscale-0 transition-all duration-700">
            <a href="https://www.ab3adacademy.com/" target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 group">
                <Globe className="text-indigo-600 group-hover:scale-110 transition-transform" />
                <span className="font-black text-slate-800 tracking-tighter">أكاديمية أبعاد للهندسة</span>
            </a>
            <a href="https://exposyria.ab3adacademy.com/" target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 group">
                <Building className="text-indigo-600 group-hover:scale-110 transition-transform" />
                <span className="font-black text-slate-800 tracking-tighter">شركة أبعاد معارض سوريا</span>
            </a>
            <a href="https://www.facebook.com/amir.aldeen.alhammami?mibextid=ZbWKwL" target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 group">
                <Facebook className="text-indigo-600 group-hover:scale-110 transition-transform" />
                <span className="font-black text-slate-800 tracking-tighter">صفحة المبتكر م. أمير</span>
            </a>
        </div>
      </section>

      {/* Subscription Modal */}
      <AnimatePresence>
      {showModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 md:p-10">
           <motion.div 
             initial={{ opacity: 0 }}
             animate={{ opacity: 1 }}
             exit={{ opacity: 0 }}
             onClick={() => setShowModal(false)}
             className="absolute inset-0 bg-indigo-950/60 backdrop-blur-md"
           />
           <motion.div 
             initial={{ scale: 0.9, opacity: 0, y: 20 }}
             animate={{ scale: 1, opacity: 1, y: 0 }}
             exit={{ scale: 0.9, opacity: 0, y: 20 }}
             className="relative bg-white w-full max-w-4xl rounded-[3rem] shadow-2xl flex flex-col md:flex-row overflow-hidden"
           >
              {/* Sidebar Info */}
              <div className="w-full md:w-[320px] bg-indigo-600 p-10 text-white flex flex-col justify-between overflow-hidden relative">
                 <div className="absolute top-0 right-0 p-32 bg-white/10 rounded-full blur-3xl -mr-32 -mt-32" />
                 
                 <div className="relative z-10 space-y-8">
                    <div className="w-14 h-14 bg-white/20 rounded-2xl flex items-center justify-center backdrop-blur-md border border-white/20">
                        <ShieldCheck size={32} />
                    </div>
                    <div>
                        <h3 className="text-2xl font-black mb-2">عرض محدود!</h3>
                        <p className="text-indigo-100 text-sm leading-relaxed">سجل اليوم واحصل على اشتراك سنوي مخفض بنسبة 35% لخدمات التخطيط الذكية المعتمدة.</p>
                    </div>
                    
                    <div className="space-y-4">
                        <div className="flex items-center gap-3">
                            <CheckCircle2 size={18} className="text-indigo-300" />
                            <span className="text-xs font-bold text-indigo-100">تحليل غير محدود للأراضي</span>
                        </div>
                        <div className="flex items-center gap-3">
                            <CheckCircle2 size={18} className="text-indigo-300" />
                            <span className="text-xs font-bold text-indigo-100">تطبيق معادلات كفاءة الاستثمار</span>
                        </div>
                        <div className="flex items-center gap-3">
                            <CheckCircle2 size={18} className="text-indigo-300" />
                            <span className="text-xs font-bold text-indigo-100">حفظ سحابي لـ 100 مشروع</span>
                        </div>
                    </div>
                 </div>

                 <div className="relative z-10 pt-10">
                    <p className="text-[10px] font-black text-indigo-200 uppercase tracking-widest mb-1">السعر لأول عام فقط</p>
                    <div className="flex items-baseline gap-2">
                        <span className="text-5xl font-black">$999</span>
                        <span className="text-sm font-bold opacity-60 line-through">$1500</span>
                    </div>
                 </div>
              </div>

              {/* Main Content Areas */}
              <div className="flex-1 p-8 md:p-12 overflow-y-auto max-h-[80vh] md:max-h-full">
                <AnimatePresence mode="wait">
                 {step === 1 ? (
                    <motion.div 
                        key="step1"
                        initial={{ opacity: 0, x: -20 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: 20 }}
                        className="space-y-6"
                    >
                        <div className="flex justify-between items-center">
                            <h3 className="text-2xl font-black text-indigo-950 tracking-tighter">
                                {isResetMode ? 'استعادة الوصول للحساب' : isLoginMode ? 'تسجيل الدخول للمنظومة' : 'بيانات المشترك الجديد'}
                            </h3>
                            <button onClick={() => { setShowModal(false); setIsResetMode(false); setCanResetNow(false); }} className="text-slate-400 hover:text-rose-600 transition-colors"><ChevronLeft size={24} className="rotate-180" /></button>
                        </div>

                        {error && (
                            <div className="p-4 bg-rose-50 border border-rose-100 text-rose-600 text-[11px] font-bold rounded-2xl flex items-center justify-center gap-2 text-center">
                                <AlertTriangle size={16} />
                                {error}
                            </div>
                        )}

                        {isResetMode ? (
                            <div className="space-y-5">
                                <InputGroup label="البريد الإلكتروني" icon={<Mail size={18}/>} placeholder="name@email.com" type="email" value={formData.email} onChange={(v:any)=>setFormData({...formData, email: v})} />
                                
                                {canResetNow ? (
                                    <div className="space-y-4 pt-2">
                                        <div className="p-4 bg-indigo-50 border border-indigo-100 rounded-2xl">
                                            <p className="text-[11px] font-black text-indigo-700 mb-3">✅ مسموح لك بتعديل كلمة المرور. يرجى إدخال رمز التحقق الذي حصلت عليه من المهندس أمير الدين الحمامي:</p>
                                            <InputGroup label="رمز التحقق الخاص" icon={<ShieldCheck size={18}/>} placeholder="أدخل الرمز هنا..." value={masterCode} onChange={setMasterCode} />
                                        </div>
                                        <button 
                                            onClick={handleManualReset}
                                            disabled={loading}
                                            className="w-full bg-indigo-600 text-white py-5 rounded-2xl font-black text-lg hover:bg-indigo-700 transition-all flex items-center justify-center gap-3 disabled:opacity-50"
                                        >
                                            {loading ? <Loader2 className="animate-spin" /> : 'إرسال رابط التغيير'}
                                        </button>
                                    </div>
                                ) : (
                                    <div className="flex flex-col gap-3">
                                        <button 
                                            onClick={checkResetStatus}
                                            disabled={loading}
                                            className="w-full bg-slate-900 text-white py-5 rounded-2xl font-black text-lg hover:bg-slate-800 transition-all flex items-center justify-center gap-3 disabled:opacity-50"
                                        >
                                            {loading ? <Loader2 className="animate-spin" /> : 'تحقق من حالة الحساب'}
                                        </button>
                                        <button 
                                            onClick={() => window.open('https://wa.me/963969558304?text=أريد%20إذناً%20لتغيير%20كلمة%20المرور%20لحسابي', '_blank')}
                                            className="w-full bg-[#25D366] text-white py-4 rounded-2xl font-black text-sm flex items-center justify-center gap-3 hover:brightness-110"
                                        >
                                            <MessageCircle size={18} /> تواصل معنا (WhatsApp) لإذن التعديل
                                        </button>
                                    </div>
                                )}
                                <button onClick={() => { setIsResetMode(false); setCanResetNow(false); setError(''); }} className="w-full text-slate-400 text-xs font-black text-center mt-4">العودة لتسجيل الدخول</button>
                            </div>
                        ) : (
                            <>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    {!isLoginMode && (
                                        <>
                                            <InputGroup label="الاسم الكامل" icon={<User size={18}/>} placeholder="م. أحمد سليم" value={formData.fullName} onChange={(v:any)=>setFormData({...formData, fullName: v})} />
                                            <InputGroup label="رقم الهاتف" icon={<Phone size={18}/>} placeholder="+963..." value={formData.phone} onChange={(v:any)=>setFormData({...formData, phone: v})} />
                                            <InputGroup label="الاسم التجاري / الشركة" icon={<Building size={18}/>} placeholder="مجموعة أبعاد الهندسية" value={formData.company} onChange={(v:any)=>setFormData({...formData, company: v})} />
                                        </>
                                    )}
                                    <div className={isLoginMode ? "md:col-span-2" : ""}>
                                        <InputGroup 
                                            label="البريد الإلكتروني" 
                                            icon={<Mail size={18}/>} 
                                            placeholder="name@email.com" 
                                            type="email" 
                                            value={formData.email} 
                                            onChange={(v:any)=>setFormData({...formData, email: v})} 
                                        />
                                    </div>
                                    <div className="md:col-span-2">
                                        <InputGroup label="كلمة المرور" icon={<Key size={18}/>} placeholder="كلمة المرور الخاصة بك" type="password" value={formData.password} onChange={(v:any)=>setFormData({...formData, password: v})} />
                                    </div>
                                </div>

                                <div className="flex flex-col gap-4">
                                    <button 
                                        onClick={handleAuth}
                                        disabled={loading}
                                        className="w-full bg-indigo-600 text-white py-5 rounded-2xl font-black text-lg shadow-xl shadow-indigo-100 hover:bg-indigo-700 transition-all flex items-center justify-center gap-3 disabled:opacity-50"
                                    >
                                        {loading ? <Loader2 className="animate-spin" /> : <>{isLoginMode ? <ArrowRight size={20} /> : <ShieldCheck size={20} />} {isLoginMode ? 'دخول للمنصة' : 'المتابعة للدفع والتفعيل'}</>}
                                    </button>

                                    <div className="flex items-center gap-4">
                                        <div className="h-px bg-slate-100 flex-1" />
                                        <span className="text-[10px] font-black text-slate-400 uppercase">أو عبر غوغل</span>
                                        <div className="h-px bg-slate-100 flex-1" />
                                    </div>

                                    <button 
                                        onClick={loginWithGoogle}
                                        disabled={loading}
                                        className="w-full bg-white border border-slate-200 text-slate-700 py-4 rounded-2xl font-black text-sm flex items-center justify-center gap-3 hover:bg-slate-50 transition-all disabled:opacity-50"
                                    >
                                        {loading ? <Loader2 className="w-4 h-4 animate-spin text-indigo-600" /> : <img src="https://www.google.com/favicon.ico" className="w-4 h-4" alt="Google" />}
                                        تسجيل الدخول بحساب Google
                                    </button>
                                </div>

                                <div className="flex justify-between items-center px-2">
                                    <button 
                                        onClick={() => { setIsLoginMode(!isLoginMode); setError(''); }}
                                        className="text-[11px] font-black text-indigo-600 hover:underline"
                                    >
                                        {isLoginMode ? 'إنشاء حساب جديد؟' : 'لديك حساب بالفعل؟ سجل دخولك'}
                                    </button>
                                    
                                    {isLoginMode && (
                                        <button 
                                            onClick={() => { setIsResetMode(true); setError(''); }}
                                            className="text-[11px] font-black text-rose-500 hover:underline"
                                        >
                                            تغيير كلمة المرور؟
                                        </button>
                                    )}
                                </div>
                            </>
                        )}
                        
                        <p className="text-[10px] text-center text-slate-400 font-bold">بمتابعتك فأنت توافق على شروط استخدام منصة حاسبة التخطيط الذكية</p>
                    </motion.div>
                 ) : (
                    <motion.div 
                        key="step2"
                        initial={{ opacity: 0, x: -20 }}
                        animate={{ opacity: 1, x: 0 }}
                        className="space-y-10 text-center"
                    >
                        <div className="w-24 h-24 bg-emerald-50 rounded-[2rem] flex items-center justify-center text-emerald-600 mx-auto border border-emerald-100 shadow-xl shadow-emerald-50">
                            <CheckCircle2 size={48} />
                        </div>
                        
                        <div className="space-y-4">
                            <h3 className="text-3xl font-black text-indigo-950 underline decoration-indigo-200 underline-offset-8">حسابك قيد المراجعة</h3>
                            <p className="text-slate-600 text-sm font-bold leading-relaxed px-4">
                                أهلاً بك {formData.email}. <br/>
                                حسابك مسجل حالياً لدى النظام ولكن يتطلب تفعيلاً يدوياً من قبل إدارة م. أمير الدين الحمامي.
                            </p>
                        </div>
                        
                        <div className="bg-slate-50 p-8 rounded-[3rem] border border-slate-200 space-y-8 shadow-inner">
                            <div className="flex flex-col items-center gap-4">
                                <p className="text-[11px] font-black text-slate-400 border-b border-slate-200 pb-2">سدد رسوم الاشتراك عبر شام كاش لتفعيل الحساب</p>
                                <div className="bg-white px-6 py-4 rounded-2xl border border-indigo-200 text-indigo-600 font-mono font-black text-xs break-all select-all shadow-sm w-full text-center">
                                    e67377b581a33cf69c69929678594a37
                                </div>
                            </div>
                            
                            <div className="grid grid-cols-1 gap-4">
                                <button 
                                    onClick={() => window.open('https://drive.google.com/file/d/1zoKFfi5dQxO5mWO9Q-0amM5WmUaJgvbK/view?usp=drivesdk', '_blank')}
                                    className="w-full bg-indigo-600 text-white py-4 rounded-2xl font-black text-sm shadow-xl shadow-indigo-100 flex items-center justify-center gap-2 hover:bg-indigo-700 transition-all"
                                >
                                    <ShieldCheck size={18} /> زر حساب الدفع (QR)
                                </button>
                                
                                <div className="relative group cursor-zoom-in" onClick={() => window.open('https://drive.google.com/file/d/1zoKFfi5dQxO5mWO9Q-0amM5WmUaJgvbK/view?usp=drivesdk', '_blank')}>
                                    <img 
                                        src="https://drive.google.com/uc?export=view&id=1zoKFfi5dQxO5mWO9Q-0amM5WmUaJgvbK" 
                                        alt="ShamCash QR" 
                                        className="w-44 h-44 mx-auto rounded-3xl shadow-xl border-4 border-white transition-transform group-hover:scale-105"
                                        referrerPolicy="no-referrer"
                                    />
                                </div>
                            </div>
                        </div>

                        <div className="space-y-4">
                            <a 
                                href={`https://wa.me/963969558304?text=تم%20تسجيل%20حساب%20جديد%20باسم%20${formData.fullName}%20وإيميل%20${formData.email}،%20أريد%20تأكيد%20الدفع.`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="w-full bg-[#25D366] text-white py-6 rounded-3xl font-black text-xl shadow-2xl shadow-emerald-100 flex items-center justify-center gap-4 hover:brightness-110 transition-all"
                            >
                                <MessageCircle size={24} />
                                تأكيد الدفع عبر واتساب
                            </a>
                            <button 
                                onClick={() => setShowModal(false)}
                                className="w-full py-4 text-slate-400 font-black text-xs uppercase hover:text-indigo-600 transition-colors tracking-widest"
                            >
                                العودة للرئيسية والتسجيل لاحقاً
                            </button>
                        </div>
                    </motion.div>
                 )}
                </AnimatePresence>
              </div>
           </motion.div>
        </div>
      )}
      </AnimatePresence>

      {/* Footer */}
      <footer className="bg-slate-900 border-t border-white/5 py-24 text-center">
        <div className="max-w-7xl mx-auto px-8 space-y-12">
            <div className="flex flex-col items-center gap-4">
                <div className="w-16 h-16 bg-white/5 rounded-2xl flex items-center justify-center text-white">
                    <Calculator size={32} />
                </div>
                <h4 className="text-white font-black text-xl">حاسبة التخطيط الذكية</h4>
                <p className="text-slate-500 max-w-sm mx-auto text-sm leading-relaxed">
                    النظام الهندسي الأكثر دقة لتخطيط المشاريع العمرانية وإدارة كفاءة الاستثمار العقاري.
                </p>
            </div>
            
            <div className="flex flex-wrap items-center justify-center gap-10">
                <a href="https://www.ab3adacademy.com/" target="_blank" rel="noopener noreferrer" className="text-slate-400 hover:text-indigo-400 font-bold transition-colors">أكاديمية أبعاد</a>
                <a href="https://exposyria.ab3adacademy.com/" target="_blank" rel="noopener noreferrer" className="text-slate-400 hover:text-indigo-400 font-bold transition-colors">معارض سوريا</a>
                <a href="https://www.facebook.com/amir.aldeen.alhammami?mibextid=ZbWKwL" target="_blank" rel="noopener noreferrer" className="text-slate-400 hover:text-indigo-400 font-bold transition-colors">م. أمير الحمامي</a>
            </div>

            <div className="pt-12 border-t border-white/5 flex flex-col md:flex-row justify-between items-center gap-6">
                <p className="text-slate-500 text-[10px] uppercase font-black tracking-widest leading-loose text-center md:text-right">
                    جميع الحقوق محفوظة © {new Date().getFullYear()} <br/>
                    تم التصميم والتطوير هندسياً بواسطة م. أمير الدين الحمامي
                </p>
                <div className="flex items-center gap-4">
                    {[Facebook, Globe, MessageCircle].map((Icon, i) => (
                        <div key={i} className="w-10 h-10 bg-white/5 rounded-xl flex items-center justify-center text-slate-500 hover:text-white transition-all cursor-pointer">
                            <Icon size={18} />
                        </div>
                    ))}
                </div>
            </div>
        </div>
      </footer>
    </div>
  );
}

function FeatureCard({ icon, title, desc }: any) {
    return (
        <div className="p-10 bg-white border border-slate-100 rounded-[3rem] shadow-sm hover:shadow-2xl transition-all group hover:-translate-y-2 duration-500">
            <div className="w-20 h-20 bg-slate-50 rounded-[2rem] flex items-center justify-center mb-8 transition-transform group-hover:scale-110 group-hover:bg-indigo-50 group-hover:rotate-6 duration-500">
                {icon}
            </div>
            <h4 className="text-2xl font-black text-indigo-950 mb-4">{title}</h4>
            <p className="text-slate-500 font-medium leading-relaxed">{desc}</p>
        </div>
    );
}

function InputGroup({ label, icon, placeholder, type = "text", value, onChange, onBlur }: any) {
    return (
        <div className="space-y-2">
            <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest px-2">{label}</label>
            <div className="relative group">
                <div className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-300 group-focus-within:text-indigo-500 transition-colors">
                    {icon}
                </div>
                <input 
                    type={type}
                    placeholder={placeholder}
                    value={value}
                    onChange={e => onChange(e.target.value)}
                    onBlur={onBlur}
                    className="w-full bg-slate-50 border border-slate-100 rounded-2xl pr-12 pl-6 py-4 text-sm font-bold text-slate-800 outline-none focus:border-indigo-400 focus:bg-white transition-all text-right"
                />
            </div>
        </div>
    );
}
