
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { supabase } from "@/lib/supabase";

export default function AdminLogin() {
  const router = useRouter();

  const [email, setEmail] = useState("collinsnelson968@gmail.com");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);

  async function handleLogin(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (loading) return;

    setLoading(true);
    setError("");
    setMessage("");

    try {
      const { error: loginError } =
        await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });

      if (loginError) {
        setError(loginError.message);
        return;
      }

      router.replace("/admin/dashboard");
      router.refresh();
    } catch (err) {
      console.error("Admin login error:", err);
      setError("Unable to connect. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function handleForgotPassword() {
    if (!email.trim()) {
      setError("Enter your admin email address first.");
      return;
    }

    setResetLoading(true);
    setError("");
    setMessage("");

    try {
      const { error: resetError } =
        await supabase.auth.resetPasswordForEmail(
          email.trim(),
          {
            redirectTo: `${window.location.origin}/admin/reset-password`,
          }
        );

      if (resetError) {
        setError(resetError.message);
        return;
      }

      setMessage(
        "Password recovery email sent. Check your inbox and spam folder."
      );
    } catch (err) {
      console.error("Password recovery error:", err);
      setError("Unable to send the recovery email. Please try again.");
    } finally {
      setResetLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#111111] px-6 py-10">
      <form
        onSubmit={handleLogin}
        className="w-full max-w-md rounded-2xl bg-white p-8 shadow-2xl sm:p-10"
      >
        <div className="mb-8 text-center">
          <Image
            src="/graphicollins-logo.png"
            alt="GRAPHICOLLINS Logo"
            width={180}
            height={100}
            priority
            className="mx-auto mb-5 h-auto max-h-28 w-auto max-w-full object-contain"
          />

          <h1 className="text-3xl font-bold tracking-tight text-black">
            GRAPHICOLLINS
          </h1>

          <p className="mt-2 text-sm text-gray-500">
            Admin Dashboard Login
          </p>
        </div>

        <label
          htmlFor="admin-email"
          className="mb-2 block text-sm font-medium text-gray-800"
        >
          Email Address
        </label>

        <input
          id="admin-email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          autoComplete="username"
          placeholder="Admin email"
          disabled={loading || resetLoading}
          className="mb-5 w-full rounded-lg border border-gray-300 p-3 text-black outline-none focus:border-[#C58A45] focus:ring-1 focus:ring-[#C58A45] disabled:bg-gray-100"
        />

        <label
          htmlFor="admin-password"
          className="mb-2 block text-sm font-medium text-gray-800"
        >
          Password
        </label>

        <input
          id="admin-password"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          autoComplete="current-password"
          placeholder="Your password"
          disabled={loading || resetLoading}
          className="w-full rounded-lg border border-gray-300 p-3 text-black outline-none focus:border-[#C58A45] focus:ring-1 focus:ring-[#C58A45] disabled:bg-gray-100"
        />

        <div className="mt-3 mb-5 text-right">
          <button
            type="button"
            onClick={handleForgotPassword}
            disabled={loading || resetLoading}
            className="text-sm font-medium text-[#A66F2E] hover:underline disabled:opacity-50"
          >
            {resetLoading ? "Sending recovery email..." : "Forgot Password?"}
          </button>
        </div>

        {error && (
          <div
            role="alert"
            aria-live="polite"
            className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-600"
          >
            {error}
          </div>
        )}

        {message && (
          <div
            role="status"
            aria-live="polite"
            className="mb-4 rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-700"
          >
            {message}
          </div>
        )}

        <button
          type="submit"
          disabled={loading || resetLoading || !email.trim() || !password}
          className="w-full rounded-lg bg-black p-3 font-semibold text-white transition-colors hover:bg-[#C58A45] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {loading ? "Signing in..." : "SIGN IN"}
        </button>

        <p className="mt-6 text-center text-xs text-gray-400">
          © 2026 GRAPHICOLLINS
        </p>
      </form>
    </main>
  );
}
