import type { ReactNode } from 'react';
import { I18nProvider } from '@/i18n/i18n-provider';
import { QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider } from 'next-themes';
import { HelmetProvider } from 'react-helmet-async';
import { BrowserRouter } from 'react-router-dom';
import { LoadingBarContainer } from 'react-top-loading-bar';
import { queryClient } from '@/lib/query-client';
import { Toaster } from '@/components/ui/sonner';
import { ErrorBoundary } from '@/components/common/error-boundary';
import { AppSettingsProvider } from './app-settings-provider';
import { NumberFormatProvider } from './number-format-provider';
import { UserProvider } from './user-provider';
import { WorkspaceProvider } from './workspace-provider';

const { BASE_URL } = import.meta.env;

/**
 * Gom toàn bộ provider của app vào một nơi. Thứ tự (ngoài → trong):
 * Error → Theme → AppSettings → i18n → Helmet → QueryClient → LoadingBar → Router → Toaster.
 */
export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <ErrorBoundary>
      <ThemeProvider
        attribute="class"
        defaultTheme="light"
        storageKey="vite-theme"
        enableSystem
        disableTransitionOnChange
        enableColorScheme
      >
        <AppSettingsProvider>
          <I18nProvider>
            <HelmetProvider>
              <QueryClientProvider client={queryClient}>
                <UserProvider>
                  <WorkspaceProvider>
                    <NumberFormatProvider>
                      <LoadingBarContainer>
                        <BrowserRouter basename={BASE_URL}>
                          <Toaster />
                          {children}
                        </BrowserRouter>
                      </LoadingBarContainer>
                    </NumberFormatProvider>
                  </WorkspaceProvider>
                </UserProvider>
              </QueryClientProvider>
            </HelmetProvider>
          </I18nProvider>
        </AppSettingsProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
