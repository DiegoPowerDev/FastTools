"use client";

import React, { useState } from "react";
import Login from "./login";
import Register from "./register";
import { Button } from "../ui/button";
import {
  linkGithubAccount,
  loginWithGithub,
  loginWithGoogle,
} from "@/firebase/auth";
import toast from "react-hot-toast";
import { IconBrandGithubFilled } from "@tabler/icons-react";
import { usePageStore } from "@/store/PageStore";
import { Input } from "../ui/input";

export default function AuthenticateForm() {
  const { theme, textTheme, setAuthenticate } = usePageStore();
  const [modo, setModo] = useState("login");
  const [needLink, setNeedLink] = useState(false);
  const [pendingCred, setPendingCred] = useState(null);
  const [emailToLink, setEmailToLink] = useState("");
  const [passwordToLink, setPasswordToLink] = useState("");
  const handleGoogleLogin = () => {
    loginWithGoogle((res) => {
      if (res.success) {
        toast.success("Signed in with Google");
        setAuthenticate(false);
      } else {
        console.error(res.error?.message ?? res.error);
      }
    });
  };
  const handleGithubLogin = () => {
    loginWithGithub((res) => {
      if (res.success) {
        toast.success("Signed in with GitHub");
        setAuthenticate(false);
        return;
      }
      if (res.error === "need-link") {
        setNeedLink(true);
        setAuthenticate(false);
        setPendingCred(res.pendingCred);
        setEmailToLink(res.email);
        return;
      }
      console.error(res.error?.message ?? res.error);
    });
  };

  return (
    <>
      <div className="w-full items-center justify-center flex gap-2">
        <button
          className="font-bold p-2 rounded"
          style={{
            backgroundColor: modo === "login" && textTheme,
            color: modo === "login" && theme,
            border:
              modo === "login"
                ? `2px solid ${textTheme}`
                : `1px solid ${textTheme}`,
          }}
          onClick={() => setModo("login")}
        >
          LOGIN
        </button>
        <button
          className="font-bold p-2 rounded"
          style={{
            backgroundColor: modo === "register" && textTheme,
            color: modo === "register" && theme,
            border:
              modo === "register"
                ? `2px solid ${textTheme}`
                : `1px solid ${textTheme}`,
          }}
          onClick={() => setModo("register")}
        >
          REGISTER
        </button>
        <button
          className="font-bold p-2 rounded"
          style={{
            backgroundColor: modo === "google" && textTheme,
            color: modo === "google" && theme,
            border:
              modo === "google"
                ? `2px solid ${textTheme}`
                : `1px solid ${textTheme}`,
          }}
          onClick={() => setModo("google")}
        >
          OTHER
        </button>
      </div>
      <div className="flex-1 flex flex-col items-center justify-center ">
        {modo === "login" && <Login theme={theme} textTheme={textTheme} />}
        {modo === "register" && (
          <Register theme={theme} textTheme={textTheme} />
        )}
        {modo === "google" && (
          <div className="w-full h-full flex flex-col gap-4 items-center justify-center">
            <button
              onClick={handleGoogleLogin}
              className="flex w-full items-center font-bold gap-2 border text-white p-2 rounded hover:bg-white hover:text-black"
            >
              <img src="/google.svg" className="w-5" />
              Login with Google
            </button>

            {needLink ? (
              <form className="w-full p-4">
                <p className="text-sm mb-2">
                  You already have an account with this email:
                  <b>{emailToLink}</b>. Enter your password to link with your
                  Github account.
                </p>

                <Input
                  type="password"
                  placeholder="Your password"
                  value={passwordToLink}
                  onChange={(e) => setPasswordToLink(e.target.value)}
                />

                <Button
                  className="mt-3 w-full"
                  onClick={() => {
                    linkGithubAccount(
                      emailToLink,
                      passwordToLink,
                      pendingCred,
                      (res) => {
                        if (res.success) {
                          toast.success("Cuenta vinculada exitosamente");
                          setNeedLink(false);
                        } else {
                          console.error(res.error?.message ?? res.error);
                        }
                      }
                    );
                  }}
                >
                  Link account
                </Button>
              </form>
            ) : (
              <button
                onClick={handleGithubLogin}
                className="flex w-full items-center gap-2 font-bold text-white border p-2 shadow-white rounded hover:outline-2 hover:outline hover:outline-white hover:bg-white hover:text-black"
              >
                <IconBrandGithubFilled />
                Login with Github
              </button>
            )}
          </div>
        )}
      </div>
    </>
  );
}
