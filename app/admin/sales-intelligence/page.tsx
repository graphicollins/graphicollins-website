
"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";

type Opportunity = {
  id: string;
  opportunity_title: string;
  company_name: string | null;
  description: string | null;
  source_platform: string | null;
  source_url: string | null;
  service_category: string | null;
  qualification_score: number | null;
  status: string;
  discovered_at: string | null;
  application_deadline?: string | null;
  ai_score: number | null;
  analysis_status: string | null;
  analysis_summary: string | null;
};

type SalesNotification = {
  id: string;
  opportunity_id: string | null;
  title: string;
  message: string;
  notification_type: string;
  is_read: boolean;
  created_at: string;
};

type AnalysisResult = {
  recommendation: string;
  strengths: string[];
  risks: string[];
};

export default function SalesIntelligencePage() {
  const router = useRouter();

  const [opportunities, setOpportunities] = useState<Opportunity[]>([]);
  const [notifications, setNotifications] = useState<SalesNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notificationsLoading, setNotificationsLoading] = useState(true);
  const [loading, setLoading] = useState(true);
  const [discovering, setDiscovering] = useState(false);
  const [discoveryMessage, setDiscoveryMessage] = useState("");
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [updatingOpportunityId, setUpdatingOpportunityId] = useState<string | null>(null);
  const [analyzingOpportunityId, setAnalyzingOpportunityId] = useState<string | null>(null);
  const [analysisResults, setAnalysisResults] = useState<
    Record<string, AnalysisResult>
  >({});

  // LOAD OPPORTUNITIES
  const loadOpportunities = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const response = await fetch("/api/sales-opportunities", {
        cache: "no-store",
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.error || "Failed to load opportunities.");
      }

      setOpportunities(result.opportunities || []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load sales data."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  // LOAD NOTIFICATIONS
  const loadNotifications = useCallback(async () => {
    try {
      setNotificationsLoading(true);

      const response = await fetch(
        "/api/sales-opportunities/notifications",
        { cache: "no-store" }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.error || "Failed to load notifications.");
      }

      setNotifications(result.notifications || []);
      setUnreadCount(result.unreadCount || 0);
    } catch (err) {
      console.error("Notification loading error:", err);
    } finally {
      setNotificationsLoading(false);
    }
  }, []);

  // LOAD DATA WHEN PAGE OPENS
  useEffect(() => {
    void loadOpportunities();
  }, [loadOpportunities]);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  // RUN GLOBAL DISCOVERY
  async function runGlobalDiscovery() {
    try {
      setDiscovering(true);
      setDiscoveryMessage("");
      setError("");

      const response = await fetch(
        "/api/sales-opportunities/discover",
        { method: "POST" }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.error || "Global discovery failed.");
      }

      setDiscoveryMessage(
        `Discovery completed! ${result.saved ?? 0} new opportunities saved from ${result.scanned ?? 0} listings scanned.`
      );

      await loadOpportunities();
      await loadNotifications();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong during discovery."
      );
    } finally {
      setDiscovering(false);
    }
  }

  // LIVE STATISTICS
  const discoveredCount = opportunities.length;

  const qualifiedCount = opportunities.filter(
    (item) => item.status === "qualified"
  ).length;

  const appliedCount = opportunities.filter(
    (item) => item.status === "applied"
  ).length;

  const stats = [
    { label: "Discovered Opportunities", value: discoveredCount },
    { label: "Qualified Opportunities", value: qualifiedCount },
    { label: "Applications Submitted", value: appliedCount },
  ];

  // UPDATE OPPORTUNITY STATUS
  async function updateOpportunityStatus(
    opportunityId: string,
    status: string
  ) {
    try {
      setUpdatingOpportunityId(opportunityId);
      setError("");

      const response = await fetch("/api/sales-opportunities", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ opportunityId, status }),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.error || "Failed to update status.");
      }

      setOpportunities((previous) =>
        previous.map((item) =>
          item.id === opportunityId
            ? { ...item, status: result.opportunity.status }
            : item
        )
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Status update failed."
      );
    } finally {
      setUpdatingOpportunityId(null);
    }
  }

  // RUN AI LEAD ANALYSIS
  async function runAIAnalysis(opportunityId: string) {
    try {
      setAnalyzingOpportunityId(opportunityId);
      setError("");

      const response = await fetch(
        "/api/sales-opportunities/analyze",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ opportunityId }),
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.error || "AI analysis failed.");
      }

      setOpportunities((previous) =>
        previous.map((item) =>
          item.id === opportunityId
            ? {
                ...item,
                ai_score: result.analysis.ai_score,
                qualification_score:
                  result.analysis.qualification_score,
                analysis_status: "completed",
                analysis_summary:
                  result.analysis.analysis_summary,
              }
            : item
        )
      );

      setAnalysisResults((previous) => ({
        ...previous,
        [opportunityId]: {
          recommendation: result.analysis.recommendation,
          strengths: result.analysis.strengths || [],
          risks: result.analysis.risks || [],
        },
      }));
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to analyse opportunity."
      );
    } finally {
      setAnalyzingOpportunityId(null);
    }
  }

  // SEARCH AND FILTER
  const filteredOpportunities = useMemo(() => {
    return opportunities.filter((item) => {
      const searchText = search.toLowerCase();

      const matchesSearch =
        item.opportunity_title.toLowerCase().includes(searchText) ||
        (item.company_name || "").toLowerCase().includes(searchText) ||
        (item.service_category || "").toLowerCase().includes(searchText) ||
        (item.source_platform || "").toLowerCase().includes(searchText);

      const matchesStatus =
        statusFilter === "all" || item.status === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [opportunities, search, statusFilter]);

  // STATUS COLORS
  function getStatusStyle(status: string) {
    switch (status) {
      case "qualified":
        return "bg-green-100 text-green-700";
      case "applied":
        return "bg-blue-100 text-blue-700";
      case "rejected":
        return "bg-red-100 text-red-700";
      case "discovered":
        return "bg-amber-100 text-amber-700";
      default:
        return "bg-gray-100 text-gray-700";
    }
  }

  // DATE FORMAT
  function formatDate(date: string | null) {
    if (!date) return "Not available";

    const parsedDate = new Date(date);

    if (Number.isNaN(parsedDate.getTime())) {
      return "Not available";
    }

    return parsedDate.toLocaleDateString();
  }

  // SAFE SOURCE URL
  function isValidUrl(url: string | null) {
    if (!url) return false;

    try {
      const parsed = new URL(url);
      return parsed.protocol === "https:" || parsed.protocol === "http:";
    } catch {
      return false;
    }
  }

  const modules = [
    {
      title: "Lead Discovery",
      description: "Discover global paid opportunities for GRAPHICOLLINS.",
      icon: "🌍",
      status: "Active",
    },
    {
      title: "AI Lead Analysis",
      description: "Analyse opportunities and identify the strongest prospects.",
      icon: "🤖",
      status: "Active",
    },
    {
      title: "Proposal Generator",
      description: "Prepare tailored proposals for potential clients.",
      icon: "✍️",
      status: "Coming soon",
    },
    {
      title: "Client Pipeline",
      description: "Track prospects, negotiations and successful deals.",
      icon: "📊",
      status: "Coming soon",
    },
    {
      title: "Notifications",
      description: "View newly discovered opportunities and important updates.",
      icon: "🔔",
      status: "Coming soon",
    },
    {
      title: "Sales Analytics",
      description: "Monitor leads, proposals and sales performance.",
      icon: "📈",
      status: "Coming soon",
    },
  ];

  return (
    <main className="min-h-screen bg-[#F5F4F0] p-6 text-[#171717] md:p-10">
      <div className="mx-auto max-w-7xl">

        {/* HEADER */}
        <button
          onClick={() => router.push("/admin/dashboard")}
          className="mb-8 rounded-lg border border-gray-300 px-4 py-2 text-sm hover:bg-white"
        >
          ← Back to Admin Dashboard
        </button>

        <div className="mb-10">
          <p className="mb-3 text-sm font-semibold uppercase tracking-[0.2em] text-[#C58A45]">
            GRAPHICOLLINS Administration
          </p>

          <h1 className="text-3xl font-bold md:text-4xl">
            AI Sales Intelligence
          </h1>

          <p className="mt-3 max-w-2xl text-gray-600">
            Discover global business opportunities, analyse potential clients,
            prepare proposals and manage your sales pipeline.
          </p>
        </div>

{/* GMAIL INTEGRATION */}
<section className="mb-8 rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
  <h2 className="text-xl font-bold">Gmail Integration</h2>

  <p className="mt-2 text-sm text-gray-600">
    Connect your Gmail accounts to manage business communication.
  </p>

  <div className="mt-5 flex flex-wrap gap-4">
    <a
      href="/api/gmail/connect?account=personal"
      className="rounded-lg bg-[#171717] px-5 py-3 text-sm font-semibold text-white hover:bg-gray-700"
    >
      Connect Personal Gmail
    </a>

    <a
      href="/api/gmail/connect?account=business"
      className="rounded-lg bg-[#C58A45] px-5 py-3 text-sm font-semibold text-white hover:bg-[#AD7535]"
    >
      Connect Business Gmail
    </a>
  </div>
</section>

        {/* GLOBAL DISCOVERY */}
        <section className="mb-8 rounded-xl border border-[#C58A45]/30 bg-white p-6 shadow-sm">
          <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
            <div>
              <p className="text-sm font-semibold uppercase tracking-wider text-[#C58A45]">
                GRAPHICOLLINS GLOBAL ENGINE
              </p>

              <h2 className="mt-2 text-xl font-bold">
                Discover Global Opportunities
              </h2>

              <p className="mt-2 max-w-xl text-sm leading-6 text-gray-600">
                Search international design opportunities and collect matching
                projects for GRAPHICOLLINS automatically.
              </p>
            </div>

            <button
              onClick={runGlobalDiscovery}
              disabled={discovering}
              className="rounded-lg bg-[#C58A45] px-6 py-3 font-semibold text-white transition hover:bg-[#AD7535] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {discovering
                ? "🌍 Discovering..."
                : "🌍 Run Global Discovery"}
            </button>
          </div>

          {discovering && (
            <p className="mt-4 text-sm text-gray-500">
              Scanning international opportunities...
            </p>
          )}

          {discoveryMessage && (
            <div className="mt-4 rounded-lg bg-green-50 p-4 text-sm text-green-800">
              ✓ {discoveryMessage}
            </div>
          )}
        </section>

        {/* STATISTICS */}
        <div className="mb-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {stats.map((stat) => (
            <div
              key={stat.label}
              className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm"
            >
              <p className="text-sm text-gray-500">{stat.label}</p>
              <p className="mt-3 text-3xl font-bold">
                {loading ? "..." : stat.value}
              </p>
            </div>
          ))}
        </div>

        {error && (
          <div className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            Unable to load sales data: {error}
          </div>
        )}

        {/* OPPORTUNITY MANAGEMENT */}
        <section className="mb-10 rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
          <div className="mb-6 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div>
              <h2 className="text-xl font-bold">
                Global Opportunities
              </h2>
              <p className="mt-1 text-sm text-gray-500">
                Manage opportunities collected by your discovery engine.
              </p>
            </div>

            <button
              onClick={() => void loadOpportunities()}
              disabled={loading}
              className="rounded-lg border border-gray-300 px-4 py-2 text-sm hover:bg-gray-100 disabled:opacity-50"
            >
              ↻ {loading ? "Refreshing..." : "Refresh Opportunities"}
            </button>
          </div>

          {/* SEARCH AND FILTER */}
          <div className="mb-6 grid gap-3 md:grid-cols-2">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search title, company, service or source..."
              className="w-full rounded-lg border border-gray-300 px-4 py-3 text-sm outline-none focus:border-[#C58A45]"
            />

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-lg border border-gray-300 bg-white px-4 py-3 text-sm outline-none focus:border-[#C58A45]"
            >
              <option value="all">All statuses</option>
              <option value="discovered">Discovered</option>
              <option value="qualified">Qualified</option>
              <option value="applied">Applied</option>
              <option value="rejected">Rejected</option>
            </select>
          </div>

          <div className="mb-4 text-sm text-gray-500">
            Showing {filteredOpportunities.length} of {opportunities.length} opportunities
          </div>

          {/* OPPORTUNITIES TABLE */}
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead className="border-b border-gray-200 bg-[#F5F4F0]">
                <tr>
                  <th className="px-4 py-4 font-semibold">OPPORTUNITY</th>
                  <th className="px-4 py-4 font-semibold">SERVICE</th>
                  <th className="px-4 py-4 font-semibold">SOURCE</th>
                  <th className="px-4 py-4 font-semibold">SCORE</th>
                  <th className="px-4 py-4 font-semibold">STATUS</th>
                  <th className="px-4 py-4 font-semibold">DISCOVERED</th>
                  <th className="px-4 py-4 font-semibold">ACTION</th>
                </tr>
              </thead>

              <tbody>
                {filteredOpportunities.map((item) => (
                  <tr
                    key={item.id}
                    className="border-b border-gray-100 transition hover:bg-gray-50"
                  >
                    <td className="align-top px-4 py-4">
                      <p className="font-semibold text-gray-900">
                        {item.opportunity_title}
                      </p>
                      <p className="mt-1 text-xs text-gray-500">
                        {item.company_name || "Company not specified"}
                      </p>
                      <p className="mt-1 max-w-xs text-xs leading-5 text-gray-500">
                        {item.description || "No description available"}
                      </p>
                    </td>

                    <td className="align-top px-4 py-4 text-gray-600">
                      {item.service_category || "Not specified"}
                    </td>

                    <td className="align-top px-4 py-4 text-gray-600">
                      {item.source_platform || "Unknown"}
                    </td>

                    <td className="align-top px-4 py-4">
                      <p className="font-semibold">
                        {item.qualification_score !== null &&
                        item.qualification_score !== undefined
                          ? `${item.qualification_score}/100`
                          : "Pending"}
                      </p>

                      <p className="mt-1 text-xs text-gray-500">
                        AI Score: {item.ai_score ?? "Not analysed"}
                      </p>

                      {item.analysis_status === "completed" && (
                        <span className="mt-1 inline-block rounded-full bg-green-100 px-2 py-1 text-xs text-green-700">
                          AI Analysed
                        </span>
                      )}
                    </td>

                    <td className="align-top px-4 py-4">
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-medium ${getStatusStyle(item.status)}`}
                      >
                        {item.status}
                      </span>
                    </td>

                    <td className="align-top px-4 py-4 text-gray-500">
                      {formatDate(item.discovered_at)}
                    </td>

                    <td className="align-top px-4 py-4">
                      <div className="flex min-w-[170px] flex-col items-start gap-3">
                        {isValidUrl(item.source_url) ? (
                          <a
                            href={item.source_url!}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-semibold text-[#B47B39] hover:underline"
                          >
                            View Opportunity ↗
                          </a>
                        ) : (
                          <span className="text-xs text-gray-400">
                            No link available
                          </span>
                        )}

                        <select
                          value={item.status}
                          onChange={(e) =>
                            updateOpportunityStatus(item.id, e.target.value)
                          }
                          disabled={updatingOpportunityId === item.id}
                          className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs font-medium outline-none focus:border-[#C58A45] disabled:opacity-50"
                        >
                          <option value="discovered">Discovered</option>
                          <option value="qualified">Qualified</option>
                          <option value="applied">Applied</option>
                          <option value="rejected">Rejected</option>
                        </select>

                        {updatingOpportunityId === item.id && (
                          <span className="text-xs text-gray-500">
                            Updating status...
                          </span>
                        )}

                        <button
                          onClick={() => void runAIAnalysis(item.id)}
                          disabled={analyzingOpportunityId === item.id}
                          className="w-full rounded-lg bg-[#171717] px-3 py-2 text-xs font-semibold text-white hover:bg-[#333333] disabled:opacity-50"
                        >
                          {analyzingOpportunityId === item.id
                            ? "Analysing..."
                            : "🤖 Analyse with AI"}
                        </button>

                        {item.analysis_summary && (
                          <p className="max-w-[220px] text-xs leading-5 text-gray-600">
                            {item.analysis_summary}
                          </p>
                        )}

                        {analysisResults[item.id] && (
                          <div className="max-w-[220px] space-y-2 rounded-lg bg-[#F5F4F0] p-3 text-xs">
                            <p className="font-semibold">
                              Recommendation: {analysisResults[item.id].recommendation}
                            </p>
                            <p>
                              <strong>Strengths:</strong>{" "}
                              {analysisResults[item.id].strengths.join(", ") || "None provided"}
                            </p>
                            <p>
                              <strong>Risks:</strong>{" "}
                              {analysisResults[item.id].risks.join(", ") || "None provided"}
                            </p>
                          </div>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}

                {!loading && filteredOpportunities.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-4 py-12 text-center">
                      <p className="font-semibold text-gray-700">
                        No opportunities found.
                      </p>
                      <p className="mt-2 text-sm text-gray-500">
                        Try changing your search or run Global Discovery.
                      </p>
                    </td>
                  </tr>
                )}

                {loading && (
                  <tr>
                    <td colSpan={7} className="px-4 py-12 text-center text-gray-500">
                      Loading opportunities from Supabase...
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* NOTIFICATIONS PANEL */}
        <section className="mb-10 rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
          <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex items-center gap-3">
                <h2 className="text-xl font-bold">Notifications</h2>
                <span className="rounded-full bg-[#C58A45]/10 px-3 py-1 text-sm font-semibold text-[#AD7535]">
                  {unreadCount} unread
                </span>
              </div>
              <p className="mt-1 text-sm text-gray-500">
                Updates from your global opportunity discovery engine.
              </p>
            </div>

            <button
              onClick={() => void loadNotifications()}
              disabled={notificationsLoading}
              className="rounded-lg border border-gray-300 px-4 py-2 text-sm hover:bg-gray-50 disabled:opacity-50"
            >
              {notificationsLoading ? "Loading..." : "Refresh Notifications"}
            </button>
          </div>

          {notificationsLoading ? (
            <p className="py-8 text-center text-sm text-gray-500">
              Loading notifications...
            </p>
          ) : notifications.length === 0 ? (
            <div className="rounded-lg bg-[#F5F4F0] px-4 py-10 text-center">
              <p className="text-3xl">🔔</p>
              <p className="mt-3 font-semibold text-gray-700">
                No notifications yet
              </p>
              <p className="mt-1 text-sm text-gray-500">
                New opportunities will appear here when they are discovered.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-gray-100">
              {notifications.map((notification) => (
                <div
                  key={notification.id}
                  className={`flex flex-col gap-3 py-4 sm:flex-row sm:items-start sm:justify-between ${
                    notification.is_read ? "opacity-70" : ""
                  }`}
                >
                  <div className="flex gap-3">
                    <span className="mt-1 text-xl">
                      {notification.is_read ? "📩" : "🔔"}
                    </span>

                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-semibold text-gray-900">
                          {notification.title}
                        </h3>

                        {!notification.is_read && (
                          <span className="rounded-full bg-green-100 px-2 py-1 text-xs font-medium text-green-700">
                            New
                          </span>
                        )}
                      </div>

                      <p className="mt-1 text-sm leading-6 text-gray-600">
                        {notification.message}
                      </p>

                      <p className="mt-2 text-xs text-gray-400">
                        {new Date(notification.created_at).toLocaleString()}
                      </p>
                    </div>
                  </div>

                  {!notification.is_read && (
                    <button
                      onClick={async () => {
                        try {
                          const response = await fetch(
                            "/api/sales-opportunities/notifications",
                            {
                              method: "PATCH",
                              headers: {
                                "Content-Type": "application/json",
                              },
                              body: JSON.stringify({
                                notificationId: notification.id,
                              }),
                            }
                          );

                          const result = await response.json();

                          if (!response.ok || !result.success) {
                            throw new Error(
                              result.error || "Unable to mark notification as read."
                            );
                          }

                          await loadNotifications();
                        } catch (error) {
                          console.error("Mark as read error:", error);
                          setError("Unable to update notification.");
                        }
                      }}
                      className="whitespace-nowrap rounded-lg border border-gray-300 px-3 py-2 text-xs font-semibold hover:bg-gray-50"
                    >
                      Mark as read
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          {unreadCount > 0 && (
            <div className="mt-5 border-t border-gray-100 pt-4 text-right">
              <button
                onClick={async () => {
                  try {
                    const response = await fetch(
                      "/api/sales-opportunities/notifications",
                      {
                        method: "PATCH",
                        headers: {
                          "Content-Type": "application/json",
                        },
                        body: JSON.stringify({ markAllAsRead: true }),
                      }
                    );

                    const result = await response.json();

                    if (!response.ok || !result.success) {
                      throw new Error(
                        result.error || "Unable to mark all notifications as read."
                      );
                    }

                    await loadNotifications();
                  } catch (error) {
                    console.error("Mark all as read error:", error);
                    setError("Unable to update notifications.");
                  }
                }}
                className="text-sm font-semibold text-[#AD7535] hover:underline"
              >
                Mark all as read
              </button>
            </div>
          )}
        </section>

        {/* SALES MODULES */}
        <section className="mb-5">
          <h2 className="text-xl font-bold">
            Sales Intelligence Modules
          </h2>

          <p className="mt-1 text-sm text-gray-500">
            Your central workspace for discovering and managing opportunities.
          </p>
        </section>

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {modules.map((module) => (
            <div
              key={module.title}
              className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm transition hover:shadow-md"
            >
              <div className="flex items-center justify-between">
                <span className="text-3xl">{module.icon}</span>

                <span className="rounded-full bg-[#F5F4F0] px-3 py-1 text-xs text-gray-600">
                  {module.status}
                </span>
              </div>

              <h3 className="mt-5 text-lg font-bold">
                {module.title}
              </h3>

              <p className="mt-2 text-sm leading-6 text-gray-600">
                {module.description}
              </p>
            </div>
          ))}
        </div>

        {/* FOOTER */}
        <div className="mt-10 rounded-xl border border-[#C58A45]/30 bg-white p-6">
          <h2 className="font-bold">
            GRAPHICOLLINS Global Opportunity Engine
          </h2>

          <p className="mt-2 text-sm leading-6 text-gray-600">
            Opportunities are collected from permitted international sources.
            Review each opportunity before applying or contacting potential clients.
          </p>

          <p className="mt-4 text-sm font-medium text-[#C58A45]">
            {loading
              ? "Checking database..."
              : `${discoveredCount} opportunities currently stored in Supabase`}
          </p>
        </div>
      </div>
    </main>
  );
}
