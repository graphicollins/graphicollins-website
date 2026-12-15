
import { getOpenAIClient } from "@/lib/openai";

export type OpportunityAnalysisInput = {
  opportunity_title: string;
  description: string;
  service_category?: string | null;
  payment_type?: string | null;
  work_arrangement?: string | null;
  location_eligibility?: string | null;
  budget_min?: number | null;
  budget_max?: number | null;
  budget_currency?: string | null;
  application_deadline?: string | null;
};

export type OpportunityAnalysisResult = {
  ai_score: number;
  recommendation: "pursue" | "review" | "reject";
  analysis_summary: string;
  strengths: string[];
  risks: string[];
  qualification_reasons: string[];
};

function getOpportunityText(
  opportunity: OpportunityAnalysisInput
): string {
  return [
    opportunity.opportunity_title,
    opportunity.description,
    opportunity.work_arrangement,
    opportunity.location_eligibility,
  ]
    .filter(Boolean)
    .join(" ")
    .replace(/\s+/g, " ")
    .toLowerCase();
}

const COUNTRY_PATTERN =
  "(?:u\\.?s\\.?a?\\.?|united states|u\\.?k\\.?|united kingdom|canada|australia|new zealand|germany|france|netherlands|ireland|singapore)";

function explicitlyExcludesTanzania(
  text: string
): boolean {
  const patterns = [
    /\b(?:not accepting|excluding|excluded|ineligible|not eligible)\b.{0,70}\btanzania\b/i,

    /\btanzania\b.{0,70}\b(?:not eligible|not accepted|excluded|ineligible)\b/i,

    new RegExp(
      `\\b(?:must|required to)\\s+(?:be\\s+)?(?:based|located|resident|reside|live)\\s+in\\s+(?:the\\s+)?${COUNTRY_PATTERN}\\b`,
      "i"
    ),

    new RegExp(
      `\\b(?:only|exclusively)\\s+(?:accepting\\s+)?(?:applicants|candidates|contractors|residents)\\s+(?:from|in|based in)\\s+(?:the\\s+)?${COUNTRY_PATTERN}\\b`,
      "i"
    ),

    new RegExp(
      `\\b${COUNTRY_PATTERN}[\\s-]+(?:based|only)\\s+(?:applicants|candidates|contractors|residents|roles|positions)\\b`,
      "i"
    ),

    new RegExp(
      `\\b${COUNTRY_PATTERN}\\s+(?:residents|applicants|candidates|contractors)\\s+only\\b`,
      "i"
    ),

    new RegExp(
      `\\b(?:remote|work|hiring|applicants|candidates)\\s+(?:in|from|within|only in|restricted to)\\s+(?:the\\s+)?${COUNTRY_PATTERN}\\s+only\\b`,
      "i"
    ),

    new RegExp(
      `\\b(?:only|restricted to|limited to)\\s+(?:the\\s+)?${COUNTRY_PATTERN}\\b`,
      "i"
    ),
  ];

  return patterns.some((pattern) =>
    pattern.test(text)
  );
}

function hasExplicitGlobalEligibility(
  text: string
): boolean {
  return [
    /\bworldwide\b/i,
    /\bwork from anywhere\b/i,
    /\banywhere in the world\b/i,
    /\bopen to all countries\b/i,
    /\bglobally eligible\b/i,
    /\bremote globally\b/i,
    /\b(?:applicants|contractors|candidates)\s+from\s+any\s+country\b/i,
    /\b(?:tanzania|east africa)\s+(?:eligible|accepted|welcome)\b/i,
  ].some((pattern) => pattern.test(text));
}

function hasUnclearLocationRules(
  text: string
): boolean {
  const remote =
    /\bremote\b|\bdistributed\b/i.test(text);

  return (
    remote &&
    !hasExplicitGlobalEligibility(text) &&
    !/\b(?:tanzania-based applicants accepted|open to applicants from tanzania)\b/i.test(
      text
    )
  );
}

function validateAnalysis(
  result: unknown
): OpportunityAnalysisResult {
  if (
    !result ||
    typeof result !== "object"
  ) {
    throw new Error(
      "OpenAI returned an invalid opportunity analysis."
    );
  }

  const data = result as Record<
    string,
    unknown
  >;

  if (
    typeof data.ai_score !== "number" ||
    !Number.isFinite(data.ai_score) ||
    !["pursue", "review", "reject"].includes(
      String(data.recommendation)
    ) ||
    typeof data.analysis_summary !== "string" ||
    !Array.isArray(data.strengths) ||
    !Array.isArray(data.risks) ||
    !Array.isArray(data.qualification_reasons) ||
    !data.strengths.every(
      (item) => typeof item === "string"
    ) ||
    !data.risks.every(
      (item) => typeof item === "string"
    ) ||
    !data.qualification_reasons.every(
      (item) => typeof item === "string"
    )
  ) {
    throw new Error(
      "OpenAI returned an invalid opportunity analysis."
    );
  }

  return {
    ai_score: Math.max(
      0,
      Math.min(
        100,
        Math.round(data.ai_score)
      )
    ),
    recommendation:
      data.recommendation as
        | "pursue"
        | "review"
        | "reject",
    analysis_summary:
      data.analysis_summary,
    strengths: data.strengths as string[],
    risks: data.risks as string[],
    qualification_reasons:
      data.qualification_reasons as string[],
  };
}

export async function analyzeOpportunity(
  opportunity: OpportunityAnalysisInput
): Promise<OpportunityAnalysisResult> {
  const text = getOpportunityText(opportunity);

  // Reject clearly incompatible geographic restrictions
  // without spending OpenAI API credits.
  if (explicitlyExcludesTanzania(text)) {
    return {
      ai_score: 5,
      recommendation: "reject",
      analysis_summary:
        "The opportunity contains a geographic eligibility restriction incompatible with GRAPHICOLLINS operating from Tanzania.",
      strengths: [],
      risks: [
        "The opportunity appears restricted to applicants based outside Tanzania.",
        "GRAPHICOLLINS may not satisfy the stated geographic requirements.",
      ],
      qualification_reasons: [
        "Tanzania eligibility restriction detected.",
        "Opportunity rejected from automatic pursuit.",
      ],
    };
  }

  const openai = getOpenAIClient();

  const response =
    await openai.chat.completions.create({
      model: "gpt-4.1-mini",
      response_format: {
        type: "json_object",
      },
      temperature: 0.2,
      messages: [
        {
          role: "system",
          content: `
You are the AI sales qualification analyst
for GRAPHICOLLINS, a creative design and
digital services studio operating from Tanzania.

GRAPHICOLLINS SERVICES:
- Graphic design
- Logo and brand identity design
- Marketing and advertising design
- Social media graphics
- UI/UX design
- Website design and development
- Motion graphics and visual content
- Related digital creative services

LOCATION ELIGIBILITY:
1. Tanzania is the studio's operating country.
2. Reject opportunities explicitly excluding Tanzania.
3. Reject roles requiring physical residence in
   another country.
4. Remote does NOT automatically mean worldwide.
5. A foreign client's location alone is NOT a restriction.
6. Prioritize opportunities explicitly accepting
   international providers or worldwide applicants.
7. Unclear eligibility must receive REVIEW.
8. Distinguish freelance client projects from
   employment positions with residency requirements.
9. If evidence is insufficient, do not claim eligibility.

SERVICE COMPATIBILITY:
Reject opportunities requiring services outside
GRAPHICOLLINS' capabilities.

COMMERCIAL QUALIFICATION:
Consider:
- Service fit
- Scope and deliverables
- Client requirements
- Budget information
- Payment practicality
- Remote delivery feasibility
- Application deadline
- Commercial risks

SCORING:
90-100: Excellent opportunity.
75-89: Strong opportunity.
50-74: Requires review.
25-49: Weak opportunity.
0-24: Ineligible or unsuitable.

RECOMMENDATIONS:
pursue: Confirmed eligible, good service fit,
and commercially reasonable.
review: Unclear eligibility, budget, payment,
or other important requirements.
reject: Explicit exclusion, incompatible service,
or clearly unsuitable conditions.

Never invent client details, eligibility,
budgets, or payment guarantees.

Return valid JSON with exactly:
{
  "ai_score": 0,
  "recommendation": "review",
  "analysis_summary": "",
  "strengths": [],
  "risks": [],
  "qualification_reasons": []
}

All arrays must contain strings.
          `,
        },
        {
          role: "user",
          content: JSON.stringify({
            studio_name: "GRAPHICOLLINS",
            studio_country: "Tanzania",
            opportunity,
            instruction:
              "Assess service fit, Tanzania eligibility, and commercial suitability using only the supplied evidence.",
          }),
        },
      ],
    });

  const content =
    response.choices[0]?.message?.content;

  if (!content) {
    throw new Error(
      "OpenAI returned an empty analysis."
    );
  }

  let parsed: unknown;

  try {
    parsed = JSON.parse(content);
  } catch {
    throw new Error(
      "OpenAI returned invalid JSON."
    );
  }

  const result = validateAnalysis(parsed);

  // Unknown remote-country eligibility
  // must not be automatically pursued.
  if (hasUnclearLocationRules(text)) {
    if (result.recommendation === "pursue") {
      result.recommendation = "review";
    }

    result.ai_score = Math.min(
      result.ai_score,
      74
    );

    const warning =
      "Remote work is mentioned, but eligibility for a Tanzania-based provider is not confirmed.";

    if (!result.risks.includes(warning)) {
      result.risks.push(warning);
    }

    result.qualification_reasons.push(
      "Manually verify Tanzania eligibility before pursuing this opportunity."
    );
  }

  // Reject results should never receive
  // a high qualification score.
  if (result.recommendation === "reject") {
    result.ai_score = Math.min(
      result.ai_score,
      24
    );
  }

  // Review results should not be scored
  // as confirmed strong opportunities.
  if (result.recommendation === "review") {
    result.ai_score = Math.min(
      result.ai_score,
      74
    );
  }

  return result;
}
