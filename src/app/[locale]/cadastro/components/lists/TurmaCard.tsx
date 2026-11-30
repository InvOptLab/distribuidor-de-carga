"use client";

import { memo } from "react";
import { Box, Chip, Typography } from "@mui/material";
import {
  AccessTime as TimeIcon,
  NightsStay as NightIcon,
  Translate as EnglishIcon,
  Groups as InterestedIcon,
} from "@mui/icons-material";
import { useTranslations } from "next-intl";
import type { Disciplina } from "@/algoritmo/communs/interfaces/interfaces";
import EspelhoChip from "@/components/Turma/EspelhoChip";
import { useNivelLabel } from "@/components/Turma/NivelChip";
import { formatCarga } from "@/context/Global/utils";
import { formatCursos } from "@/app/[locale]/atribuicoes/model/text";
import CardShell, { type CardShellProps } from "./CardShell";
import { useDayLabels } from "../common";

type Props = Omit<CardShellProps, "itemKey" | "title" | "active" | "children" | "subtitle"> & {
  turma: Disciplina;
  interessados: number;
};

/** K-B3: nome, código, número, espelho, cursos, nível, carga, 2 horários + "mais N", chips. */
function TurmaCard({ turma, interessados, ...shell }: Props) {
  const t = useTranslations("Pages.Cadastro");
  const nivel = useNivelLabel()(turma);
  const day = useDayLabels();
  const cursos = formatCursos(turma.cursos).trim();
  const temCarga = turma.carga !== undefined && turma.carga !== null;
  // texto completo no tooltip: a linha é truncada no fim, onde estão os cursos
  const detalhes = [nivel.longo, temCarga ? t("card.hoursPerWeek", { hours: formatCarga(turma.carga) }) : null, cursos || null]
    .filter(Boolean)
    .join(" · ");
  return (
    <CardShell
      {...shell}
      itemKey={turma.id}
      title={turma.nome}
      active={turma.ativo}
      subtitle={
        <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, flexWrap: "wrap" }}>
          <Typography variant="caption" color="text.secondary">
            {turma.codigo} · {t("card.classNumber", { number: turma.turma })}
          </Typography>
          <EspelhoChip espelho={turma.espelho} size="tiny" />
        </Box>
      }
    >
      <Typography variant="body2" color="text.secondary" noWrap title={detalhes}>
        {detalhes}
      </Typography>
      {turma.horarios?.length > 0 && (
        <Box sx={{ display: "flex", gap: 0.5, flexWrap: "wrap", alignItems: "center" }}>
          <TimeIcon sx={{ fontSize: 14, color: "text.secondary" }} aria-label={t("card.schedules")} />
          {turma.horarios.slice(0, 2).map((h, i) => (
            <Chip
              key={i}
              size="small"
              variant="outlined"
              label={`${day.short(h.dia)} ${h.inicio}`}
              aria-label={`${day.long(h.dia)} ${h.inicio}–${h.fim}`}
              sx={{ height: 22, fontSize: "0.7rem" }}
            />
          ))}
          {turma.horarios.length > 2 && (
            <Chip size="small" label={t("card.more", { count: turma.horarios.length - 2 })} sx={{ height: 22, fontSize: "0.7rem" }} />
          )}
        </Box>
      )}
      <Box sx={{ display: "flex", gap: 0.5, flexWrap: "wrap", alignItems: "center", mt: "auto" }}>
        <Chip
          size="small"
          label={turma.ativo ? `● ${t("card.activeF")}` : `○ ${t("card.inactiveF")}`}
          color={turma.ativo ? "success" : "default"}
          variant="outlined"
          sx={{ height: 22 }}
        />
        {turma.noturna && (
          <Chip size="small" icon={<NightIcon />} label={t("card.nightClass")} variant="outlined" sx={{ height: 22 }} />
        )}
        {turma.ingles && (
          <Chip size="small" icon={<EnglishIcon />} label={t("card.english")} variant="outlined" sx={{ height: 22 }} />
        )}
        <Box sx={{ display: "flex", alignItems: "center", gap: 0.25, ml: "auto" }}>
          <InterestedIcon sx={{ fontSize: 16, color: "text.secondary" }} aria-hidden />
          <Typography variant="caption">{t("card.interested", { count: interessados })}</Typography>
        </Box>
      </Box>
    </CardShell>
  );
}

export default memo(TurmaCard);
