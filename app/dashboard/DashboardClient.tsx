"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  createFlavor,
  updateFlavor,
  duplicateFlavor,
  deleteFlavor,
  createStep,
  updateStep,
  deleteStep,
  moveStep,
} from "./actions";

type Flavor = {
  id: number;
  slug: string;
  description: string | null;
  created_datetime_utc: string;
};

type Step = {
  id: number;
  created_datetime_utc: string;
  humor_flavor_id: number;
  order_by: number;
  llm_temperature: number | null;
  llm_input_type_id: number;
  llm_output_type_id: number;
  llm_model_id: number;
  humor_flavor_step_type_id: number;
  llm_system_prompt: string | null;
  llm_user_prompt: string | null;
  description: string | null;
};

type Caption = {
  id: string;
  content: string | null;
  created_datetime_utc: string;
  like_count: number;
  is_public: boolean;
  is_featured: boolean;
};

type RefRow = { id: number; slug: string; description: string };
type ModelRow = {
  id: number;
  name: string;
  is_temperature_supported: boolean;
  llm_provider_id: number;
  provider_model_id: string;
};

function suggestDuplicateSlug(existingSlugs: string[], sourceSlug: string) {
  const existing = new Set(existingSlugs);
  const base = `${sourceSlug}-copy`;

  if (!existing.has(base)) return base;

  let suffix = 2;
  while (existing.has(`${base}-${suffix}`)) {
    suffix += 1;
  }

  return `${base}-${suffix}`;
}

export default function DashboardClient(props: {
  initialFlavors: Flavor[];
  initialSelectedFlavorId: number | null;
  initialSteps: Step[];
  initialCaptions: Caption[];
  inputTypes: RefRow[];
  outputTypes: RefRow[];
  stepTypes: RefRow[];
  models: ModelRow[];
  defaultModelId: number;
}) {
  const router = useRouter();

  const {
    initialFlavors,
    initialSelectedFlavorId,
    initialSteps,
    initialCaptions,
    inputTypes,
    outputTypes,
    stepTypes,
    models,
    defaultModelId,
  } = props;

  const [selectedFlavorId, setSelectedFlavorId] = useState<number | null>(
    initialSelectedFlavorId
  );

  const [editingFlavorId, setEditingFlavorId] = useState<number | null>(null);
  const [editingStepId, setEditingStepId] = useState<number | null>(null);

  const [testFile, setTestFile] = useState<File | null>(null);
  const [testing, startTesting] = useTransition();
  const [testResult, setTestResult] = useState<any>(null);
  const [testError, setTestError] = useState<string | null>(null);

  useEffect(() => {
    setSelectedFlavorId(initialSelectedFlavorId);
    setEditingFlavorId(null);
    setEditingStepId(null);
    setTestResult(null);
    setTestError(null);
  }, [initialSelectedFlavorId]);

  const selectedFlavor = useMemo(() => {
    if (!selectedFlavorId) return null;
    return initialFlavors.find((f) => Number(f.id) === Number(selectedFlavorId)) ?? null;
  }, [initialFlavors, selectedFlavorId]);

  const suggestedDuplicateSlug = useMemo(() => {
    if (!selectedFlavor) return "";

    return suggestDuplicateSlug(
      (initialFlavors ?? []).map((flavor) => flavor.slug),
      selectedFlavor.slug
    );
  }, [initialFlavors, selectedFlavor]);

  const stepsForSelected = useMemo(() => {
    if (!selectedFlavorId) return [];
    return (initialSteps ?? [])
      .filter((s) => Number(s.humor_flavor_id) === Number(selectedFlavorId))
      .slice()
      .sort((a, b) => Number(a.order_by) - Number(b.order_by));
  }, [initialSteps, selectedFlavorId]);

  const inputLabel = useMemo(() => new Map(inputTypes.map((x) => [x.id, x.slug])), [inputTypes]);
  const outputLabel = useMemo(() => new Map(outputTypes.map((x) => [x.id, x.slug])), [outputTypes]);
  const stepTypeLabel = useMemo(() => new Map(stepTypes.map((x) => [x.id, x.slug])), [stepTypes]);
  const modelLabel = useMemo(() => new Map(models.map((x) => [x.id, x.name])), [models]);
  const modelTempSupported = useMemo(
    () => new Map(models.map((x) => [x.id, !!x.is_temperature_supported])),
    [models]
  );

  const suggestedNextOrder = useMemo(() => {
    const max = stepsForSelected.reduce((m, s) => Math.max(m, Number(s.order_by)), 0);
    return max + 1;
  }, [stepsForSelected]);

  function selectFlavor(id: number) {
    setSelectedFlavorId(id);
    setEditingFlavorId(null);
    setEditingStepId(null);
    setTestResult(null);
    setTestError(null);

    router.replace(`/dashboard?flavorId=${id}`);
    router.refresh();
  }

  async function runTest() {
    setTestError(null);
    setTestResult(null);

    if (!selectedFlavorId) {
      setTestError("Pick a humor flavor first.");
      return;
    }
    if (!testFile) {
      setTestError("Choose an image file to test.");
      return;
    }

    startTesting(async () => {
      try {
        const fd = new FormData();
        fd.append("file", testFile);
        fd.append("humorFlavorId", String(selectedFlavorId));

        const res = await fetch("/api/pipeline/test-flavor", {
          method: "POST",
          body: fd,
        });

        if (!res.ok) {
          const txt = await res.text();
          setTestError(`Test failed (${res.status}): ${txt}`);
          return;
        }

        const json = await res.json();
        setTestResult(json);
      } catch (e: any) {
        setTestError(e?.message ?? "Unknown error");
      }
    });
  }

  return (
    <div style={styles.shell}>
      <section style={styles.panel}>
        <div style={styles.panelHeader}>
          <div>
            <div style={styles.h1}>Humor flavors</div>
            <div style={styles.subtle}>Create + manage prompt chains.</div>
          </div>
        </div>

        <div style={styles.card}>
          <div style={{ fontWeight: 900, marginBottom: 10 }}>Create flavor</div>
          <form action={createFlavor} style={styles.formGrid2}>
            <input name="slug" placeholder="slug (unique)" style={styles.input} />
            <input name="description" placeholder="description (optional)" style={styles.input} />
            <button type="submit" style={styles.btnPrimary}>
              Create
            </button>
          </form>
        </div>

        <div style={styles.card}>
          <div style={{ fontWeight: 900, marginBottom: 10 }}>Duplicate selected flavor</div>

          {!selectedFlavor ? (
            <div style={{ opacity: 0.75 }}>Pick a flavor to duplicate it with all of its steps.</div>
          ) : (
            <form action={duplicateFlavor} style={styles.formGrid2}>
              <input type="hidden" name="source_flavor_id" value={selectedFlavor.id} />
              <input
                name="slug"
                defaultValue={suggestedDuplicateSlug}
                placeholder="new slug (unique)"
                style={styles.input}
              />
              <input
                name="description"
                defaultValue={selectedFlavor.description ?? ""}
                placeholder="description (optional)"
                style={styles.input}
              />
              <div style={styles.subtle}>
                Copies <span style={styles.mono}>{selectedFlavor.slug}</span> and all related steps into a new flavor.
              </div>
              <button type="submit" style={styles.btnPrimary}>
                Duplicate flavor + steps
              </button>
            </form>
          )}
        </div>

        <div style={styles.card}>
          <div style={{ fontWeight: 900, marginBottom: 10 }}>Existing flavors</div>

          <div style={{ display: "grid", gap: 8 }}>
            {(initialFlavors ?? []).map((f) => {
              const active = Number(f.id) === Number(selectedFlavorId);
              const isEditing = editingFlavorId === f.id;

              return (
                <div key={f.id} style={{ ...styles.row, ...(active ? styles.rowActive : {}) }}>
                  <button
                    type="button"
                    onClick={() => selectFlavor(Number(f.id))}
                    style={styles.rowMainBtn}
                    title="Select"
                  >
                    <div style={{ fontWeight: 950 }}>{f.slug}</div>
                    <div style={{ opacity: 0.75, fontSize: 12 }}>
                      {f.description ?? "(no description)"}
                    </div>
                  </button>

                  {isEditing ? (
                    <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                      <form action={updateFlavor} style={{ display: "flex", gap: 8, alignItems: "center" }}>
                        <input type="hidden" name="id" value={f.id} />
                        <input name="slug" defaultValue={f.slug} style={styles.inputSmall} />
                        <input
                          name="description"
                          defaultValue={f.description ?? ""}
                          style={{ ...styles.inputSmall, width: 220 }}
                        />
                        <button type="submit" style={styles.btnPrimarySmall}>
                          Save
                        </button>
                      </form>
                      <button type="button" onClick={() => setEditingFlavorId(null)} style={styles.btnSecondarySmall}>
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                      <button type="button" onClick={() => setEditingFlavorId(f.id)} style={styles.btnSecondarySmall}>
                        Edit
                      </button>
                      <form action={deleteFlavor}>
                        <input type="hidden" name="id" value={f.id} />
                        <button type="submit" style={styles.btnDangerSmall}>
                          Delete
                        </button>
                      </form>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <section style={styles.panel}>
        <div style={styles.panelHeader}>
          <div>
            <div style={styles.h1}>Steps</div>
            <div style={styles.subtle}>
              {selectedFlavor ? (
                <>
                  Managing steps for <span style={styles.mono}>{selectedFlavor.slug}</span>
                </>
              ) : (
                "Select a flavor to manage its steps."
              )}
            </div>
          </div>
        </div>

        {!selectedFlavorId ? (
          <div style={styles.card}>Pick a flavor on the left.</div>
        ) : (
          <>
            <div style={styles.card}>
              <div style={{ fontWeight: 900, marginBottom: 10 }}>Add step</div>
              <form action={createStep} style={styles.stepCreateGrid}>
                <input type="hidden" name="humor_flavor_id" value={selectedFlavorId} />

                <label style={styles.field}>
                  <div style={styles.label}>order_by</div>
                  <input
                    name="order_by"
                    defaultValue={String(suggestedNextOrder)}
                    style={styles.inputSmall}
                  />
                </label>

                <label style={styles.field}>
                  <div style={styles.label}>step_type</div>
                  <select name="humor_flavor_step_type_id" defaultValue="3" style={styles.select}>
                    {stepTypes.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.id}: {t.slug}
                      </option>
                    ))}
                  </select>
                </label>

                <label style={styles.field}>
                  <div style={styles.label}>input_type</div>
                  <select name="llm_input_type_id" defaultValue="2" style={styles.select}>
                    {inputTypes.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.id}: {t.slug}
                      </option>
                    ))}
                  </select>
                </label>

                <label style={styles.field}>
                  <div style={styles.label}>output_type</div>
                  <select name="llm_output_type_id" defaultValue="1" style={styles.select}>
                    {outputTypes.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.id}: {t.slug}
                      </option>
                    ))}
                  </select>
                </label>

                <label style={styles.field}>
                  <div style={styles.label}>model_id</div>
                  <select name="llm_model_id" defaultValue={String(defaultModelId)} style={styles.select}>
                    {models.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.id}: {m.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label style={styles.field}>
                  <div style={styles.label}>temperature</div>
                  <input name="llm_temperature" placeholder="(optional)" style={styles.inputSmall} />
                </label>

                <label style={{ ...styles.field, gridColumn: "1 / -1" }}>
                  <div style={styles.label}>description</div>
                  <input name="description" placeholder="(optional)" style={styles.input} />
                </label>

                <label style={{ ...styles.field, gridColumn: "1 / -1" }}>
                  <div style={styles.label}>system prompt</div>
                  <textarea name="llm_system_prompt" placeholder="(optional)" style={styles.textarea} />
                </label>

                <label style={{ ...styles.field, gridColumn: "1 / -1" }}>
                  <div style={styles.label}>user prompt</div>
                  <textarea name="llm_user_prompt" placeholder="(optional)" style={styles.textarea} />
                </label>

                <button type="submit" style={styles.btnPrimary}>
                  Create step
                </button>
              </form>
            </div>

            <div style={styles.card}>
              <div style={{ fontWeight: 900, marginBottom: 10 }}>Existing steps</div>

              {stepsForSelected.length === 0 ? (
                <div style={{ opacity: 0.75 }}>No steps yet.</div>
              ) : (
                <div style={{ display: "grid", gap: 10 }}>
                  {stepsForSelected.map((s, idx) => {
                    const isEditing = editingStepId === s.id;
                    const tempSupported = !!modelTempSupported.get(Number(s.llm_model_id));

                    return (
                      <div key={s.id} style={styles.stepRow}>
                        <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                          <div style={styles.badge}>#{s.order_by}</div>
                          <div style={{ fontWeight: 950 }}>
                            {stepTypeLabel.get(Number(s.humor_flavor_step_type_id)) ??
                              `type_${s.humor_flavor_step_type_id}`}
                          </div>
                          <div style={{ opacity: 0.7, fontSize: 12 }}>
                            in:{inputLabel.get(Number(s.llm_input_type_id)) ?? s.llm_input_type_id} • out:
                            {outputLabel.get(Number(s.llm_output_type_id)) ?? s.llm_output_type_id} • model:
                            {modelLabel.get(Number(s.llm_model_id)) ?? s.llm_model_id}
                            {tempSupported ? "" : " (no temp)"}
                          </div>

                          <div style={{ marginLeft: "auto", display: "flex", gap: 8 }}>
                            <form action={moveStep}>
                              <input type="hidden" name="step_id" value={s.id} />
                              <input type="hidden" name="humor_flavor_id" value={selectedFlavorId} />
                              <input type="hidden" name="direction" value="up" />
                              <button type="submit" style={styles.btnSecondarySmall} disabled={idx === 0}>
                                ↑
                              </button>
                            </form>
                            <form action={moveStep}>
                              <input type="hidden" name="step_id" value={s.id} />
                              <input type="hidden" name="humor_flavor_id" value={selectedFlavorId} />
                              <input type="hidden" name="direction" value="down" />
                              <button
                                type="submit"
                                style={styles.btnSecondarySmall}
                                disabled={idx === stepsForSelected.length - 1}
                              >
                                ↓
                              </button>
                            </form>
                          </div>
                        </div>

                        <div style={{ marginTop: 8, display: "grid", gap: 8 }}>
                          {!isEditing ? (
                            <>
                              <div style={{ opacity: 0.75, fontSize: 13 }}>
                                {s.description ?? "(no description)"}
                              </div>

                              <div style={styles.promptPreview}>
                                <div style={styles.promptTitle}>System</div>
                                <div style={styles.promptText}>{s.llm_system_prompt ?? "(none)"}</div>
                              </div>

                              <div style={styles.promptPreview}>
                                <div style={styles.promptTitle}>User</div>
                                <div style={styles.promptText}>{s.llm_user_prompt ?? "(none)"}</div>
                              </div>

                              <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                                <button type="button" onClick={() => setEditingStepId(s.id)} style={styles.btnSecondarySmall}>
                                  Edit
                                </button>

                                <form action={deleteStep}>
                                  <input type="hidden" name="id" value={s.id} />
                                  <input type="hidden" name="humor_flavor_id" value={selectedFlavorId} />
                                  <button type="submit" style={styles.btnDangerSmall}>
                                    Delete
                                  </button>
                                </form>
                              </div>
                            </>
                          ) : (
                            <div style={{ display: "grid", gap: 10 }}>
                              <form action={updateStep} style={styles.stepEditGrid}>
                                <input type="hidden" name="id" value={s.id} />
                                <input type="hidden" name="humor_flavor_id" value={selectedFlavorId} />

                                <label style={styles.field}>
                                  <div style={styles.label}>order_by</div>
                                  <input name="order_by" defaultValue={String(s.order_by)} style={styles.inputSmall} />
                                </label>

                                <label style={styles.field}>
                                  <div style={styles.label}>step_type</div>
                                  <select
                                    name="humor_flavor_step_type_id"
                                    defaultValue={String(s.humor_flavor_step_type_id)}
                                    style={styles.select}
                                  >
                                    {stepTypes.map((t) => (
                                      <option key={t.id} value={t.id}>
                                        {t.id}: {t.slug}
                                      </option>
                                    ))}
                                  </select>
                                </label>

                                <label style={styles.field}>
                                  <div style={styles.label}>input_type</div>
                                  <select
                                    name="llm_input_type_id"
                                    defaultValue={String(s.llm_input_type_id)}
                                    style={styles.select}
                                  >
                                    {inputTypes.map((t) => (
                                      <option key={t.id} value={t.id}>
                                        {t.id}: {t.slug}
                                      </option>
                                    ))}
                                  </select>
                                </label>

                                <label style={styles.field}>
                                  <div style={styles.label}>output_type</div>
                                  <select
                                    name="llm_output_type_id"
                                    defaultValue={String(s.llm_output_type_id)}
                                    style={styles.select}
                                  >
                                    {outputTypes.map((t) => (
                                      <option key={t.id} value={t.id}>
                                        {t.id}: {t.slug}
                                      </option>
                                    ))}
                                  </select>
                                </label>

                                <label style={styles.field}>
                                  <div style={styles.label}>model_id</div>
                                  <select
                                    name="llm_model_id"
                                    defaultValue={String(s.llm_model_id)}
                                    style={styles.select}
                                  >
                                    {models.map((m) => (
                                      <option key={m.id} value={m.id}>
                                        {m.id}: {m.name}
                                      </option>
                                    ))}
                                  </select>
                                </label>

                                <label style={styles.field}>
                                  <div style={styles.label}>temperature</div>
                                  <input
                                    name="llm_temperature"
                                    defaultValue={s.llm_temperature ?? ""}
                                    placeholder={tempSupported ? "(optional)" : "(model ignores temp)"}
                                    style={styles.inputSmall}
                                  />
                                </label>

                                <label style={{ ...styles.field, gridColumn: "1 / -1" }}>
                                  <div style={styles.label}>description</div>
                                  <input name="description" defaultValue={s.description ?? ""} style={styles.input} />
                                </label>

                                <label style={{ ...styles.field, gridColumn: "1 / -1" }}>
                                  <div style={styles.label}>system prompt</div>
                                  <textarea name="llm_system_prompt" defaultValue={s.llm_system_prompt ?? ""} style={styles.textarea} />
                                </label>

                                <label style={{ ...styles.field, gridColumn: "1 / -1" }}>
                                  <div style={styles.label}>user prompt</div>
                                  <textarea name="llm_user_prompt" defaultValue={s.llm_user_prompt ?? ""} style={styles.textarea} />
                                </label>

                                <button type="submit" style={styles.btnPrimarySmall}>
                                  Save
                                </button>
                              </form>

                              <button type="button" onClick={() => setEditingStepId(null)} style={styles.btnSecondarySmall}>
                                Cancel
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        )}
      </section>

      <section style={styles.panel}>
        <div style={styles.panelHeader}>
          <div>
            <div style={styles.h1}>Test flavor</div>
            <div style={styles.subtle}>Upload an image → generate captions via REST API.</div>
          </div>
        </div>

        <div style={styles.card}>
          <div style={{ fontWeight: 900, marginBottom: 10 }}>Image test</div>

          <div style={{ display: "grid", gap: 10 }}>
            <input
              type="file"
              accept="image/jpeg,image/jpg,image/png,image/webp,image/gif,image/heic"
              onChange={(e) => setTestFile(e.target.files?.[0] ?? null)}
            />

            <button
              type="button"
              onClick={runTest}
              style={styles.btnPrimary}
              disabled={!selectedFlavorId || !testFile || testing}
            >
              {testing ? "Testing..." : "Generate captions"}
            </button>

            {testError && <div style={styles.errorBox}>{testError}</div>}

            {testResult && (
              <div style={{ display: "grid", gap: 10 }}>
                <div style={styles.kv}>
                  <div style={styles.k}>imageId</div>
                  <div style={styles.vMono}>{testResult.imageId}</div>
                </div>

                <div style={styles.kv}>
                  <div style={styles.k}>cdnUrl</div>
                  <div style={{ ...styles.vMono, overflowWrap: "anywhere" }}>{testResult.cdnUrl}</div>
                </div>

                <div style={{ fontWeight: 900 }}>Captions</div>
                <div style={{ display: "grid", gap: 8 }}>
                  {(Array.isArray(testResult.captions) ? testResult.captions : []).map((c: any, i: number) => {
                    const text = c?.content ?? c?.caption ?? c?.text ?? JSON.stringify(c);
                    return (
                      <div key={i} style={styles.captionCard}>
                        <div style={{ fontWeight: 900, marginBottom: 4 }}>#{i + 1}</div>
                        <div style={{ opacity: 0.9 }}>{text}</div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>

        <div style={styles.card}>
          <div style={{ fontWeight: 900, marginBottom: 10 }}>Recent captions</div>

          {!selectedFlavor ? (
            <div style={{ opacity: 0.75 }}>Pick a flavor to view its captions.</div>
          ) : initialCaptions.length === 0 ? (
            <div style={{ opacity: 0.75 }}>
              No captions found yet for <span style={styles.mono}>{selectedFlavor.slug}</span>.
            </div>
          ) : (
            <div style={{ display: "grid", gap: 8 }}>
              {initialCaptions.map((c) => (
                <div key={c.id} style={styles.captionHistoryCard}>
                  <div style={styles.captionHistoryText}>{c.content ?? "(empty caption)"}</div>

                  <div style={styles.captionMeta}>
                    <span>{new Date(c.created_datetime_utc).toLocaleString()}</span>
                    <span>♥ {c.like_count}</span>
                    <span>{c.is_public ? "public" : "private"}</span>
                    {c.is_featured ? <span>featured</span> : null}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  shell: {
    display: "grid",
    gridTemplateColumns: "360px 1fr 420px",
    gap: 14,
    alignItems: "start",
  },

  panel: { display: "grid", gap: 12 },
  panelHeader: { display: "flex", justifyContent: "space-between", alignItems: "end" },

  h1: { fontSize: 22, fontWeight: 950, letterSpacing: -0.2 },
  subtle: { opacity: 0.75, fontSize: 13, marginTop: 4 },

  card: {
    border: "1px solid var(--panel-border)",
    background: "var(--panel-bg)",
    borderRadius: 18,
    padding: 14,
    overflow: "hidden",
  },

  formGrid2: { display: "grid", gridTemplateColumns: "1fr", gap: 10 },

  row: {
    display: "flex",
    gap: 10,
    alignItems: "center",
    padding: 10,
    borderRadius: 14,
    border: "1px solid var(--panel-border)",
    background: "var(--panel-bg)",
  },
  rowActive: { border: "1px solid var(--field-border)" },
  rowMainBtn: {
    flex: "1 1 auto",
    minWidth: 0,
    textAlign: "left",
    background: "transparent",
    border: "none",
    color: "inherit",
    cursor: "pointer",
  },

  stepCreateGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
    gap: 10,
    alignItems: "start",
  },

  stepRow: {
    padding: 12,
    borderRadius: 16,
    border: "1px solid var(--panel-border)",
    background: "var(--panel-bg)",
  },

  stepEditGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
    gap: 10,
    alignItems: "start",
  },

  badge: {
    fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
    fontSize: 12,
    padding: "4px 8px",
    borderRadius: 999,
    border: "1px solid var(--panel-border)",
    background: "var(--panel-bg)",
  },

  field: { display: "grid", gap: 6 },
  label: { fontSize: 12, opacity: 0.75, fontWeight: 900 },

  input: {
    width: "100%",
    padding: "10px 12px",
    borderRadius: 12,
    border: "1px solid var(--field-border)",
    background: "var(--field-bg)",
    color: "inherit",
  },
  inputSmall: {
    width: "100%",
    padding: "9px 10px",
    borderRadius: 12,
    border: "1px solid var(--field-border)",
    background: "var(--field-bg)",
    color: "inherit",
    fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
    fontSize: 12.5,
  },
  select: {
    width: "100%",
    padding: "9px 10px",
    borderRadius: 12,
    border: "1px solid var(--field-border)",
    background: "var(--field-bg)",
    color: "inherit",
  },
  textarea: {
    width: "100%",
    minHeight: 80,
    padding: "10px 12px",
    borderRadius: 12,
    border: "1px solid var(--field-border)",
    background: "var(--field-bg)",
    color: "inherit",
    resize: "vertical",
  },

  promptPreview: {
    border: "1px solid var(--panel-border)",
    background: "var(--panel-bg)",
    borderRadius: 12,
    padding: 10,
  },
  promptTitle: { fontSize: 12, fontWeight: 900, opacity: 0.75, marginBottom: 6 },
  promptText: { fontSize: 13, opacity: 0.9, whiteSpace: "pre-wrap" },

  btnPrimary: {
    padding: "10px 12px",
    borderRadius: 12,
    border: "1px solid var(--field-border)",
    background: "var(--field-bg)",
    color: "inherit",
    fontWeight: 900,
    cursor: "pointer",
    width: "fit-content",
  },
  btnPrimarySmall: {
    padding: "8px 10px",
    borderRadius: 12,
    border: "1px solid var(--field-border)",
    background: "var(--field-bg)",
    color: "inherit",
    fontWeight: 900,
    cursor: "pointer",
    width: "fit-content",
    fontSize: 12.5,
  },
  btnSecondarySmall: {
    padding: "8px 10px",
    borderRadius: 12,
    border: "1px solid var(--panel-border)",
    background: "transparent",
    color: "inherit",
    fontWeight: 900,
    cursor: "pointer",
    width: "fit-content",
    fontSize: 12.5,
  },
  btnDangerSmall: {
    padding: "8px 10px",
    borderRadius: 12,
    border: "1px solid var(--danger-border)",
    background: "var(--danger-bg)",
    color: "inherit",
    fontWeight: 900,
    cursor: "pointer",
    width: "fit-content",
    fontSize: 12.5,
  },

  mono: {
    fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
  },

  errorBox: {
    padding: 10,
    borderRadius: 12,
    border: "1px solid var(--danger-border)",
    background: "var(--danger-bg)",
  },

  kv: { display: "grid", gridTemplateColumns: "100px 1fr", gap: 10, alignItems: "start" },
  k: { opacity: 0.7, fontSize: 12, fontWeight: 900 },
  vMono: { fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace", fontSize: 12.5 },

  captionCard: {
    padding: 10,
    borderRadius: 14,
    border: "1px solid var(--panel-border)",
    background: "var(--panel-bg)",
  },

  captionHistoryCard: {
    padding: 10,
    borderRadius: 14,
    border: "1px solid var(--panel-border)",
    background: "var(--panel-bg)",
    display: "grid",
    gap: 8,
  },

  captionHistoryText: {
    opacity: 0.95,
    whiteSpace: "pre-wrap",
    overflowWrap: "anywhere",
    fontSize: 14,
    lineHeight: 1.4,
  },

  captionMeta: {
    display: "flex",
    gap: 10,
    flexWrap: "wrap",
    fontSize: 12,
    opacity: 0.7,
  },
};