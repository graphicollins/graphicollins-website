
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase_server";
import { analyzeOpportunity } from "@/lib/ai-opportunity-analysis";

export async function POST(request: Request) {
  try {
    const supabase = await createClient();

    // 1. Verify authenticated user
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { success: false, error: "Unauthorized. Please log in." },
        { status: 401 }
      );
    }

    // 2. Validate opportunity ID
    const body = await request.json();
    const opportunityId = body.opportunityId;

    if (
      typeof opportunityId !== "string" ||
      !opportunityId.trim()
    ) {
      return NextResponse.json(
        { success: false, error: "A valid opportunity ID is required." },
        { status: 400 }
      );
    }

    // 3. Retrieve opportunity
    const { data: opportunity, error: fetchError } = await supabase
      .from("sales_opportunities")
      .select("*")
      .eq("id", opportunityId)
      .single();

    if (fetchError || !opportunity) {
      return NextResponse.json(
        { success: false, error: "Opportunity not found." },
        { status: 404 }
      );
    }

    // 4. Run AI analysis
    let aiResult;

    try {
      aiResult = await analyzeOpportunity({
        opportunity_title: opportunity.opportunity_title,
        description: opportunity.description || "",
        service_category: opportunity.service_category,
        payment_type: opportunity.payment_type,
        work_arrangement: opportunity.work_arrangement,
        location_eligibility: opportunity.location_eligibility,
        budget_min: opportunity.budget_min,
        budget_max: opportunity.budget_max,
        budget_currency: opportunity.budget_currency,
        application_deadline: opportunity.application_deadline,
      });
    } catch (aiError) {
      console.error("AI analysis failed:", aiError);

      await supabase
        .from("sales_opportunities")
        .update({ analysis_status: "failed" })
        .eq("id", opportunityId);

      return NextResponse.json(
        {
          success: false,
          error: "AI analysis failed. Check OpenAI configuration and server logs.",
        },
        { status: 502 }
      );
    }

    // 5. Calculate qualification score
    const ruleScore = opportunity.rule_score ?? 0;

    const qualificationScore = Math.round(
      ruleScore * 0.5 + aiResult.ai_score * 0.5
    );

    // 6. Prepare persistent AI results
    const recommendation = aiResult.recommendation || "";
    const strengths = aiResult.strengths || [];
    const risks = aiResult.risks || [];
    const aiReasons = aiResult.qualification_reasons || [];

    const existingReasons = opportunity.qualification_reasons || [];

    const qualificationReasons = [
      ...existingReasons.filter(
        (reason: string) =>
          !reason.startsWith("AI recommendation:")
      ),
      `AI recommendation: ${recommendation}`,
      ...aiReasons,
    ];

    // 7. Save complete analysis to Supabase
    const { data: updatedOpportunity, error: updateError } =
      await supabase
        .from("sales_opportunities")
        .update({
          ai_score: aiResult.ai_score,
          qualification_score: qualificationScore,
          qualification_reasons: qualificationReasons,
          analysis_summary: aiResult.analysis_summary,
          ai_recommendation: recommendation,
          ai_strengths: strengths,
          ai_risks: risks,
          analysis_status: "completed",
          ai_analyzed_at: new Date().toISOString(),
        })
        .eq("id", opportunityId)
        .select()
        .single();

    if (updateError) {
      console.error("Analysis save error:", updateError);

      return NextResponse.json(
        {
          success: false,
          error: "AI analysis completed but could not be saved.",
        },
        { status: 500 }
      );
    }

    // 8. Return saved analysis
    return NextResponse.json({
      success: true,
      message: "Opportunity analysed and saved successfully.",
      opportunity: updatedOpportunity,
      analysis: {
        ai_score: aiResult.ai_score,
        qualification_score: qualificationScore,
        recommendation,
        analysis_summary: aiResult.analysis_summary,
        strengths,
        risks,
        qualification_reasons: aiReasons,
      },
    });
  } catch (error) {
    console.error("Opportunity analysis API error:", error);

    return NextResponse.json(
      {
        success: false,
        error: "Internal server error while analysing opportunity.",
      },
      { status: 500 }
    );
  }
}
