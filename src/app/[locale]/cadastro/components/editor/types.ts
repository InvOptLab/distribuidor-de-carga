import type { Impact } from "../../model/impact";
import type { Tipo } from "../../model/list";
import type { IdentifierMode } from "../../model/types";
import type { CadastroCommands } from "../../state/useCadastroCommands";

/** O que o workspace oferece a um editor. */
export interface EditorHostProps {
  readOnly: boolean;
  commands: CadastroCommands;
  onClose: () => void;
  onSaved: (key: string) => void;
  onDirtyChange: (dirty: boolean) => void;
  registerSave: (fn: () => Promise<boolean>) => void;
  askIdentifier: (
    tipo: Tipo,
    oldLabel: string,
    newLabel: string,
    impact: Impact,
  ) => Promise<IdentifierMode | null>;
  onDelete: (key: string) => void;
  onDuplicate: (key: string) => void;
  onOpen: (tipo: Tipo, key: string) => void;
  /** Modal em tela cheia. */
  expanded: boolean;
  /** Alterna tela cheia (ausente quando já é tela cheia, ex.: celular). */
  onToggleExpand?: () => void;
}
