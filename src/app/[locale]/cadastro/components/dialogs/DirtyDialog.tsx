"use client";

import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
} from "@mui/material";
import { useTranslations } from "next-intl";

/** Salvar / Descartar / Voltar ao sair com alterações não salvas. */
export default function DirtyDialog({
  open,
  saving,
  onSave,
  onDiscard,
  onBack,
}: {
  open: boolean;
  saving: boolean;
  onSave: () => void;
  onDiscard: () => void;
  onBack: () => void;
}) {
  const t = useTranslations("Pages.Cadastro");
  return (
    <Dialog open={open} onClose={saving ? undefined : onBack} aria-labelledby="dirty-title" maxWidth="xs" fullWidth>
      <DialogTitle id="dirty-title">{t("dirty.title")}</DialogTitle>
      <DialogContent>
        <DialogContentText>{t("dirty.body")}</DialogContentText>
      </DialogContent>
      <DialogActions>
        <Button onClick={onBack} color="inherit" disabled={saving}>
          {t("dirty.back")}
        </Button>
        <Button onClick={onDiscard} color="error" disabled={saving}>
          {t("dirty.discard")}
        </Button>
        <Button onClick={onSave} variant="contained" disabled={saving} autoFocus>
          {t("dirty.save")}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
