
export type ClientQualificationInput = {
  business_name?: string | null;
  full_name?: string | null;
  industry?: string | null;
  service_interest?: string | null;
  website?: string | null;
  email?: string | null;
  whatsapp?: string | null;
  location?: string | null;
  lead_source?: string | null;
  sales_notes?: string | null;

  buying_intent?: string | null;
  estimated_project_value?: number | null;
  estimated_currency?: string | null;

  evidence?: string[];
};

export type ClientQualificationResult = {
  qualification_score: number;
  qualification: "high" | "medium" | "low" | "review";
  recommendation: "pursue" | "review" | "reject";
  strengths: string[];
  risks: string[];
  reasons: string[];
};

export function calculateClientScore(
  client: ClientQualificationInput
): ClientQualificationResult {
  let score = 0;

  const strengths: string[] = [];
  const risks: string[] = [];
  const reasons: string[] = [];

  const business = client.business_name?.trim() || "";
  const industry = client.industry?.toLowerCase() || "";
  const service = client.service_interest?.toLowerCase() || "";
  const intent = client.buying_intent?.toLowerCase() || "";
  const notes = client.sales_notes?.toLowerCase() || "";

  // 1. SERVICE COMPATIBILITY — 25 POINTS
  const services = [
    "graphic design",
    "branding",
    "brand identity",
    "logo design",
    "website design",
    "web development",
    "ui/ux",
    "social media design",
    "motion graphics",
    "marketing design",
    "visual identity",
    "digital marketing",
  ];

  const serviceMatch = services.some((item) =>
    service.includes(item)
  );

  if (serviceMatch) {
    score += 25;
    strengths.push("Service interest matches GRAPHICOLLINS offerings.");
  } else {
    risks.push("Specific creative service requirement is unconfirmed.");
  }

  // 2. BUYING INTENT — 25 POINTS
  if (
    /ready to hire|requesting a quote|requesting proposal|actively looking|seeking an agency|project inquiry|needs a designer|looking for a designer|looking for web development|rebranding|website redesign/i.test(intent)
  ) {
    score += 25;
    strengths.push("Strong purchasing intent identified.");
  } else if (
    /launch|expansion|new product|new business|redesign|rebrand|marketing campaign/i.test(
      intent
    )
  ) {
    score += 15;
    strengths.push("Potential business development opportunity identified.");
  } else {
    risks.push("No clear purchasing intent has been established.");
  }

  // 3. BUSINESS POTENTIAL — 20 POINTS
  if (business && industry) {
    score += 20;
    strengths.push("Business identity and industry are available.");
  } else if (business || industry) {
    score += 10;
    risks.push("Business profile is incomplete.");
  } else {
    risks.push("Business identity requires verification.");
  }

  // 4. BUDGET INDICATORS — 15 POINTS
  if (
    typeof client.estimated_project_value === "number" &&
    Number.isFinite(client.estimated_project_value) &&
    client.estimated_project_value > 0 &&
    client.estimated_currency?.trim()
  ) {
    score += 15;
    strengths.push("Estimated project value and currency are recorded.");
  } else if (
    /budget|quotation|quote|pricing|project fee|paid project/i.test(notes)
  ) {
    score += 7;
    strengths.push("Commercial discussion is mentioned in sales notes.");
  } else {
    risks.push("Project budget has not been established.");
  }

  // 5. CONTACT ACCESSIBILITY — 10 POINTS
  if (client.email?.trim() || client.whatsapp?.trim()) {
    score += 10;
    strengths.push("At least one direct contact channel is available.");
  } else {
    risks.push("No direct contact channel is available.");
  }

  // 6. EVIDENCE QUALITY — 5 POINTS
  const evidence = client.evidence ?? [];

  if (evidence.length >= 2) {
    score += 5;
    strengths.push("Multiple supporting evidence items are available.");
  } else if (evidence.length === 1) {
    score += 3;
    strengths.push("Supporting evidence is available.");
  } else {
    risks.push("Independent evidence needs to be collected.");
  }

  const qualification =
    score >= 80
      ? "high"
      : score >= 60
        ? "medium"
        : score >= 40
          ? "low"
          : "review";

  let recommendation:
    ClientQualificationResult["recommendation"];

  if (score >= 80) {
    recommendation = "pursue";
  } else if (score >= 40) {
    recommendation = "review";
  } else {
    recommendation = "reject";
  }

  reasons.push(
    `Service compatibility: ${serviceMatch ? "confirmed by service-interest data" : "unconfirmed"}.`
  );

  reasons.push(
    `Buying intent: ${intent || "not established"}.`
  );

  reasons.push(
    `Business: ${business || "not identified"}.`
  );

  return {
    qualification_score: score,
    qualification,
    recommendation,
    strengths,
    risks,
    reasons,
  };
}
