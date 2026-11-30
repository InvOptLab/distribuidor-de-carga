"use client";

import { useCallback, useMemo } from "react";
import { Box, Chip } from "@mui/material";
import {
  DataGrid,
  type GridColDef,
  type GridRowSelectionModel,
} from "@mui/x-data-grid";
import { ptBR } from "@mui/x-data-grid/locales";
import { useLocale, useTranslations } from "next-intl";
import type {
  Disciplina,
  Docente,
} from "@/algoritmo/communs/interfaces/interfaces";
import { useNivelLabel } from "@/components/Turma/NivelChip";
import { formatCarga } from "@/context/Global/utils";
import { docenteNumForms, type ListIndex, type Tipo } from "../../model/list";
import DocenteCard from "./DocenteCard";
import TurmaCard from "./TurmaCard";
import type { CardAction } from "./CardShell";
import { useDayLabels } from "../common";
import { groupingKey } from "./DocenteCard";

export interface ItemListProps {
  tipo: Tipo;
  view: "cards" | "table";
  docentes: Docente[];
  turmas: Disciplina[];
  index: ListIndex;
  selection: Set<string>;
  onSelectionChange: (next: Set<string>) => void;
  onAction: (key: string, action: CardAction) => void;
  editingKey: string | null;
  highlightKey: string | null;
  problems: Set<string>;
  readOnly: boolean;
}

export default function ItemList(props: ItemListProps) {
  const { selection, onSelectionChange } = props;
  const onSelect = useCallback(
    (key: string, checked: boolean) => {
      const next = new Set(selection);
      if (checked) next.add(key);
      else next.delete(key);
      onSelectionChange(next);
    },
    [selection, onSelectionChange],
  );

  if (props.view === "table") return <ItemTable {...props} />;

  return (
    <Box
      sx={{
        display: "grid",
        gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))",
        gap: 1.5,
        alignItems: "stretch",
      }}
    >
      {props.tipo === "docente"
        ? props.docentes.map((d) => (
            <DocenteCard
              key={d.nome}
              docente={d}
              numForms={docenteNumForms(d, props.index)}
              selected={selection.has(d.nome)}
              editing={props.editingKey === d.nome}
              highlighted={props.highlightKey === d.nome}
              problem={props.problems.has(d.nome)}
              readOnly={props.readOnly}
              onSelect={onSelect}
              onAction={props.onAction}
            />
          ))
        : props.turmas.map((tu) => (
            <TurmaCard
              key={tu.id}
              turma={tu}
              interessados={props.index.interessadosPorTurma.get(tu.id) ?? 0}
              selected={selection.has(tu.id)}
              editing={props.editingKey === tu.id}
              highlighted={props.highlightKey === tu.id}
              problem={props.problems.has(tu.id)}
              readOnly={props.readOnly}
              onSelect={onSelect}
              onAction={props.onAction}
            />
          ))}
    </Box>
  );
}

/** Visão em tabela (MUI X DataGrid MIT: virtualiza, ordena, seleciona e tem densidade). */
function ItemTable(props: ItemListProps) {
  const t = useTranslations("Pages.Cadastro");
  const locale = useLocale();
  const nivelLabel = useNivelLabel();
  const day = useDayLabels();
  const localeText =
    locale === "pt-BR" ? ptBR.components.MuiDataGrid.defaultProps.localeText : undefined;

  const statusCell = (ativo: boolean, f = false) => (
    <Chip
      size="small"
      variant="outlined"
      color={ativo ? "success" : "default"}
      label={ativo ? `● ${t(f ? "card.activeF" : "card.active")}` : `○ ${t(f ? "card.inactiveF" : "card.inactive")}`}
    />
  );

  const docenteCols = useMemo<GridColDef<Docente>[]>(
    () => [
      { field: "nome", headerName: t("table.name"), flex: 2, minWidth: 180 },
      {
        field: "ativo",
        headerName: t("table.status"),
        width: 120,
        renderCell: (p) => statusCell(p.row.ativo),
      },
      { field: "saldo", headerName: t("table.balance"), type: "number", width: 100 },
      { field: "nota", headerName: t("table.grade"), type: "number", width: 90 },
      {
        field: "forms",
        headerName: t("table.forms"),
        type: "number",
        width: 130,
        valueGetter: (_v, row) => docenteNumForms(row, props.index),
      },
      {
        field: "agrupar",
        headerName: t("table.grouping"),
        width: 140,
        valueGetter: (_v, row) =>
          row.agrupar
            ? groupingKey(row.agrupar) === "other"
              ? row.agrupar
              : t(`groupingValues.${groupingKey(row.agrupar)}`)
            : "",
      },
      { field: "comentario", headerName: t("table.comment"), flex: 2, minWidth: 160 },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [t, props.index],
  );

  const turmaCols = useMemo<GridColDef<Disciplina>[]>(
    () => [
      { field: "codigo", headerName: t("table.code"), width: 110 },
      { field: "turma", headerName: t("table.number"), type: "number", width: 80 },
      { field: "nome", headerName: t("table.name"), flex: 2, minWidth: 180 },
      {
        field: "nivel",
        headerName: t("table.level"),
        width: 130,
        valueGetter: (_v, row) => nivelLabel(row).longo,
      },
      {
        field: "carga",
        headerName: t("table.workload"),
        type: "number",
        width: 90,
        valueFormatter: (v) => formatCarga(v as number | undefined),
      },
      {
        field: "horarios",
        headerName: t("table.schedules"),
        flex: 1.5,
        minWidth: 160,
        sortable: false,
        valueGetter: (_v, row) =>
          (row.horarios ?? []).map((h) => `${day.short(h.dia)} ${h.inicio}–${h.fim}`).join(", "),
      },
      { field: "grupo", headerName: t("table.group"), width: 120 },
      {
        field: "interessados",
        headerName: t("table.interested"),
        type: "number",
        width: 110,
        valueGetter: (_v, row) => props.index.interessadosPorTurma.get(row.id) ?? 0,
      },
      {
        field: "conflitos",
        headerName: t("table.conflicts"),
        type: "number",
        width: 100,
        valueGetter: (_v, row) => row.conflitos?.size ?? 0,
      },
      {
        field: "ativo",
        headerName: t("table.status"),
        width: 120,
        renderCell: (p) => statusCell(p.row.ativo, true),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [t, props.index, nivelLabel, day],
  );

  const selectionModel: GridRowSelectionModel = useMemo(
    () => ({ type: "include", ids: new Set(props.selection) }),
    [props.selection],
  );

  const common = {
    localeText,
    checkboxSelection: true,
    disableRowSelectionOnClick: true,
    rowSelectionModel: selectionModel,
    onRowSelectionModelChange: (m: GridRowSelectionModel) => {
      if (m.type === "include") props.onSelectionChange(new Set([...m.ids].map(String)));
      else {
        const all = props.tipo === "docente" ? props.docentes.map((d) => d.nome) : props.turmas.map((d) => d.id);
        props.onSelectionChange(new Set(all.filter((k) => !m.ids.has(k))));
      }
    },
    onRowClick: (p: { id: string | number }) => props.onAction(String(p.id), "edit"),
    getRowClassName: (p: { id: string | number }) =>
      String(p.id) === props.editingKey ? "row-editing" : String(p.id) === props.highlightKey ? "row-highlight" : "",
    density: "compact" as const,
    showToolbar: true,
    pageSizeOptions: [25, 50, 100],
    initialState: { pagination: { paginationModel: { pageSize: 50 } } },
    sx: {
      "& .MuiDataGrid-row": { cursor: "pointer" },
      "& .row-editing": { bgcolor: "action.selected" },
      "& .row-highlight": { outline: "2px solid", outlineColor: "success.main", outlineOffset: -2 },
      "& .MuiDataGrid-cell": { display: "flex", alignItems: "center" },
    },
  };

  return (
    <Box sx={{ height: "70dvh", minHeight: 400, width: "100%" }}>
      {props.tipo === "docente" ? (
        <DataGrid<Docente>
          {...common}
          rows={props.docentes}
          columns={docenteCols}
          getRowId={(r) => r.nome}
          aria-label={t("list.professorsRegion")}
        />
      ) : (
        <DataGrid<Disciplina>
          {...common}
          rows={props.turmas}
          columns={turmaCols}
          getRowId={(r) => r.id}
          aria-label={t("list.classesRegion")}
        />
      )}
    </Box>
  );
}
