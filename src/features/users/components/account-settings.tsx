import { useId } from 'react';
import { loadMyQrCodeAccount } from '@/project/accounts/api/accounts.api';
import { useQuery } from '@tanstack/react-query';
import { UserRound } from 'lucide-react';
import { useIntl } from 'react-intl';
import { getApiErrorMessage } from '@/lib/errors';
import { useUser } from '@/providers/user-provider';
import {
  Card,
  CardContent,
  CardHeader,
  CardHeading,
  CardTitle,
} from '@/components/ui/card';
import { ErrorState } from '@/components/ui/error-state';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { CardLoading } from '@/components/ui/loading';

export function AccountSettings() {
  const intl = useIntl();
  const { userId } = useUser();
  const accountQuery = useQuery({
    queryKey: ['project', 'my-qrcode-account', userId],
    queryFn: () => loadMyQrCodeAccount(),
    enabled: Boolean(userId),
  });
  const profile = accountQuery.data;
  const profileName =
    profile?.accountType === 'eps'
      ? profile.epsEmployeeName
      : profile?.displayName;

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="px-5 pb-0 pt-5">
          <CardHeading>
            <CardTitle className="flex items-center gap-2 text-base">
              <UserRound className="size-4 text-primary" />
              {intl.formatMessage({ id: 'accounts.settings.profile.title' })}
            </CardTitle>
          </CardHeading>
        </CardHeader>
        <CardContent className="px-5 pb-5 pt-3">
          {accountQuery.isPending ? (
            <CardLoading
              label={intl.formatMessage({ id: 'common.state.loading' })}
            />
          ) : accountQuery.isError ? (
            <ErrorState
              title={intl.formatMessage({
                id: 'accounts.settings.profile.error',
              })}
              description={getApiErrorMessage(accountQuery.error)}
              onRetry={() => void accountQuery.refetch()}
              retryLabel={intl.formatMessage({ id: 'common.actions.retry' })}
            />
          ) : profile ? (
            <div className="space-y-4">
              <ReadOnlyField
                label={intl.formatMessage({
                  id: 'accounts.settings.profile.name',
                })}
                value={
                  profileName ||
                  intl.formatMessage({
                    id: 'accounts.settings.profile.unmapped',
                  })
                }
              />
              <ReadOnlyField
                label={intl.formatMessage({
                  id: 'accounts.settings.profile.username',
                })}
                value={profile.username ?? ''}
              />
              <ReadOnlyField
                label={intl.formatMessage({ id: 'accounts.fields.type' })}
                value={intl.formatMessage({
                  id:
                    profile.accountType === 'eps'
                      ? 'accounts.types.eps'
                      : profile.accountType === 'external'
                        ? 'accounts.types.external'
                        : 'accounts.types.unmapped',
                })}
              />
              <ReadOnlyField
                label={intl.formatMessage({ id: 'accounts.fields.status' })}
                value={intl.formatMessage({
                  id: `accounts.status.${profile.status}`,
                })}
              />
              {profile.accountType === 'eps' ? (
                <>
                  <ReadOnlyField
                    label={intl.formatMessage({
                      id: 'accounts.settings.profile.epsCode',
                    })}
                    value={profile.epsEmployeeCode ?? ''}
                  />
                  <ReadOnlyField
                    label={intl.formatMessage({
                      id: 'accounts.settings.profile.epsStatus',
                    })}
                    value={
                      profile.epsEmploymentStatus
                        ? intl.formatMessage({
                            id: `accounts.settings.profile.epsStatus.${profile.epsEmploymentStatus}`,
                          })
                        : ''
                    }
                  />
                  <ReadOnlyField
                    label={intl.formatMessage({
                      id: 'accounts.settings.profile.department',
                    })}
                    value={profile.epsDepartmentName ?? ''}
                  />
                  <ReadOnlyField
                    label={intl.formatMessage({
                      id: 'accounts.settings.profile.team',
                    })}
                    value={profile.epsTeamName ?? ''}
                  />
                </>
              ) : profile.accountType === 'external' ? (
                <ReadOnlyField
                  label={intl.formatMessage({
                    id: 'accounts.fields.externalOrganization',
                  })}
                  value={profile.externalOrganizationName ?? ''}
                />
              ) : (
                <p className="text-sm text-muted-foreground">
                  {intl.formatMessage({
                    id: 'accounts.settings.profile.mappingNotice',
                  })}
                </p>
              )}
            </div>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}

function ReadOnlyField({ label, value }: { label: string; value: string }) {
  const fieldId = useId();
  return (
    <div className="grid grid-cols-[8.75rem_minmax(0,1fr)] items-start gap-x-3 gap-y-1">
      <Label variant="secondary" className="pt-2" htmlFor={fieldId}>
        {label}
      </Label>
      <Input id={fieldId} value={value} readOnly />
    </div>
  );
}
