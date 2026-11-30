"use client";

import { memo } from "react";
import { Box, ButtonBase, Checkbox, Paper, Tooltip, Typography } from "@mui/material";
import { WarningAmber as WarningIcon } from "@mui/icons-material";
import { useTranslations } from "next-intl";
import ItemMenu from "../ItemMenu";

export type CardAction = "edit" | "duplicate" | "toggle" | "delete";
import { HOVER, motionSafe } from "../common";

export interface CardShellProps {
  itemKey: string;
  title: string;
  subtitle?: React.ReactNode;
  active: boolean;
  selected: boolean;
  editing: boolean;
  highlighted: boolean;
  problem: boolean;
  readOnly: boolean;
  onSelect: (key: string, selected: boolean) => void;
  onAction: (key: string, action: CardAction) => void;
  children: React.ReactNode;
}

/**
 * Card compacto (KU10): `article` com título em heading; o título é um botão "esticado"
 * que cobre o card (card inteiro clicável); ações no menu ⋯. Sem translateY.
 */
function CardShell(props: CardShellProps) {
  const t = useTranslations("Pages.Cadastro");
  const { itemKey, title } = props;
  return (
    <Paper
      component="article"
      variant="outlined"
      data-item-key={itemKey}
      aria-labelledby={`card-${itemKey}`}
      onKeyDown={(e) => {
        if (e.key === "Delete" && !props.readOnly && e.target === e.currentTarget.querySelector("[data-open]")) {
          e.preventDefault();
          props.onAction(itemKey, "delete");
        }
      }}
      sx={{
        ...motionSafe,
        position: "relative",
        p: 1.5,
        pl: 1,
        minHeight: 140,
        display: "flex",
        gap: 0.5,
        borderRadius: 2,
        borderWidth: props.editing || props.highlighted ? 2 : 1,
        borderColor: props.editing
          ? "primary.main"
          : props.highlighted
            ? "success.main"
            : props.selected
              ? "primary.main"
              : "divider",
        bgcolor: props.selected ? "action.selected" : "background.paper",
        opacity: props.active ? 1 : 0.8,
        // virtualização leve: o navegador pula o layout de cards fora da tela
        contentVisibility: "auto",
        containIntrinsicSize: "auto 150px",
        [HOVER]: { "&:hover": { borderColor: "primary.main", boxShadow: 2 } },
        "&:focus-within": { borderColor: "primary.main" },
        // feedback imediato ao pressionar o card (toque e mouse), sem afetar checkbox/menu
        "&:has([data-open]:active)": {
          transform: "scale(0.985)",
          "@media (prefers-reduced-motion: reduce)": { transform: "none" },
        },
        WebkitTapHighlightColor: "transparent",
        // alvos de toque maiores só em telas de toque
        "@media (pointer: coarse)": { "& .MuiCheckbox-root": { p: 1, m: -0.5 } },
      }}
    >
      <Checkbox
        size="small"
        checked={props.selected}
        onChange={(e) => props.onSelect(itemKey, e.target.checked)}
        inputProps={{ "aria-label": t("card.select", { name: title }) }}
        sx={{ alignSelf: "flex-start", p: 0.5, position: "relative", zIndex: 1 }}
      />
      <Box sx={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 0.75 }}>
        <Box sx={{ display: "flex", alignItems: "flex-start", gap: 0.5 }}>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography id={`card-${itemKey}`} variant="subtitle1" component="h3" fontWeight={600} noWrap title={title}>
              <ButtonBase
                data-open
                onClick={() => props.onAction(itemKey, "edit")}
                aria-label={t("card.open", { name: title })}
                sx={{
                  font: "inherit",
                  textAlign: "left",
                  display: "inline",
                  touchAction: "manipulation",
                  userSelect: "none",
                  WebkitTouchCallout: "none",
                  borderRadius: 0.5,
                  "&::after": { content: '""', position: "absolute", inset: 0, borderRadius: 2 },
                  "&.Mui-focusVisible": { outline: "2px solid", outlineColor: "primary.main", outlineOffset: 2 },
                }}
              >
                {title}
              </ButtonBase>
            </Typography>
            {props.subtitle}
          </Box>
          {props.problem && (
            <Tooltip title={t("card.problem")}>
              <WarningIcon
                color="warning"
                fontSize="small"
                aria-label={t("card.problem")}
                role="img"
                sx={{ mt: 0.5, position: "relative", zIndex: 1 }}
              />
            </Tooltip>
          )}
          <ItemMenu
            name={title}
            active={props.active}
            readOnly={props.readOnly}
            actions={{
              onEdit: () => props.onAction(itemKey, "edit"),
              onDuplicate: () => props.onAction(itemKey, "duplicate"),
              onToggleActive: () => props.onAction(itemKey, "toggle"),
              onDelete: () => props.onAction(itemKey, "delete"),
            }}
          />
        </Box>
        {props.children}
      </Box>
    </Paper>
  );
}

export default memo(CardShell);
