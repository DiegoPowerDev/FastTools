import AuthDialog from "@/components/authModals/authDialog";
import BackgroundImage from "@/components/background/backgroundImage";
import FirebaseAuthWatcher from "@/components/FirebaseAuthWatcher";
import Footer from "@/components/footer/footer";
import LocalTable from "@/components/tables/LocalTable";
import ToasterClient from "@/components/toast/ToasterClient";
import Toolbar from "@/components/toolbars/toolbar";
import GuestRestMode from "@/components/GuestRestMode";

export default function Page() {
  return (
    <>
      <main
        className={`flex w-full  flex-col min-h-dvh overflow-hidden  ${
          process.env.NODE_ENV === "development" ? "debug-screens" : ""
        }`}
      >
        <div className="ft-restable">
          <Toolbar />
        </div>

        <div className=" w-full flex-1 flex flex-col justify-center items-center">
          <div className="w-screen h-screen fixed bg-black inset-0 flex justify-center items-center -z-10">
            <BackgroundImage />
          </div>
          <div className="ft-restable w-full h-full flex items-center justify-center">
            <LocalTable />
          </div>
        </div>

        <div className="ft-restable">
          <Footer />
        </div>
      </main>
      <GuestRestMode />

      <ToasterClient />
      <AuthDialog />
      <FirebaseAuthWatcher />
    </>
  );
}
