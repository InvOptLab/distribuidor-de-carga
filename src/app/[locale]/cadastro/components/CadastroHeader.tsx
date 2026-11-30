"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import {
  Box,
  Button,
  ButtonGroup,
  Chip,
  IconButton,
  Menu,
  MenuItem,
  Popover,
  Tab,
  Tabs,
  Tooltip,
  Typography,
  ListItemIcon,
  ListItemText,
} from "@mui/material";
import {
  Add as AddIcon,
  ArrowDropDown as ArrowIcon,
  UploadFile as ImportIcon,
  HealthAndSafety as HealthIcon,
  Keyboard as KeyboardIcon,
  School as SchoolIcon,
  Class as ClassIcon,
  ContentCopy as CopyIcon,
  CheckCircleOutline as OkIcon,
} from "@mui/icons-material";
import { useTranslations } from "next-intl";
import type { Tipo } from "../model/list";

interface Props {
  tipo: Tipo;
  onTipo: (tipo: Tipo) => void;
  counts: { docentes: number; turmas: number };
  problems: number;
  onHealth: () => void;
  onNew: (tipo: Tipo) => void;
  onDuplicateSelected: () => void;
  canDuplicate: boolean;
  readOnly: boolean;
}

const SHORTCUTS = [
  ["/", "search"],
  ["N", "new"],
  ["1 / 2", "tabs"],
  ["Enter", "open"],
  ["Ctrl/⌘ + S", "save"],
  ["Esc", "close"],
  ["Delete", "delete"],
] as const;

/** Cabeçalho: Tabs com contadores (KA3, K-B1), saúde dos dados, Importar e "+ Novo". */
export default function CadastroHeader(props: Props) {
  const t = useTranslations("Pages.Cadastro");
  const [menu, setMenu] = useState<HTMLElement | null>(null);
  const [help, setHelp] = useState<HTMLElement | null>(null);
  const groupRef = useRef<HTMLDivElement>(null);
  const readOnlyTip = props.readOnly ? t("readOnly.tooltip") : "";

  const count = (n: number, one: string, many: string) =>
    n === 1 ? t(one, { count: 1 }) : t(many, { count: n });

  return (
    <Box component="header" sx={{ mb: 2 }}>
      <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 1.5, mb: 1 }}>
        <Box sx={{ flex: "1 1 260px", minWidth: 0 }}>
          <Typography variant="h4" component="h1" fontWeight={700} color="text.primary" sx={{ fontSize: { xs: "1.6rem", sm: "2.125rem" } }}>
            {t("title")}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {t("subtitle")}
          </Typography>
        </Box>
        <Chip
          icon={props.problems > 0 ? <HealthIcon /> : <OkIcon />}
          label={props.problems > 0 ? t("header.healthCount", { count: props.problems }) : t("header.healthOk")}
          color={props.problems > 0 ? "warning" : "success"}
          variant="outlined"
          onClick={props.onHealth}
          aria-haspopup="dialog"
        />
        <Tooltip title={t("header.shortcuts")}>
          <IconButton
            aria-label={t("header.shortcuts")}
            onClick={(e) => setHelp(e.currentTarget)}
            // atalhos de teclado não servem a quem só tem toque
            sx={{ "@media (hover: none) and (pointer: coarse)": { display: "none" } }}
          >
            <KeyboardIcon />
          </IconButton>
        </Tooltip>
        <Popover
          open={!!help}
          anchorEl={help}
          onClose={() => setHelp(null)}
          anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
          transformOrigin={{ vertical: "top", horizontal: "right" }}
        >
          <Box sx={{ p: 2, minWidth: 260 }}>
            <Typography variant="subtitle2" component="h2" gutterBottom>
              {t("shortcuts.title")}
            </Typography>
            <Box component="dl" sx={{ m: 0, display: "grid", gridTemplateColumns: "auto 1fr", gap: 0.75 }}>
              {SHORTCUTS.map(([k, d]) => (
                <Box key={d} sx={{ display: "contents" }}>
                  <Box component="dt" sx={{ fontFamily: "monospace", fontWeight: 600 }}>
                    {k}
                  </Box>
                  <Box component="dd" sx={{ m: 0 }}>
                    {t(`shortcuts.${d}`)}
                  </Box>
                </Box>
              ))}
            </Box>
          </Box>
        </Popover>
        <Button component={Link} href="/inputfile" variant="outlined" startIcon={<ImportIcon />}>
          {t("header.import")}
        </Button>
        <Tooltip title={readOnlyTip}>
          <span>
            <ButtonGroup variant="contained" ref={groupRef} disabled={props.readOnly}>
              <Button startIcon={<AddIcon />} onClick={() => props.onNew(props.tipo)}>
                {props.tipo === "docente" ? t("header.newProfessor") : t("header.newClass")}
              </Button>
              <Button
                size="small"
                aria-label={t("header.newMenu")}
                aria-haspopup="menu"
                onClick={() => setMenu(groupRef.current)}
              >
                <ArrowIcon />
              </Button>
            </ButtonGroup>
          </span>
        </Tooltip>
        <Menu anchorEl={menu} open={!!menu} onClose={() => setMenu(null)}>
          <MenuItem onClick={() => (setMenu(null), props.onNew("docente"))}>
            <ListItemIcon>
              <SchoolIcon fontSize="small" />
            </ListItemIcon>
            <ListItemText>{t("header.newProfessor")}</ListItemText>
          </MenuItem>
          <MenuItem onClick={() => (setMenu(null), props.onNew("turma"))}>
            <ListItemIcon>
              <ClassIcon fontSize="small" />
            </ListItemIcon>
            <ListItemText>{t("header.newClass")}</ListItemText>
          </MenuItem>
          <MenuItem disabled={!props.canDuplicate} onClick={() => (setMenu(null), props.onDuplicateSelected())}>
            <ListItemIcon>
              <CopyIcon fontSize="small" />
            </ListItemIcon>
            <ListItemText>{t("header.duplicateSelected")}</ListItemText>
          </MenuItem>
        </Menu>
      </Box>
      <Tabs
        value={props.tipo}
        onChange={(_, v: Tipo) => props.onTipo(v)}
        aria-label={t("tabs.label")}
        variant="scrollable"
        scrollButtons={false}
        sx={{ borderBottom: 1, borderColor: "divider", "& .MuiTab-root": { touchAction: "manipulation", minHeight: 48 } }}
      >
        <Tab
          value="docente"
          id="cad-tab-docente"
          aria-controls="cad-panel"
          icon={<SchoolIcon fontSize="small" />}
          iconPosition="start"
          title={t("tabs.professorsTooltip")}
          label={`${t("tabs.professors")} · ${count(props.counts.docentes, "professorCount", "professorsCount")}`}
        />
        <Tab
          value="turma"
          id="cad-tab-turma"
          aria-controls="cad-panel"
          icon={<ClassIcon fontSize="small" />}
          iconPosition="start"
          title={t("tabs.classesTooltip")}
          label={`${t("tabs.classes")} · ${count(props.counts.turmas, "classCount", "classesCount")}`}
        />
      </Tabs>
    </Box>
  );
}
