
import { NextResponse } from "next/server";
import { google } from "googleapis";
import { createClient } from "@/lib/supabase_server";
import { supabaseAdmin } from "@/lib/supabase_admin";
import {
  createHmac,
  timingSafeEqual,
  createCipheriv,
  randomBytes,
} from "crypto";


function verifyState(state: string) {
  const secret = process.env.GMAIL_OAUTH_STATE_SECRET;

  if (!secret) {
    throw new Error("Missing OAuth state secret.");
  }

  const parts = state.split(".");

  if (parts.length !== 2) return null;

  const [payload, signature] = parts;

  const expected = createHmac("sha256", secret)
    .update(payload)
    .digest("hex");

  const expectedBuffer = Buffer.from(expected, "hex");
  const receivedBuffer = Buffer.from(signature, "hex");

  if (
    expectedBuffer.length !== receivedBuffer.length ||
    !timingSafeEqual(expectedBuffer, receivedBuffer)
  ) {
    return null;
  }

  try {
    return JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8")
    );
  } catch {
    return null;
  }
}

function encryptToken(token: string) {
  const key = process.env.GMAIL_TOKEN_ENCRYPTION_KEY;

  if (!key || !/^[a-f0-9]{64}$/i.test(key)) {
    throw new Error("Invalid Gmail token encryption key.");
  }

  const iv = randomBytes(12);

  const cipher = createCipheriv(
    "aes-256-gcm",
    Buffer.from(key, "hex"),
    iv
  );

  const encrypted = Buffer.concat([
    cipher.update(token, "utf8"),
    cipher.final(),
  ]);

  return [
    iv.toString("hex"),
    cipher.getAuthTag().toString("hex"),
    encrypted.toString("hex"),
  ].join(":");
}

export async function GET(request: Request) {
  const url = new URL(request.url);

  try {
    const googleError = url.searchParams.get("error");

    if (googleError) {
      return NextResponse.redirect(
        new URL("/admin/sales-intelligence?gmail=cancelled", url.origin)
      );
    }

    const code = url.searchParams.get("code");
    const state = url.searchParams.get("state");

    if (!code || !state) {
      return NextResponse.json(
        { error: "Missing OAuth callback parameters." },
        { status: 400 }
      );
    }

    const stateData = verifyState(state);

    if (!stateData || !stateData.userId || !stateData.account || !stateData.nonce) {
      return NextResponse.json(
        { error: "Invalid OAuth state." },
        { status: 400 }
      );
    }

    if (
      stateData.account !== "personal" &&
      stateData.account !== "business"
    ) {
      return NextResponse.json(
        { error: "Invalid Gmail account type." },
        { status: 400 }
      );
    }

    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user || user.id !== stateData.userId) {
      return NextResponse.json(
        { error: "User session verification failed. Please sign in again." },
        { status: 401 }
      );
    }

    const clientId = process.env.GOOGLE_CLIENT_ID;
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
    const redirectUri = process.env.GOOGLE_REDIRECT_URI;

    if (!clientId || !clientSecret || !redirectUri) {
      throw new Error("Google OAuth environment variables are missing.");
    }

    const oauth2Client = new google.auth.OAuth2(
      clientId,
      clientSecret,
      redirectUri
    );

    const { tokens } = await oauth2Client.getToken(code);

    if (!tokens.refresh_token) {
      throw new Error(
        "Google did not return a refresh token. Reauthorize the account."
      );
    }

    oauth2Client.setCredentials(tokens);

    const oauth2 = google.oauth2({
      auth: oauth2Client,
      version: "v2",
    });

    const { data: profile } = await oauth2.userinfo.get();

    if (!profile.email) {
      throw new Error("Unable to identify the Google account.");
    }

console.log("Gmail account returned by Google:", profile.email);

    const expectedEmail =
      stateData.account === "personal"
        ? "collinsnelson968@gmail.com"
        : "graphicollins@gmail.com";

    console.log("OAuth account type:", stateData.account);
console.log("Expected email:", JSON.stringify(expectedEmail));
console.log("Received email:", JSON.stringify(profile.email.toLowerCase()));
        const normalizedEmail = profile.email.trim().toLowerCase();
const normalizedExpectedEmail = expectedEmail.trim().toLowerCase();

console.log("EMAIL MATCH:", normalizedEmail === normalizedExpectedEmail);
console.log("EMAIL LENGTHS:", normalizedEmail.length, normalizedExpectedEmail.length);
console.log("RECEIVED CHARACTERS:", [...normalizedEmail].map(c => c.charCodeAt(0)));
console.log("EXPECTED CHARACTERS:", [...normalizedExpectedEmail].map(c => c.charCodeAt(0)));
if (normalizedEmail !== normalizedExpectedEmail) {
      return NextResponse.json(
        { error: `Please connect ${expectedEmail}.` },
        { status: 403 }
      );
    }

    const encryptedRefreshToken = encryptToken(tokens.refresh_token);

    const { error: databaseError } = await supabaseAdmin
      .from("gmail_connections")
      .upsert(
        {
          user_id: user.id,
          account_type: stateData.account,
          email_address: profile.email,
          encrypted_refresh_token: encryptedRefreshToken,
          scopes: tokens.scope?.split(" ") ?? [],
          connected_at: new Date().toISOString(),
        },
        {
          onConflict: "user_id,account_type",
        }
      );

    if (databaseError) {
      throw databaseError;
    }

    return NextResponse.redirect(
      new URL("/admin/sales-intelligence?gmail=connected", url.origin)
    );
  } catch (error) {
    console.error("Gmail OAuth callback error:", error);

    return NextResponse.redirect(
      new URL("/admin/sales-intelligence?gmail=error", url.origin)
    );
  }
}
