import React, { createContext, useContext, useState } from "react";

const MenuContext = createContext(null);

export const useMenu = () => useContext(MenuContext);

export function MenuProvider({ children }) {
  const [open, setOpen] = useState(false);
  const value = {
    open,
    openMenu: () => setOpen(true),
    closeMenu: () => setOpen(false),
  };
  return <MenuContext.Provider value={value}>{children}</MenuContext.Provider>;
}
