import { validWebhook, claimEvent } from "../_shared/webhook.ts";
/**
 * notify-comment
 * ──────────────
 * Invocada por un Database Webhook en INSERT sobre `review_comments`.
 * Cubre dos casos:
 *
 *   1. Comentario nuevo en tu reseña → notifica al autor de la reseña
 *      (si el comentador no es el propio autor)
 *      Preferencia: `comment_on_review`
 *
 *   2. Reply (@mention) en un comentario tuyo → el contenido empieza por @username
 *      El sistema busca al usuario mencionado y le notifica.
 *      Preferencia: `reply_to_comment`
 */

import { createClient } from "npm:@supabase/supabase-js@2.112.4";
import { corsHeadersForRequest, handleCorsPreflight } from "../_shared/cors.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const SELF_URL = SUPABASE_URL + "/functions/v1";

async function notifyUser(
  targetUserId: string,
  prefKey: "comment_on_review" | "reply_to_comment",
  title: string,
  body: string,
  data: Record<string, string>,
  supabase: import('npm:@supabase/supabase-js@2.112.4').SupabaseClient
) {
  // Comprobar preferencia (si no existe, el default es true)
  const { data: pref } = await supabase
    .from("notification_preferences")
    .select("comment_on_review,reply_to_comment")
    .eq("user_id", targetUserId)
    .maybeSingle();

  if (pref && pref[prefKey] === false) {
    return;
  }

  // Recoger tokens FCM del usuario
  const { data: tokenRows } = await supabase
    .from("push_tokens")
    .select("token")
    .eq("user_id", targetUserId);

  const tokens = (tokenRows ?? []).map((r) => r.token);
  if (tokens.length === 0) {
    return;
  }

  // Enviar
  const sendRes = await fetch(`${SELF_URL}/send-push-notification`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
    },
    body: JSON.stringify({ tokens, title, body, data }),
  });

  // C-05: verificar que la respuesta es exitosa antes de parsear
  if (!sendRes.ok) {
    console.error(`[notify-comment] send-push-notification falló: HTTP ${sendRes.status}`);
    return;
  }

  await sendRes.body?.cancel();
}

Deno.serve(async (req) => {
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;
  const corsHeaders = corsHeadersForRequest(req);

  if (!validWebhook(req, Deno.env.get("WEBHOOK_SECRET"))) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  try {
    const payload = await req.json();
    const record = payload.record ?? payload;

    if (typeof record?.id !== "string" || !record.id) {
      return Response.json({ error: "missing record id" }, { status: 400, headers: corsHeaders });
    }
    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
    const { data: verifiedComment } = await supabase.from("review_comments")
      .select("id, user_id, review_id, post_id, content, created_at").eq("id", record.id)
      .maybeSingle().throwOnError();
    if (!verifiedComment) {
      return new Response(JSON.stringify({ skipped: "comment not found in db" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Evitar replays de comentarios antiguos (> 1 hora)
    const commentTime = verifiedComment.created_at
      ? new Date(verifiedComment.created_at).getTime()
      : NaN;
    if (!Number.isFinite(commentTime) || commentTime > Date.now() + 60000 || Date.now() - commentTime > 60 * 60 * 1000) {
      return new Response(JSON.stringify({ skipped: "comment is too old" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (!await claimEvent(supabase, "review_comments", verifiedComment.id)) {
      return Response.json({ skipped: "duplicate" }, { headers: corsHeaders });
    }

    const commentId = verifiedComment.id as string;
    const commenterId = verifiedComment.user_id as string;
    const reviewId = (verifiedComment.review_id as string | null) ?? "";
    const postId = (verifiedComment.post_id as string | null) ?? "";
    const content = verifiedComment.content as string | undefined;

    // Obtener nombre del comentador
    const { data: commenterUser } = await supabase
      .from("users")
      .select("username, display_name")
      .eq("id", commenterId)
      .maybeSingle();
    const commenterName = commenterUser?.display_name || commenterUser?.username || "Alguien";

    // ─── Caso 1: Notificar al autor del post / reseña ───────────────────────
    let targetOwnerId: string | null = null;
    let gameTitle = "un juego";
    let gamesCount = 1;
    let resolvedReviewId = reviewId;

    if (postId) {
      const { data: summaryRows } = await supabase.rpc("post_summary", {
        p_post_id: postId,
      });
      const summary = Array.isArray(summaryRows) ? summaryRows[0] : summaryRows;
      if (summary?.owner_id) {
        targetOwnerId = summary.owner_id as string;
        gamesCount = Number(summary.games_count ?? 1);
        if (summary.first_title) gameTitle = summary.first_title as string;
      }
      if (!resolvedReviewId && gamesCount <= 1) {
        const { data: feedRows } = await supabase
          .from("activity_feed")
          .select("review_id")
          .eq("post_id", postId)
          .not("review_id", "is", null)
          .limit(10);
        const uniqueReviewIds = Array.from(
          new Set((feedRows ?? []).map((r) => r.review_id).filter(Boolean))
        );
        if (uniqueReviewIds.length === 1) {
          resolvedReviewId = uniqueReviewIds[0] as string;
        }
      }
    }

    if (!targetOwnerId && resolvedReviewId) {
      const { data: review } = await supabase
        .from("reviews")
        .select("user_id, game_id")
        .eq("id", resolvedReviewId)
        .maybeSingle();

      if (review?.user_id) {
        targetOwnerId = review.user_id as string;
        if (review.game_id) {
          const { data: game } = await supabase
            .from("games")
            .select("title")
            .eq("igdb_id", review.game_id)
            .maybeSingle();
          if (game?.title) gameTitle = game.title;
        }
      }
    }

    // Re-check the current audience before sending private text with service privileges.
    const friend = async (owner: string, reader: string) => {
      const { data } = await supabase.from("v_friend_pairs").select("friend_id")
        .eq("user_id", owner).eq("friend_id", reader).limit(1).throwOnError();
      return data.length === 1;
    };
    if (!targetOwnerId || (targetOwnerId !== commenterId && !await friend(targetOwnerId, commenterId))) {
      return Response.json({ skipped: "outside audience" }, { headers: corsHeaders });
    }
    if (targetOwnerId !== commenterId) {
      const titleText =
        gamesCount > 1
          ? `${commenterName} comentó tu publicación de ${gamesCount} juegos`
          : `${commenterName} comentó tu reseña de ${gameTitle}`;

      await notifyUser(
        targetOwnerId,
        "comment_on_review",
        titleText,
        content ?? "",
        {
          type: "comment_on_review",
          post_id: postId,
          review_id: resolvedReviewId,
          comment_id: commentId ?? "",
        },
        supabase
      );
    }

    // ─── Caso 2: Notificar al usuario mencionado con @username (reply) ──────
    if (content) {
      const mentionMatch = content.match(/^@([A-Za-z0-9_.-]+)/);
      if (mentionMatch) {
        const mentionedUsername = mentionMatch[1];

        // Buscar el usuario mencionado
        const { data: mentionedUser } = await supabase
          .from("users")
          .select("id")
          .eq("username", mentionedUsername)
          .maybeSingle();

        if (
          mentionedUser?.id &&
          mentionedUser.id !== commenterId &&             // No auto-notificar
          mentionedUser.id !== targetOwnerId &&
          await friend(targetOwnerId, mentionedUser.id)
        ) {
          // Eliminar el prefijo @usuario del texto visible en el cuerpo
          const replyBody = content.replace(/^@[A-Za-z0-9_.-]+\s*/, "").trim();
          await notifyUser(
            mentionedUser.id,
            "reply_to_comment",
            `${commenterName} respondió a tu comentario`,
            replyBody.length > 100 ? replyBody.slice(0, 97) + "..." : replyBody,
            {
              type: "reply_to_comment",
              post_id: postId,
              review_id: resolvedReviewId,
              comment_id: commentId ?? "",
            },
            supabase
          );
        }
      }
    }

    return new Response(JSON.stringify({ success: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error: any) {
    console.error("[notify-comment] Error:", error);
    return new Response(
      JSON.stringify({ error: error.message }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});

