import { ROUTES } from '@/constants/routes';
import { ChevronRight } from 'lucide-react';
import { useIntl } from 'react-intl';
import { Link } from 'react-router-dom';
import { PROJECT_FEATURE_ICONS } from '@/config/project-feature-icons';
import { Card, CardContent } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { ScrollArea } from '@/components/ui/scroll-area';

export function ReportsPage() {
  const intl = useIntl();
  const DuplicateLinkedCodesIcon =
    PROJECT_FEATURE_ICONS.duplicateLinkedCodesReport;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="shrink-0 px-4 pt-4 lg:px-5 lg:pt-5">
        <PageHeader
          title={intl.formatMessage({ id: 'reports.page.title' })}
          icon={PROJECT_FEATURE_ICONS.reports}
        />
      </div>
      <ScrollArea className="min-h-0 flex-1" viewportClassName="h-full">
        <div className="px-4 pb-4 pt-4 lg:px-5 lg:pb-5 lg:pt-5">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            <Card className="h-full">
              <CardContent className="p-0">
                <Link
                  to={ROUTES.PROJECT.DUPLICATE_LINKED_CODES_REPORT}
                  className="group flex h-full items-center gap-3 rounded-lg px-4 py-4 outline-none transition-colors hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset lg:px-5"
                >
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                    <DuplicateLinkedCodesIcon
                      className="size-5"
                      aria-hidden="true"
                    />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-foreground">
                      {intl.formatMessage({
                        id: 'reports.duplicateLinkedCodes.title',
                      })}
                    </span>
                    <span className="mt-1 block text-sm text-muted-foreground">
                      {intl.formatMessage({
                        id: 'reports.duplicateLinkedCodes.menu.description',
                      })}
                    </span>
                  </span>
                  <ChevronRight
                    aria-hidden="true"
                    className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5"
                  />
                </Link>
              </CardContent>
            </Card>
          </div>
        </div>
      </ScrollArea>
    </div>
  );
}
