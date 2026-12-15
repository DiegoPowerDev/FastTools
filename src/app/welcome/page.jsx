"use client";
import { useEffect } from "react";
import { useFireStore } from "@/store/fireStore";
import { useShallow } from "zustand/react/shallow";
import { getAuth, onAuthStateChanged } from "firebase/auth";
import { useRouter } from "next/navigation";
import UserFooter from "@/components/footer/UserFooter";
import UserTable from "@/components/tables/UserTable";
import FireToolBar from "@/components/toolbars/fireToolBar";
import UserBackgroundImage from "@/components/background/UserBackground";
import { IconRocket } from "@tabler/icons-react";
import UserToasterClient from "@/components/toast/UserToasterClient";
import ScheduleTable from "@/components/tables/ScheduleTable";

export default function Page() {
  const { loadUserData, uid, mode, updateExpiredTasks } = useFireStore(
    useShallow((s) => ({
      loadUserData: s.loadUserData,
      uid: s.uid,
      mode: s.mode,
      updateExpiredTasks: s.updateExpiredTasks,
    }))
  );

  const router = useRouter();

  useEffect(() => {
    const auth = getAuth();
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      if (firebaseUser) {
        const unsubFirestore = loadUserData();
        window.__UNSUB_FIRESTORE__ = unsubFirestore;
      } else {

        if (window.__UNSUB_FIRESTORE__) {
          window.__UNSUB_FIRESTORE__();
          delete window.__UNSUB_FIRESTORE__;
        }
        router.push("/");
      }
    });

    return () => {
      unsubscribe();
      if (window.__UNSUB_FIRESTORE__) {
        window.__UNSUB_FIRESTORE__();
        delete window.__UNSUB_FIRESTORE__;
      }
    };
  }, [router, loadUserData]);

  // Renueva tareas vencidas (diarias/semanales/mensuales) cada minuto,
  // esté o no abierta la agenda.
  useEffect(() => {
    if (!uid) return;
    updateExpiredTasks();
    const interval = setInterval(updateExpiredTasks, 60 * 1000);
    return () => clearInterval(interval);
  }, [uid, updateExpiredTasks]);

  return (
    <>
      <div
        className={`flex w-full flex-col min-h-dvh overflow-hidden ${
          process.env.NODE_ENV === "development" ? "debug-screens" : ""
        }`}
      >
        {!uid ? (
          <div className="h-screen w-full flex items-center justify-center bg-black">
            <div className="w-40 h-40 border-8 border-red-800/20 border-t-red-800 rounded-full animate-spin">
              <IconRocket color="red" size={80} />
            </div>
          </div>
        ) : (
          <>
            <FireToolBar />

            <div className="w-full flex-1 flex flex-col  items-center">
              <div className="w-screen h-screen fixed bg-black inset-0 flex justify-center items-center -z-10">
                <UserBackgroundImage />
              </div>

              <div
                className={`w-full h-full flex items-center justify-center ${
                  mode === "tools" ? "block" : "hidden"
                }`}
              >
                <UserTable />
              </div>
              {/* La agenda solo se monta cuando se usa: sus relojes y
                  animaciones no consumen CPU en modo herramientas */}
              {mode === "schedule" && (
                <div className="w-full flex flex-col flex-1">
                  <ScheduleTable />
                </div>
              )}
            </div>
            <UserFooter />
          </>
        )}
      </div>
      <UserToasterClient />
    </>
  );
}
