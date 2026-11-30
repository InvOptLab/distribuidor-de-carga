"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Box,
  FormControlLabel,
  FormHelperText,
  Switch,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from "@mui/material";
import { useTranslations } from "next-intl";
import { useAlertsContext } from "@/context/Alerts";
import type { Docente } from "@/algoritmo/communs/interfaces/interfaces";
import {
  createDocente,
  docenteToDraft,
  updateDocente,
} from "../../model/docenteOps";
import { docentesImpact } from "../../model/impact";
import {
  DOCENTE_FIELD_ORDER,
  orderedIssues,
  validateDocente,
} from "../../model/schema";
import { AGRUPAR_VALUES, CadastroOpError, type DocenteDraft } from "../../model/types";
import { SectionTitle } from "../common";
import { groupingKey } from "../lists/DocenteCard";
import EditorPanel, { fieldId, focusField } from "./EditorPanel";
import PreferencesTable from "./PreferencesTable";
import { useDraft } from "./useDraft";
import type { EditorHostProps } from "./types";

const EMPTY: DocenteDraft = {
  nome: "",
  saldo: undefined,
  comentario: "",
  agrupar: "",
  ativo: true,
  formularios: [],
};

/** Editor de docente (5.3): seções Dados · Preferências. */
export default function DocenteEditor({
  original,
  ...host
}: EditorHostProps & { original: Docente | null }) {
  const t = useTranslations("Pages.Cadastro");
  const { addAlerta } = useAlertsContext();
  const { state, getState, apply } = host.commands;
  const isNew = !original;

  const initial = useMemo(
    () => (original ? docenteToDraft(original, state.formularios) : EMPTY),
    // rascunho fixado na abertura do editor
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const validate = useCallback(
    (d: DocenteDraft) =>
      validateDocente(d, {
        docentes: state.docentes,
        disciplinas: state.disciplinas,
        originalNome: original?.nome ?? null,
      }),
    [state.docentes, state.disciplinas, original?.nome],
  );
  const form = useDraft(initial, EMPTY, validate);
  const { draft, update } = form;
  // Saldo como texto, para aceitar digitação parcial ("-", "1.")
  const [saldoText, setSaldoText] = useState(draft.saldo === undefined ? "" : String(draft.saldo));
  const [notaText, setNotaText] = useState(draft.nota === undefined ? "" : String(draft.nota));

  const { onDirtyChange, registerSave } = host;
  useEffect(() => onDirtyChange(form.dirty), [form.dirty, onDirtyChange]);

  const errors = orderedIssues(form.validation.errors, DOCENTE_FIELD_ORDER);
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
    try {
      if (!original) {
        apply(createDocente(getState(), d), { message: t("messages.professorCreated", { name: nome }) });
      } else if (nome !== original.nome) {
        const mode = await host.askIdentifier(
          "docente",
          original.nome,
          nome,
          docentesImpact(getState(), [original.nome]),
        );
        if (!mode) return false;
        const msg =
          mode === "duplicate"
            ? t("messages.professorCreated", { name: nome })
            : mode === "replace"
              ? t("messages.professorReplaced", { oldName: original.nome, newName: nome })
              : t("messages.professorRenamed", { oldName: original.nome, newName: nome });
        apply(updateDocente(getState(), original.nome, d, mode), { message: msg });
      } else {
        apply(updateDocente(getState(), original.nome, d), {
          message: t("messages.professorUpdated", { name: nome }),
        });
      }
    } catch (e) {
      if (e instanceof CadastroOpError) {
        addAlerta(t(`errors.${e.code}`, e.params), "error");
        return false;
      }
      throw e;
    }
    host.onSaved(nome);
    return true;
  }, [form, original, apply, getState, host, t, addAlerta]);

  useEffect(() => registerSave(save), [registerSave, save]);

  const fieldLabel = (path: string) => t(`validation.fieldNames.${path.split(".")[0]}`);
  const agruparKey = draft.agrupar ? groupingKey(draft.agrupar) : null;

  return (
    <EditorPanel
      title={isNew ? t("editor.newProfessor") : t("editor.editProfessor", { name: original!.nome })}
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
        setSaldoText(isNew || initial.saldo === undefined ? "" : String(initial.saldo));
        setNotaText(isNew || initial.nota === undefined ? "" : String(initial.nota));
      }}
      onDelete={original ? () => host.onDelete(original.nome) : undefined}
      onDuplicate={original ? () => host.onDuplicate(original.nome) : undefined}
    >
      <Box component="section" aria-labelledby="sec-dados" sx={{ mb: 3 }}>
        <SectionTitle id="sec-dados">{t("docente.sectionData")}</SectionTitle>
        <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
          <TextField
            {...form.field("nome", t("docente.nameHelp"), true)}
            label={t("docente.name")}
            value={draft.nome}
            onChange={(e) => update({ nome: e.target.value })}
            placeholder={t("docente.namePlaceholder")}
            fullWidth
            disabled={host.readOnly}
            autoFocus={isNew}
          />
          <TextField
            {...form.field("saldo", t("docente.balanceHelp"))}
            label={t("docente.balance")}
            type="number"
            value={saldoText}
            onChange={(e) => {
              setSaldoText(e.target.value);
              const v = e.target.value.trim();
              update({ saldo: v === "" ? undefined : Number(v) });
            }}
            slotProps={{
              ...form.field("saldo").slotProps,
              htmlInput: { ...form.field("saldo").slotProps.htmlInput, step: "any" },
            }}
            fullWidth
            disabled={host.readOnly}
          />
          <TextField
            id={fieldId("comentario")}
            label={t("docente.comment")}
            helperText={t("docente.commentHelp")}
            value={draft.comentario ?? ""}
            onChange={(e) => update({ comentario: e.target.value })}
            multiline
            minRows={2}
            fullWidth
            disabled={host.readOnly}
          />
          <TextField
            {...form.field("nota", t("docente.gradeHelp"))}
            label={t("docente.grade")}
            type="number"
            value={notaText}
            onChange={(e) => {
              setNotaText(e.target.value);
              const v = e.target.value.trim();
              update({ nota: v === "" ? undefined : Number(v) });
            }}
            slotProps={{
              ...form.field("nota").slotProps,
              htmlInput: { ...form.field("nota").slotProps.htmlInput, step: "any" },
            }}
            fullWidth
            disabled={host.readOnly}
          />
          <Box role="group" aria-labelledby="agrupar-label" aria-describedby="agrupar-help">
            <Typography id="agrupar-label" variant="body2" fontWeight={500} gutterBottom>
              {t("docente.grouping")}
            </Typography>
            <ToggleButtonGroup
              exclusive
              size="small"
              value={draft.agrupar || null}
              onChange={(_, v: string | null) => update({ agrupar: v ?? "" })}
              disabled={host.readOnly}
            >
              {AGRUPAR_VALUES.map((v) => (
                <ToggleButton key={v} value={v} sx={{ textTransform: "none", px: 2 }}>
                  {t(`groupingValues.${groupingKey(v)}`)}
                </ToggleButton>
              ))}
            </ToggleButtonGroup>
            <FormHelperText id="agrupar-help">
              {agruparKey && agruparKey !== "other"
                ? t(`docente.groupingDesc.${agruparKey}`)
                : draft.agrupar
                  ? draft.agrupar
                  : t("docente.groupingHelp")}
            </FormHelperText>
          </Box>
          <Box>
            <FormControlLabel
              control={
                <Switch
                  checked={draft.ativo}
                  onChange={(e) => update({ ativo: e.target.checked })}
                  disabled={host.readOnly}
                  slotProps={{ input: { "aria-describedby": "ativo-help" } }}
                />
              }
              label={t("docente.active")}
            />
            <FormHelperText id="ativo-help" sx={{ mt: -0.5 }}>
              {t("docente.activeHelp")}
            </FormHelperText>
          </Box>
        </Box>
      </Box>

      <Box component="section" aria-labelledby="sec-pref">
        <SectionTitle id="sec-pref">
          {t("docente.sectionPreferences", { count: draft.formularios.length })}
        </SectionTitle>
        <PreferencesTable
          rows={draft.formularios}
          onChange={(formularios) => update({ formularios })}
          disciplinas={state.disciplinas}
          atribuicoes={state.atribuicoes}
          docenteNome={original?.nome ?? null}
          issue={form.shown}
          warning={(p) => form.validation.warnings[p]}
          issueText={form.issueText}
          readOnly={host.readOnly}
        />
      </Box>
    </EditorPanel>
  );
}
