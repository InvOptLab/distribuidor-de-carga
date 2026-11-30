"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Autocomplete,
  Box,
  Chip,
  Link as MuiLink,
  TextField,
  Typography,
} from "@mui/material";
import {
  ExpandMore as ExpandIcon,
  NightsStay as NightIcon,
  Translate as EnglishIcon,
  CheckCircle as ActiveIcon,
  RadioButtonUnchecked as InactiveIcon,
  WarningAmber as WarningIcon,
  CheckCircleOutline as OkIcon,
} from "@mui/icons-material";
import { useTranslations } from "next-intl";
import { useAlertsContext } from "@/context/Alerts";
import type { Disciplina } from "@/algoritmo/communs/interfaces/interfaces";
import { useNivelLabel } from "@/components/Turma/NivelChip";
import { formatEspelho } from "@/context/Global/utils";
import { conflictDetails } from "../../model/conflicts";
import { cursosToList, isCursosHtml, listToCursos } from "../../model/cursos";
import { turmasImpact } from "../../model/impact";
import { gruposExistentes } from "../../model/list";
import { orderedIssues, TURMA_FIELD_ORDER, validateTurma } from "../../model/schema";
import { createTurma, turmaToDraft, updateTurma } from "../../model/turmaOps";
import { CadastroOpError, type TurmaDraft } from "../../model/types";
import { SectionTitle, useDayLabels } from "../common";
import EditorPanel, { fieldId, focusField } from "./EditorPanel";
import SchedulePicker, { type BackgroundBlock } from "./SchedulePicker";
import { useDraft } from "./useDraft";
import type { EditorHostProps } from "./types";

const EMPTY: TurmaDraft = {
  codigo: "",
  turma: 1,
  nome: "",
  cursos: "",
  ementa: "",
  nivel: "",
  grupo: "",
  carga: undefined,
  noturna: false,
  ingles: false,
  ativo: true,
  horarios: [],
};

// "pg" é sinônimo de "p" (Pós): só "p" é oferecido; valores "pg" existentes continuam aceitos
const NIVEIS = ["g", "p", "g+p"];

/** Editor de turma (5.4): Identificação · Características · Horários · Conflitos. */
export default function TurmaEditor({
  original,
  ...host
}: EditorHostProps & { original: Disciplina | null }) {
  const t = useTranslations("Pages.Cadastro");
  const { addAlerta } = useAlertsContext();
  const nivelLabel = useNivelLabel();
  const day = useDayLabels();
  const { state, getState, apply } = host.commands;
  const isNew = !original;

  const initial = useMemo(
    () => (original ? turmaToDraft(original) : EMPTY),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const validate = useCallback(
    (d: TurmaDraft) => validateTurma(d, { disciplinas: state.disciplinas, originalId: original?.id ?? null }),
    [state.disciplinas, original?.id],
  );
  const form = useDraft(initial, EMPTY, validate);
  const { draft, update } = form;
  const [numText, setNumText] = useState(String(initial.turma));
  const [cargaText, setCargaText] = useState(initial.carga === undefined ? "" : String(initial.carga));

  const { onDirtyChange, registerSave } = host;
  useEffect(() => onDirtyChange(form.dirty), [form.dirty, onDirtyChange]);

  // Prévia de conflitos memoizada sobre `horarios` (não recalcula a cada tecla do nome)
  const conflicts = useMemo(
    () => conflictDetails(draft.horarios, state.disciplinas, original?.id ?? null),
    [draft.horarios, state.disciplinas, original?.id],
  );
  const background: BackgroundBlock[] = useMemo(
    () =>
      conflicts.flatMap((c) =>
        (c.turma.horarios ?? []).map((h) => ({ label: c.turma.codigo, horario: h })),
      ),
    [conflicts],
  );
  const grupos = useMemo(() => gruposExistentes(state.disciplinas), [state.disciplinas]);
  const cursosList = useMemo(() => cursosToList(draft.cursos), [draft.cursos]);

  const errors = orderedIssues(form.validation.errors, TURMA_FIELD_ORDER);
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const errorsRef = useRef(errors);
  errorsRef.current = errors;

  const save = useCallback(async (): Promise<boolean> => {
    form.setSubmitted(true);
    if (errorsRef.current.length > 0) {
      setTimeout(() => focusField(errorsRef.current[0][0]), 0);
      return false;
    }
    const d = draftRef.current;
    const nome = d.nome.trim();
    let result: { id: string; patch: Parameters<typeof apply>[0] };
    let replaced = false;
    try {
      if (!original) {
        result = createTurma(getState(), d);
      } else {
        const novoId = (d.id ?? original.id).trim();
        let mode: "rename" | "duplicate" | "replace" = "rename";
        if (novoId !== original.id) {
          const m = await host.askIdentifier("turma", original.id, novoId, turmasImpact(getState(), [original.id]));
          if (!m) return false;
          mode = m;
          replaced = m === "replace";
        }
        result = updateTurma(getState(), original.id, d, mode);
      }
    } catch (e) {
      if (e instanceof CadastroOpError) {
        addAlerta(t(`errors.${e.code}`, e.params), "error");
        return false;
      }
      throw e;
    }
    const salvo = result.patch.disciplinas?.find((x) => x.id === result.id);
    const nomes = [...(salvo?.conflitos ?? [])].map((cid) => {
      const c = result.patch.disciplinas?.find((x) => x.id === cid);
      return c ? `${c.nome} (${t("card.classShort", { number: c.turma })})` : cid;
    });
    const params = { name: nome, number: d.turma };
    const message =
      nomes.length > 0
        ? t(isNew ? "messages.createdWithConflicts" : "messages.updatedWithConflicts", {
            count: nomes.length,
            conflicts: nomes.join(", "),
          })
        : replaced
          ? t("messages.classReplaced", { id: original!.id, ...params })
          : t(isNew ? "messages.classCreated" : "messages.classUpdated", params);
    apply(result.patch, { message, severity: nomes.length > 0 ? "warning" : "success" });
    host.onSaved(result.id);
    return true;
  }, [form, original, isNew, apply, getState, host, t, addAlerta]);

  useEffect(() => registerSave(save), [registerSave, save]);

  const fieldLabel = (path: string) => t(`validation.fieldNames.${path.split(".")[0]}`);

  const toggleChip = (key: "noturna" | "ingles" | "ativo", label: string, icon: React.ReactElement, offIcon?: React.ReactElement) => (
    <Chip
      icon={draft[key] ? icon : offIcon ?? icon}
      label={label}
      color={draft[key] ? "primary" : "default"}
      variant={draft[key] ? "filled" : "outlined"}
      onClick={host.readOnly ? undefined : () => update({ [key]: !draft[key] } as Partial<TurmaDraft>)}
      role="switch"
      aria-checked={draft[key]}
      disabled={host.readOnly}
    />
  );

  return (
    <EditorPanel
      title={isNew ? t("editor.newClass") : t("editor.editClass", { name: `${original!.codigo} ${t("card.classShort", { number: original!.turma })}` })}
      dirty={form.dirty}
      isNew={isNew}
      readOnly={host.readOnly}
      errors={errors}
      showErrors={form.submitted}
      fieldLabel={fieldLabel}
      issueText={form.issueText}
      onClose={host.onClose}
      expanded={host.expanded}
      onToggleExpand={host.onToggleExpand}
      onSave={() => void save()}
      onReset={() => {
        form.reset(isNew);
        const base = isNew ? EMPTY : initial;
        setNumText(String(base.turma));
        setCargaText(base.carga === undefined ? "" : String(base.carga));
      }}
      onDelete={original ? () => host.onDelete(original.id) : undefined}
      onDuplicate={original ? () => host.onDuplicate(original.id) : undefined}
    >
      {/* Identificação */}
      <Box component="section" aria-labelledby="sec-id" sx={{ mb: 3 }}>
        <SectionTitle id="sec-id">{t("turma.sectionId")}</SectionTitle>
        <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "2fr 1fr" }, gap: 2 }}>
          <TextField
            {...form.field("codigo", t("turma.codeHelp"), true)}
            label={t("turma.code")}
            value={draft.codigo}
            onChange={(e) => update({ codigo: e.target.value })}
            placeholder={t("turma.codePlaceholder")}
            disabled={host.readOnly}
            autoFocus={isNew}
          />
          <TextField
            {...form.field("turma", t("turma.numberHelp"), true)}
            label={t("turma.number")}
            type="number"
            value={numText}
            onChange={(e) => {
              setNumText(e.target.value);
              update({ turma: e.target.value === "" ? Number.NaN : Number(e.target.value) });
            }}
            slotProps={{
              ...form.field("turma", undefined, true).slotProps,
              htmlInput: { ...form.field("turma", undefined, true).slotProps.htmlInput, min: 1, step: 1 },
            }}
            disabled={host.readOnly}
          />
          <TextField
            {...form.field("nome", t("turma.nameHelp"), true)}
            label={t("turma.name")}
            value={draft.nome}
            onChange={(e) => update({ nome: e.target.value })}
            placeholder={t("turma.namePlaceholder")}
            sx={{ gridColumn: { sm: "span 2" } }}
            disabled={host.readOnly}
          />
        </Box>
        {!isNew && (
          <Accordion
            disableGutters
            elevation={0}
            defaultExpanded={!!form.validation.errors.id}
            sx={{ mt: 2, border: 1, borderColor: "divider", "&::before": { display: "none" } }}
          >
            <AccordionSummary expandIcon={<ExpandIcon />}>
              <Typography variant="body2" fontWeight={600}>
                {t("turma.advanced")}
              </Typography>
            </AccordionSummary>
            <AccordionDetails sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
              <TextField
                {...form.field("id", t("turma.idHelp"), true)}
                label={t("turma.id")}
                value={draft.id ?? ""}
                onChange={(e) => update({ id: e.target.value })}
                disabled={host.readOnly}
                fullWidth
              />
              {(original?.espelho || original?.uuid) && (
                <Box component="dl" sx={{ m: 0, display: "grid", gridTemplateColumns: "auto 1fr", gap: 0.5, columnGap: 2 }}>
                  {original?.espelho && (
                    <>
                      <Typography component="dt" variant="body2" color="text.secondary">
                        {t("turma.mirror")}
                      </Typography>
                      <Typography component="dd" variant="body2" sx={{ m: 0 }}>
                        {formatEspelho(original.espelho)} · {original.espelho.nome}
                      </Typography>
                    </>
                  )}
                  {original?.uuid && (
                    <>
                      <Typography component="dt" variant="body2" color="text.secondary">
                        {t("turma.uuid")}
                      </Typography>
                      <Typography component="dd" variant="body2" sx={{ m: 0, fontFamily: "monospace", wordBreak: "break-all" }}>
                        {original.uuid}
                      </Typography>
                    </>
                  )}
                  <Typography variant="caption" color="text.secondary" sx={{ gridColumn: "1 / -1" }}>
                    {t("turma.readOnlyInfo")}
                  </Typography>
                </Box>
              )}
            </AccordionDetails>
          </Accordion>
        )}
      </Box>

      {/* Características */}
      <Box component="section" aria-labelledby="sec-traits" sx={{ mb: 3 }}>
        <SectionTitle id="sec-traits">{t("turma.sectionTraits")}</SectionTitle>
        <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" }, gap: 2 }}>
          <Autocomplete
            id={fieldId("nivel")}
            freeSolo
            options={NIVEIS}
            inputValue={draft.nivel}
            onInputChange={(_, v) => update({ nivel: v })}
            getOptionLabel={(o) => {
              const l = nivelLabel({ nivel: o });
              return l.tipo === "outro" ? o : o;
            }}
            renderOption={({ key, ...p }, o) => (
              <li key={key} {...p}>
                {nivelLabel({ nivel: o }).longo} <Typography component="span" variant="caption" color="text.secondary" sx={{ ml: 1 }}>({o})</Typography>
              </li>
            )}
            disabled={host.readOnly}
            renderInput={(p) => (
              <TextField
                {...p}
                label={t("turma.level")}
                helperText={
                  draft.nivel && nivelLabel({ nivel: draft.nivel }).tipo !== "outro"
                    ? `${nivelLabel({ nivel: draft.nivel }).longo} · ${t("turma.levelHelp")}`
                    : t("turma.levelHelp")
                }
              />
            )}
          />
          <Autocomplete
            id={fieldId("grupo")}
            freeSolo
            options={grupos}
            inputValue={draft.grupo}
            onInputChange={(_, v) => update({ grupo: v })}
            disabled={host.readOnly}
            renderInput={(p) => (
              <TextField {...p} label={t("turma.group")} helperText={t("turma.groupHelp")} />
            )}
          />
          <Autocomplete
            id={fieldId("cursos")}
            multiple
            freeSolo
            options={[] as string[]}
            value={cursosList}
            onChange={(_, v) => update({ cursos: listToCursos(v as string[]) })}
            disabled={host.readOnly}
            sx={{ gridColumn: { sm: "span 2" } }}
            renderValue={(value, getItemProps) =>
              value.map((option, index) => {
                const { key, ...p } = getItemProps({ index });
                return <Chip key={key} size="small" label={option} {...p} />;
              })
            }
            renderInput={(p) => (
              <TextField
                {...p}
                label={t("turma.courses")}
                placeholder={t("turma.coursesPlaceholder")}
                helperText={
                  isCursosHtml(draft.cursos) ? t("turma.coursesImported") : t("turma.coursesHelp")
                }
              />
            )}
          />
          <TextField
            {...form.field("carga", t("turma.workloadHelp"))}
            label={t("turma.workload")}
            type="number"
            value={cargaText}
            onChange={(e) => {
              setCargaText(e.target.value);
              update({ carga: e.target.value === "" ? undefined : Number(e.target.value) });
            }}
            slotProps={{
              ...form.field("carga").slotProps,
              htmlInput: { ...form.field("carga").slotProps.htmlInput, min: 0, step: 0.5 },
            }}
            disabled={host.readOnly}
          />
          <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap", alignItems: "center" }} role="group" aria-label={t("turma.flags")}>
            {toggleChip("noturna", t("turma.night"), <NightIcon />)}
            {toggleChip("ingles", t("turma.english"), <EnglishIcon />)}
            {toggleChip("ativo", t("turma.active"), <ActiveIcon />, <InactiveIcon />)}
          </Box>
          <TextField
            id={fieldId("ementa")}
            label={t("turma.syllabus")}
            helperText={t("turma.syllabusHelp")}
            value={draft.ementa}
            onChange={(e) => update({ ementa: e.target.value })}
            multiline
            minRows={2}
            sx={{ gridColumn: { sm: "span 2" } }}
            disabled={host.readOnly}
          />
        </Box>
      </Box>

      {/* Horários */}
      <Box component="section" aria-labelledby="sec-sched" sx={{ mb: 3 }}>
        <SectionTitle id="sec-sched">{t("turma.sectionSchedules")}</SectionTitle>
        <SchedulePicker
          horarios={draft.horarios}
          onChange={(horarios) => update({ horarios })}
          background={background}
          issue={form.shown}
          issueText={form.issueText}
          readOnly={host.readOnly}
        />
      </Box>

      {/* Conflitos */}
      <Box component="section" aria-labelledby="sec-conf">
        <SectionTitle id="sec-conf">{t("turma.sectionConflicts")}</SectionTitle>
        {conflicts.length === 0 ? (
          <Box sx={{ display: "flex", alignItems: "center", gap: 1, color: "text.secondary" }}>
            <OkIcon fontSize="small" aria-hidden />
            <Typography variant="body2">{t("turma.conflictsNone")}</Typography>
          </Box>
        ) : (
          <>
            <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 1 }}>
              <WarningIcon fontSize="small" color="warning" aria-hidden />
              <Typography variant="body2" fontWeight={600}>
                {t("turma.conflictsCount", { count: conflicts.length })}
              </Typography>
            </Box>
            <Box component="ul" sx={{ m: 0, pl: 3 }}>
              {conflicts.map((c) => (
                <li key={c.turma.id}>
                  <MuiLink
                    component="button"
                    type="button"
                    variant="body2"
                    onClick={() => host.onOpen("turma", c.turma.id)}
                    sx={{ textAlign: "left" }}
                  >
                    {c.turma.codigo} · {c.turma.nome} · {t("card.classShort", { number: c.turma.turma })}
                  </MuiLink>
                  <Typography component="span" variant="caption" color="text.secondary" sx={{ ml: 1 }}>
                    {[...new Set(c.horarios.map(({ outro }) =>
                      t("turma.conflictAt", { day: day.short(outro.dia), start: outro.inicio, end: outro.fim }),
                    ))].join(" · ")}
                  </Typography>
                </li>
              ))}
            </Box>
          </>
        )}
      </Box>
    </EditorPanel>
  );
}
