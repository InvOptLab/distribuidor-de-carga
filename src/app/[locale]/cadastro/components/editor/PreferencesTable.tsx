"use client";

import { useMemo, useState } from "react";
import {
  Autocomplete,
  Box,
  Button,
  Checkbox,
  Chip,
  IconButton,
  Popover,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import { Add as AddIcon, Close as RemoveIcon } from "@mui/icons-material";
import { useTranslations } from "next-intl";
import type {
  Atribuicao,
  Disciplina,
} from "@/algoritmo/communs/interfaces/interfaces";
import EspelhoChip from "@/components/Turma/EspelhoChip";
import { useNivelLabel } from "@/components/Turma/NivelChip";
import { disciplinasConflitam, tipoNivel } from "@/context/Global/utils";
import type { FieldIssue } from "../../model/schema";
import type { FormularioDraft } from "../../model/types";
import { normalizeName } from "../../model/ids";
import { useDayLabels, useTurmaLabel } from "../common";
import { fieldId } from "./EditorPanel";
import WeekPreview, { type WeekBlock } from "./WeekPreview";

interface Props {
  rows: FormularioDraft[];
  onChange: (rows: FormularioDraft[]) => void;
  disciplinas: Disciplina[];
  atribuicoes: Atribuicao[];
  /** Nome salvo do docente (para o status "atribuída"); null num docente novo. */
  docenteNome: string | null;
  issue: (path: string) => FieldIssue | undefined;
  warning: (path: string) => FieldIssue | undefined;
  issueText: (i: FieldIssue) => string;
  readOnly: boolean;
}

const NIVEL_ORDEM = { graduacao: 0, ambos: 1, pos: 2, outro: 3 } as const;

/**
 * Preferências do docente (5.3, K-B11): prioridade editável no lugar (↑/↓), ordenação por
 * prioridade SEM mutar o estado, remoção por id, adição múltipla e mini calendário.
 */
export default function PreferencesTable(props: Props) {
  const t = useTranslations("Pages.Cadastro");
  const day = useDayLabels();
  const turmaLabel = useTurmaLabel();
  const nivelLabel = useNivelLabel();
  const [highlight, setHighlight] = useState<string | null>(null);
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [selected, setSelected] = useState<Disciplina[]>([]);
  const [prio, setPrio] = useState("");
  const [addError, setAddError] = useState<string | null>(null);

  const byId = useMemo(() => new Map(props.disciplinas.map((d) => [d.id, d])), [props.disciplinas]);

  const ordered = useMemo(
    () =>
      props.rows
        .map((r, index) => ({ r, index }))
        .sort((a, b) => (a.r.prioridade || 0) - (b.r.prioridade || 0) || a.index - b.index),
    [props.rows],
  );

  // Choques entre turmas das preferências
  const clashes = useMemo(() => {
    const m = new Map<string, string>();
    const ts = props.rows.map((r) => byId.get(r.id_disciplina)).filter(Boolean) as Disciplina[];
    for (let i = 0; i < ts.length; i++) {
      for (let j = i + 1; j < ts.length; j++) {
        if (disciplinasConflitam(ts[i], ts[j])) {
          if (!m.has(ts[i].id)) m.set(ts[i].id, ts[j].codigo);
          if (!m.has(ts[j].id)) m.set(ts[j].id, ts[i].codigo);
        }
      }
    }
    return m;
  }, [props.rows, byId]);

  const atribuidas = useMemo(() => {
    const s = new Set<string>();
    if (!props.docenteNome) return s;
    for (const a of props.atribuicoes) if (a.docentes.includes(props.docenteNome)) s.add(a.id_disciplina);
    return s;
  }, [props.atribuicoes, props.docenteNome]);

  const blocks: WeekBlock[] = useMemo(
    () =>
      props.rows.map((r) => {
        const d = byId.get(r.id_disciplina);
        return {
          id: r.id_disciplina,
          label: d?.codigo ?? r.id_disciplina,
          horarios: d?.horarios ?? [],
          clash: clashes.has(r.id_disciplina),
        };
      }),
    [props.rows, byId, clashes],
  );

  const usadas = [...new Set(props.rows.map((r) => r.prioridade).filter((p) => p > 0))].sort((a, b) => a - b);
  const options = useMemo(
    () =>
      props.disciplinas
        .filter((d) => !props.rows.some((r) => r.id_disciplina === d.id))
        .sort(
          (a, b) =>
            NIVEL_ORDEM[tipoNivel(a)] - NIVEL_ORDEM[tipoNivel(b)] ||
            a.codigo.localeCompare(b.codigo) ||
            a.turma - b.turma,
        ),
    [props.disciplinas, props.rows],
  );

  const horariosText = (d?: Disciplina) =>
    d && d.horarios?.length
      ? d.horarios.map((h) => `${day.short(h.dia)} ${h.inicio}`).join(" · ")
      : t("preferences.noSchedule");

  const setPrioridade = (index: number, value: string) => {
    const n = value === "" ? Number.NaN : Number(value);
    props.onChange(props.rows.map((r, i) => (i === index ? { ...r, prioridade: n } : r)));
  };

  const remove = (id: string) => props.onChange(props.rows.filter((r) => r.id_disciplina !== id));

  const openAdd = (el: HTMLElement) => {
    setSelected([]);
    setPrio(String((usadas.at(-1) ?? 0) + 1));
    setAddError(null);
    setAnchor(el);
  };

  const add = () => {
    if (selected.length === 0) return setAddError(t("validation.selectClass"));
    const n = Number(prio);
    if (prio === "" || !Number.isInteger(n) || n < 1) return setAddError(t("validation.positiveInteger"));
    const novos = selected
      .filter((d) => byId.has(d.id) && !props.rows.some((r) => r.id_disciplina === d.id))
      .map((d) => ({ id_disciplina: d.id, prioridade: n }));
    props.onChange([...props.rows, ...novos]);
    setAnchor(null);
  };

  return (
    <Box>
      <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 1 }}>
        <Typography variant="caption" color="text.secondary" sx={{ flex: 1 }} id="pref-help">
          {t("preferences.help")}
        </Typography>
        <Button
          size="small"
          variant="outlined"
          startIcon={<AddIcon />}
          onClick={(e) => openAdd(e.currentTarget)}
          disabled={props.readOnly || props.disciplinas.length === 0}
          id={fieldId("formularios")}
        >
          {t("preferences.add")}
        </Button>
      </Box>
      {props.disciplinas.length === 0 && (
        <Typography variant="body2" color="warning.main" sx={{ mb: 1 }}>
          {t("preferences.noClassesWarning")}
        </Typography>
      )}
      {props.rows.length === 0 ? (
        <Typography variant="body2" color="text.secondary" sx={{ py: 2, textAlign: "center", fontStyle: "italic" }}>
          {t("preferences.empty")}
        </Typography>
      ) : (
        <TableContainer sx={{ border: 1, borderColor: "divider", borderRadius: 1 }}>
          <Table size="small" aria-describedby="pref-help">
            <TableHead>
              <TableRow>
                <TableCell sx={{ width: 90 }}>{t("preferences.priority")}</TableCell>
                <TableCell>{t("preferences.class")}</TableCell>
                <TableCell sx={{ display: { xs: "none", sm: "table-cell" } }}>{t("preferences.schedules")}</TableCell>
                <TableCell>{t("preferences.status")}</TableCell>
                <TableCell sx={{ width: 40 }} />
              </TableRow>
            </TableHead>
            <TableBody>
              {ordered.map(({ r, index }) => {
                const d = byId.get(r.id_disciplina);
                const label = d ? turmaLabel(d) : r.id_disciplina;
                const perr = props.issue(`formularios.${index}.prioridade`);
                const pwarn = props.warning(`formularios.${index}.prioridade`);
                const ierr = props.issue(`formularios.${index}.id_disciplina`);
                return (
                  <TableRow
                    key={r.id_disciplina}
                    selected={highlight === r.id_disciplina}
                    ref={(el) => {
                      if (el && highlight === r.id_disciplina) el.scrollIntoView?.({ block: "nearest" });
                    }}
                  >
                    <TableCell>
                      <TextField
                        id={fieldId(`formularios.${index}.prioridade`)}
                        type="number"
                        size="small"
                        value={Number.isFinite(r.prioridade) ? r.prioridade : ""}
                        onChange={(e) => setPrioridade(index, e.target.value)}
                        error={!!perr}
                        disabled={props.readOnly}
                        sx={{ width: 76 }}
                        slotProps={{
                          htmlInput: {
                            min: 1,
                            step: 1,
                            "aria-label": t("preferences.priorityOf", { name: label }),
                            "aria-invalid": !!perr,
                            "aria-describedby": perr || pwarn ? `${fieldId(`formularios.${index}.prioridade`)}-msg` : undefined,
                          },
                        }}
                      />
                      {(perr || pwarn) && (
                        <Typography
                          id={`${fieldId(`formularios.${index}.prioridade`)}-msg`}
                          variant="caption"
                          color={perr ? "error" : "warning.main"}
                          sx={{ display: "block" }}
                        >
                          {props.issueText((perr ?? pwarn)!)}
                        </Typography>
                      )}
                    </TableCell>
                    <TableCell>
                      <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, flexWrap: "wrap" }}>
                        <Typography variant="body2" id={fieldId(`formularios.${index}.id_disciplina`)} tabIndex={-1}>
                          {label}
                        </Typography>
                        <EspelhoChip espelho={d?.espelho} size="tiny" />
                      </Box>
                      {ierr && (
                        <Typography variant="caption" color="error">
                          {props.issueText(ierr)}
                        </Typography>
                      )}
                    </TableCell>
                    <TableCell sx={{ display: { xs: "none", sm: "table-cell" } }}>
                      <Typography variant="caption">{horariosText(d)}</Typography>
                    </TableCell>
                    <TableCell>
                      <Box sx={{ display: "flex", gap: 0.5, flexWrap: "wrap" }}>
                        {atribuidas.has(r.id_disciplina) && (
                          <Chip size="small" color="success" variant="outlined" label={`✓ ${t("preferences.assigned")}`} />
                        )}
                        {clashes.has(r.id_disciplina) && (
                          <Chip
                            size="small"
                            color="warning"
                            variant="outlined"
                            label={`⚠ ${t("preferences.clash", { name: clashes.get(r.id_disciplina)! })}`}
                          />
                        )}
                        {d && !d.ativo && <Chip size="small" variant="outlined" label={t("preferences.inactive")} />}
                      </Box>
                    </TableCell>
                    <TableCell>
                      <Tooltip title={t("preferences.remove", { name: label })}>
                        <span>
                          <IconButton
                            size="small"
                            aria-label={t("preferences.remove", { name: label })}
                            onClick={() => remove(r.id_disciplina)}
                            disabled={props.readOnly}
                          >
                            <RemoveIcon fontSize="small" />
                          </IconButton>
                        </span>
                      </Tooltip>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>
      )}

      {props.rows.length > 0 && (
        <Box sx={{ mt: 2 }}>
          <Typography variant="subtitle2" component="h4" gutterBottom>
            {t("preferences.week")}
          </Typography>
          <Typography variant="caption" color="text.secondary" component="p" sx={{ mb: 1 }}>
            {t("preferences.weekHelp")}
          </Typography>
          <WeekPreview
            blocks={blocks}
            highlightedId={highlight}
            onBlockClick={(id) => setHighlight((h) => (h === id ? null : id))}
            label={t("preferences.week")}
          />
        </Box>
      )}

      <Popover
        open={!!anchor}
        anchorEl={anchor}
        onClose={() => setAnchor(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
        transformOrigin={{ vertical: "top", horizontal: "right" }}
      >
        <Box
          component="form"
          aria-labelledby="pref-add-title"
          onSubmit={(e) => {
            e.preventDefault();
            add();
          }}
          sx={{ p: 2, width: { xs: "90vw", sm: 460 }, display: "flex", flexDirection: "column", gap: 1.5 }}
        >
          <Typography id="pref-add-title" variant="subtitle2" component="h4">
            {t("preferences.pickerTitle")}
          </Typography>
          <Autocomplete
            multiple
            disableCloseOnSelect
            options={options}
            value={selected}
            onChange={(_, v) => setSelected(v)}
            groupBy={(o) => nivelLabel(o).longo || t("levels.outro")}
            getOptionLabel={(o) => turmaLabel(o)}
            isOptionEqualToValue={(a, b) => a.id === b.id}
            noOptionsText={t("preferences.pickerNoOptions")}
            filterOptions={(opts, { inputValue }) => {
              const q = normalizeName(inputValue);
              if (!q) return opts;
              return opts.filter((o) =>
                normalizeName(`${o.codigo} ${o.nome} ${horariosText(o)} ${o.horario}`).includes(q),
              );
            }}
            renderOption={({ key, ...p }, o, { selected: sel }) => (
              <li key={key} {...p}>
                <Checkbox size="small" checked={sel} sx={{ mr: 1, p: 0 }} tabIndex={-1} />
                <Box sx={{ minWidth: 0 }}>
                  <Box sx={{ display: "flex", gap: 0.5, alignItems: "center", flexWrap: "wrap" }}>
                    <Typography variant="body2">{turmaLabel(o)}</Typography>
                    <EspelhoChip espelho={o.espelho} size="tiny" />
                    {!o.ativo && (
                      <Chip size="small" label={t("preferences.inactive")} sx={{ height: 16, fontSize: "0.6rem" }} />
                    )}
                  </Box>
                  <Typography variant="caption" color="text.secondary">
                    {horariosText(o)}
                  </Typography>
                </Box>
              </li>
            )}
            renderInput={(p) => (
              <TextField {...p} label={t("preferences.pickerClasses")} helperText={t("preferences.pickerHelp")} autoFocus />
            )}
          />
          <TextField
            type="number"
            size="small"
            label={t("preferences.pickerPriority")}
            value={prio}
            onChange={(e) => setPrio(e.target.value)}
            helperText={t("preferences.pickerPriorityHelp", {
              used: usadas.length ? usadas.join(", ") : t("preferences.none"),
            })}
            slotProps={{ htmlInput: { min: 1, step: 1 } }}
          />
          {addError && (
            <Typography variant="body2" color="error" role="alert">
              {addError}
            </Typography>
          )}
          <Box sx={{ display: "flex", justifyContent: "flex-end", gap: 1 }}>
            <Button color="inherit" onClick={() => setAnchor(null)}>
              {t("editor.cancel")}
            </Button>
            <Button type="submit" variant="contained">
              {t("preferences.pickerAdd")}
            </Button>
          </Box>
        </Box>
      </Popover>
    </Box>
  );
}
