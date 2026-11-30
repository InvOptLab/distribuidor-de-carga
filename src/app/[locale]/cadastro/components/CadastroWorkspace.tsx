"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Alert,
  Box,
  Button,
  Container,
  Dialog,
  Paper,
  Typography,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import {
  School as SchoolIcon,
  Class as ClassIcon,
  UploadFile as ImportIcon,
  Add as AddIcon,
} from "@mui/icons-material";
import { useTranslations } from "next-intl";
import {
  diagnose,
  problemCount,
  problemKeys,
  type Diagnostic,
} from "../model/dataQuality";
import {
  duplicateDocente,
  nextCopyName,
  removeDocentes,
  setDocentesAtivo,
} from "../model/docenteOps";
import { docentesImpact, turmasImpact, type Impact } from "../model/impact";
import {
  buildIndex,
  filterDocentes,
  filterTurmas,
  gruposExistentes,
  sortDocentes,
  sortTurmas,
  type Tipo,
} from "../model/list";
import {
  duplicateTurma,
  removeTurmas,
  setTurmasAtivo,
  setTurmasGrupo,
} from "../model/turmaOps";
import { CadastroOpError, type IdentifierMode } from "../model/types";
import { useCadastroCommands } from "../state/useCadastroCommands";
import { NEW, useCadastroParams } from "../state/useCadastroParams";
import { useDirtyGuard } from "../state/useDirtyGuard";
import { useAlertsContext } from "@/context/Alerts";
import BulkActionBar from "./BulkActionBar";
import CadastroHeader from "./CadastroHeader";
import DataHealthPanel from "./DataHealthPanel";
import DirtyDialog from "./dialogs/DirtyDialog";
import ImpactDialog, { type ImpactRequest } from "./dialogs/ImpactDialog";
import DocenteEditor from "./editor/DocenteEditor";
import TurmaEditor from "./editor/TurmaEditor";
import type { EditorHostProps } from "./editor/types";
import ItemList from "./lists/ItemList";
import type { CardAction } from "./lists/CardShell";
import ListToolbar from "./ListToolbar";
import { LiveRegion } from "./common";

interface Active {
  tipo: Tipo;
  key: string;
}
const sameActive = (a: Active | null, b: Active | null) =>
  a === b || (!!a && !!b && a.tipo === b.tipo && a.key === b.key);

function isTyping(el: Element | null) {
  if (!el) return false;
  const tag = el.tagName;
  return (
    tag === "INPUT" ||
    tag === "TEXTAREA" ||
    tag === "SELECT" ||
    (el as HTMLElement).isContentEditable ||
    !!el.closest("[role=dialog],[role=menu],[role=listbox],[role=grid]")
  );
}

/** Workspace master-detail (5.1): lista à esquerda, editor num painel que não a esconde. */
export default function CadastroWorkspace() {
  const t = useTranslations("Pages.Cadastro");
  const theme = useTheme();
  const phone = useMediaQuery(theme.breakpoints.down(600));
  // Editor em modal; "expandir" ocupa a tela inteira (útil para os calendários semanais)
  const [expanded, setExpanded] = useState(false);
  const { addAlerta } = useAlertsContext();
  const commands = useCadastroCommands();
  const { state, getState, apply, readOnly } = commands;
  const url = useCadastroParams();
  const { params } = url;
  const { tipo } = params;

  // ---------- Lista ----------
  const index = useMemo(() => buildIndex(state.formularios), [state.formularios]);
  const diagnostics = useMemo(() => diagnose(state), [state]);
  const problems = useMemo(() => problemKeys(diagnostics), [diagnostics]);
  const diagKeys = useCallback(
    (id: string) => new Set(diagnostics.find((d) => d.id === id)?.keys ?? []),
    [diagnostics],
  );
  const docentes = useMemo(
    () =>
      tipo === "docente"
        ? sortDocentes(
            filterDocentes(state.docentes, { q: params.q, filters: params.filters, index, diag: diagKeys }),
            params.sort,
            index,
          )
        : [],
    [tipo, state.docentes, params.q, params.filters, params.sort, index, diagKeys],
  );
  const turmas = useMemo(
    () =>
      tipo === "turma"
        ? sortTurmas(
            filterTurmas(state.disciplinas, { q: params.q, filters: params.filters, index, diag: diagKeys }),
            params.sort,
            index,
          )
        : [],
    [tipo, state.disciplinas, params.q, params.filters, params.sort, index, diagKeys],
  );
  const visibleKeys = useMemo(
    () => (tipo === "docente" ? docentes.map((d) => d.nome) : turmas.map((d) => d.id)),
    [tipo, docentes, turmas],
  );
  const total = tipo === "docente" ? state.docentes.length : state.disciplinas.length;
  const grupos = useMemo(() => gruposExistentes(state.disciplinas), [state.disciplinas]);

  // ---------- Seleção ----------
  const [selection, setSelection] = useState<Set<string>>(() => new Set());
  useEffect(() => {
    // Remove da seleção o que deixou de existir
    const existe = new Set(tipo === "docente" ? state.docentes.map((d) => d.nome) : state.disciplinas.map((d) => d.id));
    setSelection((s) => {
      const next = new Set([...s].filter((k) => existe.has(k)));
      return next.size === s.size ? s : next;
    });
  }, [tipo, state.docentes, state.disciplinas]);
  const allSelected = visibleKeys.length > 0 && visibleKeys.every((k) => selection.has(k));
  const someSelected = visibleKeys.some((k) => selection.has(k));

  // ---------- Editor ----------
  const saveRef = useRef<(() => Promise<boolean>) | null>(null);
  const guard = useDirtyGuard(useCallback(() => saveRef.current?.() ?? Promise.resolve(true), []));
  const requested: Active | null = params.edit ? { tipo, key: params.edit } : null;
  const [active, setActive] = useState<Active | null>(requested);
  const activeRef = useRef(active);
  activeRef.current = active;

  const exists = useCallback(
    (a: Active) =>
      a.key === NEW ||
      (a.tipo === "docente"
        ? getState().docentes.some((d) => d.nome === a.key)
        : getState().disciplinas.some((d) => d.id === a.key)),
    [getState],
  );

  // URL → editor (Voltar/Avançar do navegador, recarregar), com a mesma proteção
  useEffect(() => {
    if (sameActive(requested, activeRef.current)) return;
    if (requested && !exists(requested)) {
      if (!activeRef.current) url.closeEditor();
      return;
    }
    guard.guard(
      () => setActive(requested),
      () => {
        const a = activeRef.current;
        url.update({ edit: a?.key ?? null, tipo: a?.tipo ?? tipo });
      },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requested?.tipo, requested?.key]);

  const openItem = useCallback(
    (t2: Tipo, key: string) => {
      if (sameActive(activeRef.current, { tipo: t2, key })) return;
      guard.guard(() => {
        setActive({ tipo: t2, key });
        url.openEditor(key, t2);
      });
    },
    [guard, url],
  );

  const closeEditor = useCallback(
    (force = false) => {
      const run = () => {
        setActive(null);
        guard.setDirty(false);
        url.closeEditor();
      };
      if (force) run();
      else guard.guard(run);
    },
    [guard, url],
  );

  const changeTipo = useCallback(
    (next: Tipo) => {
      if (next === tipo) return;
      guard.guard(() => {
        setActive(null);
        setSelection(new Set());
        url.setTipo(next);
      });
    },
    [guard, tipo, url],
  );

  // Destaque + foco no item salvo (KA7)
  const [highlight, setHighlight] = useState<string | null>(null);
  useEffect(() => {
    if (!highlight) return;
    const id = setTimeout(() => setHighlight(null), 2000);
    return () => clearTimeout(id);
  }, [highlight]);
  const focusItem = useCallback((key: string) => {
    setTimeout(() => {
      const el = document.querySelector(`[data-item-key="${CSS.escape(key)}"] [data-open]`) as HTMLElement | null;
      el?.focus();
      el?.scrollIntoView?.({ block: "nearest" });
      // depois da transição do drawer, que devolve o foco ao elemento anterior
    }, 320);
  }, []);

  // ---------- Diálogos de impacto ----------
  const [impactReq, setImpactReq] = useState<ImpactRequest | null>(null);
  const askIdentifier = useCallback(
    (t2: Tipo, oldLabel: string, newLabel: string, impact: Impact) =>
      new Promise<IdentifierMode | null>((resolve) =>
        setImpactReq({
          kind: "identifier",
          tipo: t2,
          oldLabel,
          newLabel,
          impact,
          resolve: (m) => {
            setImpactReq(null);
            resolve(m);
          },
        }),
      ),
    [],
  );

  const requestDelete = useCallback(
    (t2: Tipo, keys: string[]) => {
      if (readOnly || keys.length === 0) return;
      const s = getState();
      const names =
        t2 === "docente"
          ? keys
          : keys.map((k) => {
              const d = s.disciplinas.find((x) => x.id === k);
              return d ? `${d.codigo} · ${d.nome}` : k;
            });
      setImpactReq({
        kind: "delete",
        tipo: t2,
        names,
        impact: t2 === "docente" ? docentesImpact(s, keys) : turmasImpact(s, keys),
        resolve: (ok) => {
          setImpactReq(null);
          if (!ok) return;
          const st = getState();
          const label =
            keys.length > 1
              ? t(t2 === "docente" ? "messages.professorsDeleted" : "messages.classesDeleted", { count: keys.length })
              : t2 === "docente"
                ? t("messages.professorDeleted", { name: keys[0] })
                : t("messages.classDeleted", { name: st.disciplinas.find((d) => d.id === keys[0])?.nome ?? keys[0] });
          const patch = t2 === "docente" ? removeDocentes(st, keys) : removeTurmas(st, keys);
          if (apply(patch, { message: label, undoable: true })) {
            setSelection((sel) => new Set([...sel].filter((k) => !keys.includes(k))));
            const a = activeRef.current;
            if (a && a.tipo === t2 && keys.includes(a.key)) closeEditor(true);
          }
        },
      });
    },
    [readOnly, getState, apply, t, closeEditor],
  );

  const duplicate = useCallback(
    (t2: Tipo, key: string) => {
      if (readOnly) return;
      const run = () => {
        const s = getState();
        try {
          if (t2 === "docente") {
            const nome = nextCopyName(s.docentes, key, t("messages.copySuffix"));
            if (apply(duplicateDocente(s, key, nome), { message: t("messages.professorDuplicated", { name: nome }) })) {
              setActive({ tipo: t2, key: nome });
              url.openEditor(nome, t2);
            }
          } else {
            const { id, patch } = duplicateTurma(s, key);
            const nova = patch.disciplinas!.find((d) => d.id === id)!;
            if (
              apply(patch, {
                message: t("messages.classDuplicated", { name: nova.nome, number: nova.turma }),
              })
            ) {
              setActive({ tipo: t2, key: id });
              url.openEditor(id, t2);
            }
          }
        } catch (e) {
          if (e instanceof CadastroOpError) addAlerta(t(`errors.${e.code}`, e.params), "error");
          else throw e;
        }
      };
      guard.guard(run);
    },
    [readOnly, getState, apply, t, url, guard, addAlerta],
  );

  const setAtivo = useCallback(
    (t2: Tipo, keys: string[], ativo: boolean) => {
      const s = getState();
      const patch = t2 === "docente" ? setDocentesAtivo(s, keys, ativo) : setTurmasAtivo(s, keys, ativo);
      apply(patch, {
        message: t(ativo ? "bulk.activated" : "bulk.deactivated", { count: keys.length }),
        undoable: true,
      });
    },
    [getState, apply, t],
  );

  const onAction = useCallback(
    (key: string, action: CardAction) => {
      if (action === "edit") return openItem(tipo, key);
      if (action === "duplicate") return duplicate(tipo, key);
      if (action === "delete") return requestDelete(tipo, [key]);
      if (action === "toggle") {
        const s = getState();
        const atual =
          tipo === "docente"
            ? s.docentes.find((d) => d.nome === key)?.ativo
            : s.disciplinas.find((d) => d.id === key)?.ativo;
        setAtivo(tipo, [key], !atual);
      }
    },
    [tipo, openItem, duplicate, requestDelete, getState, setAtivo],
  );

  // ---------- Saúde dos dados ----------
  const [healthOpen, setHealthOpen] = useState(false);
  const viewDiagnostic = useCallback(
    (d: Diagnostic) => {
      if (!d.tipo) return;
      setHealthOpen(false);
      const go = () => {
        if (d.tipo !== tipo) {
          setActive(null);
          setSelection(new Set());
        }
        url.update({
          tipo: d.tipo,
          filters: `diag:${d.id}`,
          q: null,
          sort: d.tipo === tipo ? params.sort : null,
          ...(d.tipo !== tipo ? { edit: null } : {}),
        });
      };
      if (d.tipo !== tipo) guard.guard(go);
      else go();
    },
    [tipo, url, guard, params.sort],
  );

  // ---------- Atalhos (5.8) ----------
  const searchRef = useRef<HTMLInputElement>(null);
  const newItem = useCallback(
    (t2: Tipo) => {
      if (readOnly) return;
      guard.guard(() => {
        setActive({ tipo: t2, key: NEW });
        url.openEditor(NEW, t2);
      });
    },
    [readOnly, guard, url],
  );
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        if (activeRef.current) {
          e.preventDefault();
          void saveRef.current?.();
        }
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
      if (isTyping(document.activeElement)) return;
      if (document.querySelector(".MuiDialog-root, .MuiPopover-root, .MuiDrawer-modal")) return;
      if (e.key === "/") {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (e.key === "n" || e.key === "N") {
        e.preventDefault();
        newItem(tipo);
      } else if (e.key === "1") changeTipo("docente");
      else if (e.key === "2") changeTipo("turma");
      else if (e.key === "Escape" && activeRef.current) closeEditor();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [newItem, tipo, changeTipo, closeEditor]);

  // ---------- Editor host ----------
  const host: Omit<EditorHostProps, "onDirtyChange" | "registerSave"> = {
    readOnly,
    commands,
    onClose: () => closeEditor(),
    onSaved: (key) => {
      const a = activeRef.current;
      guard.setDirty(false);
      setActive(null);
      url.closeEditor();
      if (a) {
        setHighlight(key);
        if (a.tipo === tipo) focusItem(key);
      }
    },
    askIdentifier,
    onDelete: (key) => active && requestDelete(active.tipo, [key]),
    onDuplicate: (key) => active && duplicate(active.tipo, key),
    onOpen: (t2, key) => openItem(t2, key),
    expanded: expanded || phone,
    onToggleExpand: phone ? undefined : () => setExpanded((v) => !v),
  };
  const setDirty = guard.setDirty;
  const registerSave = useCallback((fn: () => Promise<boolean>) => {
    saveRef.current = fn;
  }, []);
  const hostProps: EditorHostProps = { ...host, onDirtyChange: setDirty, registerSave };

  const editor = active
    ? active.tipo === "docente"
      ? (
          <DocenteEditor
            key={`d:${active.key}`}
            original={active.key === NEW ? null : state.docentes.find((d) => d.nome === active.key) ?? null}
            {...hostProps}
          />
        )
      : (
          <TurmaEditor
            key={`t:${active.key}`}
            original={active.key === NEW ? null : state.disciplinas.find((d) => d.id === active.key) ?? null}
            {...hostProps}
          />
        )
    : null;
  useEffect(() => {
    if (!active) saveRef.current = null;
  }, [active]);

  const selectedKeys = [...selection];
  const canDuplicate = !readOnly && (selection.size === 1 || (!!active && active.key !== NEW && active.tipo === tipo));

  // ---------- Render ----------
  const list =
    total === 0 ? (
      <Paper variant="outlined" sx={{ p: 5, textAlign: "center", borderStyle: "dashed" }}>
        {tipo === "docente" ? (
          <SchoolIcon sx={{ fontSize: 56, color: "text.disabled" }} aria-hidden />
        ) : (
          <ClassIcon sx={{ fontSize: 56, color: "text.disabled" }} aria-hidden />
        )}
        <Typography variant="h6" component="p" sx={{ mt: 1 }}>
          {tipo === "docente" ? t("list.emptyProfessors") : t("list.emptyClasses")}
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          {tipo === "docente" ? t("list.emptyProfessorsDesc") : t("list.emptyClassesDesc")}
        </Typography>
        <Box sx={{ display: "flex", gap: 1, justifyContent: "center", flexWrap: "wrap" }}>
          <Button variant="contained" startIcon={<AddIcon />} onClick={() => newItem(tipo)} disabled={readOnly}>
            {tipo === "docente" ? t("list.createProfessor") : t("list.createClass")}
          </Button>
          <Button component={Link} href="/inputfile" variant="outlined" startIcon={<ImportIcon />}>
            {t("list.importFile")}
          </Button>
        </Box>
      </Paper>
    ) : (
      <>
        <ListToolbar
          ref={searchRef}
          tipo={tipo}
          q={params.q}
          onQuery={url.setQuery}
          filters={params.filters}
          onFilters={url.setFilters}
          sort={params.sort}
          onSort={url.setSort}
          view={params.view}
          onView={url.setView}
          grupos={grupos}
          shown={visibleKeys.length}
          total={total}
          allSelected={allSelected}
          someSelected={someSelected}
          onSelectAll={(checked) => {
            const next = new Set(selection);
            visibleKeys.forEach((k) => (checked ? next.add(k) : next.delete(k)));
            setSelection(next);
          }}
        />
        <BulkActionBar
          tipo={tipo}
          count={selection.size}
          grupos={grupos}
          readOnly={readOnly}
          onActivate={(ativo) => setAtivo(tipo, selectedKeys, ativo)}
          onDelete={() => requestDelete(tipo, selectedKeys)}
          onSetGroup={(g) => {
            apply(setTurmasGrupo(getState(), selectedKeys, g), {
              message: t("bulk.groupSet", { count: selectedKeys.length }),
              undoable: true,
            });
          }}
          onClear={() => setSelection(new Set())}
        />
        {visibleKeys.length === 0 ? (
          <Paper variant="outlined" sx={{ p: 4, textAlign: "center" }}>
            <Typography color="text.secondary" gutterBottom>
              {t("list.noResults")}
            </Typography>
            <Button onClick={() => url.update({ q: null, filters: null })}>{t("toolbar.clearFilters")}</Button>
          </Paper>
        ) : (
          <ItemList
            tipo={tipo}
            view={params.view}
            docentes={docentes}
            turmas={turmas}
            index={index}
            selection={selection}
            onSelectionChange={setSelection}
            onAction={onAction}
            editingKey={active && active.tipo === tipo ? active.key : null}
            highlightKey={highlight}
            problems={tipo === "docente" ? problems.docentes : problems.turmas}
            readOnly={readOnly}
          />
        )}
      </>
    );

  return (
    <Container maxWidth={false} sx={{
        pt: { xs: 2, sm: 3 },
        // com seleção, a barra de ações fica fixa no rodapé do celular: reserva o espaço
        pb: { xs: selection.size > 0 ? 14 : 2, sm: 3 },
        maxWidth: 1800,
      }}>
      <CadastroHeader
        tipo={tipo}
        onTipo={changeTipo}
        counts={{ docentes: state.docentes.length, turmas: state.disciplinas.length }}
        problems={problemCount(diagnostics)}
        onHealth={() => setHealthOpen(true)}
        onNew={newItem}
        onDuplicateSelected={() => {
          if (selection.size === 1) duplicate(tipo, selectedKeys[0]);
          else if (active && active.key !== NEW) duplicate(active.tipo, active.key);
        }}
        canDuplicate={canDuplicate}
        readOnly={readOnly}
      />
      {readOnly && (
        <Alert severity="info" sx={{ mb: 2 }}>
          {t("readOnly.banner")}
        </Alert>
      )}
      <Box
        id="cad-panel"
        role="tabpanel"
        aria-labelledby={`cad-tab-${tipo}`}
        aria-label={tipo === "docente" ? t("list.professorsRegion") : t("list.classesRegion")}
        sx={{ minWidth: 0 }}
      >
        {list}
      </Box>
      <Dialog
        open={!!editor}
        onClose={() => closeEditor()}
        // Esc é tratado no EditorPanel (com a proteção de alterações não salvas)
        disableEscapeKeyDown
        fullWidth
        maxWidth="lg"
        fullScreen={phone || expanded}
        aria-labelledby="cad-editor-title"
        slotProps={{
          paper: {
            sx: {
              height: phone || expanded ? "100%" : "min(92vh, 1000px)",
              overflow: "hidden",
            },
          },
        }}
      >
        {editor}
      </Dialog>

      <ImpactDialog request={impactReq} />
      <DirtyDialog
        open={guard.dialog.open}
        saving={guard.dialog.saving}
        onSave={() => void guard.dialog.save()}
        onDiscard={guard.dialog.discard}
        onBack={guard.dialog.back}
      />
      <DataHealthPanel
        open={healthOpen}
        onClose={() => setHealthOpen(false)}
        diagnostics={diagnostics}
        state={state}
        readOnly={readOnly}
        onView={viewDiagnostic}
        onFix={(patch, message) => apply(patch, { message, undoable: true })}
      />
      <LiveRegion message={commands.announcement} />
    </Container>
  );
}
