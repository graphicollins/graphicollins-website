
export type OpportunityInput = {
  opportunity_title: string;
  description?: string | null;
  service_category?: string | null;
  budget_min?: number | null;
  budget_max?: number | null;
  budget_currency?: string | null;
  payment_type?: string | null;
  work_arrangement?: string | null;
  location_eligibility?: string | null;
  application_deadline?: string | null;
};

function getText(opportunity: OpportunityInput) {
  return [
    opportunity.opportunity_title,
    opportunity.description,
    opportunity.service_category,
    opportunity.work_arrangement,
    opportunity.location_eligibility,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

function explicitlyExcludesTanzania(text: string) {
  const restrictions = [
    /not accepting applicants from tanzania/i,
    /tanzania.{0,50}(excluded|not eligible|not accepted|ineligible)/i,
    /must be based in (?:the )?(?:us|usa|united states|uk|united kingdom|canada|australia)/i,
    /must reside in (?:the )?(?:us|usa|united states|uk|united kingdom|canada|australia)/i,
    /must be located in (?:the )?(?:us|usa|united states|uk|united kingdom|canada|australia)/i,
    /(?:us|usa|united states|uk|united kingdom|canada|australia) residents only/i,
    /only candidates based in (?:the )?(?:us|usa|united states|uk|united kingdom|canada|australia)/i,
  ];

  return restrictions.some((pattern) => pattern.test(text));
}

export function calculateRuleScore(
  opportunity: OpportunityInput
) {
  const text = getText(opportunity);

  // Explicit country restrictions override all positive scores.
  if (explicitlyExcludesTanzania(text)) {
    return {
      rule_score: 0,
      qualification: "review",
      reasons: [
        "Rejected: the opportunity appears to exclude applicants based in Tanzania.",
        "Tanzania eligibility must be confirmed before pursuing this opportunity.",
      ],
    };
  }

  let score = 0;
  const reasons: string[] = [];

  const title =
    opportunity.opportunity_title?.toLowerCase() || "";
  const description =
    opportunity.description?.toLowerCase() || "";
  const service =
    opportunity.service_category?.toLowerCase() || "";

  // 1. SERVICE MATCHING (25 points)
  const services = [
    "graphic design",
    "graphic designer",
    "brand identity",
    "branding",
    "logo design",
    "ui/ux design",
    "ui design",
    "ux design",
    "website design",
    "web design",
    "web development",
    "digital marketing",
    "social media design",
    "motion graphics",
    "visual design",
    "creative design",
    "marketing design",
    "illustration",
    "presentation design",
  ];

  if (
    services.some(
      (item) =>
        title.includes(item) ||
        description.includes(item) ||
        service.includes(item)
    )
  ) {
    score += 25;
    reasons.push("Matches GRAPHICOLLINS creative services");
  } else {
    reasons.push("Service fit needs manual verification");
  }

  // 2. PAYMENT POTENTIAL (25 points)
  const payment =
    opportunity.payment_type?.toLowerCase() || "";

  if (
    payment.includes("paid") &&
    !payment.includes("unpaid")
  ) {
    score += 25;
    reasons.push("Paid opportunity identified");
  } else if (
    typeof opportunity.budget_max === "number" &&
    opportunity.budget_max > 0
  ) {
    score += 20;
    reasons.push("Budget information available");
  } else {
    reasons.push("Payment information needs verification");
  }

  // 3. REMOTE WORK (15 points)
  const arrangement =
    opportunity.work_arrangement?.toLowerCase() || "";

  if (
    arrangement.includes("remote") ||
    arrangement.includes("worldwide") ||
    arrangement.includes("distributed")
  ) {
    score += 15;
    reasons.push("Remote or distributed work arrangement");
  }

  // 4. LOCATION ELIGIBILITY (15 points)
  const location =
    opportunity.location_eligibility?.toLowerCase() || "";

  if (
    /worldwide|global|anywhere|international|all countries|open to all/i.test(
      location
    )
  ) {
    score += 15;
    reasons.push("Worldwide eligibility indicated");
  } else if (
    /remote/i.test(arrangement) &&
    !location.trim()
  ) {
    score += 7;
    reasons.push(
      "Remote work indicated, but country eligibility is unconfirmed"
    );
  } else if (
    /africa|tanzania|east africa/i.test(location)
  ) {
    score += 15;
    reasons.push("Location eligibility includes Tanzania or Africa");
  } else {
    reasons.push(
      "International eligibility requires confirmation"
    );
  }

  // 5. PROJECT INFORMATION (10 points)
  if (description.length >= 100) {
    score += 10;
    reasons.push("Detailed project description");
  }

  // 6. APPLICATION DEADLINE (10 points)
  if (opportunity.application_deadline) {
    const deadline = new Date(
      opportunity.application_deadline
    );

    if (
      !Number.isNaN(deadline.getTime()) &&
      deadline.getTime() > Date.now()
    ) {
      score += 10;
      reasons.push("Application deadline is still open");
    } else {
      reasons.push("Application deadline may have passed");
    }
  } else {
    reasons.push("No application deadline provided");
  }

  let qualification: string;

  if (score >= 80) {
    qualification = "high";
  } else if (score >= 60) {
    qualification = "medium";
  } else if (score >= 40) {
    qualification = "low";
  } else {
    qualification = "review";
  }

  return {
    rule_score: score,
    qualification,
    reasons,
  };
}

export function calculateHybridScore(
  ruleScore: number,
  aiScore: number
) {
  const finalScore = Math.round(
    ruleScore * 0.5 + aiScore * 0.5
  );

  let qualification: string;

  if (finalScore >= 80) {
    qualification = "high";
  } else if (finalScore >= 60) {
    qualification = "medium";
  } else if (finalScore >= 40) {
    qualification = "low";
  } else {
    qualification = "review";
  }

  return {
    qualification_score: finalScore,
    qualification,
  };
}
