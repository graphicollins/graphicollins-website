
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

export default function ResetPasswordPage() {
  const router = useRouter();

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleUpdatePassword(
    e: React.FormEvent<HTMLFormElement>
  ) {
    e.preventDefault();
    setError("");
    setMessage("");

    if (password.length < 8) {
      setError("Your password must contain at least 8 characters.");
      return;
    }

    if (password !== confirmPassword) {
      setError("The passwords do not match.");
      return;
    }

    setLoading(true);

    try {
      const { error: updateError } =
        await supabase.auth.updateUser({ password });

      if (updateError) {
        setError(updateError.message);
        return;
      }

      setMessage("Password updated successfully. Redirecting to login...");

      setTimeout(() => {
        router.replace("/admin/login");
      }, 2000);
    } catch (err) {
      console.error("Password update error:", err);
      setError("Unable to update your password. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#111111] px-6 py-10">
      <form
        onSubmit={handleUpdatePassword}
        className="w-full max-w-md rounded-2xl bg-white p-8 shadow-2xl sm:p-10"
      >
        <div className="mb-8 text-center">
          <h1 className="text-2xl font-bold text-black">
            Reset Your Password
          </h1>
          <p className="mt-2 text-sm text-gray-500">
            Create a new GRAPHICOLLINS admin password.
          </p>
        </div>

        <label
          htmlFor="new-password"
          className="mb-2 block text-sm font-medium text-gray-800"
        >
          New Password
        </label>

        <input
          id="new-password"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          minLength={8}
          autoComplete="new-password"
          placeholder="Enter new password"
          className="mb-5 w-full rounded-lg border border-gray-300 p-3 text-black outline-none focus:border-[#C58A45]"
        />

        <label
          htmlFor="confirm-password"
          className="mb-2 block text-sm font-medium text-gray-800"
        >
          Confirm New Password
        </label>

        <input
          id="confirm-password"
          type="password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          required
          minLength={8}
          autoComplete="new-password"
          placeholder="Confirm new password"
          className="mb-5 w-full rounded-lg border border-gray-300 p-3 text-black outline-none focus:border-[#C58A45]"
        />

        {error && (
          <p role="alert" className="mb-4 text-sm text-red-600">
            {error}
          </p>
        )}

        {message && (
          <p role="status" className="mb-4 text-sm text-green-700">
            {message}
          </p>
        )}

        <button
          type="submit"
          disabled={loading || !password || !confirmPassword}
          className="w-full rounded-lg bg-black p-3 font-semibold text-white transition-colors hover:bg-[#C58A45] disabled:opacity-50"
        >
          {loading ? "Updating Password..." : "UPDATE PASSWORD"}
        </button>
      </form>
    </main>
  );
}
