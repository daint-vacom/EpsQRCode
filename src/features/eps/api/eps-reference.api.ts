import type {
  EpsArea,
  EpsDepartment,
  EpsEmployeePage,
  EpsEmployeeSearchParams,
  EpsPosition,
  EpsTeam,
} from '../model/eps-reference';
import { epsApi } from './eps-api-client';

interface EpsApiResponse<T> {
  returnData: T;
}

export async function getEpsDepartments(
  signal?: AbortSignal,
): Promise<EpsDepartment[]> {
  const response = await epsApi.get<EpsApiResponse<EpsDepartment[]>>(
    '/eps/departments',
    { signal },
  );
  return response.returnData;
}

export async function getEpsTeams(
  departmentId?: string,
  signal?: AbortSignal,
): Promise<EpsTeam[]> {
  const response = await epsApi.get<EpsApiResponse<EpsTeam[]>>('/eps/teams', {
    params: departmentId ? { departmentId } : undefined,
    signal,
  });
  return response.returnData;
}

export async function getEpsTeamsByDepartment(
  departmentCode: string,
  signal?: AbortSignal,
): Promise<EpsTeam[]> {
  const response = await epsApi.get<EpsApiResponse<EpsTeam[]>>(
    `/eps/departments/${encodeURIComponent(departmentCode)}/teams`,
    { signal },
  );
  return response.returnData;
}

export async function getEpsPositions(
  signal?: AbortSignal,
): Promise<EpsPosition[]> {
  const response = await epsApi.get<EpsApiResponse<EpsPosition[]>>(
    '/eps/positions',
    { signal },
  );
  return response.returnData;
}

export async function getEpsAreas(signal?: AbortSignal): Promise<EpsArea[]> {
  const response = await epsApi.get<EpsApiResponse<EpsArea[]>>('/eps/areas', {
    signal,
  });
  return response.returnData;
}

export async function searchEpsEmployees(
  params: EpsEmployeeSearchParams,
  signal?: AbortSignal,
): Promise<EpsEmployeePage> {
  const response = await epsApi.post<EpsApiResponse<EpsEmployeePage>>(
    '/eps/employees/search',
    params,
    { signal },
  );
  return response.returnData;
}
