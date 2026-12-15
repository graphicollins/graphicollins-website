
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase_server";
import { getOpenAIClient } from "@/lib/openai";

export async function POST(request: Request) {
  try {
    const supabase = await createClient();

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

    // Do not generate proposals for clearly unsuitable leads.
    if (opportunity.ai_recommendation === "reject") {
      return NextResponse.json(
        {
          success: false,
          error:
            "This opportunity was rejected by AI qualification. Review its risks before proceeding.",
          recommendation: "reject",
          risks: opportunity.ai_risks || [],
        },
        { status: 422 }
      );
    }

    const openai = getOpenAIClient();

    const prompt = `
You are the senior commercial proposal strategist for GRAPHICOLLINS.

GRAPHICOLLINS is a creative design and digital services studio.
Its positioning is: "Turning ideas into iconic brands."

Your task is to prepare a complete, commercially realistic client proposal
using the opportunity information below.

OPPORTUNITY INFORMATION:
${JSON.stringify(opportunity, null, 2)}

BUSINESS RULES:

1. Assess whether GRAPHICOLLINS can realistically serve this client
from Tanzania, including country restrictions, remote-work eligibility,
client location and any stated geographic limitations.

2. Assess payment feasibility, payment method, payment conditions,
budget information and commercial risks.

3. Do not claim that GRAPHICOLLINS is eligible when the source information
does not establish eligibility.

4. If eligibility, payment feasibility, project requirements or budget
are uncertain, clearly flag them for human review.

5. Determine project scope and specific deliverables from the opportunity.
Do not invent services that are unsupported by the project requirements.

6. Recommend a realistic project timeline in working days.
Include milestones where appropriate.

7. Use USD for international clients and TZS for clients in Tanzania,
unless the opportunity explicitly specifies another budget currency.
Do not invent exchange rates or perform unsupported currency conversions.

8. Pricing must be a recommendation, not a guaranteed commitment.
Consider project complexity, scope, deliverables, budget and commercial
value. If reliable base pricing is unavailable, clearly flag the price
as requiring administrator review. Never fabricate an established
GRAPHICOLLINS price list.

9. Recommend practical payment terms. Do not assume the client has
accepted those terms.

10. Include clear assumptions, exclusions, revision limits where
appropriate, project commencement conditions and terms and conditions.

11. Write a professional, persuasive and complete proposal addressed
to the prospective client.

12. Never approve, send, email or publish the proposal.

Return valid JSON only, using exactly this structure:

{
  "eligibility": {
    "decision": "eligible | ineligible | uncertain",
    "country": "",
    "reason": "",
    "payment_assessment": "",
    "review_flags": []
  },
  "recommendation": "pursue | review | reject",
  "proposal_title": "",
  "client_name": "",
  "company_name": "",
  "client_email": "",
  "currency": "USD | TZS",
  "proposed_price": null,
  "pricing_rationale": "",
  "pricing_requires_review": true,
  "project_scope": "",
  "deliverables": [],
  "timeline_working_days": 0,
  "project_timeline": "",
  "milestones": [
    {
      "name": "",
      "duration_working_days": 0,
      "description": ""
    }
  ],
  "payment_terms": "",
  "assumptions": [],
  "exclusions": [],
  "terms_conditions": "",
  "review_flags": [],
  "proposal_content": ""
}

The proposal_content must contain the complete formatted proposal,
including overview, scope, deliverables, timeline, investment,
payment terms, assumptions, exclusions, terms and next steps.

If the available information is insufficient, use null for unknown
prices and explain what needs verification. Do not invent client
contact information.
`;

    const completion = await openai.chat.completions.create({
      model: "gpt-4.1-mini",
      messages: [
        {
          role: "system",
          content:
            "You are a precise commercial proposal specialist. Return valid JSON only. Never invent verified business facts.",
        },
        {
          role: "user",
          content: prompt,
        },
      ],
      response_format: { type: "json_object" },
      temperature: 0.3,
    });

    const responseText = completion.choices[0]?.message?.content;

    if (!responseText) {
      throw new Error("AI returned an empty proposal.");
    }

    const proposal = JSON.parse(responseText);

    const validDecisions = ["eligible", "ineligible", "uncertain"];
    const validRecommendations = ["pursue", "review", "reject"];

    if (
      !validDecisions.includes(proposal.eligibility?.decision) ||
      !validRecommendations.includes(proposal.recommendation) ||
      !["USD", "TZS"].includes(proposal.currency) ||
      typeof proposal.proposal_content !== "string" ||
      !proposal.proposal_content.trim()
    ) {
      throw new Error("AI returned an invalid proposal structure.");
    }

    const reviewFlags = Array.isArray(proposal.review_flags)
      ? proposal.review_flags
      : [];

    const eligibilityFlags = Array.isArray(
      proposal.eligibility.review_flags
    )
      ? proposal.eligibility.review_flags
      : [];

    const allReviewFlags = [
      ...new Set([...reviewFlags, ...eligibilityFlags]),
    ];

    // Uncertain or rejected opportunities remain review-only.
    const requiresReview =
      proposal.recommendation !== "pursue" ||
      proposal.eligibility.decision !== "eligible" ||
      proposal.pricing_requires_review === true ||
      allReviewFlags.length > 0;

    const { data: savedProposal, error: saveError } = await supabase
      .from("sales_proposals")
      .insert({
        user_id: user.id,
        opportunity_id: opportunity.id,
        proposal_title: proposal.proposal_title || opportunity.opportunity_title,
        client_name: proposal.client_name || opportunity.company_name || "Client to be confirmed",
        company_name: proposal.company_name || opportunity.company_name || null,
        client_email: proposal.client_email || null,
        project_scope: proposal.project_scope || null,
        deliverables: Array.isArray(proposal.deliverables)
          ? proposal.deliverables
          : [],
        project_timeline: proposal.project_timeline || null,
        timeline_working_days:
          Number.isInteger(proposal.timeline_working_days)
            ? proposal.timeline_working_days
            : null,
        project_milestones: Array.isArray(proposal.milestones)
          ? proposal.milestones
          : [],
        proposed_price:
          typeof proposal.proposed_price === "number" &&
          Number.isFinite(proposal.proposed_price)
            ? proposal.proposed_price
            : null,
        currency: proposal.currency,
        payment_terms: proposal.payment_terms || null,
        terms_conditions: proposal.terms_conditions || null,
        pricing_rationale: proposal.pricing_rationale || null,
        eligibility_assessment: proposal.eligibility,
        ai_generation_notes: JSON.stringify({
          recommendation: proposal.recommendation,
          pricing_requires_review: proposal.pricing_requires_review,
          review_flags: allReviewFlags,
          assumptions: proposal.assumptions || [],
          exclusions: proposal.exclusions || [],
        }),
        proposal_content: proposal.proposal_content,
        status: "draft",
        approval_status: "pending_review",
      })
      .select()
      .single();

    if (saveError) {
      console.error("Proposal save error:", saveError);
      throw new Error("AI generated the proposal but it could not be saved.");
    }

    return NextResponse.json({
      success: true,
      message: "AI proposal generated and saved for your review.",
      proposal: savedProposal,
      requiresReview,
      reviewFlags: allReviewFlags,
    });
  } catch (error) {
    console.error("AI proposal generation error:", error);

    return NextResponse.json(
      {
        success: false,
        error:
          error instanceof Error
            ? error.message
            : "Unable to generate proposal.",
      },
      { status: 500 }
    );
  }
}
