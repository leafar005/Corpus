import type { SupabaseClient } from "npm:@supabase/supabase-js@2.112.4";

export function validWebhook(req: Request, secret: string | undefined) {
  return req.method === "POST" && !!secret?.trim() &&
    req.headers.get("x-webhook-secret") === secret;
}

// At most once. A failed delivery after this point must be reviewed before resending.
export async function claimEvent(db: SupabaseClient, source: "review_comments" | "activity_feed", id: string) {
  const { data } = await db.from("edge_webhook_receipts")
    .upsert({ source, event_id: id }, { onConflict: "source,event_id", ignoreDuplicates: true })
    .select("event_id").throwOnError();
  return data.length === 1;
}
