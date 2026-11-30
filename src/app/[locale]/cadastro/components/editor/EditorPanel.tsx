"use client";

import { forwardRef } from "react";
import {
  Alert,
  AlertTitle,
  Box,
  Button,
  Divider,
  IconButton,
  Link as MuiLink,
  Tooltip,
  Typography,
} from "@mui/material";
import {
  Close as CloseIcon,
  OpenInFull as ExpandIcon,
  CloseFullscreen as CollapseIcon,
} from "@mui/icons-material";
import { useTranslations } from "next-intl";
import type { FieldIssue } from "../../model/schema";

/** Id DOM do campo de um caminho de validação ("formularios.2.prioridade"). */
export function fieldId(path: string): string {
  return `cad-f-${path.replace(/\./g, "-")}`;
}

/** Foca o campo do caminho (ou o mais próximo existente). */
export function focusField(path: string) {
  const parts = path.split(".");
  for (let n = parts.length; n > 0; n--) {
    const el = document.getElementById(fieldId(parts.slice(0, n).join(".")));
    if (el) {
      el.focus();
      el.scrollIntoView?.({ block: "center", behavior: "auto" });
      return;
    }
  }
}

interface Props {
  title: string;
  dirty: boolean;
  isNew: boolean;
  readOnly: boolean;
  errors: [string, FieldIssue][];
  fieldLabel: (path: string) => string;
  issueText: (issue: FieldIssue) => string;
  showErrors: boolean;
  onClose: () => void;
  expanded?: boolean;
  onToggleExpand?: () => void;
  onSave: () => void;
  onReset: () => void;
  onDelete?: () => void;
  onDuplicate?: () => void;
  children: React.ReactNode;
}

/**
 * Painel do editor (5.1): título com "●" quando há alterações, resumo de erros com links,
 * corpo rolável e rodapé fixo. Ctrl/⌘+S salva; Esc fecha (com a proteção de estado sujo).
 */
const EditorPanel = forwardRef<HTMLDivElement, Props>(function EditorPanel(props, ref) {
  const t = useTranslations("Pages.Cadastro");
  return (
    <Box
      ref={ref}
      role="region"
      aria-labelledby="cad-editor-title"
      tabIndex={-1}
      onKeyDown={(e) => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
          e.preventDefault();
          e.stopPropagation();
          props.onSave();
        } else if (e.key === "Escape" && !e.defaultPrevented) {
          const tgt = e.target as HTMLElement;
          if (tgt.getAttribute("aria-expanded") === "true") return;
          e.stopPropagation();
          props.onClose();
        }
      }}
      sx={{
        display: "flex",
        flexDirection: "column",
        height: "100%",
        minHeight: 0,
        bgcolor: "background.paper",
        outline: "none",
      }}
    >
      <Box sx={{ display: "flex", alignItems: "center", gap: 1, px: 2, py: 1.5 }}>
        <Typography id="cad-editor-title" variant="h6" component="h2" sx={{ flex: 1, minWidth: 0 }} noWrap>
          {props.title}
          {props.dirty && (
            <Box component="span" sx={{ color: "warning.main", ml: 1 }} aria-label={t("editor.unsaved")}>
              ●
            </Box>
          )}
        </Typography>
        {props.onToggleExpand && (
          <Tooltip title={props.expanded ? t("editor.collapse") : t("editor.expand")}>
            <IconButton
              aria-label={props.expanded ? t("editor.collapse") : t("editor.expand")}
              aria-pressed={!!props.expanded}
              onClick={props.onToggleExpand}
            >
              {props.expanded ? <CollapseIcon /> : <ExpandIcon />}
            </IconButton>
          </Tooltip>
        )}
        <Tooltip title={t("editor.close")}>
          <IconButton aria-label={t("editor.close")} onClick={props.onClose}>
            <CloseIcon />
          </IconButton>
        </Tooltip>
      </Box>
      <Divider />
      <Box sx={{ flex: 1, overflow: "auto", overscrollBehavior: "contain", px: 2, py: 2 }}>
        {props.showErrors && props.errors.length > 0 && (
          <Alert severity="error" sx={{ mb: 2 }} role="alert" id="cad-error-summary">
            <AlertTitle>{t("editor.errorsTitle")}</AlertTitle>
            <Box component="ul" sx={{ m: 0, pl: 2 }}>
              {props.errors.map(([path, issue]) => (
                <li key={path}>
                  <MuiLink
                    component="button"
                    type="button"
                    color="inherit"
                    onClick={() => focusField(path)}
                    sx={{ textAlign: "left" }}
                  >
                    {props.fieldLabel(path)}: {props.issueText(issue)}
                  </MuiLink>
                </li>
              ))}
            </Box>
          </Alert>
        )}
        {props.children}
      </Box>
      <Divider />
      <Box
        component="footer"
        sx={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          gap: 1,
          px: 2,
          pt: 1.5,
          // respeita a barra de gestos do celular
          pb: "calc(12px + env(safe-area-inset-bottom, 0px))",
          position: "sticky",
          bottom: 0,
          bgcolor: "background.paper",
        }}
      >
        {!props.isNew && props.onDelete && (
          <Button color="error" onClick={props.onDelete} disabled={props.readOnly}>
            {t("editor.delete")}
          </Button>
        )}
        {!props.isNew && props.onDuplicate && (
          <Button onClick={props.onDuplicate} disabled={props.readOnly}>
            {t("editor.duplicate")}
          </Button>
        )}
        <Box sx={{ flex: 1 }} />
        {props.dirty && (
          <Typography variant="caption" color="warning.main" role="status">
            {t("editor.unsaved")}
          </Typography>
        )}
        <Button color="inherit" onClick={props.onReset} disabled={props.readOnly || (!props.isNew && !props.dirty)}>
          {props.isNew ? t("editor.clear") : t("editor.reset")}
        </Button>
        <Button color="inherit" onClick={props.onClose}>
          {t("editor.cancel")}
        </Button>
        <Tooltip title={props.readOnly ? t("readOnly.tooltip") : t("editor.saveShortcut")}>
          <span>
            <Button variant="contained" onClick={props.onSave} disabled={props.readOnly}>
              {t("editor.save")}
            </Button>
          </span>
        </Tooltip>
      </Box>
    </Box>
  );
});

export default EditorPanel;
