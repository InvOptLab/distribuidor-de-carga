"use client";

import { useCallback } from "react";
import { Box, Typography, type SxProps, type Theme } from "@mui/material";
import { useTranslations } from "next-intl";
import type {
  Disciplina,
  Horario,
} from "@/algoritmo/communs/interfaces/interfaces";
import { DIA_KEY } from "../model/types";

/** Transições curtas, desligadas com prefers-reduced-motion (KA5). */
export const motionSafe: SxProps<Theme> = {
  transition:
    "border-color 120ms, box-shadow 120ms, background-color 120ms, transform 160ms cubic-bezier(0.23, 1, 0.32, 1)",
  "@media (prefers-reduced-motion: reduce)": { transition: "none" },
};

/** Hover só onde existe ponteiro preciso: no toque o :hover "gruda" depois do tap. */
export const HOVER = "@media (hover: hover) and (pointer: fine)";

/** Rótulos traduzidos dos dias; o valor gravado continua "Seg."…"Sáb.". */
export function useDayLabels() {
  const t = useTranslations("Pages.Cadastro");
  const short = useCallback(
    (dia: Horario["dia"]) => (dia ? t(`days.${DIA_KEY[dia]}`) : ""),
    [t],
  );
  const long = useCallback(
    (dia: Horario["dia"]) => (dia ? t(`daysLong.${DIA_KEY[dia]}`) : ""),
    [t],
  );
  return { short, long };
}

/** "SME0284 · Cálculo Numérico · T1" sem texto fixo em português (KA6). */
export function useTurmaLabel() {
  const t = useTranslations("Pages.Cadastro");
  return useCallback(
    (d: Pick<Disciplina, "codigo" | "nome" | "turma">) =>
      `${d.codigo} · ${d.nome} · ${t("card.classShort", { number: d.turma })}`,
    [t],
  );
}

/** Cabeçalho de seção (substitui os estilos copiados em vários arquivos). */
export function SectionTitle({
  id,
  children,
  action,
  subtitle,
}: {
  id?: string;
  children: React.ReactNode;
  action?: React.ReactNode;
  subtitle?: React.ReactNode;
}) {
  return (
    <Box
      sx={{
        display: "flex",
        alignItems: "flex-start",
        justifyContent: "space-between",
        gap: 1,
        mb: 1.5,
      }}
    >
      <Box>
        <Typography id={id} variant="subtitle1" component="h3" fontWeight={600}>
          {children}
        </Typography>
        {subtitle && (
          <Typography variant="caption" color="text.secondary">
            {subtitle}
          </Typography>
        )}
      </Box>
      {action}
    </Box>
  );
}

/** Região aria-live com o resultado das operações. */
export function LiveRegion({ message }: { message: string }) {
  return (
    <Box
      role="status"
      aria-live="polite"
      sx={{
        position: "absolute",
        width: 1,
        height: 1,
        overflow: "hidden",
        clip: "rect(0 0 0 0)",
        whiteSpace: "nowrap",
      }}
    >
      {message}
    </Box>
  );
}

/** Minutos desde 00:00 de "HH:MM". */
export function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function fromMinutes(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}
