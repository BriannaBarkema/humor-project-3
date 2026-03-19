import { createAdminClient } from "@/utils/supabase/admin";
import DashboardClient from "./DashboardClient";

export const dynamic = "force-dynamic";

type SearchParams = Promise<{
  flavorId?: string | string[];
  flavor?: string | string[];
}>;

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const admin = createAdminClient();
  const sp = await searchParams;

  const rawFlavorId = Array.isArray(sp.flavorId) ? sp.flavorId[0] : sp.flavorId;
  const rawFlavor = Array.isArray(sp.flavor) ? sp.flavor[0] : sp.flavor;

  const { data: flavors, error: flavorsError } = await admin
    .from("humor_flavors")
    .select("id,slug,description,created_datetime_utc")
    .order("id", { ascending: true });

  if (flavorsError) throw new Error(flavorsError.message);

  let selectedFlavorId: number | null = null;

  if (rawFlavorId) {
    const n = Number(rawFlavorId);
    if (Number.isFinite(n)) {
      const exists = (flavors ?? []).some((f: any) => Number(f.id) === n);
      if (exists) selectedFlavorId = n;
    }
  }

  if (!selectedFlavorId && rawFlavor && flavors?.length) {
    const f = flavors.find((x: any) => x.slug === rawFlavor);
    if (f) selectedFlavorId = Number(f.id);
  }

  if (!selectedFlavorId && flavors?.length) {
    selectedFlavorId = Number(flavors[0].id);
  }

  const { data: steps, error: stepsError } = selectedFlavorId
    ? await admin
        .from("humor_flavor_steps")
        .select(
          [
            "id",
            "created_datetime_utc",
            "humor_flavor_id",
            "order_by",
            "llm_temperature",
            "llm_input_type_id",
            "llm_output_type_id",
            "llm_model_id",
            "humor_flavor_step_type_id",
            "llm_system_prompt",
            "llm_user_prompt",
            "description",
          ].join(",")
        )
        .eq("humor_flavor_id", selectedFlavorId)
        .order("order_by", { ascending: true })
    : { data: [] as any[], error: null };

  if (stepsError) throw new Error(stepsError.message);

  const { data: captions, error: captionsError } = selectedFlavorId
    ? await admin
        .from("captions")
        .select("id,content,created_datetime_utc,like_count,is_public,is_featured")
        .eq("humor_flavor_id", selectedFlavorId)
        .not("content", "is", null)
        .order("created_datetime_utc", { ascending: false })
        .limit(12)
    : { data: [] as any[], error: null };

  if (captionsError) throw new Error(captionsError.message);

  const { data: inputTypes, error: inputTypesError } = await admin
    .from("llm_input_types")
    .select("id,slug,description")
    .order("id", { ascending: true });

  if (inputTypesError) throw new Error(inputTypesError.message);

  const { data: outputTypes, error: outputTypesError } = await admin
    .from("llm_output_types")
    .select("id,slug,description")
    .order("id", { ascending: true });

  if (outputTypesError) throw new Error(outputTypesError.message);

  const { data: stepTypes, error: stepTypesError } = await admin
    .from("humor_flavor_step_types")
    .select("id,slug,description")
    .order("id", { ascending: true });

  if (stepTypesError) throw new Error(stepTypesError.message);

  const { data: models, error: modelsError } = await admin
    .from("llm_models")
    .select("id,name,is_temperature_supported,llm_provider_id,provider_model_id")
    .order("id", { ascending: true });

  if (modelsError) throw new Error(modelsError.message);

  return (
    <DashboardClient
      key={selectedFlavorId ?? "none"}
      initialFlavors={(flavors ?? []) as any}
      initialSelectedFlavorId={selectedFlavorId}
      initialSteps={(steps ?? []) as any}
      initialCaptions={(captions ?? []) as any}
      inputTypes={(inputTypes ?? []) as any}
      outputTypes={(outputTypes ?? []) as any}
      stepTypes={(stepTypes ?? []) as any}
      models={(models ?? []) as any}
      defaultModelId={1}
    />
  );
}