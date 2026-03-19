"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/utils/supabase/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { revalidatePath } from "next/cache";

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

/** HUMOR FLAVORS */
export async function createFlavor(fd: FormData) {
  await requireAdmin();
  const admin = createAdminClient();

  const slug = reqText(fd.get("slug"), "slug");
  const description = optText(fd.get("description"));

  // IMPORTANT: return the created row so we can redirect by flavorId
  const { data, error } = await admin
    .from("humor_flavors")
    .insert({ slug, description })
    .select("id")
    .single();

  if (error) throw new Error(error.message);

  const newId = Number(data.id);
  revalidatePath("/dashboard");
  redirect(`/dashboard?flavorId=${newId}`);
}

export async function updateFlavor(fd: FormData) {
  await requireAdmin();
  const admin = createAdminClient();

  const id = bigint(fd.get("id"), "id");
  const slug = reqText(fd.get("slug"), "slug");
  const description = optText(fd.get("description"));

  const { error } = await admin.from("humor_flavors").update({ slug, description }).eq("id", id);
  if (error) throw new Error(error.message);

  // Keep the same flavor selected
  revalidatePath("/dashboard");
  redirect(`/dashboard?flavorId=${id}`);
}

export async function deleteFlavor(fd: FormData) {
  await requireAdmin();
  const admin = createAdminClient();

  const id = bigint(fd.get("id"), "id");

  const { error } = await admin.from("humor_flavors").delete().eq("id", id);
  if (error) throw new Error(error.message);

  revalidatePath("/dashboard");
  redirect(`/dashboard`);
}

/** STEPS */
export async function createStep(fd: FormData) {
  await requireAdmin();
  const admin = createAdminClient();

  const humor_flavor_id = bigint(fd.get("humor_flavor_id"), "humor_flavor_id");
  const order_by = smallint(fd.get("order_by"), "order_by");
  const llm_input_type_id = smallint(fd.get("llm_input_type_id"), "llm_input_type_id");
  const llm_output_type_id = smallint(fd.get("llm_output_type_id"), "llm_output_type_id");
  const llm_model_id = smallint(fd.get("llm_model_id"), "llm_model_id");
  const humor_flavor_step_type_id = smallint(fd.get("humor_flavor_step_type_id"), "humor_flavor_step_type_id");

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
  });

  if (error) throw new Error(error.message);

  // IMPORTANT: always redirect with flavorId
  revalidatePath("/dashboard");
  redirect(`/dashboard?flavorId=${humor_flavor_id}`);
}

export async function updateStep(fd: FormData) {
  await requireAdmin();
  const admin = createAdminClient();

  const id = bigint(fd.get("id"), "id");
  const humor_flavor_id = bigint(fd.get("humor_flavor_id"), "humor_flavor_id");

  const patch: any = {
    order_by: smallint(fd.get("order_by"), "order_by"),
    llm_input_type_id: smallint(fd.get("llm_input_type_id"), "llm_input_type_id"),
    llm_output_type_id: smallint(fd.get("llm_output_type_id"), "llm_output_type_id"),
    llm_model_id: smallint(fd.get("llm_model_id"), "llm_model_id"),
    humor_flavor_step_type_id: smallint(fd.get("humor_flavor_step_type_id"), "humor_flavor_step_type_id"),
    llm_temperature: numOrNull(fd.get("llm_temperature")),
    llm_system_prompt: optText(fd.get("llm_system_prompt")),
    llm_user_prompt: optText(fd.get("llm_user_prompt")),
    description: optText(fd.get("description")),
  };

  const { error } = await admin.from("humor_flavor_steps").update(patch).eq("id", id);
  if (error) throw new Error(error.message);

  revalidatePath("/dashboard");
  redirect(`/dashboard?flavorId=${humor_flavor_id}`);
}

export async function deleteStep(fd: FormData) {
  await requireAdmin();
  const admin = createAdminClient();

  const id = bigint(fd.get("id"), "id");
  const humor_flavor_id = bigint(fd.get("humor_flavor_id"), "humor_flavor_id");

  const { error } = await admin.from("humor_flavor_steps").delete().eq("id", id);
  if (error) throw new Error(error.message);

  revalidatePath("/dashboard");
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
    revalidatePath("/dashboard");
    redirect(`/dashboard?flavorId=${humor_flavor_id}`);
  }

  const swapWith = direction === "up" ? idx - 1 : idx + 1;
  if (swapWith < 0 || swapWith >= (steps ?? []).length) {
    revalidatePath("/dashboard");
    redirect(`/dashboard?flavorId=${humor_flavor_id}`);
  }

  const a = steps![idx];
  const b = steps![swapWith];

  const { error: e1 } = await admin.from("humor_flavor_steps").update({ order_by: b.order_by }).eq("id", a.id);
  if (e1) throw new Error(e1.message);

  const { error: e2 } = await admin.from("humor_flavor_steps").update({ order_by: a.order_by }).eq("id", b.id);
  if (e2) throw new Error(e2.message);

  revalidatePath("/dashboard");
  redirect(`/dashboard?flavorId=${humor_flavor_id}`);
}