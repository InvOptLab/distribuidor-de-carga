"use client";

import { useCallback, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { jsonReplacer } from "@/context/Global/utils";
import type { FieldIssue, ValidationResult } from "../../model/schema";
import { fieldId } from "./EditorPanel";

const snapshot = (v: unknown) => JSON.stringify(v, jsonReplacer);

/**
 * Estado isolado do editor (não re-renderiza a lista ao digitar): rascunho, campos tocados,
 * tentativa de salvar, validação e "sujo". Os erros aparecem no campo depois que ele é
 * alterado ou depois da primeira tentativa de salvar.
 */
export function useDraft<T>(
  initial: T,
  empty: T,
  validate: (draft: T) => ValidationResult,
) {
  const t = useTranslations("Pages.Cadastro");
  const [base] = useState(initial);
  const [draft, setDraft] = useState<T>(initial);
  const [touched, setTouched] = useState<Set<string>>(() => new Set());
  const [submitted, setSubmitted] = useState(false);

  const validation = useMemo(() => validate(draft), [draft, validate]);
  const baseSnap = useMemo(() => snapshot(base), [base]);
  const dirty = useMemo(() => snapshot(draft) !== baseSnap, [draft, baseSnap]);

  const update = useCallback((patch: Partial<T>, touchedPaths: string[] = Object.keys(patch)) => {
    setDraft((d) => ({ ...d, ...patch }));
    if (touchedPaths.length) {
      setTouched((prev) => {
        const next = new Set(prev);
        touchedPaths.forEach((p) => next.add(p));
        return next;
      });
    }
  }, []);

  /** "Desfazer alterações" (edição) ou "Limpar" (novo). */
  const reset = useCallback(
    (isNew: boolean) => {
      setDraft(isNew ? empty : base);
      setTouched(new Set());
      setSubmitted(false);
    },
    [base, empty],
  );

  const shown = useCallback(
    (path: string): FieldIssue | undefined => {
      const e = validation.errors[path];
      if (!e) return undefined;
      const root = path.split(".")[0];
      if (submitted || touched.has(path) || touched.has(root)) return e;
      return undefined;
    },
    [validation.errors, submitted, touched],
  );

  const issueText = useCallback(
    (i: FieldIssue) => t(`validation.${i.key}`, i.params ?? {}),
    [t],
  );

  /** Props de TextField: id, required, erro inline (helperText + aria-invalid). */
  const field = useCallback(
    (path: string, help?: string, required = false) => {
      const err = shown(path);
      const warn = validation.warnings[path];
      return {
        id: fieldId(path),
        required,
        error: !!err,
        helperText: err ? issueText(err) : warn ? `⚠ ${issueText(warn)}` : help,
        slotProps: {
          htmlInput: {
            "aria-invalid": !!err,
            "aria-required": required || undefined,
          },
        },
      };
    },
    [shown, validation.warnings, issueText],
  );

  return {
    draft,
    setDraft,
    update,
    reset,
    dirty,
    validation,
    submitted,
    setSubmitted,
    shown,
    issueText,
    field,
  };
}
