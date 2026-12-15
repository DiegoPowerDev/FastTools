import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  GoogleAuthProvider,
  signInWithPopup,
  GithubAuthProvider,
  sendEmailVerification,
  linkWithCredential,
  sendPasswordResetEmail,
} from "firebase/auth";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { auth, db } from "@/firebase/config";
import { createDefaultUserData } from "@/store/defaults";

const googleProvider = new GoogleAuthProvider();
const githubProvider = new GithubAuthProvider();

// Datos iniciales de un usuario nuevo: fuente única en store/defaults.js
const getInitialStoreData = (uid) => createDefaultUserData(uid);

export const login = async (email, password, callback) => {
  try {
    const userCredential = await signInWithEmailAndPassword(
      auth,
      email,
      password
    );
    if (!userCredential.user.emailVerified) {
      return callback({
        success: false,
        error: { code: "email-not-verified", message: "Correo no verificado" },
      });
    }

    callback({ success: true, user: userCredential.user });
  } catch (error) {
    callback({ success: false, error });
  }
};

export const register = async (email, password) => {
  try {
    const userCredential = await createUserWithEmailAndPassword(
      auth,
      email,
      password
    );

    // 🔥 Crear el store inmediatamente después del registro
    const uid = userCredential.user.uid;
    const storeRef = doc(db, "stores", uid);
    const storeData = getInitialStoreData(uid);

    await setDoc(storeRef, storeData);

    await sendEmailVerification(userCredential.user);
    return { success: true };
  } catch (error) {
    return { success: false, error };
  }
};

export const loginWithGoogle = async (callback) => {
  try {
    const result = await signInWithPopup(auth, googleProvider);
    const user = result.user;

    // Verificar si el usuario existe
    const userDocRef = doc(db, "users", user.uid);
    const userExists = (await getDoc(userDocRef)).exists();

    if (!userExists) {
      // Crear documento de usuario
      await setDoc(userDocRef, {
        uid: user.uid,
        email: user.email,
        name: user.displayName,
        avatar: user.photoURL,
        createdAt: Date.now(),
      });
    }

    // 🔥 Verificar y crear store si no existe
    const storeDocRef = doc(db, "stores", user.uid);
    const storeExists = (await getDoc(storeDocRef)).exists();

    if (!storeExists) {
      const storeData = getInitialStoreData(user.uid);
      await setDoc(storeDocRef, storeData);
    }

    callback({ success: true, user });
  } catch (error) {
    callback({ success: false, error });
  }
};

export const logout = async () => {
  if (window.__UNSUB_FIRESTORE__) {
    try {
      window.__UNSUB_FIRESTORE__();
      delete window.__UNSUB_FIRESTORE__;
    } catch (e) {}
  }
  await signOut(auth);
};

export const onAuthChange = (callback) => {
  return onAuthStateChanged(auth, callback);
};

export const resendEmailVerification = async (callback) => {
  try {
    if (!auth.currentUser) {
      return callback({ success: false, error: "No hay sesión iniciada" });
    }

    await sendEmailVerification(auth.currentUser);

    callback({ success: true });
  } catch (error) {
    callback({ success: false, error });
  }
};

export const loginWithGithub = async (callback) => {
  try {
    const result = await signInWithPopup(auth, githubProvider);
    const user = result.user;

    // 🔥 Verificar y crear store si no existe
    const storeDocRef = doc(db, "stores", user.uid);
    const storeExists = (await getDoc(storeDocRef)).exists();

    if (!storeExists) {
      const storeData = getInitialStoreData(user.uid);
      await setDoc(storeDocRef, storeData);
    }

    callback({ success: true, user });
  } catch (error) {
    if (error.code === "auth/account-exists-with-different-credential") {
      const pendingCred = GithubAuthProvider.credentialFromError(error);
      const email = error.customData.email;

      return callback({
        success: false,
        error: "need-link",
        email,
        pendingCred,
      });
    }

    callback({ success: false, error });
  }
};

export const linkGithubAccount = async (
  email,
  password,
  pendingCred,
  callback
) => {
  try {
    // Login normal con email/password
    const userCredential = await signInWithEmailAndPassword(
      auth,
      email,
      password
    );
    const user = userCredential.user;

    // Vincular credencial pendiente de GitHub
    await linkWithCredential(user, pendingCred);

    callback({ success: true, user });
  } catch (error) {
    callback({ success: false, error });
  }
};

export const resetPassword = async (email, callback) => {
  try {
    await sendPasswordResetEmail(auth, email);
    callback({ success: true });
  } catch (error) {
    callback({ success: false, error });
  }
};
