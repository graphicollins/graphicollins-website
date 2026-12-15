
"use client";

import { useCallback, useEffect, useState } from "react";

type Opportunity = {
  id: string;
  opportunity_title: string;
  company_name?: string | null;
  company?: string | null;
  ai_recommendation?: string | null;
  qualification_score?: number | null;
};

type Proposal = {
  id: string;
  opportunity_id: string | null;
  proposal_title: string;
  client_name: string;
  company_name: string | null;
  client_email: string | null;
  project_scope: string | null;
  deliverables: string[];
  project_timeline: string | null;
  timeline_working_days?: number | null;
  proposed_price: number | null;
  currency: string;
  payment_terms: string | null;
  proposal_content: string | null;
  terms_conditions?: string | null;
  pricing_rationale?: string | null;
  eligibility_assessment?: {
    decision?: string;
    country?: string;
    reason?: string;
    payment_assessment?: string;
    review_flags?: string[];
  } | null;
  ai_generation_notes?: string | null;
  approval_status: string;
  approved_at?: string | null;
  status: "draft" | "sent" | "accepted" | "rejected";
  created_at: string;
};

const statusColors: Record<string, string> = {
  draft: "bg-gray-100 text-gray-700",
  sent: "bg-blue-100 text-blue-700",
  accepted: "bg-green-100 text-green-700",
  rejected: "bg-red-100 text-red-700",
};

export default function SalesProposalsPage() {
  const [opportunities, setOpportunities] = useState<Opportunity[]>([]);
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [selectedOpportunity, setSelectedOpportunity] = useState("");
  const [selectedProposal, setSelectedProposal] = useState<Proposal | null>(null);
  const [editedContent, setEditedContent] = useState("");
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [approving, setApproving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const [proposalResponse, opportunityResponse] = await Promise.all([
        fetch("/api/sales-proposals", { cache: "no-store" }),
        fetch("/api/sales-opportunities", { cache: "no-store" }),
      ]);

      const proposalData = await proposalResponse.json();

      if (!proposalResponse.ok || !proposalData.success) {
        throw new Error(proposalData.error || "Could not load proposals.");
      }

      setProposals(proposalData.proposals || []);

      if (opportunityResponse.ok) {
        const opportunityData = await opportunityResponse.json();

        setOpportunities(
          opportunityData.opportunities ||
          opportunityData.data ||
          []
        );
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load dashboard data."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function generateProposal() {
    if (!selectedOpportunity) {
      setError("Select a sales opportunity first.");
      return;
    }

    setGenerating(true);
    setError("");
    setMessage("");
    setSelectedProposal(null);

    try {
      const response = await fetch("/api/sales-proposals/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          opportunityId: selectedOpportunity,
        }),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.error || "AI proposal generation failed.");
      }

      setMessage(result.message || "AI proposal generated successfully.");
      await loadData();

      if (result.proposal) {
        setSelectedProposal(result.proposal);
        setEditedContent(result.proposal.proposal_content || "");
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Proposal generation failed."
      );
    } finally {
      setGenerating(false);
    }
  }

  function openProposal(proposal: Proposal) {
    setSelectedProposal(proposal);
    setEditedContent(proposal.proposal_content || "");
    setError("");
    setMessage("");
  }

  async function saveProposal() {
    if (!selectedProposal) return;

    setSaving(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch("/api/sales-proposals", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: selectedProposal.id,
          proposal_content: editedContent,
        }),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.error || "Could not save proposal.");
      }

      setSelectedProposal(result.proposal);
      setEditedContent(result.proposal.proposal_content || "");
      setMessage("Proposal changes saved. Approval is still required.");
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not save proposal."
      );
    } finally {
      setSaving(false);
    }
  }

  async function approveProposal() {
    if (!selectedProposal) return;

    if (
      !window.confirm(
        "Have you reviewed the proposal and confirmed its scope, pricing, eligibility and terms? Approve this proposal?"
      )
    ) {
      return;
    }

    setApproving(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch("/api/sales-proposals", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: selectedProposal.id,
          action: "approve",
        }),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.error || "Could not approve proposal.");
      }

      setSelectedProposal(result.proposal);
      setMessage("Proposal approved. It is now eligible for the separate sending workflow.");
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Approval failed."
      );
    } finally {
      setApproving(false);
    }
  }

  async function deleteProposal(id: string) {
    if (!window.confirm("Delete this proposal permanently?")) return;

    setError("");
    setMessage("");

    try {
      const response = await fetch("/api/sales-proposals", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.error || "Could not delete proposal.");
      }

      if (selectedProposal?.id === id) {
        setSelectedProposal(null);
        setEditedContent("");
      }

      setMessage("Proposal deleted.");
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed.");
    }
  }

  const draftCount = proposals.filter(
    (proposal) => proposal.status === "draft"
  ).length;

  const pendingCount = proposals.filter(
    (proposal) => proposal.approval_status === "pending_review"
  ).length;

  const approvedCount = proposals.filter(
    (proposal) => proposal.approval_status === "approved"
  ).length;

  const sentCount = proposals.filter(
    (proposal) => proposal.status === "sent"
  ).length;

  const eligibility = selectedProposal?.eligibility_assessment;

  let reviewFlags: string[] = [];

  try {
    const notes = selectedProposal?.ai_generation_notes
      ? JSON.parse(selectedProposal.ai_generation_notes)
      : {};

    reviewFlags = [
      ...(notes.review_flags || []),
      ...(eligibility?.review_flags || []),
    ];

    reviewFlags = [...new Set(reviewFlags)];
  } catch {
    reviewFlags = eligibility?.review_flags || [];
  }

  return (
    <main className="min-h-screen bg-[#F5F4F0] px-4 py-8 text-[#171717] sm:px-8 lg:px-12">
      <div className="mx-auto max-w-7xl">

        <a
          href="/admin/sales-intelligence"
          className="mb-7 inline-flex rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium hover:bg-gray-50"
        >
          ← Back to AI Sales Intelligence
        </a>

        <header className="mb-8">
          <p className="mb-2 text-xs font-bold uppercase tracking-[0.2em] text-[#C58A45]">
            GRAPHICOLLINS ADMINISTRATION
          </p>

          <h1 className="text-3xl font-bold sm:text-4xl">
            AI Proposal Studio
          </h1>

          <p className="mt-2 max-w-2xl text-sm text-gray-600">
            Analyse opportunities, generate complete client proposals,
            review commercial recommendations and control approval.
          </p>
        </header>

        {(error || message) && (
          <div
            role={error ? "alert" : "status"}
            className={`mb-6 rounded-lg border p-4 text-sm ${
              error
                ? "border-red-200 bg-red-50 text-red-700"
                : "border-green-200 bg-green-50 text-green-700"
            }`}
          >
            {error || message}
          </div>
        )}

        <section className="mb-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
          {[
            { label: "Total Proposals", value: proposals.length },
            { label: "Drafts", value: draftCount },
            { label: "Pending Review", value: pendingCount },
            { label: "Approved", value: approvedCount },
          ].map((item) => (
            <div
              key={item.label}
              className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm"
            >
              <p className="text-sm text-gray-500">{item.label}</p>
              <p className="mt-2 text-3xl font-bold">{item.value}</p>
            </div>
          ))}
        </section>

        <section className="mb-8 rounded-2xl border border-gray-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="mb-6">
            <p className="text-xs font-bold uppercase tracking-wider text-[#C58A45]">
              AI GENERATION ENGINE
            </p>
            <h2 className="mt-2 text-xl font-bold">
              Generate a client proposal
            </h2>
            <p className="mt-2 text-sm text-gray-500">
              Select an opportunity already discovered by your AI Sales
              Intelligence system. AI will prepare the proposal and save it
              automatically for your review.
            </p>
          </div>

          <div className="flex flex-col gap-4 md:flex-row">
            <select
              value={selectedOpportunity}
              onChange={(event) => setSelectedOpportunity(event.target.value)}
              className="min-w-0 flex-1 rounded-lg border border-gray-300 bg-white p-3 text-sm outline-none focus:border-[#C58A45]"
            >
              <option value="">Select a sales opportunity</option>
              {opportunities.map((opportunity) => (
                <option key={opportunity.id} value={opportunity.id}>
                  {opportunity.opportunity_title}
                  {opportunity.company_name
                    ? ` — ${opportunity.company_name}`
                    : ""}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={generateProposal}
              disabled={generating || loading || !selectedOpportunity}
              className="rounded-lg bg-black px-7 py-3 text-sm font-semibold text-white hover:bg-[#C58A45] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {generating ? "Generating proposal..." : "✦ Generate AI Proposal"}
            </button>
          </div>

          {opportunities.length === 0 && !loading && (
            <p className="mt-4 text-sm text-amber-700">
              No opportunities are currently available. Discover leads in AI
              Sales Intelligence first.
            </p>
          )}

          <p className="mt-4 text-xs text-gray-400">
            AI output is a recommendation, not a confirmed commercial offer.
            Generated proposals remain unapproved until you approve them.
          </p>
        </section>

        {selectedProposal && (
          <section className="mb-8 rounded-2xl border border-gray-200 bg-white p-6 shadow-sm sm:p-8">
            <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#C58A45]">
                  PROPOSAL REVIEW WORKSPACE
                </p>
                <h2 className="mt-2 text-xl font-bold">
                  {selectedProposal.proposal_title}
                </h2>
                <p className="mt-1 text-sm text-gray-500">
                  {selectedProposal.client_name}
                  {selectedProposal.company_name
                    ? ` · ${selectedProposal.company_name}`
                    : ""}
                </p>
              </div>

              <span
                className={`w-fit rounded-full px-3 py-2 text-xs font-semibold ${
                  selectedProposal.approval_status === "approved"
                    ? "bg-green-100 text-green-800"
                    : "bg-amber-100 text-amber-800"
                }`}
              >
                {selectedProposal.approval_status === "approved"
                  ? "Approved"
                  : "Pending review"}
              </span>
            </div>

            <div className="mb-6 grid gap-4 md:grid-cols-2">
              <div className="rounded-xl bg-[#F8F7F4] p-4">
                <p className="text-xs font-semibold uppercase text-gray-500">
                  Eligibility assessment
                </p>
                <p className="mt-2 font-semibold capitalize">
                  {eligibility?.decision || "Not available"}
                </p>
                <p className="mt-1 text-sm text-gray-600">
                  {eligibility?.country || "Country not confirmed"}
                </p>
                <p className="mt-2 text-sm text-gray-600">
                  {eligibility?.reason || "No eligibility explanation available."}
                </p>
              </div>

              <div className="rounded-xl bg-[#F8F7F4] p-4">
                <p className="text-xs font-semibold uppercase text-gray-500">
                  Recommended investment
                </p>
                <p className="mt-2 text-2xl font-bold">
                  {selectedProposal.proposed_price !== null
                    ? `${selectedProposal.currency} ${Number(
                        selectedProposal.proposed_price
                      ).toLocaleString()}`
                    : "Price requires review"}
                </p>
                <p className="mt-2 text-sm text-gray-600">
                  {selectedProposal.pricing_rationale ||
                    "No pricing rationale provided."}
                </p>
              </div>

              <div className="rounded-xl bg-[#F8F7F4] p-4">
                <p className="text-xs font-semibold uppercase text-gray-500">
                  Project timeline
                </p>
                <p className="mt-2 font-semibold">
                  {selectedProposal.project_timeline || "Not specified"}
                </p>
                <p className="mt-1 text-sm text-gray-600">
                  {selectedProposal.timeline_working_days
                    ? `${selectedProposal.timeline_working_days} working days`
                    : "Working days not specified"}
                </p>
              </div>

              <div className="rounded-xl bg-[#F8F7F4] p-4">
                <p className="text-xs font-semibold uppercase text-gray-500">
                  Payment assessment
                </p>
                <p className="mt-2 text-sm text-gray-700">
                  {eligibility?.payment_assessment || "Requires review"}
                </p>
              </div>
            </div>

            {reviewFlags.length > 0 && (
              <div className="mb-6 rounded-xl border border-amber-200 bg-amber-50 p-4">
                <h3 className="font-semibold text-amber-900">
                  Items requiring your attention
                </h3>
                <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-amber-800">
                  {reviewFlags.map((flag, index) => (
                    <li key={`${index}-${flag}`}>{flag}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="mb-6">
              <h3 className="mb-3 font-bold">Project scope</h3>
              <p className="whitespace-pre-wrap text-sm leading-6 text-gray-700">
                {selectedProposal.project_scope || "Not specified"}
              </p>
            </div>

            <div className="mb-6">
              <h3 className="mb-3 font-bold">Deliverables</h3>
              <ul className="list-disc space-y-2 pl-5 text-sm text-gray-700">
                {(selectedProposal.deliverables || []).map((item, index) => (
                  <li key={`${index}-${item}`}>{item}</li>
                ))}
              </ul>
            </div>

            <div className="mb-6">
              <h3 className="mb-3 font-bold">Payment terms</h3>
              <p className="whitespace-pre-wrap text-sm text-gray-700">
                {selectedProposal.payment_terms || "Not specified"}
              </p>
            </div>

            <div className="mb-6">
              <label
                htmlFor="proposal-content"
                className="mb-3 block font-bold"
              >
                Complete proposal document
              </label>
              <textarea
                id="proposal-content"
                rows={22}
                value={editedContent}
                onChange={(event) => setEditedContent(event.target.value)}
                disabled={selectedProposal.status !== "draft"}
                className="w-full rounded-xl border border-gray-300 p-4 text-sm leading-7 outline-none focus:border-[#C58A45] disabled:bg-gray-100"
              />
              <p className="mt-2 text-xs text-gray-400">
                Review and edit the proposal before approving it. Editing is
                available while the proposal remains a draft.
              </p>
            </div>

            {selectedProposal.status === "draft" && (
              <div className="flex flex-col gap-3 border-t border-gray-100 pt-6 sm:flex-row">
                <button
                  type="button"
                  onClick={saveProposal}
                  disabled={saving || approving}
                  className="rounded-lg border border-gray-300 px-6 py-3 text-sm font-semibold hover:bg-gray-50 disabled:opacity-50"
                >
                  {saving ? "Saving..." : "Save Changes"}
                </button>

                <button
                  type="button"
                  onClick={approveProposal}
                  disabled={
                    saving ||
                    approving ||
                    !editedContent.trim() ||
                    selectedProposal.approval_status === "approved"
                  }
                  className="rounded-lg bg-black px-6 py-3 text-sm font-semibold text-white hover:bg-[#C58A45] disabled:opacity-50"
                >
                  {approving
                    ? "Approving..."
                    : selectedProposal.approval_status === "approved"
                      ? "Already Approved"
                      : "Approve Proposal"}
                </button>
              </div>
            )}

            {selectedProposal.approval_status === "approved" && (
              <p className="mt-4 rounded-lg bg-green-50 p-4 text-sm text-green-800">
                This proposal has been approved. It is ready for the separate
                client-sending workflow. No email has been sent.
              </p>
            )}
          </section>
        )}

        <section className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="mb-6 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-xl font-bold">Saved Proposals</h2>
              <p className="mt-1 text-sm text-gray-500">
                Review, manage and track your generated proposals.
              </p>
            </div>

            <button
              type="button"
              onClick={loadData}
              className="rounded-lg border border-gray-300 px-4 py-2 text-sm hover:bg-gray-50"
            >
              Refresh
            </button>
          </div>

          {loading ? (
            <p className="py-10 text-center text-sm text-gray-500">
              Loading proposals...
            </p>
          ) : proposals.length === 0 ? (
            <div className="rounded-xl border border-dashed border-gray-300 px-5 py-12 text-center">
              <h3 className="font-semibold">No proposals generated yet</h3>
              <p className="mt-2 text-sm text-gray-500">
                Select an opportunity above to generate your first AI proposal.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[800px] text-left text-sm">
                <thead>
                  <tr className="border-b border-gray-200 text-xs uppercase tracking-wide text-gray-500">
                    <th className="px-3 py-4">Proposal</th>
                    <th className="px-3 py-4">Client</th>
                    <th className="px-3 py-4">Investment</th>
                    <th className="px-3 py-4">Approval</th>
                    <th className="px-3 py-4">Status</th>
                    <th className="px-3 py-4">Actions</th>
                  </tr>
                </thead>

                <tbody>
                  {proposals.map((proposal) => (
                    <tr
                      key={proposal.id}
                      className="border-b border-gray-100 last:border-0"
                    >
                      <td className="px-3 py-4 font-semibold">
                        {proposal.proposal_title}
                      </td>

                      <td className="px-3 py-4">
                        {proposal.client_name}
                      </td>

                      <td className="px-3 py-4 font-medium">
                        {proposal.proposed_price !== null
                          ? `${proposal.currency} ${Number(
                              proposal.proposed_price
                            ).toLocaleString()}`
                          : "Requires review"}
                      </td>

                      <td className="px-3 py-4">
                        <span
                          className={`rounded-full px-3 py-1 text-xs font-semibold ${
                            proposal.approval_status === "approved"
                              ? "bg-green-100 text-green-800"
                              : "bg-amber-100 text-amber-800"
                          }`}
                        >
                          {proposal.approval_status || "pending_review"}
                        </span>
                      </td>

                      <td className="px-3 py-4">
                        <span
                          className={`rounded-full px-3 py-1 text-xs font-semibold ${
                            statusColors[proposal.status] ||
                            "bg-gray-100 text-gray-700"
                          }`}
                        >
                          {proposal.status}
                        </span>
                      </td>

                      <td className="px-3 py-4">
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => openProposal(proposal)}
                            className="rounded-md border border-gray-300 px-3 py-2 text-xs font-medium hover:bg-gray-50"
                          >
                            Review
                          </button>

                          <button
                            type="button"
                            onClick={() => deleteProposal(proposal.id)}
                            className="rounded-md border border-red-200 px-3 py-2 text-xs font-medium text-red-600 hover:bg-red-50"
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="mt-5 text-xs text-gray-400">
            {sentCount} proposal(s) marked as sent.
          </div>
        </section>

        <footer className="py-8 text-center text-xs text-gray-400">
          © 2026 GRAPHICOLLINS · Turning ideas into iconic brands.
        </footer>
      </div>
    </main>
  );
}
