"use server";

import { refresh } from "next/cache";

/** Vuelve a pedir los datos al servidor sin recargar la página completa. */
export async function actualizar() {
  refresh();
}
