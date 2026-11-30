"use client";

import { memo, useMemo } from "react";
import { Box, Typography } from "@mui/material";
import { useTranslations } from "next-intl";
import type { Horario } from "@/algoritmo/communs/interfaces/interfaces";
import { DIAS } from "../../model/types";
import { toMinutes, useDayLabels } from "../common";

export interface WeekBlock {
  id: string;
  label: string;
  horarios: Horario[];
  clash: boolean;
}

const HOUR_PX = 22;

/**
 * Mini calendário informativo (5.3): blocos das turmas por dia, choques em destaque.
 * Clicar (ou Enter) num bloco chama `onBlockClick`. Não altera dados.
 */
function WeekPreview({
  blocks,
  highlightedId,
  onBlockClick,
  label,
}: {
  blocks: WeekBlock[];
  highlightedId?: string | null;
  onBlockClick?: (id: string) => void;
  label: string;
}) {
  const t = useTranslations("Pages.Cadastro");
  const day = useDayLabels();

  const { min, max, porDia } = useMemo(() => {
    let lo = Infinity;
    let hi = -Infinity;
    const porDia = new Map<string, { b: WeekBlock; h: Horario; s: number; e: number; lane: number; lanes: number }[]>();
    for (const b of blocks) {
      for (const h of b.horarios) {
        if (!h.dia) continue;
        const s = toMinutes(h.inicio);
        const e = Math.max(toMinutes(h.fim), s + 15);
        lo = Math.min(lo, s);
        hi = Math.max(hi, e);
        porDia.set(h.dia, [...(porDia.get(h.dia) ?? []), { b, h, s, e, lane: 0, lanes: 1 }]);
      }
    }
    // Faixas lado a lado para blocos sobrepostos
    for (const items of porDia.values()) {
      items.sort((a, b) => a.s - b.s);
      const fim: number[] = [];
      for (const it of items) {
        let lane = fim.findIndex((f) => f <= it.s);
        if (lane === -1) lane = fim.length;
        fim[lane] = it.e;
        it.lane = lane;
      }
      for (const it of items) {
        it.lanes = Math.max(1, ...items.filter((o) => o.s < it.e && o.e > it.s).map((o) => o.lane + 1));
      }
    }
    if (!Number.isFinite(lo)) return { min: 8 * 60, max: 12 * 60, porDia };
    return { min: Math.floor(lo / 60) * 60, max: Math.ceil(hi / 60) * 60, porDia };
  }, [blocks]);

  const hours = (max - min) / 60;
  const height = Math.max(hours, 1) * HOUR_PX;

  if (blocks.every((b) => b.horarios.length === 0)) {
    return (
      <Typography variant="body2" color="text.secondary">
        {t("preferences.weekEmpty")}
      </Typography>
    );
  }

  return (
    <Box role="grid" aria-label={label} aria-readonly sx={{ display: "grid", gridTemplateColumns: `40px repeat(${DIAS.length}, 1fr)`, gap: "2px", fontSize: 11 }}>
      <Box role="row" sx={{ display: "contents" }}>
        <Box role="columnheader" />
        {DIAS.map((d) => (
          <Box role="columnheader" key={d} sx={{ textAlign: "center", fontWeight: 600 }} aria-label={day.long(d)}>
            {day.short(d)}
          </Box>
        ))}
      </Box>
      <Box role="row" sx={{ display: "contents" }}>
        <Box role="rowheader" sx={{ position: "relative", height }}>
          {Array.from({ length: hours + 1 }, (_, i) => (
            <Typography
              key={i}
              variant="caption"
              color="text.secondary"
              sx={{ position: "absolute", top: i * HOUR_PX - 7, right: 4, fontSize: 10 }}
              aria-hidden
            >
              {String(min / 60 + i).padStart(2, "0")}
            </Typography>
          ))}
        </Box>
        {DIAS.map((d) => (
          <Box
            role="gridcell"
            key={d}
            aria-label={day.long(d)}
            sx={{
              position: "relative",
              height,
              bgcolor: "action.hover",
              borderRadius: 0.5,
              backgroundImage: (th) =>
                `repeating-linear-gradient(to bottom, transparent 0, transparent ${HOUR_PX - 1}px, ${th.palette.divider} ${HOUR_PX - 1}px, ${th.palette.divider} ${HOUR_PX}px)`,
            }}
          >
            {(porDia.get(d) ?? []).map(({ b, h, s, e, lane, lanes }, i) => {
              const hl = highlightedId === b.id;
              return (
                <Box
                  key={`${b.id}-${i}`}
                  role="button"
                  tabIndex={0}
                  aria-label={t("schedule.blockOther", { day: day.long(h.dia), start: h.inicio, end: h.fim, name: b.label })}
                  aria-pressed={hl}
                  onClick={() => onBlockClick?.(b.id)}
                  onKeyDown={(ev) => {
                    if (ev.key === "Enter" || ev.key === " ") {
                      ev.preventDefault();
                      onBlockClick?.(b.id);
                    }
                  }}
                  title={`${b.label} · ${h.inicio}–${h.fim}`}
                  sx={{
                    position: "absolute",
                    top: ((s - min) / 60) * HOUR_PX,
                    height: Math.max(((e - s) / 60) * HOUR_PX - 1, 8),
                    left: `${(lane / lanes) * 100}%`,
                    width: `${100 / lanes}%`,
                    px: 0.25,
                    overflow: "hidden",
                    borderRadius: 0.5,
                    cursor: "pointer",
                    fontSize: 10,
                    lineHeight: 1.2,
                    color: b.clash ? "error.contrastText" : "primary.contrastText",
                    bgcolor: b.clash ? "error.main" : "primary.main",
                    outline: hl ? "2px solid" : "none",
                    outlineColor: "warning.main",
                    "&:focus-visible": { outline: "2px solid", outlineColor: "text.primary" },
                  }}
                >
                  {b.clash ? "! " : ""}
                  {b.label}
                </Box>
              );
            })}
          </Box>
        ))}
      </Box>
    </Box>
  );
}

export default memo(WeekPreview);
