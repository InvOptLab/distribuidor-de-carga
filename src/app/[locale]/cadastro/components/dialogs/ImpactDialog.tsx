"use client";

import { useEffect, useState } from "react";
import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  Radio,
  RadioGroup,
  Typography,
} from "@mui/material";
import { useTranslations } from "next-intl";
import type { Impact } from "../../model/impact";
import type { Tipo } from "../../model/list";
import type { IdentifierMode } from "../../model/types";

export type ImpactRequest =
  | {
      kind: "identifier";
      tipo: Tipo;
      oldLabel: string;
      newLabel: string;
      impact: Impact;
      resolve: (mode: IdentifierMode | null) => void;
    }
  | {
      kind: "delete";
      tipo: Tipo;
      names: string[];
      impact: Impact;
      resolve: (ok: boolean) => void;
    };

export function ImpactList({ impact, tipo }: { impact: Impact; tipo: Tipo }) {
  const t = useTranslations("Pages.Cadastro");
  const items = [
    impact.formularios > 0 && t("impact.forms", { count: impact.formularios }),
    impact.atribuicoes > 0 && t("impact.assignments", { count: impact.atribuicoes }),
    impact.travas > 0 && t("impact.locks", { count: impact.travas }),
    tipo === "turma" && impact.conflitos > 0 && t("impact.conflicts", { count: impact.conflitos }),
  ].filter(Boolean) as string[];
  if (items.length === 0) {
    return (
      <Typography variant="body2" color="text.secondary">
        {t("impact.noRefs")}
      </Typography>
    );
  }
  return (
    <Box component="ul" sx={{ m: 0, pl: 2.5 }}>
      {items.map((i) => (
        <Typography component="li" variant="body2" key={i}>
          {i}
        </Typography>
      ))}
    </Box>
  );
}

/**
 * Substitui IdentifierChangeDialog e o diálogo de exclusão (5.6): mostra o que será afetado e,
 * na troca de nome/ID, oferece Renomear e manter (padrão), Criar novo e Substituir.
 */
export default function ImpactDialog({ request }: { request: ImpactRequest | null }) {
  const t = useTranslations("Pages.Cadastro");
  const [mode, setMode] = useState<IdentifierMode>("rename");
  useEffect(() => {
    if (request) setMode("rename");
  }, [request]);
  const open = !!request;

  const cancel = () => {
    if (!request) return;
    if (request.kind === "identifier") request.resolve(null);
    else request.resolve(false);
  };
  const confirm = () => {
    if (!request) return;
    if (request.kind === "identifier") request.resolve(mode);
    else request.resolve(true);
  };

  const titleId = "impact-dialog-title";
  return (
    <Dialog open={open} onClose={cancel} maxWidth="sm" fullWidth aria-labelledby={titleId}>
      {request?.kind === "identifier" && (
        <>
          <DialogTitle id={titleId}>
            {request.tipo === "docente" ? t("impact.renameProfessorTitle") : t("impact.changeIdTitle")}
          </DialogTitle>
          <DialogContent>
            <Typography variant="body1" sx={{ mb: 2, wordBreak: "break-word" }}>
              <strong>“{request.oldLabel}”</strong> → <strong>“{request.newLabel}”</strong>
            </Typography>
            <Typography variant="body2" fontWeight={600} gutterBottom>
              {t("impact.referencedIn")}
            </Typography>
            <ImpactList impact={request.impact} tipo={request.tipo} />
            <RadioGroup
              value={mode}
              onChange={(e) => setMode(e.target.value as IdentifierMode)}
              sx={{ mt: 2, gap: 1 }}
              aria-label={t("impact.optionsLabel")}
            >
              {(["rename", "duplicate", "replace"] as const).map((m) => (
                <FormControlLabel
                  key={m}
                  value={m}
                  control={<Radio />}
                  sx={{ alignItems: "flex-start", "& .MuiRadio-root": { pt: 0.5 } }}
                  label={
                    <Box>
                      <Typography variant="body2" fontWeight={600}>
                        {t(`impact.${m}.${request.tipo === "docente" ? "professor" : "class"}`)}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        {t(`impact.${m}.desc`)}
                      </Typography>
                    </Box>
                  }
                />
              ))}
            </RadioGroup>
          </DialogContent>
        </>
      )}
      {request?.kind === "delete" && (
        <>
          <DialogTitle id={titleId}>{t("impact.deleteTitle")}</DialogTitle>
          <DialogContent>
            <Typography variant="body2" gutterBottom>
              {request.names.length === 1
                ? request.tipo === "docente"
                  ? t("impact.deleteProfessor")
                  : t("impact.deleteClass")
                : t("impact.deleteMany", { count: request.names.length })}
            </Typography>
            <Box
              sx={{
                p: 1.5,
                my: 1.5,
                borderRadius: 1,
                border: 1,
                borderColor: "error.main",
                maxHeight: 140,
                overflow: "auto",
              }}
            >
              <Typography variant="body2" fontWeight={600}>
                {request.names.slice(0, 20).join(", ")}
                {request.names.length > 20 ? ` +${request.names.length - 20}` : ""}
              </Typography>
            </Box>
            <Typography variant="body2" fontWeight={600} gutterBottom>
              {t("impact.deleteRemoves")}
            </Typography>
            <ImpactList impact={request.impact} tipo={request.tipo} />
            <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 2 }}>
              {t("impact.undoable")}
            </Typography>
          </DialogContent>
        </>
      )}
      <DialogActions>
        <Button onClick={cancel} color="inherit">
          {t("impact.cancel")}
        </Button>
        <Button
          onClick={confirm}
          variant="contained"
          color={request?.kind === "delete" ? "error" : "primary"}
          autoFocus
        >
          {request?.kind === "delete" ? t("impact.deleteButton") : t("impact.confirm")}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
