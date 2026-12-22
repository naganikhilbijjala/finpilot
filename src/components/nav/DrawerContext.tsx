"use client";

import { createContext, useContext } from "react";

/** Lets links inside the mobile drawer close it the moment they're tapped. */
export const DrawerContext = createContext<() => void>(() => {});
export const useCloseDrawer = () => useContext(DrawerContext);
