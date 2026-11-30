"use client";

import { forwardRef, useEffect, useRef, useState } from "react";
import {
  Box,
  Button,
  Checkbox,
  Chip,
  FormControl,
  IconButton,
  InputAdornment,
  InputLabel,
  ListSubheader,
  Menu,
  MenuItem,
  Select,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
} from "@mui/material";
import {
  Search as SearchIcon,
  Close as ClearIcon,
  FilterList as FilterIcon,
  ViewModule as CardsIcon,
  TableRows as TableIcon,
  ArrowUpward as AscIcon,
  ArrowDownward as DescIcon,
} from "@mui/icons-material";
import { useTranslations } from "next-intl";
import {
  DOCENTE_FILTERS,
  DOCENTE_SORTS,
  TURMA_FILTERS,
  TURMA_SORTS,
  parseSort,
  type Tipo,
} from "../model/list";
import { AGRUPAR_VALUES } from "../model/types";
import type { ViewMode } from "../state/useCadastroParams";
import { groupingKey } from "./lists/DocenteCard";

const NIVEIS = ["graduacao", "pos", "ambos", "outro"] as const;

interface Props {
  tipo: Tipo;
  q: string;
  onQuery: (q: string) => void;
  filters: string[];
  onFilters: (f: string[]) => void;
  sort: string | null;
  onSort: (s: string | null) => void;
  view: ViewMode;
  onView: (v: ViewMode) => void;
  grupos: string[];
  shown: number;
  total: number;
  allSelected: boolean;
  someSelected: boolean;
  onSelectAll: (checked: boolean) => void;
}

/** Busca (debounce 150 ms), filtros em chips, ordenação, cards/tabela e seleção (5.2). */
const ListToolbar = forwardRef<HTMLInputElement, Props>(function ListToolbar(props, searchRef) {
  const t = useTranslations("Pages.Cadastro");
  const [text, setText] = useState(props.q);
  const lastSent = useRef(props.q);
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);

  // URL → campo (ex.: Voltar do navegador)
  useEffect(() => {
    if (props.q !== lastSent.current) {
      lastSent.current = props.q;
      setText(props.q);
    }
  }, [props.q]);

  // campo → URL, com debounce
  useEffect(() => {
    if (text === lastSent.current) return;
    const id = setTimeout(() => {
      lastSent.current = text;
      props.onQuery(text);
    }, 150);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);

  const label = (f: string) => {
    const [cat, ...rest] = f.split(":");
    const value = rest.join(":");
    if (cat === "nivel") return t("filters.nivel", { value: t(`levels.${value}`) });
    if (cat === "grupo") return t("filters.grupo", { value });
    if (cat === "agrupar")
      return t("filters.agrupar", {
        value: groupingKey(value) === "other" ? value : t(`groupingValues.${groupingKey(value)}`),
      });
    if (cat === "diag") return t("filters.diag", { value: t(`health.items.${value}.title`) });
    return t(`filters.${f}`);
  };

  const toggle = (f: string) => {
    props.onFilters(
      props.filters.includes(f) ? props.filters.filter((x) => x !== f) : [...props.filters, f],
    );
  };

  const simple: readonly string[] = props.tipo === "docente" ? DOCENTE_FILTERS : TURMA_FILTERS;
  const sorts: readonly string[] = props.tipo === "docente" ? DOCENTE_SORTS : TURMA_SORTS;
  const { key: sortKey, desc } = parseSort(props.sort, props.tipo === "docente" ? "nome" : "codigo");

  const menuItem = (f: string) => (
    <MenuItem key={f} onClick={() => toggle(f)} selected={props.filters.includes(f)} dense>
      <Checkbox size="small" checked={props.filters.includes(f)} sx={{ p: 0, mr: 1 }} tabIndex={-1} />
      {label(f)}
    </MenuItem>
  );

  return (
    <Box
      role="search"
      sx={{ display: "flex", flexWrap: "wrap", gap: 1, alignItems: "center", mb: 2 }}
    >
      <Tooltip title={t("toolbar.selectAll")}>
        <Checkbox
          checked={props.allSelected}
          indeterminate={!props.allSelected && props.someSelected}
          onChange={(e) => props.onSelectAll(e.target.checked)}
          inputProps={{ "aria-label": t("toolbar.selectAll") }}
          disabled={props.shown === 0}
        />
      </Tooltip>
      <TextField
        inputRef={searchRef}
        size="small"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={
          props.tipo === "docente"
            ? t("toolbar.searchPlaceholderProfessor")
            : t("toolbar.searchPlaceholderClass")
        }
        sx={{ flex: "1 1 240px", minWidth: 0 }}
        slotProps={{
          // 16px evita o zoom automático do iOS ao focar o campo
          htmlInput: { "aria-label": t("toolbar.search"), enterKeyHint: "search", style: { fontSize: 16 } },
          input: {
            startAdornment: (
              <InputAdornment position="start">
                <SearchIcon fontSize="small" />
              </InputAdornment>
            ),
            endAdornment: text ? (
              <InputAdornment position="end">
                <IconButton size="small" aria-label={t("toolbar.clearSearch")} onClick={() => setText("")}>
                  <ClearIcon fontSize="small" />
                </IconButton>
              </InputAdornment>
            ) : null,
          },
        }}
      />

      {props.filters.map((f) => (
        <Chip key={f} label={label(f)} onDelete={() => toggle(f)} color="primary" variant="outlined" size="small" />
      ))}
      <Button
        size="small"
        startIcon={<FilterIcon />}
        onClick={(e) => setAnchor(e.currentTarget)}
        aria-haspopup="menu"
      >
        {t("toolbar.addFilter")}
      </Button>
      {props.filters.length > 0 && (
        <Button size="small" color="inherit" onClick={() => props.onFilters([])}>
          {t("toolbar.clearFilters")}
        </Button>
      )}
      <Menu anchorEl={anchor} open={!!anchor} onClose={() => setAnchor(null)} slotProps={{ paper: { sx: { maxHeight: 420 } } }}>
        <ListSubheader>{t("filters.groupStatus")}</ListSubheader>
        {simple.map(menuItem)}
        {props.tipo === "docente" ? (
          [
            <ListSubheader key="h-agr">{t("filters.groupGrouping")}</ListSubheader>,
            ...AGRUPAR_VALUES.map((v) => menuItem(`agrupar:${v}`)),
          ]
        ) : (
          [
            <ListSubheader key="h-niv">{t("filters.groupLevel")}</ListSubheader>,
            ...NIVEIS.map((n) => menuItem(`nivel:${n}`)),
            props.grupos.length > 0 ? <ListSubheader key="h-grp">{t("filters.groupGroup")}</ListSubheader> : null,
            ...props.grupos.map((g) => menuItem(`grupo:${g}`)),
          ]
        )}
      </Menu>

      <Box sx={{ flex: 1, display: { xs: "none", sm: "block" } }} />
      <Typography
        variant="caption"
        color="text.secondary"
        aria-live="polite"
        sx={{ fontVariantNumeric: "tabular-nums", order: { xs: 1, sm: 0 }, flexBasis: { xs: "100%", sm: "auto" } }}
      >
        {t("toolbar.results", { shown: props.shown, total: props.total })}
      </Typography>
      <FormControl size="small" sx={{ minWidth: 150, flex: { xs: "1 1 150px", sm: "0 0 auto" } }}>
        <InputLabel id="cad-sort">{t("toolbar.sort")}</InputLabel>
        <Select
          labelId="cad-sort"
          label={t("toolbar.sort")}
          value={sortKey}
          onChange={(e) => props.onSort(desc ? `-${e.target.value}` : String(e.target.value))}
        >
          {sorts.map((s) => (
            <MenuItem key={s} value={s}>
              {t(`sort.${s}`)}
            </MenuItem>
          ))}
        </Select>
      </FormControl>
      <Tooltip title={desc ? t("toolbar.sortDesc") : t("toolbar.sortAsc")}>
        <IconButton
          size="small"
          aria-label={desc ? t("toolbar.sortDesc") : t("toolbar.sortAsc")}
          onClick={() => props.onSort(desc ? sortKey : `-${sortKey}`)}
        >
          {desc ? <DescIcon fontSize="small" /> : <AscIcon fontSize="small" />}
        </IconButton>
      </Tooltip>
      <ToggleButtonGroup
        size="small"
        exclusive
        value={props.view}
        onChange={(_, v) => v && props.onView(v)}
        aria-label={t("toolbar.view")}
      >
        <ToggleButton value="cards" aria-label={t("toolbar.cards")}>
          <Tooltip title={t("toolbar.cards")}>
            <CardsIcon fontSize="small" />
          </Tooltip>
        </ToggleButton>
        <ToggleButton value="table" aria-label={t("toolbar.table")}>
          <Tooltip title={t("toolbar.table")}>
            <TableIcon fontSize="small" />
          </Tooltip>
        </ToggleButton>
      </ToggleButtonGroup>
    </Box>
  );
});

export default ListToolbar;
