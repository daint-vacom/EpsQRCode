import { createContext, useContext, useEffect, useState } from 'react';
import { Outlet } from 'react-router-dom';
import type { PageHeaderProps } from '@/components/ui/page-header';
import { PageHeader } from '@/components/ui/page-header';

export type DetailEntryHeaderConfig = Omit<PageHeaderProps, 'className'>;

const DEFAULT_HEADER: DetailEntryHeaderConfig = {
  title: 'Chi tiết',
};

const DetailEntryHeaderContext = createContext<
  ((header: DetailEntryHeaderConfig) => void) | null
>(null);

export function DetailEntryLayout() {
  const [header, setHeader] = useState(DEFAULT_HEADER);

  return (
    <DetailEntryHeaderContext.Provider value={setHeader}>
      <div
        className="fixed inset-0 flex h-dvh min-h-0 w-full min-w-0 flex-col overflow-hidden bg-muted text-foreground"
        data-admin-density-scope
      >
        <header className="z-10 flex min-h-(--admin-topbar-mobile-height) shrink-0 items-center border-b border-border bg-card py-admin-page-header-y lg:min-h-(--admin-topbar-height)">
          <PageHeader
            {...header}
            className="admin-content-wide w-full px-admin-page-x"
          />
        </header>
        <main className="min-h-0 min-w-0 flex-1 overflow-y-auto" role="main">
          <div className="admin-content-wide h-full w-full">
            <Outlet />
          </div>
        </main>
      </div>
    </DetailEntryHeaderContext.Provider>
  );
}

export function useDetailEntryLayoutHeader(
  header: DetailEntryHeaderConfig,
  enabled = true,
) {
  const setHeader = useContext(DetailEntryHeaderContext);

  if (!setHeader) {
    throw new Error(
      'useDetailEntryLayoutHeader must be used inside DetailEntryLayout.',
    );
  }

  useEffect(() => {
    if (!enabled) return;
    setHeader(header);
    return () => setHeader(DEFAULT_HEADER);
  }, [enabled, header, setHeader]);
}
