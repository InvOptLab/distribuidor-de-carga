"use client";


import { useState } from "react";
import { IconButton, ListItemIcon, ListItemText, Menu, MenuItem, Tooltip } from "@mui/material";
import {
  MoreVert as MoreIcon,
  Edit as EditIcon,
  ContentCopy as CopyIcon,
  ToggleOn as ToggleIcon,
  Delete as DeleteIcon,
} from "@mui/icons-material";
import { useTranslations } from "next-intl";

export interface ItemActions {
  onEdit: () => void;
  onDuplicate: () => void;
  onToggleActive: () => void;
  onDelete: () => void;
}

/** Menu ⋯ dos cards (Editar, Duplicar, Ativar/Desativar, Excluir), com rótulo com o nome (KA2). */
export default function ItemMenu({
  name,
  active,
  readOnly,
  actions,
}: {
  name: string;
  active: boolean;
  readOnly: boolean;
  actions: ItemActions;
}) {
  const t = useTranslations("Pages.Cadastro");
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const run = (fn: () => void) => () => {
    setAnchor(null);
    fn();
  };
  return (
    <>
      <Tooltip title={t("card.actions", { name })}>
        <IconButton
          size="small"
          aria-label={t("card.actions", { name })}
          aria-haspopup="menu"
          aria-expanded={!!anchor}
          onClick={(e) => {
            e.stopPropagation();
            setAnchor(e.currentTarget);
          }}
          sx={{ position: "relative", zIndex: 1 }}
        >
          <MoreIcon fontSize="small" />
        </IconButton>
      </Tooltip>
      <Menu
        anchorEl={anchor}
        open={!!anchor}
        onClose={() => setAnchor(null)}
        onClick={(e) => e.stopPropagation()}
      >
        <MenuItem onClick={run(actions.onEdit)}>
          <ListItemIcon>
            <EditIcon fontSize="small" />
          </ListItemIcon>
          <ListItemText>{t("card.edit")}</ListItemText>
        </MenuItem>
        <MenuItem onClick={run(actions.onDuplicate)} disabled={readOnly}>
          <ListItemIcon>
            <CopyIcon fontSize="small" />
          </ListItemIcon>
          <ListItemText>{t("card.duplicate")}</ListItemText>
        </MenuItem>
        <MenuItem onClick={run(actions.onToggleActive)} disabled={readOnly}>
          <ListItemIcon>
            <ToggleIcon fontSize="small" />
          </ListItemIcon>
          <ListItemText>{active ? t("card.deactivate") : t("card.activate")}</ListItemText>
        </MenuItem>
        <MenuItem onClick={run(actions.onDelete)} disabled={readOnly} sx={{ color: "error.main" }}>
          <ListItemIcon sx={{ color: "inherit" }}>
            <DeleteIcon fontSize="small" />
          </ListItemIcon>
          <ListItemText>{t("card.delete")}</ListItemText>
        </MenuItem>
      </Menu>
    </>
  );
}
