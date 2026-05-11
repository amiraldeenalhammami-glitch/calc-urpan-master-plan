import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore, doc, getDocFromServer } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, (firebaseConfig as any).firestoreDatabaseId);
export const auth = getAuth(app);

// Validation check
async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error: any) {
    const msg = error?.message || "";
    if (msg.includes('offline') || msg.includes('reach') || msg.includes('respond')) {
      console.warn("Firebase Connection Notice: Firestore is taking long to respond or is in offline mode. This may be due to project cold start or network constraints in the preview environment.");
    }
  }
}
testConnection();
