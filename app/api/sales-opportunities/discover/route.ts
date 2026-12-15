
import { NextResponse } from "next/server";
import Parser from "rss-parser";
import { createClient } from "@/lib/supabase_server";
import { calculateRuleScore } from "@/lib/sales-qualifications";
import { analyzeOpportunity } from "@/lib/ai-opportunity-analysis";

const parser = new Parser();

const FEED_URL =
  "https://weworkremotely.com/categories/remote-design-jobs.rss";

const KEYWORDS = [
  "graphic design",
  "graphic designer",
  "logo design",
  "logo designer",
  "brand identity",
  "branding",
  "brand designer",
  "web design",
  "web designer",
  "web development",
  "website design",
  "website developer",
  "ui design",
  "ux design",
  "ui/ux",
  "social media design",
  "creative designer",
  "visual designer",
  "motion graphics",
  "motion designer",
  "visual communication",
  "marketing designer",
  "digital designer",
  "product designer",
  "art director",
  "creative director",
];

function getServiceCategory(text: string): string {
  if (/logo|brand identity|branding|brand designer/i.test(text)) {
    return "Brand Identity";
  }

  if (/web design|website|web developer/i.test(text)) {
    return "Website Design & Development";
  }

  if (/ui\/ux|ui design|ux design|product designer/i.test(text)) {
    return "UI/UX Design";
  }

  if (/social media|marketing designer/i.test(text)) {
    return "Social Media Design";
  }

  if (/motion graphics|motion designer/i.test(text)) {
    return "Motion Graphics";
  }

  return "Graphic Design";
}

export async function POST() {
  try {
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        {
          success: false,
          error: "Unauthorized. Please log in.",
        },
        { status: 401 }
      );
    }

    // 1. Retrieve RSS opportunities
    const feed = await parser.parseURL(FEED_URL);
    const feedItems = feed.items || [];

    // 2. Find relevant creative opportunities.
    // Geographic eligibility is assessed by the AI helper,
    // rather than relying on a short list of restriction phrases.
    const matchingItems = feedItems.filter((item) => {
      const title = item.title || "";
      const description =
        item.contentSnippet || item.content || "";

      const fullText = `${title} ${description}`.toLowerCase();

      const hasRelevantKeyword = KEYWORDS.some((keyword) =>
        fullText.includes(keyword)
      );

      return hasRelevantKeyword && Boolean(item.link);
    });

    if (matchingItems.length === 0) {
      return NextResponse.json({
        success: true,
        message: "No matching opportunities found.",
        source: "We Work Remotely",
        scanned: feedItems.length,
        matching: 0,
        saved: 0,
        notificationsCreated: 0,
        qualified: 0,
        review: 0,
        rejected: 0,
      });
    }

    // 3. Analyze each matching opportunity
    const opportunities = await Promise.all(
      matchingItems.map(async (item) => {
        const title = item.title || "Untitled opportunity";

        const description =
          item.contentSnippet || item.content || "";

        const fullText = `${title} ${description}`;

        const serviceCategory =
          getServiceCategory(fullText);

        const analysisInput = {
          opportunity_title: title,
          description,
          service_category: serviceCategory,
          payment_type: null,
          work_arrangement: "Remote",
          location_eligibility: "Not verified",
          budget_min: null,
          budget_max: null,
          budget_currency: null,
          application_deadline: null,
        };

        const ruleResult = calculateRuleScore({
          ...analysisInput,
        });

        let aiResult:
          | Awaited<ReturnType<typeof analyzeOpportunity>>
          | null = null;

        try {
          aiResult = await analyzeOpportunity(analysisInput);
        } catch (aiError) {
          console.error(
            "AI opportunity analysis failed:",
            title,
            aiError
          );
        }

        // AI rejection and review decisions must not be
        // converted into qualified opportunities.
        const recommendation =
          aiResult?.recommendation ?? "review";

        let qualificationScore = aiResult
          ? Math.round(
              ruleResult.rule_score * 0.5 +
                aiResult.ai_score * 0.5
            )
          : Math.min(ruleResult.rule_score, 49);

        if (recommendation === "reject") {
          qualificationScore = Math.min(
            qualificationScore,
            24
          );
        }

        if (recommendation === "review") {
          qualificationScore = Math.min(
            qualificationScore,
            74
          );
        }

        let discoveredAt = new Date().toISOString();

        if (item.isoDate) {
          const parsedDate = new Date(item.isoDate);

          if (!Number.isNaN(parsedDate.getTime())) {
            discoveredAt = parsedDate.toISOString();
          }
        }

        return {
          opportunity_title: title,
          company_name: null,
          description,

          source_platform: "We Work Remotely",
          source_url: item.link!,

          service_category: serviceCategory,

          payment_type: null,
          work_arrangement: "Remote",
          location_eligibility: "Not verified",

          budget_min: null,
          budget_max: null,
          budget_currency: null,
          application_deadline: null,

          rule_score: ruleResult.rule_score,
          ai_score: aiResult?.ai_score ?? null,
          qualification_score: qualificationScore,

          ai_recommendation: recommendation,
          ai_strengths: aiResult?.strengths ?? [],
          ai_risks: aiResult?.risks ?? [],

          qualification_reasons: [
            ...ruleResult.reasons,
            ...(aiResult?.qualification_reasons ?? [
              "AI analysis failed. Manual review required.",
            ]),
          ],

          analysis_summary:
            aiResult?.analysis_summary ??
            "AI analysis could not be completed. Manual review required.",

          analysis_status: aiResult
            ? "completed"
            : "failed",

          // Keep the pipeline status separate from the
          // AI recommendation.
          status: "discovered",

          discovered_at: discoveredAt,

          raw_source_data: {
            title,
            description,
            published_at: item.isoDate || null,
            source: "We Work Remotely",
          },
        };
      })
    );

    // 4. Update existing records with their latest analysis
    for (const opportunity of opportunities) {
      const { error: updateError } = await supabase
        .from("sales_opportunities")
        .update({
          rule_score: opportunity.rule_score,
          ai_score: opportunity.ai_score,
          qualification_score:
            opportunity.qualification_score,

          ai_recommendation:
            opportunity.ai_recommendation,
          ai_strengths: opportunity.ai_strengths,
          ai_risks: opportunity.ai_risks,

          qualification_reasons:
            opportunity.qualification_reasons,
          analysis_summary:
            opportunity.analysis_summary,
          analysis_status:
            opportunity.analysis_status,

          ai_analyzed_at:
            opportunity.analysis_status === "completed"
              ? new Date().toISOString()
              : null,
        })
        .eq("source_url", opportunity.source_url);

      if (updateError) {
        console.error(
          "Opportunity analysis update failed:",
          opportunity.source_url,
          updateError
        );

        throw new Error(
          "Failed to update existing opportunity analysis."
        );
      }
    }

    // 5. Insert new opportunities without duplicates
    const {
      data: savedData,
      error: saveError,
    } = await supabase
      .from("sales_opportunities")
      .upsert(opportunities, {
        onConflict: "source_url",
        ignoreDuplicates: true,
      })
      .select("id, source_url, opportunity_title");

    if (saveError) {
      console.error(
        "Supabase opportunity storage error:",
        saveError
      );

      throw new Error("Failed to save opportunities.");
    }

    // 6. Create notifications for newly inserted records
    let notificationsCreated = 0;

    if (savedData && savedData.length > 0) {
      const notificationRows = savedData.map(
        (opportunity) => ({
          user_id: user.id,
          opportunity_id: opportunity.id,
          title: "New Sales Opportunity Discovered",
          message: `${opportunity.opportunity_title} has been discovered and added to your sales pipeline.`,
          notification_type: "new_opportunity",
        })
      );

      const { error: notificationError } =
        await supabase
          .from("sales_notifications")
          .insert(notificationRows);

      if (notificationError) {
        console.error(
          "Notification creation error:",
          notificationError
        );
      } else {
        notificationsCreated = notificationRows.length;
      }
    }

    // 7. Calculate AI recommendation totals
    const qualified = opportunities.filter(
      (item) =>
        item.ai_recommendation === "pursue"
    ).length;

    const review = opportunities.filter(
      (item) =>
        item.ai_recommendation === "review"
    ).length;

    const rejected = opportunities.filter(
      (item) =>
        item.ai_recommendation === "reject"
    ).length;

    return NextResponse.json({
      success: true,
      message: "Global discovery and qualification completed.",
      source: "We Work Remotely",
      scanned: feedItems.length,
      matching: opportunities.length,
      saved: savedData?.length || 0,
      notificationsCreated,
      qualified,
      review,
      rejected,
      qualifiedForAI: opportunities.filter(
        (item) => item.ai_score !== null
      ).length,
      discoveredAt: new Date().toISOString(),
    });
  } catch (error) {
    console.error(
      "Global discovery engine error:",
      error
    );

    return NextResponse.json(
      {
        success: false,
        error:
          error instanceof Error
            ? error.message
            : "Discovery failed. Check the RSS source and server logs.",
      },
      { status: 500 }
    );
  }
}
