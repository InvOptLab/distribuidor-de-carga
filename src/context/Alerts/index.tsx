"use client";
import CustomAlert from "@/components/CustomAlert";
import { Stack } from "@mui/material";
import { createContext, useContext, useState } from "react";

export interface Alerta {
  id: number;
  type: "success" | "info" | "warning" | "error";
  message: string;
  closeTime?: number;
  /** Ação opcional exibida no alerta (ex.: "Desfazer"). */
  action?: AlertaAction;
  //handleClose?: () => void;
}

export interface AlertaAction {
  label: string;
  onClick: () => void;
}

let ultimoId = 0;

interface AlertasInterface {
  alertas: Map<number, Alerta>;
  setAlertas: React.Dispatch<React.SetStateAction<Map<number, Alerta>>>;
}

const AlertsContext = createContext<AlertasInterface>({
  alertas: new Map<number, Alerta>(),
  setAlertas: () => [],
});

export function AlertsWrapper({ children }: { children: React.ReactNode }) {
  const [alertas, setAlertas] = useState<Map<number, Alerta>>(
    new Map<number, Alerta>(),
  );
  // {id: 1, message: 'teste 1', type: "info", closeTime: 100}, {id: 2, message: 'teste 2', type: "info", closeTime: 100}

  /**
   * Remove um objeto do state de alertas.
   * @param index Index do objeto dentro do state.
   */
  const removeAlert = (id: number) => {
    setAlertas((prevAlertas) => {
      const newAlerts = new Map(prevAlertas);
      newAlerts.delete(id);
      return newAlerts;
    });
  };

  /**
   * Cria uma lista de alertas que devem ser renderizados
   */
  const renderAlertas = () => {
    const render = [];
    alertas.forEach((alerta, key) => {
      render.push(
        <CustomAlert
          key={key}
          type={alerta.type}
          message={alerta.message}
          id={key}
          closeTime={alerta.closeTime ? alerta.closeTime : 3}
          action={alerta.action}
          handleClose={() => removeAlert(key)} // Remove o alerta quando for fechado
        />,
      );
    });

    return render;
  };

  return (
    <AlertsContext.Provider
      value={{
        alertas,
        setAlertas,
      }}
    >
      {children}
      <Stack
        position="fixed"
        bottom={16}
        right={16}
        spacing={1}
        // acima de diálogos e drawers, para os alertas não ficarem escondidos atrás do fundo do modal
        sx={{ zIndex: (theme) => theme.zIndex.snackbar }}
      >
        {renderAlertas()}
      </Stack>
    </AlertsContext.Provider>
  );
}

export function useAlertsContext() {
  const context = useContext(AlertsContext);

  /**
   * Hook para adicionar um novo alerta no state.
   * @param {string} message Mensagem que será exibida pelo alerta.
   * @param {"success" | "info" | "warning" | "error"} type Tipo da mensagem.
   * @param {number} closeTime: Tempo (em segundos) para que o alerta seja fechado.
   * @param {AlertaAction} action: Ação opcional exibida no alerta (ex.: "Desfazer").
   */
  function addAlerta(
    message: string,
    type: "success" | "info" | "warning" | "error",
    closeTime?: number,
    action?: AlertaAction,
  ) {
    context.setAlertas((prevAlertas) => {
      const newAlerts = new Map(prevAlertas);
      // Único mesmo para dois alertas no mesmo milissegundo
      const id = Math.max(Date.now(), ultimoId + 1);
      ultimoId = id;
      newAlerts.set(id, {
        id,
        message,
        type,
        closeTime,
        action,
      });
      return newAlerts;
    });
  }
  return { ...context, addAlerta };
}
