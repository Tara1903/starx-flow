import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { ANDROID_RELEASE, formatPublicReleaseManifest, mapDbReleaseRow } from "@/lib/androidRelease";
import {
  getActiveAndroidRelease,
  listAndroidReleaseAuditLogs,
  listAndroidReleaseHistory,
  recordAndroidReleaseAuditLog,
  verifyAndroidArtifactInBucket,
} from "@/lib/androidReleaseStore";
import { sendAndroidAppUpdateAnnouncement } from "@/lib/mobile/androidPushDelivery";
import { isSupabaseAdminConfigured, supabaseAdmin } from "@/lib/supabaseAdmin";

const ReleaseNotesSchema = z.array(z.string().trim().min(1).max(280)).min(1).max(20);

const RegisterSchema = z.object({
  action: z.literal("register"),
  versionName: z.string().trim().min(3).max(32),
  versionCode: z.number().int().min(1).max(999_999),
  bytes: z.number().int().min(100_000).max(500_000_000),
  sha256: z.string().trim().regex(/^[0-9a-fA-F]{64}$/),
  filename: z.string().trim().min(5).max(120).regex(/^[a-zA-Z0-9._-]+\.apk$/),
  minAndroid: z.string().trim().min(1).max(16).default("10.0"),
  minAndroidSdk: z.number().int().min(21).max(40).default(29),
  minSupportedVersionCode: z.number().int().min(1).max(999_999).default(11),
  updatePolicy: z.enum(["optional", "mandatory"]).default("optional"),
  releaseNotes: ReleaseNotesSchema,
});

const UpdateMetadataSchema = z.object({
  action: z.literal("update_metadata"),
  versionCode: z.number().int().min(1).max(999_999),
  minAndroid: z.string().trim().min(1).max(16).optional(),
  minAndroidSdk: z.number().int().min(21).max(40).optional(),
  minSupportedVersionCode: z.number().int().min(1).max(999_999).optional(),
  updatePolicy: z.enum(["optional", "mandatory"]).optional(),
  releaseNotes: ReleaseNotesSchema.optional(),
});

const ApprovePublishSchema = z.object({
  action: z.literal("approve_publish"),
  versionCode: z.number().int().min(1).max(999_999),
  updatePolicy: z.enum(["optional", "mandatory"]).optional(),
  minSupportedVersionCode: z.number().int().min(1).max(999_999).optional(),
  releaseNotes: ReleaseNotesSchema.optional(),
});

const WithdrawSchema = z.object({
  action: z.literal("withdraw"),
  versionCode: z.number().int().min(1).max(999_999),
  reason: z.string().trim().min(3).max(300).optional(),
  fallbackVersionCode: z.number().int().min(1).max(999_999).optional(),
});

const AnnounceFcmSchema = z.object({
  action: z.literal("announce_fcm"),
  versionCode: z.number().int().min(1).max(999_999).optional(),
  title: z.string().trim().min(3).max(80).optional(),
  body: z.string().trim().min(5).max(160).optional(),
});

const ReleaseActionSchema = z.discriminatedUnion("action", [
  RegisterSchema,
  UpdateMetadataSchema,
  ApprovePublishSchema,
  WithdrawSchema,
  AnnounceFcmSchema,
]);

async function verifyAdmin(req: NextRequest) {
  if (!isSupabaseAdminConfigured) {
    return { ok: false as const, res: NextResponse.json({ error: "Database unavailable" }, { status: 503 }) };
  }
  const token = req.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1]?.trim();
  if (!token) {
    return { ok: false as const, res: NextResponse.json({ error: "Administrator sign-in required" }, { status: 401 }) };
  }
  const { data: { user }, error } = await supabaseAdmin.auth.getUser(token);
  if (error || !user) {
    return { ok: false as const, res: NextResponse.json({ error: "Administrator sign-in required" }, { status: 401 }) };
  }
  const { data: profile, error: roleError } = await supabaseAdmin
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();
  if (roleError) {
    return { ok: false as const, res: NextResponse.json({ error: "Could not verify administrator role" }, { status: 503 }) };
  }
  if (!profile || !["admin", "super_admin"].includes(profile.role)) {
    return { ok: false as const, res: NextResponse.json({ error: "Platform administrator role required" }, { status: 403 }) };
  }
  return { ok: true as const, userId: user.id, email: user.email || null };
}

async function buildAdminReleaseState() {
  const baseUrl =
    process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL || "https://starx-flow.runs-on.dev";
  const [publishedRelease, history, auditLogs, devicesResult] = await Promise.all([
    getActiveAndroidRelease(),
    listAndroidReleaseHistory(),
    listAndroidReleaseAuditLogs(30),
    supabaseAdmin
      .from("mobile_push_devices")
      .select("id", { count: "exact", head: true })
      .eq("platform", "android")
      .eq("enabled", true)
      .is("revoked_at", null),
  ]);

  const effectiveActive = publishedRelease ?? {
    ...ANDROID_RELEASE,
    approvalStatus: "withdrawn" as const,
    isActive: false,
  };
  const manifest = formatPublicReleaseManifest(effectiveActive, process.env, baseUrl);
  const envApprovedSha = process.env.STARX_ANDROID_APPROVED_SHA256?.trim().toLowerCase() || null;

  return {
    publishedRelease: publishedRelease ?? null,
    manifest,
    history,
    auditLogs,
    envApprovedShaConfigured: Boolean(envApprovedSha),
    envApprovedShaMatchesActive: Boolean(
      publishedRelease && envApprovedSha && envApprovedSha === publishedRelease.sha256.toLowerCase(),
    ),
    fcmConfigured: Boolean(process.env.FCM_SERVICE_ACCOUNT_JSON),
    registeredAndroidDevicesCount: devicesResult.count ?? 0,
  };
}

export async function GET(req: NextRequest) {
  const admin = await verifyAdmin(req);
  if (!admin.ok) return admin.res;

  const state = await buildAdminReleaseState();
  return NextResponse.json({ success: true, ...state });
}

export async function POST(req: NextRequest) {
  const admin = await verifyAdmin(req);
  if (!admin.ok) return admin.res;

  const parsed = ReleaseActionSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid release management payload", issues: parsed.error.issues.slice(0, 5) },
      { status: 400 },
    );
  }

  const data = parsed.data;

  if (data.action === "register") {
    const normalizedSha = data.sha256.toLowerCase();
    const { data: existing } = await supabaseAdmin
      .from("android_releases")
      .select("version_code,approval_status,sha256")
      .eq("version_code", data.versionCode)
      .maybeSingle();

    if (existing?.approval_status === "approved" && existing.sha256 !== normalizedSha) {
      return NextResponse.json(
        { error: `Build ${data.versionCode} is already approved; increment versionCode for a new APK checksum.` },
        { status: 409 },
      );
    }

    const { error } = await supabaseAdmin.from("android_releases").upsert(
      {
        version_code: data.versionCode,
        version_name: data.versionName,
        application_id: "com.starxflow.mobile",
        channel: "production",
        bytes: data.bytes,
        sha256: normalizedSha,
        filename: data.filename,
        download_path: "/api/downloads/android",
        icon_path: "/assets/starx-flow-android-icon.webp",
        min_android: data.minAndroid,
        min_android_sdk: data.minAndroidSdk,
        min_supported_version_code: data.minSupportedVersionCode,
        update_policy: data.updatePolicy,
        approval_status: existing?.approval_status ?? "prepared",
        is_active: existing?.approval_status === "approved" ? undefined : false,
        release_notes: data.releaseNotes,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "version_code" },
    );
    if (error) {
      return NextResponse.json({ error: "Failed to register Android release candidate." }, { status: 500 });
    }

    await recordAndroidReleaseAuditLog({
      versionCode: data.versionCode,
      actorId: admin.userId,
      actorEmail: admin.email,
      action: "register",
      summary: `Registered v${data.versionName} (build ${data.versionCode}) [${data.updatePolicy}]`,
      details: { sha256: normalizedSha, bytes: data.bytes, filename: data.filename },
    });

    return NextResponse.json({ success: true, ...(await buildAdminReleaseState()) }, { status: 201 });
  }

  if (data.action === "update_metadata") {
    const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (data.releaseNotes) patch.release_notes = data.releaseNotes;
    if (data.updatePolicy) patch.update_policy = data.updatePolicy;
    if (data.minSupportedVersionCode !== undefined) {
      patch.min_supported_version_code = data.minSupportedVersionCode;
    }
    if (data.minAndroid) patch.min_android = data.minAndroid;
    if (data.minAndroidSdk !== undefined) patch.min_android_sdk = data.minAndroidSdk;

    const { data: updated, error } = await supabaseAdmin
      .from("android_releases")
      .update(patch)
      .eq("version_code", data.versionCode)
      .select("version_code,version_name,update_policy,min_supported_version_code")
      .maybeSingle();

    if (error || !updated) {
      return NextResponse.json({ error: `Release build ${data.versionCode} not found.` }, { status: 404 });
    }

    revalidatePath("/app");
    await recordAndroidReleaseAuditLog({
      versionCode: data.versionCode,
      actorId: admin.userId,
      actorEmail: admin.email,
      action: "update_metadata",
      summary: `Updated metadata for v${updated.version_name} (build ${data.versionCode})`,
      details: patch,
    });

    return NextResponse.json({ success: true, ...(await buildAdminReleaseState()) });
  }

  if (data.action === "approve_publish") {
    const { data: row, error: fetchError } = await supabaseAdmin
      .from("android_releases")
      .select("*")
      .eq("version_code", data.versionCode)
      .maybeSingle();
    if (fetchError || !row) {
      return NextResponse.json({ error: `Release build ${data.versionCode} not found.` }, { status: 404 });
    }
    const target = mapDbReleaseRow(row as Record<string, unknown>);
    const bucketCheck = await verifyAndroidArtifactInBucket(target.sha256, target.filename);
    if (!bucketCheck.exists) {
      return NextResponse.json(
        { error: bucketCheck.error || "Verified APK artifact must be uploaded to mobile-releases bucket first." },
        { status: 409 },
      );
    }

    const envApprovedSha = process.env.STARX_ANDROID_APPROVED_SHA256?.trim().toLowerCase();
    if (process.env.VERCEL_ENV === "production" && envApprovedSha !== target.sha256.toLowerCase()) {
      return NextResponse.json(
        {
          error: `STARX_ANDROID_APPROVED_SHA256 (${envApprovedSha || "unset"}) does not match build ${target.versionCode} checksum (${target.sha256}). Update STARX_ANDROID_APPROVED_SHA256 before publishing.`,
        },
        { status: 409 },
      );
    }

    const nowIso = new Date().toISOString();
    const { error: clearError } = await supabaseAdmin
      .from("android_releases")
      .update({ is_active: false, updated_at: nowIso })
      .eq("channel", "production")
      .eq("is_active", true);
    if (clearError) {
      return NextResponse.json({ error: "Failed to transition previous active release." }, { status: 500 });
    }

    const publishPatch: Record<string, unknown> = {
      approval_status: "approved",
      is_active: true,
      published_at: nowIso,
      approved_by: admin.userId,
      withdrawn_by: null,
      withdrawn_at: null,
      updated_at: nowIso,
    };
    if (data.updatePolicy) publishPatch.update_policy = data.updatePolicy;
    if (data.minSupportedVersionCode !== undefined) {
      publishPatch.min_supported_version_code = data.minSupportedVersionCode;
    }
    if (data.releaseNotes) publishPatch.release_notes = data.releaseNotes;

    const { error: publishError } = await supabaseAdmin
      .from("android_releases")
      .update(publishPatch)
      .eq("version_code", data.versionCode);
    if (publishError) {
      return NextResponse.json({ error: "Failed to mark release approved and active." }, { status: 500 });
    }

    revalidatePath("/app");
    await recordAndroidReleaseAuditLog({
      versionCode: data.versionCode,
      actorId: admin.userId,
      actorEmail: admin.email,
      action: "approve_publish",
      summary: `Approved & published v${target.version} (build ${target.versionCode})`,
      details: { sha256: target.sha256, updatePolicy: data.updatePolicy ?? target.updatePolicy },
    });

    return NextResponse.json({ success: true, ...(await buildAdminReleaseState()) });
  }

  if (data.action === "withdraw") {
    const nowIso = new Date().toISOString();
    const { data: targetRow, error: targetError } = await supabaseAdmin
      .from("android_releases")
      .update({
        approval_status: "withdrawn",
        is_active: false,
        withdrawn_by: admin.userId,
        withdrawn_at: nowIso,
        updated_at: nowIso,
      })
      .eq("version_code", data.versionCode)
      .select("version_code,version_name")
      .maybeSingle();

    if (targetError || !targetRow) {
      return NextResponse.json({ error: `Release build ${data.versionCode} not found.` }, { status: 404 });
    }

    if (data.fallbackVersionCode && data.fallbackVersionCode !== data.versionCode) {
      await supabaseAdmin
        .from("android_releases")
        .update({ is_active: true, updated_at: nowIso })
        .eq("version_code", data.fallbackVersionCode)
        .eq("approval_status", "approved");
    }

    revalidatePath("/app");
    await recordAndroidReleaseAuditLog({
      versionCode: data.versionCode,
      actorId: admin.userId,
      actorEmail: admin.email,
      action: "withdraw",
      summary: `Withdrew v${targetRow.version_name} (build ${data.versionCode})${data.reason ? `: ${data.reason}` : ""}`,
      details: { reason: data.reason || null, fallbackVersionCode: data.fallbackVersionCode || null },
    });

    return NextResponse.json({ success: true, ...(await buildAdminReleaseState()) });
  }

  // announce_fcm
  const targetRelease =
    (data.versionCode
      ? (await listAndroidReleaseHistory()).find((r) => r.versionCode === data.versionCode)
      : await getActiveAndroidRelease()) ?? null;

  if (!targetRelease || targetRelease.approvalStatus !== "approved") {
    return NextResponse.json(
      { error: "Only an approved release can be announced via Firebase." },
      { status: 400 },
    );
  }

  const pushResult = await sendAndroidAppUpdateAnnouncement({
    versionCode: targetRelease.versionCode,
    versionName: targetRelease.version,
    updatePolicy: targetRelease.updatePolicy,
    title: data.title,
    body: data.body,
  });

  await recordAndroidReleaseAuditLog({
    versionCode: targetRelease.versionCode,
    actorId: admin.userId,
    actorEmail: admin.email,
    action: "announce_fcm",
    summary: `Sent Firebase app_update announcement for v${targetRelease.version} (build ${targetRelease.versionCode})`,
    details: pushResult,
  });

  if (!pushResult.success) {
    return NextResponse.json(
      { error: pushResult.error || "Firebase announcement failed.", announcement: pushResult, ...(await buildAdminReleaseState()) },
      { status: 502 },
    );
  }

  return NextResponse.json({ success: true, announcement: pushResult, ...(await buildAdminReleaseState()) });
}
