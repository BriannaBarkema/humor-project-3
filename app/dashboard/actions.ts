"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/utils/supabase/server";
import { createAdminClient } from "@/utils/supabase/admin";

async function requireAdmin() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login?next=/dashboard");

  const { data: profile } = await supabase
    .from("profiles")
    .select("is_superadmin,is_matrix_admin")
    .eq("id", user.id)
    .single();

  if (!(profile?.is_superadmin || profile?.is_matrix_admin)) {
    redirect("/login?next=/dashboard");
  }

  return user;
}

function reqText(v: FormDataEntryValue | null, field: string) {
  const s = String(v ?? "").trim();
  if (!s) throw new Error(`${field} is required`);
  return s;
}

function optText(v: FormDataEntryValue | null) {
  const s = String(v ?? "").trim();
  return s ? s : null;
}

function numOrNull(v: FormDataEntryValue | null) {
  const s = String(v ?? "").trim();
  if (!s) return null;
  const n = Number(s);
  if (Number.isNaN(n)) throw new Error("Invalid number");
  return n;
}

function smallint(v: FormDataEntryValue | null, field: string) {
  const s = String(v ?? "").trim();
  if (!s) throw new Error(`${field} is required`);
  const n = Number(s);
  if (!Number.isInteger(n)) throw new Error(`${field} must be an integer`);
  if (n < -32768 || n > 32767) throw new Error(`${field} must fit in smallint`);
  return n;
}

function bigint(v: FormDataEntryValue | null, field: string) {
  const s = String(v ?? "").trim();
  if (!s) throw new Error(`${field} is required`);
  const n = Number(s);
  if (!Number.isInteger(n)) throw new Error(`${field} must be an integer`);
  if (n < 1) throw new Error(`${field} must be >= 1`);
  return n;
}

async function ensureUniqueFlavorSlug(admin: any, preferredSlug: string) {
  const base = preferredSlug.trim();

  const { data, error } = await admin
    .from("humor_flavors")
    .select("slug");

  if (error) throw new Error(error.message);

  const existing = new Set((data ?? []).map((row: any) => String(row.slug)));

  if (!existing.has(base)) return base;

  let suffix = 2;
  while (existing.has(`${base}-${suffix}`)) {
    suffix += 1;
  }

  return `${base}-${suffix}`;
}

/** HUMOR FLAVORS */
export async function createFlavor(fd: FormData) {
  const user = await requireAdmin();
  const admin = createAdminClient();

  const slug = reqText(fd.get("slug"), "slug");
  const description = optText(fd.get("description"));

  const { data, error } = await admin
    .from("humor_flavors")
    .insert({
      slug,
      description,
      created_by_user_id: user.id,
    })
    .select("id")
    .single();

  if (error) throw new Error(error.message);

  const newId = Number(data.id);
  redirect(`/dashboard?flavorId=${newId}`);
}

export async function duplicateFlavor(fd: FormData) {
  const user = await requireAdmin();
  const admin = createAdminClient();

  const sourceFlavorId = bigint(fd.get("source_flavor_id"), "source_flavor_id");
  const requestedSlug = reqText(fd.get("slug"), "slug");
  const requestedDescription = optText(fd.get("description"));

  const { data: sourceFlavor, error: sourceFlavorError } = await admin
    .from("humor_flavors")
    .select("id,description")
    .eq("id", sourceFlavorId)
    .single();

  if (sourceFlavorError) throw new Error(sourceFlavorError.message);

  const { data: sourceSteps, error: sourceStepsError } = await admin
    .from("humor_flavor_steps")
    .select(
      [
        "order_by",
        "llm_input_type_id",
        "llm_output_type_id",
        "llm_model_id",
        "humor_flavor_step_type_id",
        "llm_temperature",
        "llm_system_prompt",
        "llm_user_prompt",
        "description",
      ].join(",")
    )
    .eq("humor_flavor_id", sourceFlavorId)
    .order("order_by", { ascending: true });

  if (sourceStepsError) throw new Error(sourceStepsError.message);

  const slug = await ensureUniqueFlavorSlug(admin, requestedSlug);

  const { data: newFlavor, error: insertFlavorError } = await admin
    .from("humor_flavors")
    .insert({
      slug,
      description: requestedDescription ?? sourceFlavor.description ?? null,
      created_by_user_id: user.id,
    })
    .select("id")
    .single();

  if (insertFlavorError) throw new Error(insertFlavorError.message);

  const newFlavorId = Number(newFlavor.id);

  const stepRows = (sourceSteps ?? []).map((step: any) => ({
    humor_flavor_id: newFlavorId,
    order_by: step.order_by,
    llm_input_type_id: step.llm_input_type_id,
    llm_output_type_id: step.llm_output_type_id,
    llm_model_id: step.llm_model_id,
    humor_flavor_step_type_id: step.humor_flavor_step_type_id,
    llm_temperature: step.llm_temperature,
    llm_system_prompt: step.llm_system_prompt,
    llm_user_prompt: step.llm_user_prompt,
    description: step.description,
    created_by_user_id: user.id,
  }));

  if (stepRows.length > 0) {
    const { error: insertStepsError } = await admin
      .from("humor_flavor_steps")
      .insert(stepRows);

    if (insertStepsError) {
      await admin.from("humor_flavors").delete().eq("id", newFlavorId);
      throw new Error(insertStepsError.message);
    }
  }

  redirect(`/dashboard?flavorId=${newFlavorId}`);
}

export async function updateFlavor(fd: FormData) {
  const user = await requireAdmin();
  const admin = createAdminClient();

  const id = bigint(fd.get("id"), "id");
  const slug = reqText(fd.get("slug"), "slug");
  const description = optText(fd.get("description"));

  const patch: any = {
    slug,
    description,
    modified_by_user_id: user.id,
  };

  const { error } = await admin
    .from("humor_flavors")
    .update(patch)
    .eq("id", id);

  if (error) throw new Error(error.message);

  redirect(`/dashboard?flavorId=${id}`);
}

export async function deleteFlavor(fd: FormData) {
  await requireAdmin();
  const admin = createAdminClient();

  const id = bigint(fd.get("id"), "id");

  const { error } = await admin.from("humor_flavors").delete().eq("id", id);
  if (error) throw new Error(error.message);

  redirect(`/dashboard`);
}

/** STEPS */
export async function createStep(fd: FormData) {
  const user = await requireAdmin();
  const admin = createAdminClient();

  const humor_flavor_id = bigint(fd.get("humor_flavor_id"), "humor_flavor_id");
  const order_by = smallint(fd.get("order_by"), "order_by");
  const llm_input_type_id = smallint(fd.get("llm_input_type_id"), "llm_input_type_id");
  const llm_output_type_id = smallint(fd.get("llm_output_type_id"), "llm_output_type_id");
  const llm_model_id = smallint(fd.get("llm_model_id"), "llm_model_id");
  const humor_flavor_step_type_id = smallint(
    fd.get("humor_flavor_step_type_id"),
    "humor_flavor_step_type_id"
  );

  const llm_temperature = numOrNull(fd.get("llm_temperature"));
  const llm_system_prompt = optText(fd.get("llm_system_prompt"));
  const llm_user_prompt = optText(fd.get("llm_user_prompt"));
  const description = optText(fd.get("description"));

  const { error } = await admin.from("humor_flavor_steps").insert({
    humor_flavor_id,
    order_by,
    llm_input_type_id,
    llm_output_type_id,
    llm_model_id,
    humor_flavor_step_type_id,
    llm_temperature,
    llm_system_prompt,
    llm_user_prompt,
    description,
    created_by_user_id: user.id,
  });

  if (error) throw new Error(error.message);

  redirect(`/dashboard?flavorId=${humor_flavor_id}`);
}

export async function updateStep(fd: FormData) {
  const user = await requireAdmin();
  const admin = createAdminClient();

  const id = bigint(fd.get("id"), "id");
  const humor_flavor_id = bigint(fd.get("humor_flavor_id"), "humor_flavor_id");

  const patch: any = {
    order_by: smallint(fd.get("order_by"), "order_by"),
    llm_input_type_id: smallint(fd.get("llm_input_type_id"), "llm_input_type_id"),
    llm_output_type_id: smallint(fd.get("llm_output_type_id"), "llm_output_type_id"),
    llm_model_id: smallint(fd.get("llm_model_id"), "llm_model_id"),
    humor_flavor_step_type_id: smallint(
      fd.get("humor_flavor_step_type_id"),
      "humor_flavor_step_type_id"
    ),
    llm_temperature: numOrNull(fd.get("llm_temperature")),
    llm_system_prompt: optText(fd.get("llm_system_prompt")),
    llm_user_prompt: optText(fd.get("llm_user_prompt")),
    description: optText(fd.get("description")),
    modified_by_user_id: user.id,
  };

  const { error } = await admin.from("humor_flavor_steps").update(patch).eq("id", id);
  if (error) throw new Error(error.message);

  redirect(`/dashboard?flavorId=${humor_flavor_id}`);
}

export async function deleteStep(fd: FormData) {
  await requireAdmin();
  const admin = createAdminClient();

  const id = bigint(fd.get("id"), "id");
  const humor_flavor_id = bigint(fd.get("humor_flavor_id"), "humor_flavor_id");

  const { error } = await admin.from("humor_flavor_steps").delete().eq("id", id);
  if (error) throw new Error(error.message);

  redirect(`/dashboard?flavorId=${humor_flavor_id}`);
}

/** REORDER: swap order_by with neighbor */
export async function moveStep(fd: FormData) {
  await requireAdmin();
  const admin = createAdminClient();

  const step_id = bigint(fd.get("step_id"), "step_id");
  const humor_flavor_id = bigint(fd.get("humor_flavor_id"), "humor_flavor_id");
  const direction = reqText(fd.get("direction"), "direction"); // "up" | "down"

  const { data: steps, error: listErr } = await admin
    .from("humor_flavor_steps")
    .select("id,order_by")
    .eq("humor_flavor_id", humor_flavor_id)
    .order("order_by", { ascending: true });

  if (listErr) throw new Error(listErr.message);

  const idx = (steps ?? []).findIndex((s: any) => Number(s.id) === Number(step_id));
  if (idx === -1) {
    redirect(`/dashboard?flavorId=${humor_flavor_id}`);
  }

  const swapWith = direction === "up" ? idx - 1 : idx + 1;
  if (swapWith < 0 || swapWith >= (steps ?? []).length) {
    redirect(`/dashboard?flavorId=${humor_flavor_id}`);
  }

  const a = steps![idx];
  const b = steps![swapWith];

  const { error: e1 } = await admin
    .from("humor_flavor_steps")
    .update({ order_by: b.order_by })
    .eq("id", a.id);

  if (e1) throw new Error(e1.message);

  const { error: e2 } = await admin
    .from("humor_flavor_steps")
    .update({ order_by: a.order_by })
    .eq("id", b.id);

  if (e2) throw new Error(e2.message);

  redirect(`/dashboard?flavorId=${humor_flavor_id}`);
}