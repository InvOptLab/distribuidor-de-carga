"use client";

import { memo } from "react";
import { Box, Chip, Typography } from "@mui/material";
import {
  ArrowDropUp as UpIcon,
  ArrowDropDown as DownIcon,
  Remove as FlatIcon,
  Description as FormsIcon,
} from "@mui/icons-material";
import { useTranslations } from "next-intl";
import type { Docente } from "@/algoritmo/communs/interfaces/interfaces";
import CardShell, { type CardShellProps } from "./CardShell";

type Props = Omit<CardShellProps, "itemKey" | "title" | "active" | "children" | "subtitle"> & {
  docente: Docente;
  numForms: number;
};

/** Faixas de cor do saldo (K-B2): > 2 verde, < −1 vermelho, senão primária. Com ícone ▲▼. */
export function saldoTone(saldo: number): "success" | "error" | "primary" {
  if (saldo > 2) return "success";
  if (saldo < -1) return "error";
  return "primary";
}

function DocenteCard({ docente, numForms, ...shell }: Props) {
  const t = useTranslations("Pages.Cadastro");
  const saldo = docente.saldo;
  const tone = saldo !== undefined ? saldoTone(saldo) : "primary";
  const Icon = saldo === undefined ? null : saldo > 0 ? UpIcon : saldo < 0 ? DownIcon : FlatIcon;
  return (
    <CardShell
      {...shell}
      itemKey={docente.nome}
      title={docente.nome}
      active={docente.ativo}
      subtitle={
        <Typography variant="caption" color={docente.ativo ? "success.main" : "text.secondary"} fontWeight={500}>
          {docente.ativo ? `● ${t("card.active")}` : `○ ${t("card.inactive")}`}
        </Typography>
      }
    >
      <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1.5, alignItems: "center" }}>
        {saldo !== undefined && (
          <Box sx={{ display: "flex", alignItems: "center" }} aria-label={`${t("card.balance")}: ${saldo}h`}>
            <Typography variant="caption" color="text.secondary" sx={{ mr: 0.5 }}>
              {t("card.balance")}
            </Typography>
            {Icon && <Icon fontSize="small" color={tone} aria-hidden />}
            <Typography variant="body2" fontWeight={600} color={`${tone}.main`}>
              {t("card.balanceHours", { value: saldo })}
            </Typography>
          </Box>
        )}
        {docente.nota !== undefined && docente.nota !== null && (
          <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
            <Typography variant="caption" color="text.secondary">
              {t("card.grade")}
            </Typography>
            <Typography variant="body2" fontWeight={600}>
              {docente.nota}
            </Typography>
          </Box>
        )}
        <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
          <FormsIcon sx={{ fontSize: 16, color: "text.secondary" }} aria-hidden />
          <Typography variant="body2">{t("card.forms", { count: numForms })}</Typography>
        </Box>
      </Box>
      {docente.agrupar && (
        <Box>
          <Chip
            size="small"
            variant="outlined"
            label={`${t("card.grouping")}: ${
              groupingKey(docente.agrupar) === "other"
                ? docente.agrupar
                : t(`groupingValues.${groupingKey(docente.agrupar)}`)
            }`}
          />
        </Box>
      )}
    </CardShell>
  );
}

export function groupingKey(v: string): "indifferent" | "group" | "spread" | "other" {
  if (v === "Indiferente") return "indifferent";
  if (v === "Agrupar") return "group";
  if (v === "Espalhar") return "spread";
  return "other";
}

export default memo(DocenteCard);
