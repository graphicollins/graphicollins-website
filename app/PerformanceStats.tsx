
"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

type Stats = {
  active_businesses: number;
  active_employees: number;
  average_rating: number;
  total_feedback: number;
};

export default function PerformanceStats() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    async function loadStats() {
      try {
        setError(false);

        const { data, error: rpcError } = await supabase.rpc(
          "get_public_homepage_stats"
        );

        if (rpcError) {
          console.error("Homepage statistics RPC error:", {
            message: rpcError.message,
            details: rpcError.details,
            hint: rpcError.hint,
            code: rpcError.code,
          });

          setError(true);
          return;
        }

        const result = Array.isArray(data) ? data[0] : data;

        if (!result) {
          console.error("Homepage statistics returned no data.");
          setError(true);
          return;
        }

        setStats({
          active_businesses: Number(result.active_businesses ?? 0),
          active_employees: Number(result.active_employees ?? 0),
          average_rating: Number(result.average_rating ?? 0),
          total_feedback: Number(result.total_feedback ?? 0),
        });
      } catch (err) {
        console.error("Unexpected statistics error:", err);
        setError(true);
      }
    }

    void loadStats();
  }, []);

  return (
    <section
      id="performance"
      className="section-spacing bg-[#F4F7FA]"
    >
      <div className="mx-auto max-w-[1280px] px-6">
        <div className="text-center">
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-[#087A71]">
            Performance at a glance
          </p>

          <h2 className="section-heading mx-auto mt-5 max-w-[750px]">
            The numbers behind better business performance.
          </h2>

          <p className="section-description mx-auto mt-5 max-w-[650px]">
            Understand service quality, recognise employee
            performance and turn customer feedback into
            meaningful improvements.
          </p>

          <p className="mt-3 text-xs text-gray-500">
            Live statistics from SERVE360.
          </p>
        </div>

        {error ? (
          <p className="mt-10 text-center text-sm text-red-600">
            Statistics are temporarily unavailable.
          </p>
        ) : !stats ? (
          <p className="mt-10 text-center text-sm text-gray-500">
            Loading live statistics...
          </p>
        ) : (
          <div className="mt-14 grid gap-6 md:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-[24px] bg-white p-8 shadow-sm">
              <p className="text-sm text-gray-500">
                Active employees
              </p>
              <h3 className="mt-5 text-4xl font-extrabold text-[#0A2540]">
                {stats.active_employees}
              </h3>
              <p className="mt-3 text-sm text-gray-600">
                Registered active employee profiles
              </p>
            </div>

            <div className="rounded-[24px] bg-[#0FB5A6] p-8 text-[#0A2540] shadow-sm">
              <p className="text-sm font-medium">
                Customer experience
              </p>
              <h3 className="mt-5 text-4xl font-extrabold">
                {stats.average_rating.toFixed(2)}/5
              </h3>
              <p className="mt-3 text-sm">
                Average customer satisfaction rating
              </p>
              <div className="mt-8 text-xl">★★★★★</div>
            </div>

            <div className="rounded-[24px] bg-[#0A2540] p-8 text-white shadow-sm">
              <p className="text-sm text-gray-300">
                Customer feedback
              </p>
              <h3 className="mt-5 text-4xl font-extrabold">
                {stats.total_feedback}
              </h3>
              <p className="mt-3 text-sm text-gray-300">
                Total feedback submissions
              </p>
            </div>

            <div className="rounded-[24px] bg-[#FF6B4A] p-8 text-white shadow-sm">
              <p className="text-sm font-medium">
                Business network
              </p>
              <h3 className="mt-5 text-4xl font-extrabold">
                {stats.active_businesses}
              </h3>
              <p className="mt-3 text-sm">
                Active registered businesses
              </p>
              <div className="mt-8 text-sm font-semibold">
                People • Performance • Growth
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
