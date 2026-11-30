"use client";

import { useMemo, useRef, useState } from "react";
import {
  Box,
  Button,
  FormControl,
  IconButton,
  InputLabel,
  MenuItem,
  Select,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import { Add as AddIcon, Close as RemoveIcon } from "@mui/icons-material";
import { useTranslations } from "next-intl";
import type { Horario } from "@/algoritmo/communs/interfaces/interfaces";
import type { FieldIssue } from "../../model/schema";
import { DIAS } from "../../model/types";
import { fromMinutes, toMinutes, useDayLabels } from "../common";
import { fieldId } from "./EditorPanel";

/** Grade de 07:00 a 23:00 em faixas de 30 min. */
const START = 7 * 60;
const END = 23 * 60;
const STEP = 30;
const SLOTS = (END - START) / STEP;
const ROW_PX = 18;
const HEADER_PX = 24;
const TIME_COL = 48;

const slotStart = (s: number) => fromMinutes(START + s * STEP);
const slotOf = (hhmm: string) => Math.floor((toMinutes(hhmm) - START) / STEP);
const clampSlot = (s: number) => Math.max(0, Math.min(SLOTS - 1, s));

export interface BackgroundBlock {
  label: string;
  horario: Horario;
}

interface Props {
  horarios: Horario[];
  onChange: (h: Horario[]) => void;
  background: BackgroundBlock[];
  issue: (path: string) => FieldIssue | undefined;
  issueText: (i: FieldIssue) => string;
  readOnly: boolean;
}

type Drag =
  | { type: "create"; day: number; from: number; to: number }
  | { type: "resize"; index: number; edge: "start" | "end"; slot: number };

/**
 * Seletor de horários (5.4, KU4) com dois modos sincronizados:
 *  1. semana visual: arrastar cria, arrastar as bordas redimensiona, Delete remove; teclado
 *     com setas (cursor), Shift+setas (seleção) e Enter (cria);
 *  2. lista: dia, início e fim, e "+ adicionar horário" com o próximo dia pré-preenchido.
 */
export default function SchedulePicker(props: Props) {
  const t = useTranslations("Pages.Cadastro");
  const day = useDayLabels();
  const gridRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const [cursor, setCursor] = useState({ day: 0, slot: 2 });
  const [anchor, setAnchor] = useState<{ day: number; slot: number } | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [selectedBlock, setSelectedBlock] = useState<number | null>(null);
  const { horarios, onChange, readOnly } = props;

  const add = (h: Horario) => onChange([...horarios, h]);
  const removeAt = (i: number) => onChange(horarios.filter((_, j) => j !== i));
  const setAt = (i: number, patch: Partial<Horario>) =>
    onChange(horarios.map((h, j) => (j === i ? { ...h, ...patch } : h)));

  const fromPointer = (clientX: number, clientY: number) => {
    const rect = bodyRef.current!.getBoundingClientRect();
    const colW = rect.width / DIAS.length;
    const d = Math.max(0, Math.min(DIAS.length - 1, Math.floor((clientX - rect.left) / colW)));
    const s = clampSlot(Math.floor((clientY - rect.top) / ROW_PX));
    return { day: d, slot: s };
  };

  const commitRange = (d: number, a: number, b: number) => {
    const lo = Math.min(a, b);
    const hi = Math.max(a, b);
    add({ dia: DIAS[d], inicio: slotStart(lo), fim: slotStart(hi + 1) });
  };

  const blockAt = (d: number, s: number) => {
    const m = START + s * STEP;
    return horarios.findIndex(
      (h) => h.dia === DIAS[d] && toMinutes(h.inicio) <= m && toMinutes(h.fim) > m,
    );
  };

  // Seleção pelo teclado (mesmo dia)
  const sel = anchor && anchor.day === cursor.day
    ? { day: cursor.day, lo: Math.min(anchor.slot, cursor.slot), hi: Math.max(anchor.slot, cursor.slot) }
    : null;
  const dragSel = drag?.type === "create"
    ? { day: drag.day, lo: Math.min(drag.from, drag.to), hi: Math.max(drag.from, drag.to) }
    : null;
  const shownSel = dragSel ?? sel;

  const onGridKey = (e: React.KeyboardEvent) => {
    if (readOnly) return;
    const move = (dd: number, ds: number) => {
      e.preventDefault();
      const next = {
        day: Math.max(0, Math.min(DIAS.length - 1, cursor.day + dd)),
        slot: clampSlot(cursor.slot + ds),
      };
      if (e.shiftKey && dd === 0) {
        if (!anchor) setAnchor(cursor);
      } else setAnchor(null);
      setCursor(next);
    };
    switch (e.key) {
      case "ArrowUp":
        return move(0, -1);
      case "ArrowDown":
        return move(0, 1);
      case "ArrowLeft":
        return move(-1, 0);
      case "ArrowRight":
        return move(1, 0);
      case "Enter": {
        e.preventDefault();
        const a = sel ?? { day: cursor.day, lo: cursor.slot, hi: cursor.slot + 3 };
        commitRange(a.day, a.lo, Math.min(a.hi, SLOTS - 1));
        setAnchor(null);
        return;
      }
      case "Delete":
      case "Backspace": {
        const i = blockAt(cursor.day, cursor.slot);
        if (i !== -1) {
          e.preventDefault();
          removeAt(i);
        }
        return;
      }
    }
  };

  const bgByDay = useMemo(() => {
    const m = new Map<string, BackgroundBlock[]>();
    for (const b of props.background) m.set(b.horario.dia, [...(m.get(b.horario.dia) ?? []), b]);
    return m;
  }, [props.background]);

  const top = (hhmm: string) => ((Math.max(START, Math.min(END, toMinutes(hhmm))) - START) / STEP) * ROW_PX;
  const blockLabel = (h: Horario) => t("schedule.block", { day: day.long(h.dia), start: h.inicio, end: h.fim });

  const nextDefault = (): Horario => {
    const last = horarios.at(-1);
    if (!last || !last.dia) return { dia: "Seg.", inicio: "08:00", fim: "10:00" };
    // Padrão Seg/Qua, Ter/Qui: dois dias depois (ou o seguinte, no fim da semana)
    const idx = DIAS.indexOf(last.dia as (typeof DIAS)[number]);
    const next = idx + 2 < DIAS.length ? idx + 2 : Math.min(idx + 1, DIAS.length - 1);
    return { dia: DIAS[next], inicio: last.inicio, fim: last.fim };
  };

  return (
    <Box>
      <Typography variant="caption" color="text.secondary" component="p" id="sched-help" sx={{ mb: 1 }}>
        {t("turma.schedulesHelp")}
      </Typography>

      {/* Semana visual */}
      <Box
        ref={gridRef}
        role="grid"
        aria-label={t("schedule.grid")}
        aria-describedby="sched-help"
        aria-readonly={readOnly}
        tabIndex={0}
        id={fieldId("horarios")}
        aria-activedescendant={`sched-cell-${cursor.day}-${cursor.slot}`}
        onKeyDown={onGridKey}
        sx={{
          position: "relative",
          border: 1,
          borderColor: props.issue("horarios") ? "error.main" : "divider",
          borderRadius: 1,
          overflow: "hidden",
          userSelect: "none",
          "&:focus-visible": { outline: "2px solid", outlineColor: "primary.main", outlineOffset: 2 },
        }}
      >
        {/* Cabeçalho */}
        <Box role="row" sx={{ display: "grid", gridTemplateColumns: `${TIME_COL}px repeat(${DIAS.length}, 1fr)`, height: HEADER_PX }}>
          <Box role="columnheader" />
          {DIAS.map((d) => (
            <Box
              role="columnheader"
              key={d}
              aria-label={day.long(d)}
              sx={{ textAlign: "center", fontSize: 12, fontWeight: 600, lineHeight: `${HEADER_PX}px` }}
            >
              {day.short(d)}
            </Box>
          ))}
        </Box>
        {/* Linhas (células para o leitor de tela e o cursor do teclado) */}
        <Box sx={{ display: "grid", gridTemplateColumns: `${TIME_COL}px repeat(${DIAS.length}, 1fr)` }}>
          {Array.from({ length: SLOTS }, (_, s) => (
            <Box role="row" key={s} sx={{ display: "contents" }}>
              <Box
                role="rowheader"
                sx={{ height: ROW_PX, fontSize: 10, color: "text.secondary", textAlign: "right", pr: 0.5, lineHeight: `${ROW_PX}px` }}
              >
                {s % 2 === 0 ? slotStart(s) : ""}
              </Box>
              {DIAS.map((d, di) => {
                const inSel = shownSel && shownSel.day === di && s >= shownSel.lo && s <= shownSel.hi;
                const isCursor = cursor.day === di && cursor.slot === s;
                return (
                  <Box
                    key={d}
                    role="gridcell"
                    id={`sched-cell-${di}-${s}`}
                    aria-label={t("schedule.cursor", { day: day.long(d), time: slotStart(s) })}
                    aria-selected={!!inSel}
                    sx={{
                      height: ROW_PX,
                      borderTop: s % 2 === 0 ? 1 : "1px dashed",
                      borderLeft: 1,
                      borderColor: "divider",
                      bgcolor: inSel ? "action.selected" : "transparent",
                      boxShadow: isCursor ? (th) => `inset 0 0 0 2px ${th.palette.primary.main}` : "none",
                    }}
                  />
                );
              })}
            </Box>
          ))}
        </Box>

        {/* Camada de blocos e ponteiro */}
        <Box
          ref={bodyRef}
          onPointerDown={(e) => {
            if (readOnly || e.button !== 0) return;
            const p = fromPointer(e.clientX, e.clientY);
            setCursor(p);
            setAnchor(null);
            setSelectedBlock(null);
            if (blockAt(p.day, p.slot) !== -1) return;
            (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
            setDrag({ type: "create", day: p.day, from: p.slot, to: p.slot });
          }}
          onPointerMove={(e) => {
            if (!drag) return;
            const p = fromPointer(e.clientX, e.clientY);
            if (drag.type === "create") setDrag({ ...drag, to: p.slot });
            else setDrag({ ...drag, slot: p.slot });
          }}
          onPointerUp={() => {
            if (!drag) return;
            if (drag.type === "create") commitRange(drag.day, drag.from, drag.to);
            else {
              const h = horarios[drag.index];
              if (h) {
                if (drag.edge === "start") {
                  const ini = slotStart(drag.slot);
                  if (ini < h.fim) setAt(drag.index, { inicio: ini });
                } else {
                  const fim = slotStart(drag.slot + 1);
                  if (fim > h.inicio) setAt(drag.index, { fim });
                }
              }
            }
            setDrag(null);
            gridRef.current?.focus();
          }}
          sx={{
            position: "absolute",
            top: HEADER_PX,
            left: TIME_COL,
            right: 0,
            height: SLOTS * ROW_PX,
            display: "grid",
            gridTemplateColumns: `repeat(${DIAS.length}, 1fr)`,
            cursor: readOnly ? "default" : "crosshair",
            touchAction: "none",
          }}
        >
          {DIAS.map((d) => (
            <Box key={d} sx={{ position: "relative" }}>
              {(bgByDay.get(d) ?? []).map((b, i) => (
                <Box
                  key={`bg-${i}`}
                  aria-hidden
                  title={`${b.label} · ${b.horario.inicio}–${b.horario.fim}`}
                  sx={{
                    position: "absolute",
                    top: top(b.horario.inicio),
                    height: Math.max(top(b.horario.fim) - top(b.horario.inicio), 6),
                    left: "55%",
                    right: 2,
                    borderRadius: 0.5,
                    bgcolor: "warning.main",
                    opacity: 0.25,
                    fontSize: 9,
                    overflow: "hidden",
                    pointerEvents: "none",
                    px: 0.25,
                  }}
                >
                  {b.label}
                </Box>
              ))}
            </Box>
          ))}
          {horarios.map((h, i) => {
            const di = DIAS.indexOf(h.dia as (typeof DIAS)[number]);
            if (di === -1) return null;
            let ini = h.inicio;
            let fim = h.fim;
            if (drag?.type === "resize" && drag.index === i) {
              if (drag.edge === "start") ini = slotStart(Math.min(drag.slot, slotOf(h.fim) - 1));
              else fim = slotStart(Math.max(drag.slot + 1, slotOf(h.inicio) + 1));
            }
            const err = props.issue(`horarios.${i}`) ?? props.issue(`horarios.${i}.fim`);
            const handle = (edge: "start" | "end") => (
              <Box
                aria-hidden
                onPointerDown={(e) => {
                  if (readOnly) return;
                  e.stopPropagation();
                  bodyRef.current?.setPointerCapture(e.pointerId);
                  setDrag({ type: "resize", index: i, edge, slot: edge === "start" ? slotOf(h.inicio) : slotOf(h.fim) - 1 });
                }}
                sx={{
                  position: "absolute",
                  left: 0,
                  right: 0,
                  height: 6,
                  [edge === "start" ? "top" : "bottom"]: -2,
                  cursor: "ns-resize",
                }}
              />
            );
            return (
              <Box
                key={i}
                role="button"
                tabIndex={0}
                aria-label={blockLabel(h)}
                aria-invalid={!!err}
                aria-pressed={selectedBlock === i}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  setSelectedBlock(i);
                }}
                onKeyDown={(e) => {
                  if (readOnly) return;
                  if (e.key === "Delete" || e.key === "Backspace") {
                    e.preventDefault();
                    e.stopPropagation();
                    removeAt(i);
                    gridRef.current?.focus();
                  }
                }}
                sx={{
                  position: "absolute",
                  top: top(ini),
                  height: Math.max(top(fim) - top(ini) - 1, 8),
                  left: `calc(${(di / DIAS.length) * 100}% + 2px)`,
                  width: `calc(${100 / DIAS.length}% - 4px)`,
                  bgcolor: err ? "error.main" : "primary.main",
                  color: err ? "error.contrastText" : "primary.contrastText",
                  borderRadius: 0.5,
                  fontSize: 10,
                  px: 0.5,
                  overflow: "hidden",
                  cursor: "default",
                  outline: selectedBlock === i ? "2px solid" : "none",
                  outlineColor: "text.primary",
                  "&:focus-visible": { outline: "2px solid", outlineColor: "text.primary" },
                }}
              >
                {handle("start")}
                {ini}–{fim}
                {handle("end")}
              </Box>
            );
          })}
        </Box>
      </Box>
      <Typography variant="caption" color="text.secondary" aria-live="polite">
        {shownSel
          ? t("schedule.selection", {
              day: day.long(DIAS[shownSel.day]),
              start: slotStart(shownSel.lo),
              end: slotStart(shownSel.hi + 1),
            })
          : " "}
      </Typography>

      {/* Lista (alternativa textual equivalente) */}
      <Box sx={{ mt: 1.5, display: "flex", flexDirection: "column", gap: 1 }}>
        {horarios.length === 0 && (
          <Typography variant="body2" color="text.secondary" sx={{ fontStyle: "italic" }}>
            {t("schedule.empty")}
          </Typography>
        )}
        {horarios.map((h, i) => {
          const rowErr = props.issue(`horarios.${i}`);
          const fimErr = props.issue(`horarios.${i}.fim`);
          const iniErr = props.issue(`horarios.${i}.inicio`);
          const err = rowErr ?? fimErr ?? iniErr;
          return (
            <Box key={i}>
              <Box sx={{ display: "flex", gap: 1, alignItems: "center", flexWrap: "wrap" }}>
                <FormControl size="small" sx={{ minWidth: 120 }}>
                  <InputLabel id={`dia-${i}`}>{t("schedule.day")}</InputLabel>
                  <Select
                    labelId={`dia-${i}`}
                    id={fieldId(`horarios.${i}`)}
                    label={t("schedule.day")}
                    value={h.dia}
                    onChange={(e) => setAt(i, { dia: e.target.value as Horario["dia"] })}
                    disabled={readOnly}
                    error={!!rowErr}
                  >
                    {DIAS.map((d) => (
                      <MenuItem key={d} value={d}>
                        {day.long(d)}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
                <TextField
                  type="time"
                  size="small"
                  label={t("schedule.start")}
                  value={h.inicio}
                  onChange={(e) => setAt(i, { inicio: e.target.value })}
                  disabled={readOnly}
                  error={!!iniErr || !!rowErr}
                  id={fieldId(`horarios.${i}.inicio`)}
                  slotProps={{ inputLabel: { shrink: true }, htmlInput: { step: 300, "aria-invalid": !!err } }}
                />
                <TextField
                  type="time"
                  size="small"
                  label={t("schedule.end")}
                  value={h.fim}
                  onChange={(e) => setAt(i, { fim: e.target.value })}
                  disabled={readOnly}
                  error={!!fimErr || !!rowErr}
                  id={fieldId(`horarios.${i}.fim`)}
                  slotProps={{
                    inputLabel: { shrink: true },
                    htmlInput: {
                      step: 300,
                      "aria-invalid": !!err,
                      "aria-describedby": err ? `sched-err-${i}` : undefined,
                    },
                  }}
                />
                <Tooltip title={t("schedule.remove", { label: blockLabel(h) })}>
                  <span>
                    <IconButton
                      size="small"
                      aria-label={t("schedule.remove", { label: blockLabel(h) })}
                      onClick={() => removeAt(i)}
                      disabled={readOnly}
                    >
                      <RemoveIcon fontSize="small" />
                    </IconButton>
                  </span>
                </Tooltip>
              </Box>
              {err && (
                <Typography id={`sched-err-${i}`} variant="caption" color="error">
                  {props.issueText(err)}
                </Typography>
              )}
            </Box>
          );
        })}
        <Box>
          <Button size="small" startIcon={<AddIcon />} onClick={() => add(nextDefault())} disabled={readOnly}>
            {t("schedule.add")}
          </Button>
        </Box>
        {props.issue("horarios") && (
          <Typography variant="caption" color="error" role="alert">
            {props.issueText(props.issue("horarios")!)}
          </Typography>
        )}
      </Box>
    </Box>
  );
}
