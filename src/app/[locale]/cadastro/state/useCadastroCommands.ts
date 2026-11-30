"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { useGlobalContext } from "@/context/Global";
import { useAlertsContext } from "@/context/Alerts";
import { useCollaboration } from "@/context/Collaboration";
import type { CadastroPatch, CadastroState } from "../model/types";

/** Tempo (s) em que o alerta oferece "Desfazer". */
const UNDO_SECONDS = 6;

export interface ApplyMeta {
  /** Mensagem do resultado (toast e região aria-live). */
  message?: string;
  severity?: "success" | "info" | "warning" | "error";
  /** Mostra o alerta com a ação "Desfazer". */
  undoable?: boolean;
}

/**
 * Camada de comandos do cadastro (4.1). `apply(patch)`:
 *  1. aplica todas as coleções do patch de uma vez;
 *  2. numa sala, envia FULL_DATA com `atribuicoes`/`travas` se o patch as alterou (o
 *     CollaborationSync já envia docentes, turmas e formulários) — corrige K8;
 *  3. empilha o desfazer (snapshot das coleções tocadas);
 *  4. anuncia o resultado numa região aria-live.
 * Com `isInRoom && !canEdit` tudo fica somente leitura.
 */
export function useCadastroCommands() {
  const t = useTranslations("Pages.Cadastro");
  const g = useGlobalContext();
  const { addAlerta } = useAlertsContext();
  const { isInRoom, canEdit, broadcastDataUpdate } = useCollaboration();
  const readOnly = isInRoom && !canEdit;

  const state: CadastroState = useMemo(
    () => ({
      docentes: g.docentes,
      disciplinas: g.disciplinas,
      formularios: g.formularios,
      atribuicoes: g.atribuicoes,
      travas: g.travas,
    }),
    [g.docentes, g.disciplinas, g.formularios, g.atribuicoes, g.travas],
  );
  // Estado mais recente, inclusive entre dois `apply` no mesmo tique
  const stateRef = useRef(state);
  const lastSeen = useRef(state);
  if (lastSeen.current !== state) {
    lastSeen.current = state;
    stateRef.current = state;
  }
  const getState = useCallback(() => stateRef.current, []);

  const [announcement, setAnnouncement] = useState("");
  /** Só a operação mais recente pode ser desfeita (as anteriores já foram sobrepostas). */
  const undoKey = useRef(0);

  const write = useCallback(
    (patch: CadastroPatch) => {
      const { setDocentes, setDisciplinas, setFormularios, setAtribuicoes, setTravas } = g;
      if (patch.docentes) setDocentes(patch.docentes);
      if (patch.disciplinas) setDisciplinas(patch.disciplinas);
      if (patch.formularios) setFormularios(patch.formularios);
      if (patch.atribuicoes) setAtribuicoes(patch.atribuicoes);
      if (patch.travas) setTravas(patch.travas);
      stateRef.current = { ...stateRef.current, ...patch };
      if (isInRoom && canEdit && (patch.atribuicoes || patch.travas)) {
        const extra: CadastroPatch = {};
        if (patch.atribuicoes) extra.atribuicoes = patch.atribuicoes;
        if (patch.travas) extra.travas = patch.travas;
        broadcastDataUpdate(extra, "FULL_DATA");
      }
    },
    [g, isInRoom, canEdit, broadcastDataUpdate],
  );

  const announce = useCallback((msg: string) => {
    // Troca o texto mesmo se repetido, para o leitor de tela anunciar de novo
    setAnnouncement("");
    setTimeout(() => setAnnouncement(msg), 50);
  }, []);

  const apply = useCallback(
    (patch: CadastroPatch, meta: ApplyMeta = {}): boolean => {
      if (readOnly) {
        addAlerta(t("readOnly.blocked"), "warning");
        return false;
      }
      const prev = stateRef.current;
      const snapshot: CadastroPatch = {};
      for (const k of Object.keys(patch) as (keyof CadastroState)[]) {
        (snapshot as Record<string, unknown>)[k] = prev[k];
      }
      write(patch);
      undoKey.current += 1;
      if (meta.message) {
        if (meta.undoable) {
          // Mesmo padrão de alertas do projeto (AlertsContext/CustomAlert), com a ação "Desfazer"
          const key = undoKey.current;
          addAlerta(meta.message, meta.severity ?? "success", UNDO_SECONDS, {
            label: t("undo.undo"),
            onClick: () => undoRef.current(key, snapshot),
          });
        } else {
          addAlerta(meta.message, meta.severity ?? "success");
        }
        announce(meta.message);
      }
      return true;
    },
    [readOnly, write, addAlerta, announce, t],
  );

  // Versão mais recente do "desfazer", chamada pelo alerta (que guarda a closure antiga)
  const undoRef = useRef<(key: number, snapshot: CadastroPatch) => void>(() => {});
  undoRef.current = (key, snapshot) => {
    if (readOnly) return;
    if (key !== undoKey.current) {
      addAlerta(t("undo.expired"), "warning");
      return;
    }
    write(snapshot);
    undoKey.current += 1;
    const msg = t("undo.restored");
    addAlerta(msg, "info");
    announce(msg);
  };

  return {
    state,
    getState,
    readOnly,
    apply,
    announce,
    announcement,
  };
}

export type CadastroCommands = ReturnType<typeof useCadastroCommands>;
