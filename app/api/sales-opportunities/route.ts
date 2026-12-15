
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase_server";

const allowedStatuses = [
  "discovered",
  "qualified",
  "applied",
  "rejected",
] as const;

type OpportunityStatus = (typeof allowedStatuses)[number];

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

// GET: Retrieve discovered sales opportunities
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
      .from("sales_opportunities")
      .select("*")
      .order("discovered_at", { ascending: false });

    if (error) {
      console.error("Fetch opportunities error:", error);

      return NextResponse.json(
        {
          success: false,
          error: "Could not retrieve sales opportunities.",
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      opportunities: data ?? [],
      total: data?.length ?? 0,
    });
  } catch (error) {
    console.error("GET opportunities error:", error);

    return NextResponse.json(
      { success: false, error: "Internal server error." },
      { status: 500 }
    );
  }
}

// PATCH: Update opportunity status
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
    const { id, status } = body;

    if (typeof id !== "string" || !id.trim()) {
      return NextResponse.json(
        { success: false, error: "A valid opportunity ID is required." },
        { status: 400 }
      );
    }

    if (
      !allowedStatuses.includes(status as OpportunityStatus)
    ) {
      return NextResponse.json(
        { success: false, error: "Invalid opportunity status." },
        { status: 400 }
      );
    }

    const { data, error } = await supabase
      .from("sales_opportunities")
      .update({ status })
      .eq("id", id)
      .select("*")
      .single();

    if (error || !data) {
      console.error("Update opportunity error:", error);

      return NextResponse.json(
        {
          success: false,
          error: "Could not update opportunity.",
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Opportunity status updated.",
      opportunity: data,
    });
  } catch (error) {
    console.error("PATCH opportunity error:", error);

    return NextResponse.json(
      { success: false, error: "Internal server error." },
      { status: 500 }
    );
  }
}
