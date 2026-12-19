"use client";

import { useAlertEngine } from "../hooks/use-alert-engine";
import { AlertDrawer } from "./alert-drawer";
import { AlertToastStack } from "./alert-toast-stack";
import { CreateAlertDialog } from "./create-alert-dialog";

export function AlertEngineHost() {
  useAlertEngine();

  return (
    <>
      <AlertDrawer />
      <CreateAlertDialog />
      <AlertToastStack />
    </>
  );
}
