import React, { useState, useEffect } from 'react';
import { auth, db } from '../lib/firebase';
import { onAuthStateChanged, User } from 'firebase/auth';
import { doc, onSnapshot, getDoc, setDoc, updateDoc, collection, query, where, getDocs, writeBatch } from 'firebase/firestore';
import { UserProfile } from '../lib/types';
import { Loader2 } from 'lucide-react';
import LandingPage from './LandingPage';

interface AuthManagerProps {
  children: (user: User, profile: UserProfile) => React.ReactNode;
}

export default function AuthManager({ children }: AuthManagerProps) {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let unsubscribeProfile: (() => void) | null = null;

    const unsubscribeAuth = onAuthStateChanged(auth, async (user) => {
      // Clear previous profile listener
      if (unsubscribeProfile) {
        unsubscribeProfile();
        unsubscribeProfile = null;
      }

      if (user) {
        setCurrentUser(user);
        const userRef = doc(db, 'users', user.uid);
        
        // 1. Check if profile exists by UID
        let userDoc = await getDoc(userRef);
        
        // 2. Migration logic: If no UID profile, check for email-based profile
        if (!userDoc.exists()) {
          const q = query(collection(db, 'users'), where('email', '==', user.email?.toLowerCase()));
          const preAuthSnap = await getDocs(q);
          
          if (!preAuthSnap.empty) {
            const preAuthDoc = preAuthSnap.docs[0];
            const data = preAuthDoc.data();
            
            const batch = writeBatch(db);
            batch.set(userRef, { 
              ...data, 
              uid: user.uid,
              lastLogin: new Date().toISOString()
            });
            
            // Delete old record if ID was different (e.g. sanitized email)
            if (preAuthDoc.id !== user.uid) {
              batch.delete(preAuthDoc.ref);
            }
            
            await batch.commit();
          } else {
            // 3. New User Registration (if LandingPage didn't create it or Google Login)
            const isAdmin = user.email === 'alhammamiahed@gmail.com';
            await setDoc(userRef, {
              uid: user.uid,
              email: user.email?.toLowerCase(),
              fullName: user.displayName || '',
              role: isAdmin ? 'admin' : 'user',
              status: isAdmin ? 'active' : 'pending',
              projectLimit: isAdmin ? 9999 : 5,
              createdAt: new Date().toISOString()
            });
          }
        }

        // 4. Start Real-time listener
        unsubscribeProfile = onSnapshot(userRef, (snapshot) => {
          if (snapshot.exists()) {
            const data = snapshot.data();
            const isOwnerEmail = user.email === 'alhammamiahed@gmail.com';
            
            const currentProfile = { 
              uid: user.uid, 
              ...data,
              projectLimit: data.projectLimit ?? (isOwnerEmail ? 9999 : 10),
              role: isOwnerEmail ? 'admin' : (data.role ?? 'user'),
              status: isOwnerEmail ? 'active' : (data.status ?? 'pending')
            } as UserProfile;

            // Self-healing: Update DB if owner's admin status is lost
            if (isOwnerEmail && (data.role !== 'admin' || data.status !== 'active')) {
               updateDoc(userRef, { role: 'admin', status: 'active', projectLimit: 9999 });
            }

            setProfile(currentProfile);
            setLoading(false);
          }
        }, (error) => {
          console.error("Profile Sync Error:", error);
          // If permission denied, user might have been deleted
          if (error.code === 'permission-denied') {
            auth.signOut();
          }
          setLoading(false);
        });
      } else {
        setCurrentUser(null);
        setProfile(null);
        setLoading(false);
      }
    });

    return () => {
      unsubscribeAuth();
      if (unsubscribeProfile) unsubscribeProfile();
    };
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F0F2F5] flex items-center justify-center" dir="rtl">
        <div className="flex flex-col items-center gap-4">
            <Loader2 className="w-10 h-10 text-indigo-600 animate-spin" />
            <p className="font-black text-indigo-950">يتم تحميل البيانات السحابية...</p>
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return <LandingPage onLoginSuccess={() => {}} />;
  }

  if (profile?.status !== 'active' && profile?.role !== 'admin') {
    return (
      <div className="min-h-screen bg-[#F0F2F5] flex items-center justify-center p-6 text-center" dir="rtl">
        <div className="bg-white p-12 rounded-[3.5rem] shadow-2xl border border-slate-200 max-w-xl space-y-8">
            <div className="w-20 h-20 bg-amber-50 rounded-full flex items-center justify-center text-amber-500 mx-auto border border-amber-100">
                <Loader2 className="w-10 h-10 animate-spin" />
            </div>
            <h2 className="text-3xl font-black text-indigo-950 tracking-tighter">حسابك قيد المراجعة</h2>
            <p className="text-slate-500 font-medium leading-relaxed">
                أهلاً بك <span className="text-indigo-600 font-bold">{currentUser.email}</span>. 
                حسابك مسجل حالياً لدى النظام ولكن يتطلب تفعيلاً يدوياً من قبل إدارة م. أمير الدين الحمامي.
            </p>
            <div className="bg-slate-50 p-6 rounded-[2rem] border border-slate-100 text-sm font-bold text-slate-600">
                يرجى التواصل عبر واتساب لتسديد قيمة الاشتراك وتفعيل حسابك.
            </div>
            <div className="flex flex-col gap-3">
                <a 
                   href="https://wa.me/+963969558304"
                   className="bg-[#25D366] text-white py-5 rounded-[2rem] font-black text-lg transition-all hover:brightness-110 shadow-xl shadow-emerald-100"
                >
                    تواصل الآن للتفعيل
                </a>
                <button 
                  onClick={() => auth.signOut()}
                  className="text-slate-400 font-black text-xs hover:text-rose-600 transition-colors uppercase tracking-widest pt-4"
                >
                    تسجيل الخروج
                </button>
            </div>
        </div>
      </div>
    );
  }

  return <>{children(currentUser, profile)}</>;
}
