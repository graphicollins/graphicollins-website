
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase_server";

export async function GET() {

  try {
    const supabase = await createClient();

    // Verify admin authentication
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    // Retrieve notifications
    const { data, error } = await supabase
      .from("sales_notifications")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(100);

    if (error) {
      console.error("Notification retrieval error:", error);
      return NextResponse.json(
        { success: false, error: "Unable to load notifications" },
        { status: 500 }
      );
    }

    const unreadCount = (data || []).filter(
      (notification) => !notification.is_read
    ).length;

    return NextResponse.json({
      success: true,
      notifications: data || [],
      unreadCount,
    });

  } catch (error) {
    console.error("Notifications API error:", error);

    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    const body = await request.json();
    const { notificationId, markAllAsRead } = body;

    let query = supabase
      .from("sales_notifications")
      .update({ is_read: true });

    if (markAllAsRead === true) {
      // Mark all notifications as read
      const { error } = await query.eq("is_read", false);

      if (error) {
        throw error;
      }
    } else if (
      typeof notificationId === "string" &&
      notificationId.length > 0
    ) {
      // Mark one notification as read
      const { error } = await query.eq("id", notificationId);

      if (error) {
        throw error;
      }
    } else {
      return NextResponse.json(
        { success: false, error: "A valid notification ID or markAllAsRead is required." },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Notification updated successfully.",
    });

  } catch (error) {
    console.error("Notification update error:", error);

    return NextResponse.json(
      { success: false, error: "Unable to update notification." },
      { status: 500 }
    );
  }
}
