// Supabase Edge Function: send-push-notification
// Mengirim Remote Push Notification melalui Expo Push Service secara aman dari server-side.
// PENTING: SUPABASE_SERVICE_ROLE_KEY hanya hidup di environment server Supabase, TIDAK PERNAH di aplikasi mobile.
//
// Cara deploy:
//   supabase functions deploy send-push-notification

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface PushRequestBody {
  type:
    | "new_report"
    | "report_update"
    | "claim_submitted"
    | "claim_handed_over"
    | "claim_disputed";
  reportId: string;
  klaimId?: string;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Missing Authorization header" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const supabaseServiceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    // 1. Verifikasi JWT pemanggil menggunakan anon client + Authorization header
    const callerClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const {
      data: { user: caller },
      error: authError,
    } = await callerClient.auth.getUser();

    if (authError || !caller) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const body = (await req.json()) as PushRequestBody;
    if (
      !body?.reportId ||
      ![
        "new_report",
        "report_update",
        "claim_submitted",
        "claim_handed_over",
        "claim_disputed",
      ].includes(body?.type)
    ) {
      return new Response(JSON.stringify({ error: "Invalid payload" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // 2. Service role client (hanya di server!) untuk membaca profil, laporan, dan target push_tokens
    const adminClient = createClient(supabaseUrl, supabaseServiceRoleKey);

    const { data: callerProfile } = await adminClient
      .from("profiles")
      .select("role")
      .eq("id", caller.id)
      .single();

    const callerRole = callerProfile?.role ?? "user";

    const { data: report, error: reportError } = await adminClient
      .from("barang")
      .select("id, user_id, nama, status, status_verifikasi, catatan_admin")
      .eq("id", body.reportId)
      .single();

    if (reportError || !report) {
      return new Response(JSON.stringify({ error: "Report not found" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    let targetTokens: string[] = [];
    let title = "";
    let messageBody = "";
    let channelId = "default";

    if (body.type === "new_report") {
      // Validasi: hanya pemilik laporan yang baru dibuat yang boleh memicu notifikasi ke Admin
      if (report.user_id !== caller.id) {
        return new Response(JSON.stringify({ error: "Forbidden: not report owner" }), {
          status: 403,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Ambil token milik akun dengan role = 'admin' saja
      const { data: adminTokens } = await adminClient
        .from("push_tokens")
        .select("expo_push_token")
        .eq("role", "admin");

      targetTokens = (adminTokens ?? []).map((t) => t.expo_push_token);

      const isLost = report.status === "Dicari";
      title = isLost ? "Laporan Kehilangan Baru" : "Laporan Penemuan Baru";
      messageBody = isLost
        ? `Ada pengguna yang mengirim laporan kehilangan "${report.nama}". Periksa laporan tersebut.`
        : `Ada laporan penemuan barang "${report.nama}" yang membutuhkan pemeriksaan.`;
      channelId = "laporan-baru";
    } else if (body.type === "report_update") {
      // Validasi: HANYA Admin yang boleh mengirim notifikasi perubahan status verifikasi ke pemilik laporan
      if (callerRole !== "admin") {
        return new Response(JSON.stringify({ error: "Forbidden: admin only" }), {
          status: 403,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      if (!report.user_id) {
        return new Response(JSON.stringify({ sent: 0, reason: "Report has no owner" }), {
          status: 200,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Ambil token HANYA milik pemilik laporan
      const { data: ownerTokens } = await adminClient
        .from("push_tokens")
        .select("expo_push_token")
        .eq("user_id", report.user_id);

      targetTokens = (ownerTokens ?? []).map((t) => t.expo_push_token);

      const statusVerif = report.status_verifikasi ?? "Diproses";
      if (statusVerif === "Disetujui") {
        title = "Laporan Disetujui Admin";
        messageBody = `Laporan "${report.nama}" telah disetujui dan diverifikasi oleh Admin.`;
      } else if (statusVerif === "Ditolak") {
        title = "Laporan Ditolak Admin";
        messageBody = report.catatan_admin
          ? `Laporan "${report.nama}" ditolak: ${report.catatan_admin}`
          : `Laporan "${report.nama}" ditolak karena belum sesuai ketentuan.`;
      } else if (statusVerif === "Selesai") {
        title = "Laporan Selesai";
        messageBody = `Laporan "${report.nama}" telah ditandai selesai oleh Admin.`;
      } else {
        title = "Status Laporan Diperbarui";
        messageBody = `Status laporan "${report.nama}" sekarang: ${statusVerif}.`;
      }
      channelId = "status-laporan";
    } else if (body.type === "claim_submitted") {
      if (!report.user_id) {
        return new Response(JSON.stringify({ sent: 0, reason: "Report has no owner" }), {
          status: 200,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const { data: ownerTokens } = await adminClient
        .from("push_tokens")
        .select("expo_push_token")
        .eq("user_id", report.user_id);

      targetTokens = (ownerTokens ?? []).map((t) => t.expo_push_token);
      title = "Ada Pengajuan Klaim Baru";
      messageBody = `Seseorang mengajukan klaim untuk barang "${report.nama}". Periksa bukti kepemilikan dan lakukan serah-terima dengan foto pengklaim.`;
      channelId = "default";
    } else if (body.type === "claim_handed_over") {
      if (report.user_id !== caller.id && callerRole !== "admin") {
        return new Response(JSON.stringify({ error: "Forbidden" }), {
          status: 403,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (body.klaimId) {
        const { data: klaimRow } = await adminClient
          .from("klaim_barang")
          .select("pengklaim_id")
          .eq("id", body.klaimId)
          .single();
        if (klaimRow?.pengklaim_id) {
          const { data: claimantTokens } = await adminClient
            .from("push_tokens")
            .select("expo_push_token")
            .eq("user_id", klaimRow.pengklaim_id);
          targetTokens = (claimantTokens ?? []).map((t) => t.expo_push_token);
        }
      }
      title = "Serah-Terima Barang Selesai";
      messageBody = `Klaim Anda untuk barang "${report.nama}" telah diselesaikan dengan bukti foto serah-terima.`;
      channelId = "status-laporan";
    } else if (body.type === "claim_disputed") {
      const { data: adminTokens } = await adminClient
        .from("push_tokens")
        .select("expo_push_token")
        .eq("role", "admin");

      targetTokens = (adminTokens ?? []).map((t) => t.expo_push_token);
      title = "Laporan Sengketa Klaim Baru";
      messageBody = `Pemilik asli melaporkan bahwa barang "${report.nama}" diklaim oleh orang lain. Periksa bukti foto serah-terima di Dashboard Admin.`;
      channelId = "laporan-baru";
    }

    const uniqueTokens = [...new Set(targetTokens)].filter((t) =>
      t.startsWith("ExponentPushToken[") || t.startsWith("ExpoPushToken[")
    );

    if (uniqueTokens.length === 0) {
      return new Response(JSON.stringify({ sent: 0, message: "No valid target tokens" }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const messages = uniqueTokens.map((to) => ({
      to,
      sound: "default",
      title,
      body: messageBody,
      channelId,
      data: {
        type: body.type,
        reportId: report.id,
        statusVerifikasi: report.status_verifikasi,
      },
    }));

    const expoRes = await fetch(EXPO_PUSH_URL, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Accept-Encoding": "gzip, deflate",
        "Content-Type": "application/json",
      },
      body: JSON.stringify(messages),
    });

    const expoJson = await expoRes.json();

    return new Response(
      JSON.stringify({
        sent: uniqueTokens.length,
        expoResponse: expoJson,
      }),
      {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : "Internal error" }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  }
});
