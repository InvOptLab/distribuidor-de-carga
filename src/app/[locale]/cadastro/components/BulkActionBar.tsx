"use client";

import { useState } from "react";
import {
  Autocomplete,
  Box,
  Button,
  Paper,
  Popover,
  TextField,
  Typography,
} from "@mui/material";
import {
  ToggleOn as OnIcon,
  ToggleOff as OffIcon,
  Delete as DeleteIcon,
  Workspaces as GroupIcon,
  Close as CloseIcon,
} from "@mui/icons-material";
import { useTranslations } from "next-intl";
import type { Tipo } from "../model/list";

interface Props {
  tipo: Tipo;
  count: number;
  grupos: string[];
  readOnly: boolean;
  onActivate: (ativo: boolean) => void;
  onDelete: () => void;
  onSetGroup: (grupo: string) => void;
  onClear: () => void;
}

/** Ações em lote, visíveis com ≥ 1 item selecionado (5.2). */
export default function BulkActionBar(props: Props) {
  const t = useTranslations("Pages.Cadastro");
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [grupo, setGrupo] = useState("");
  if (props.count === 0) return null;
  return (
    <Paper
      role="region"
      aria-label={t("bulk.region")}
      elevation={3}
      sx={{
        // no celular fica ancorada embaixo (alcance do polegar), acima da barra de gestos
        position: { xs: "fixed", sm: "sticky" },
        top: { xs: "auto", sm: 8 },
        left: { xs: 8, sm: "auto" },
        right: { xs: 8, sm: "auto" },
        bottom: { xs: "calc(8px + env(safe-area-inset-bottom, 0px))", sm: "auto" },
        zIndex: { xs: 1200, sm: 3 },
        maxHeight: { xs: "40dvh", sm: "none" },
        overflowY: "auto",
        mb: 2,
        px: 2,
        py: 1,
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        gap: 1,
        bgcolor: "background.paper",
        border: 1,
        borderColor: "primary.main",
      }}
    >
      <Typography variant="body2" fontWeight={600} sx={{ mr: 1 }}>
        {t("bulk.selected", { count: props.count })}
      </Typography>
      <Button size="small" startIcon={<OnIcon />} disabled={props.readOnly} onClick={() => props.onActivate(true)}>
        {t("bulk.activate")}
      </Button>
      <Button size="small" startIcon={<OffIcon />} disabled={props.readOnly} onClick={() => props.onActivate(false)}>
        {t("bulk.deactivate")}
      </Button>
      {props.tipo === "turma" && (
        <Button
          size="small"
          startIcon={<GroupIcon />}
          disabled={props.readOnly}
          onClick={(e) => setAnchor(e.currentTarget)}
        >
          {t("bulk.setGroup")}
        </Button>
      )}
      <Button size="small" color="error" startIcon={<DeleteIcon />} disabled={props.readOnly} onClick={props.onDelete}>
        {t("bulk.delete")}
      </Button>
      <Box sx={{ flex: 1 }} />
      <Button size="small" color="inherit" startIcon={<CloseIcon />} onClick={props.onClear}>
        {t("bulk.clear")}
      </Button>
      <Popover open={!!anchor} anchorEl={anchor} onClose={() => setAnchor(null)}>
        <Box
          component="form"
          sx={{ p: 2, display: "flex", gap: 1, alignItems: "center", width: 340 }}
          onSubmit={(e) => {
            e.preventDefault();
            props.onSetGroup(grupo);
            setAnchor(null);
          }}
        >
          <Autocomplete
            freeSolo
            options={props.grupos}
            inputValue={grupo}
            onInputChange={(_, v) => setGrupo(v)}
            sx={{ flex: 1 }}
            renderInput={(p) => <TextField {...p} size="small" label={t("bulk.groupLabel")} autoFocus />}
          />
          <Button type="submit" variant="contained" size="small">
            {t("bulk.apply")}
          </Button>
        </Box>
      </Popover>
    </Paper>
  );
}
