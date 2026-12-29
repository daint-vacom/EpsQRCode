import { createContext, useContext } from 'react';

export interface DataGridHeaderFilterContentContextValue {
  embedded: boolean;
  close?: () => void;
}

export const DataGridHeaderFilterContentContext =
  createContext<DataGridHeaderFilterContentContextValue>({
    embedded: false,
  });

export function useDataGridHeaderFilterContent() {
  return useContext(DataGridHeaderFilterContentContext);
}
