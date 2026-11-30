"use client";

import { useMemo, useState } from "react";
import {
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  Drawer,
  IconButton,
  List,
  ListItem,
  Typography,
} from "@mui/material";
import { Close as CloseIcon } from "@mui/icons-material";
import { useTranslations } from "next-intl";
import {
  fixConflicts,
  fixOrphans,
  orphanReport,
  type Diagnostic,
} from "../model/dataQuality";
import { inconsistentConflictIds } from "../model/conflicts";
import type { CadastroPatch, CadastroState } from "../model/types";

interface Props {
  open: boolean;
  onClose: () => void;
  diagnostics: Diagnostic[];
  state: CadastroState;
  readOnly: boolean;
  onView: (d: Diagnostic) => void;
  onFix: (patch: CadastroPatch, message: string) => void;
}

/** Saúde dos dados (5.7): diagnósticos somente leitura; correções com prévia e desfazer. */
export default function DataHealthPanel(props: Props) {
  const t = useTranslations("Pages.Cadastro");
  const [confirm, setConfirm] = useState<"orphans" | "conflicts" | null>(null);

  const preview = useMemo(() => {
    if (confirm === "orphans") {
      const r = orphanReport(props.state);
      return [
        r.formularios > 0 && t("health.orphanForms", { count: r.formularios }),
        r.atribuicoes > 0 && t("health.orphanAssignments", { count: r.atribuicoes }),
        r.travas > 0 && t("health.orphanLocks", { count: r.travas }),
        r.maps > 0 && t("health.orphanMaps", { count: r.maps }),
      ].filter(Boolean) as string[];
    }
    if (confirm === "conflicts") {
      return [t("health.conflictsPreview", { count: inconsistentConflictIds(props.state.disciplinas).length })];
    }
    return [];
  }, [confirm, props.state, t]);

  const apply = () => {
    if (confirm === "orphans") props.onFix(fixOrphans(props.state), t("messages.orphansFixed"));
    if (confirm === "conflicts") props.onFix(fixConflicts(props.state), t("messages.conflictsFixed"));
    setConfirm(null);
  };

  const ativos = props.diagnostics.filter((d) => d.count > 0);

  return (
    <>
      <Drawer
        anchor="right"
        open={props.open}
        onClose={props.onClose}
        // acima da navbar (que usa zIndex.drawer + 1), para o painel aparecer inteiro
        sx={{ zIndex: (theme) => theme.zIndex.drawer + 2 }}
        slotProps={{ paper: { sx: { width: { xs: "100%", sm: 440 } }, "aria-labelledby": "health-title" } as object }}
      >
        <Box sx={{ p: 2, display: "flex", alignItems: "center", gap: 1 }}>
          <Typography id="health-title" variant="h6" component="h2" sx={{ flex: 1 }}>
            {t("health.title")}
          </Typography>
          <IconButton aria-label={t("health.close")} onClick={props.onClose}>
            <CloseIcon />
          </IconButton>
        </Box>
        <Typography variant="body2" color="text.secondary" sx={{ px: 2, pb: 1 }}>
          {t("health.desc")}
        </Typography>
        <Divider />
        {ativos.length === 0 ? (
          <Typography sx={{ p: 2 }}>{t("health.ok")}</Typography>
        ) : (
          <List>
            {ativos.map((d) => (
              <ListItem key={d.id} divider sx={{ display: "block" }}>
                <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                  <Chip
                    size="small"
                    label={d.count}
                    color={d.info ? "default" : "warning"}
                    sx={{ minWidth: 40, fontWeight: 700 }}
                  />
                  <Typography variant="body2" fontWeight={600} sx={{ flex: 1 }}>
                    {t(`health.items.${d.id}.title`)}
                  </Typography>
                </Box>
                <Typography variant="caption" color="text.secondary" component="p" sx={{ mt: 0.5, ml: 6 }}>
                  {t(`health.items.${d.id}.why`)}
                </Typography>
                <Box sx={{ display: "flex", gap: 1, mt: 1, ml: 6 }}>
                  {d.tipo && (
                    <Button size="small" variant="outlined" onClick={() => props.onView(d)}>
                      {t("health.view")}
                    </Button>
                  )}
                  {d.fix && (
                    <Button
                      size="small"
                      variant="contained"
                      disabled={props.readOnly}
                      onClick={() => setConfirm(d.fix!)}
                    >
                      {d.fix === "orphans" ? t("health.fix") : t("health.recalc")}
                    </Button>
                  )}
                </Box>
              </ListItem>
            ))}
          </List>
        )}
      </Drawer>
      <Dialog open={!!confirm} onClose={() => setConfirm(null)} aria-labelledby="fix-title" maxWidth="xs" fullWidth>
        <DialogTitle id="fix-title">
          {confirm === "orphans" ? t("health.fixOrphansTitle") : t("health.fixConflictsTitle")}
        </DialogTitle>
        <DialogContent>
          <Typography variant="body2" gutterBottom>
            {t("health.fixPreview")}
          </Typography>
          <Box component="ul" sx={{ m: 0, pl: 2.5 }}>
            {preview.map((p) => (
              <Typography component="li" variant="body2" key={p}>
                {p}
              </Typography>
            ))}
          </Box>
          <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 2 }}>
            {t("impact.undoable")}
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button color="inherit" onClick={() => setConfirm(null)}>
            {t("health.cancel")}
          </Button>
          <Button variant="contained" onClick={apply} autoFocus>
            {t("health.confirm")}
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
