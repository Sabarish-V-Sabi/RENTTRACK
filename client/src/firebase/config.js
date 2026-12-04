
import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyDqHaVH2IGlo7fVDKw78qAj_4v5ZameQ1Y",
  authDomain: "renttrack-2a3fa.firebaseapp.com",
  projectId: "renttrack-2a3fa",
  storageBucket: "renttrack-2a3fa.firebasestorage.app",
  messagingSenderId: 383642712417,
  appId: "1:383642712417:web:a66c0a43f4ae94c764ad20"
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);
