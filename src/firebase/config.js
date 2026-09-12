import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: "AIzaSyDdW_1zK1vIAbJUR4n4nxePsZHALPgTsSs",
  authDomain: "splitiq-1abc5.firebaseapp.com",
  projectId: "splitiq-1abc5",
  storageBucket: "splitiq-1abc5.firebasestorage.app",
  messagingSenderId: "8236896138",
  appId: "1:8236896138:web:0714a224b961dd9bb70273",
  measurementId: "G-9RGGVR79W6"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
