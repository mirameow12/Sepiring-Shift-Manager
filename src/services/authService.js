import { auth, db } from '../firebase.js';
import { signInWithEmailAndPassword, signOut, onAuthStateChanged } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { COL } from './collections.js';

const DOMAIN = import.meta.env.VITE_STAFF_EMAIL_DOMAIN || 'sepiring.test';

// Staff type their staff ID (same as emplX). Firebase Auth needs an email, so SEP-0104 -> sep-0104@sepiring.test
export function staffIdToEmail(staffId) {
  return `${staffId.trim().toLowerCase()}@${DOMAIN}`;
}
export function emailToStaffId(email) {
  return email.split('@')[0].toUpperCase();
}

export async function login(staffId, password) {
  return signInWithEmailAndPassword(auth, staffIdToEmail(staffId), password);
}

export function logout() {
  return signOut(auth);
}

// Loads the staff document for a signed-in Firebase user. appRole decides manager or staff side.
export async function loadProfile(user) {
  const id = emailToStaffId(user.email);
  const snap = await getDoc(doc(db, COL.staff, id));
  if (!snap.exists()) return null;
  const data = snap.data();
  if (data.status === 'Deactivated') return null;
  return { id, ...data };
}

export function watchAuth(callback) {
  return onAuthStateChanged(auth, callback);
}
