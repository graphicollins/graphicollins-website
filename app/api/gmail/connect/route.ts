
import { NextResponse } from "next/server";
import { google } from "googleapis";
import { createClient } from "@/lib/supabase_server";
import { createHmac } from "crypto";


export async function GET(request: Request) {
  try {
 


    const supabase = await createClient();

    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();

    if (error || !user) {
      return NextResponse.redirect(
        new URL("/admin/login", request.url)
      );
    }

    const url = new URL(request.url);
    const account = url.searchParams.get("account");

    if (account !== "personal" && account !== "business") {
      return NextResponse.json(
        { error: "Invalid Gmail account type." },
        { status: 400 }
      );
    }

    const clientId = process.env.GOOGLE_CLIENT_ID;
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
    const redirectUri = process.env.GOOGLE_REDIRECT_URI;
    const stateSecret = process.env.GMAIL_OAUTH_STATE_SECRET;

    if (!clientId || !clientSecret || !redirectUri || !stateSecret) {
      return NextResponse.json(
        { error: "Google OAuth configuration is incomplete." },
        { status: 500 }
      );
    }

    const oauth2Client = new google.auth.OAuth2(
      clientId,
      clientSecret,
      redirectUri
    );

    const state = Buffer.from(
      JSON.stringify({
        account,
        userId: user.id,
        nonce: crypto.randomUUID(),
      })
    ).toString("base64url");

    const signature = createHmac("sha256", stateSecret)
      .update(state)
      .digest("hex");

    const scopes = [
      "https://www.googleapis.com/auth/gmail.readonly",
      "https://www.googleapis.com/auth/userinfo.email",
    ];

    if (account === "business") {
      scopes.push("https://www.googleapis.com/auth/gmail.send");
    }

    const authorizationUrl = oauth2Client.generateAuthUrl({
      access_type: "offline",
     prompt: "select_account consent",
      scope: scopes,
      state: `${state}.${signature}`,
    });

    return NextResponse.redirect(authorizationUrl);
  } catch (error) {
    console.error("Gmail connection error:", error);

    return NextResponse.json(
      { error: "Unable to start Gmail authorization." },
      { status: 500 }
    );
  }
}
