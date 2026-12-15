
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase_server";

const allowedStatuses = [
  "draft",
  "sent",
  "accepted",
  "rejected",
] as const;

type ProposalStatus = (typeof allowedStatuses)[number];

async function getAuthenticatedClient() {
  const supabase = await createClient();

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return { supabase, user: null };
  }

  return { supabase, user };
}

// GET: Retrieve authenticated user's proposals
export async function GET() {
  try {
    const { supabase, user } = await getAuthenticatedClient();

    if (!user) {
      return NextResponse.json(
        { success: false, error: "Unauthorized." },
        { status: 401 }
      );
    }

    const { data, error } = await supabase
      .from("sales_proposals")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Fetch proposals error:", error);

      return NextResponse.json(
        { success: false, error: "Could not retrieve proposals." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      proposals: data,
    });
  } catch (error) {
    console.error("GET proposals error:", error);

    return NextResponse.json(
      { success: false, error: "Internal server error." },
      { status: 500 }
    );
  }
}

// POST: Create a proposal as an unapproved draft
export async function POST(request: Request) {
  try {
    const { supabase, user } = await getAuthenticatedClient();

    if (!user) {
      return NextResponse.json(
        { success: false, error: "Unauthorized." },
        { status: 401 }
      );
    }

    const body = await request.json();

    const {
      opportunity_id,
      proposal_title,
      client_name,
      company_name,
      client_email,
      project_scope,
      deliverables,
      project_timeline,
      proposed_price,
      currency,
      payment_terms,
      proposal_content,
    } = body;

    if (
      typeof proposal_title !== "string" ||
      !proposal_title.trim() ||
      typeof client_name !== "string" ||
      !client_name.trim()
    ) {
      return NextResponse.json(
        {
          success: false,
          error: "Proposal title and client name are required.",
        },
        { status: 400 }
      );
    }

    if (
      opportunity_id !== undefined &&
      opportunity_id !== null &&
      typeof opportunity_id !== "string"
    ) {
      return NextResponse.json(
        { success: false, error: "Invalid opportunity ID." },
        { status: 400 }
      );
    }

    if (
      proposed_price !== undefined &&
      proposed_price !== null &&
      (typeof proposed_price !== "number" ||
        !Number.isFinite(proposed_price) ||
        proposed_price < 0)
    ) {
      return NextResponse.json(
        { success: false, error: "Invalid proposed price." },
        { status: 400 }
      );
    }

    if (
      deliverables !== undefined &&
      !Array.isArray(deliverables)
    ) {
      return NextResponse.json(
        { success: false, error: "Deliverables must be an array." },
        { status: 400 }
      );
    }

    const selectedCurrency = currency || "USD";

    if (!["USD", "TZS"].includes(selectedCurrency)) {
      return NextResponse.json(
        { success: false, error: "Unsupported proposal currency." },
        { status: 400 }
      );
    }

    const { data, error } = await supabase
      .from("sales_proposals")
      .insert({
        user_id: user.id,
        opportunity_id: opportunity_id || null,
        proposal_title: proposal_title.trim(),
        client_name: client_name.trim(),
        company_name: company_name || null,
        client_email: client_email || null,
        project_scope: project_scope || null,
        deliverables: deliverables || [],
        project_timeline: project_timeline || null,
        proposed_price: proposed_price ?? null,
        currency: selectedCurrency,
        payment_terms: payment_terms || null,
        proposal_content: proposal_content || null,
        status: "draft",
        approval_status: "pending_review",
      })
      .select("*")
      .single();

    if (error) {
      console.error("Create proposal error:", error);

      return NextResponse.json(
        { success: false, error: "Could not create proposal." },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        success: true,
        message: "Proposal created as an unapproved draft.",
        proposal: data,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST proposal error:", error);

    return NextResponse.json(
      { success: false, error: "Internal server error." },
      { status: 500 }
    );
  }
}

// PATCH: Approve, edit or update proposal status
export async function PATCH(request: Request) {
  try {
    const { supabase, user } = await getAuthenticatedClient();

    if (!user) {
      return NextResponse.json(
        { success: false, error: "Unauthorized." },
        { status: 401 }
      );
    }

    const body = await request.json();
    const { id, action, ...fields } = body;

    if (typeof id !== "string" || !id.trim()) {
      return NextResponse.json(
        { success: false, error: "A valid proposal ID is required." },
        { status: 400 }
      );
    }

    // Retrieve the existing proposal owned by this user.
    const { data: existing, error: fetchError } = await supabase
      .from("sales_proposals")
      .select("*")
      .eq("id", id)
      .eq("user_id", user.id)
      .single();

    if (fetchError || !existing) {
      return NextResponse.json(
        { success: false, error: "Proposal not found." },
        { status: 404 }
      );
    }

    // APPROVAL: This action must be explicitly requested.
    if (action === "approve") {
      if (Object.keys(fields).length > 0) {
        return NextResponse.json(
          {
            success: false,
            error: "Approval must be submitted as a separate action.",
          },
          { status: 400 }
        );
      }

      if (!existing.proposal_content?.trim()) {
        return NextResponse.json(
          {
            success: false,
            error: "A proposal document is required before approval.",
          },
          { status: 400 }
        );
      }

      if (existing.status !== "draft") {
        return NextResponse.json(
          {
            success: false,
            error: "Only draft proposals can be approved.",
          },
          { status: 409 }
        );
      }

      const { data, error } = await supabase
        .from("sales_proposals")
        .update({
          approval_status: "approved",
          approved_at: new Date().toISOString(),
          approved_by: user.id,
          updated_at: new Date().toISOString(),
        })
        .eq("id", id)
        .eq("user_id", user.id)
        .select("*")
        .single();

      if (error || !data) {
        console.error("Approve proposal error:", error);

        return NextResponse.json(
          { success: false, error: "Could not approve proposal." },
          { status: 500 }
        );
      }

      return NextResponse.json({
        success: true,
        message: "Proposal approved successfully.",
        proposal: data,
      });
    }

    // Only explicitly allowed proposal fields can be edited.
    const allowedFields = [
      "proposal_title",
      "client_name",
      "company_name",
      "client_email",
      "project_scope",
      "deliverables",
      "project_timeline",
      "timeline_working_days",
      "project_milestones",
      "proposed_price",
      "currency",
      "payment_terms",
      "terms_conditions",
      "pricing_rationale",
      "eligibility_assessment",
      "ai_generation_notes",
      "proposal_content",
      "status",
    ];

    const updates: Record<string, unknown> = {};

    for (const field of allowedFields) {
      if (Object.prototype.hasOwnProperty.call(fields, field)) {
        updates[field] = fields[field];
      }
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json(
        { success: false, error: "No valid fields provided." },
        { status: 400 }
      );
    }

    // Validate status changes.
    if (
      updates.status !== undefined &&
      !allowedStatuses.includes(updates.status as ProposalStatus)
    ) {
      return NextResponse.json(
        { success: false, error: "Invalid proposal status." },
        { status: 400 }
      );
    }

    // A proposal cannot be sent until approved.
    if (
      updates.status === "sent" &&
      existing.approval_status !== "approved"
    ) {
      return NextResponse.json(
        {
          success: false,
          error: "This proposal must be approved before it can be marked as sent.",
        },
        { status: 403 }
      );
    }

    // Accepted or rejected client responses require a sent proposal.
    if (
      ["accepted", "rejected"].includes(String(updates.status)) &&
      existing.status !== "sent"
    ) {
      return NextResponse.json(
        {
          success: false,
          error: "Only a sent proposal can be marked accepted or rejected.",
        },
        { status: 409 }
      );
    }

    if (
      updates.proposed_price !== undefined &&
      updates.proposed_price !== null &&
      (typeof updates.proposed_price !== "number" ||
        !Number.isFinite(updates.proposed_price) ||
        updates.proposed_price < 0)
    ) {
      return NextResponse.json(
        { success: false, error: "Invalid proposed price." },
        { status: 400 }
      );
    }

    if (
      updates.deliverables !== undefined &&
      !Array.isArray(updates.deliverables)
    ) {
      return NextResponse.json(
        { success: false, error: "Deliverables must be an array." },
        { status: 400 }
      );
    }

    if (
      updates.currency !== undefined &&
      !["USD", "TZS"].includes(String(updates.currency))
    ) {
      return NextResponse.json(
        { success: false, error: "Unsupported proposal currency." },
        { status: 400 }
      );
    }

    // Any substantive edit invalidates previous approval.
    const hasContentChanges = Object.keys(updates).some(
      (field) => field !== "status"
    );

    if (hasContentChanges) {
      if (existing.status !== "draft") {
        return NextResponse.json(
          {
            success: false,
            error: "Only draft proposals can be edited. Create a new draft for further changes.",
          },
          { status: 409 }
        );
      }

      updates.approval_status = "pending_review";
      updates.approved_at = null;
      updates.approved_by = null;
    }

    updates.updated_at = new Date().toISOString();

    const { data, error } = await supabase
      .from("sales_proposals")
      .update(updates)
      .eq("id", id)
      .eq("user_id", user.id)
      .select("*")
      .single();

    if (error || !data) {
      console.error("Update proposal error:", error);

      return NextResponse.json(
        { success: false, error: "Could not update proposal." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Proposal updated successfully.",
      proposal: data,
    });
  } catch (error) {
    console.error("PATCH proposal error:", error);

    return NextResponse.json(
      { success: false, error: "Internal server error." },
      { status: 500 }
    );
  }
}

// DELETE: Delete a proposal
export async function DELETE(request: Request) {
  try {
    const { supabase, user } = await getAuthenticatedClient();

    if (!user) {
      return NextResponse.json(
        { success: false, error: "Unauthorized." },
        { status: 401 }
      );
    }

    const { id } = await request.json();

    if (typeof id !== "string" || !id.trim()) {
      return NextResponse.json(
        { success: false, error: "A valid proposal ID is required." },
        { status: 400 }
      );
    }

    const { data, error } = await supabase
      .from("sales_proposals")
      .delete()
      .eq("id", id)
      .eq("user_id", user.id)
      .select("id")
      .single();

    if (error || !data) {
      console.error("Delete proposal error:", error);

      return NextResponse.json(
        { success: false, error: "Could not delete proposal." },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Proposal deleted successfully.",
    });
  } catch (error) {
    console.error("DELETE proposal error:", error);

    return NextResponse.json(
      { success: false, error: "Internal server error." },
      { status: 500 }
    );
  }
}
