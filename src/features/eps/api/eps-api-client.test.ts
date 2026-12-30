import { useAuthStore } from '@/stores/auth.store';
import {
  AxiosError,
  type AxiosAdapter,
  type AxiosInstance,
  type InternalAxiosRequestConfig,
} from 'axios';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { queryClient } from '@/lib/query-client';
import {
  clearEpsSessionCache,
  epsApi,
  epsGraphql,
  epsSessionApi,
  loadAllEpsNodes,
  patchEps,
  toJsonPatch,
} from './eps-api-client';
import { loginToEps } from './eps-auth.api';

const user = {
  id: 'employee-1',
  name: 'A',
  userName: 'a',
  permissions: [],
  isAdmin: false,
};

type Reply = { status: number; data?: unknown };

const replies = vi.fn<(config: InternalAxiosRequestConfig) => Reply>();

const adapter: AxiosAdapter = async (config) => {
  // Request thật không trả lời trong cùng mili giây với lúc gửi.
  await new Promise((resolve) => setTimeout(resolve, 5));
  const { status, data } = replies(config);
  const response = { status, data, statusText: '', headers: {}, config };
  if (status >= 400) {
    throw new AxiosError('failed', undefined, config, undefined, response);
  }
  return response;
};

const isRefresh = (config: InternalAxiosRequestConfig) =>
  config.url === '/auth/refresh';
const refreshCount = () =>
  replies.mock.calls.filter(([config]) => isRefresh(config)).length;

/** BE giả: 401 cho tới khi refresh thành công. */
function expireSession(refreshStatus = 204) {
  let isExpired = true;
  replies.mockImplementation((config) => {
    if (isRefresh(config)) {
      if (refreshStatus < 400) isExpired = false;
      return { status: refreshStatus };
    }
    if (config.baseURL?.endsWith('/graphql')) {
      return {
        status: 200,
        data: isExpired
          ? {
              data: { groups: null },
              errors: [
                {
                  message: 'The current user is not authorized',
                  extensions: { code: 'AUTH_NOT_AUTHENTICATED' },
                },
              ],
            }
          : { data: { groups: [] } },
      };
    }
    return isExpired
      ? { status: 401, data: { code: 'UNAUTHORIZED' } }
      : { status: 200, data: { ok: true } };
  });
}

describe('EPS session client', () => {
  beforeEach(() => {
    localStorage.clear();
    replies.mockReset();
    for (const client of [epsApi, epsSessionApi]) {
      (client as unknown as AxiosInstance).defaults.adapter = adapter;
    }
    useAuthStore.getState().setUser(user);
  });

  it('chỉ refresh một lần cho các request REST và GraphQL song song', async () => {
    expireSession();

    await expect(
      Promise.all([
        epsApi.get('/a'),
        epsApi.get('/b'),
        epsGraphql('query { groups { id } }'),
      ]),
    ).resolves.toEqual([{ ok: true }, { ok: true }, { groups: [] }]);

    expect(refreshCount()).toBe(1);
    expect(replies).toHaveBeenCalledTimes(7);
    expect(useAuthStore.getState().user).not.toBeNull();
  });

  it('401 đến sau khi phiên đã được làm mới thì chỉ gọi lại', async () => {
    replies
      .mockImplementationOnce(() => {
        // Tab khác vừa làm mới phiên khi request này đang bay.
        localStorage.setItem('eps-session-refreshed-at', String(Date.now()));
        return { status: 401 };
      })
      .mockReturnValueOnce({ status: 200, data: { ok: true } });

    await expect(epsApi.get('/a')).resolves.toEqual({ ok: true });
    expect(refreshCount()).toBe(0);
  });

  it('refresh trả 401 thì đăng xuất và không lặp', async () => {
    expireSession(401);

    await expect(epsApi.get('/a')).rejects.toMatchObject({ status: 401 });
    expect(replies).toHaveBeenCalledTimes(2);
    expect(useAuthStore.getState().user).toBeNull();
  });

  it('refresh lỗi 429 thì giữ phiên', async () => {
    expireSession(429);

    await expect(epsApi.get('/a')).rejects.toMatchObject({ status: 429 });
    expect(useAuthStore.getState().user).not.toBeNull();
  });

  it('request vẫn 401 sau khi làm mới thì đăng xuất, không refresh lần hai', async () => {
    replies.mockImplementation((config) => ({
      status: isRefresh(config) ? 204 : 401,
    }));

    await expect(epsApi.get('/a')).rejects.toMatchObject({ status: 401 });
    expect(refreshCount()).toBe(1);
    expect(useAuthStore.getState().user).toBeNull();
  });

  it('sai mật khẩu không gọi refresh', async () => {
    replies.mockReturnValue({
      status: 401,
      data: { code: 'WRONG_CREDENTIAL', message: 'Sai mật khẩu' },
    });

    await expect(
      loginToEps({ userName: 'a', password: 'b' }),
    ).rejects.toMatchObject({ code: 'WRONG_CREDENTIAL' });
    expect(replies).toHaveBeenCalledOnce();
  });

  it('GraphQL thiếu quyền báo 403, không refresh', async () => {
    replies.mockReturnValue({
      status: 200,
      data: {
        data: { groups: null },
        errors: [{ message: 'x', extensions: { code: 'AUTH_NOT_AUTHORIZED' } }],
      },
    });

    await expect(epsGraphql('query { groups }')).rejects.toMatchObject({
      status: 403,
      message: 'Bạn không có quyền xem dữ liệu này.',
    });
    expect(replies).toHaveBeenCalledOnce();
    expect(useAuthStore.getState().user).not.toBeNull();
  });

  it('duyệt cursor tới hết danh mục', async () => {
    replies.mockImplementation((config) => {
      const { variables } = JSON.parse(config.data as string);
      const isLast = variables.after === 'c1';
      return {
        status: 200,
        data: {
          data: {
            groups: {
              nodes: [isLast ? 2 : 1],
              pageInfo: {
                hasNextPage: !isLast,
                endCursor: isLast ? 'c2' : 'c1',
              },
            },
          },
        },
      };
    });

    await expect(loadAllEpsNodes('query { groups }')).resolves.toEqual([1, 2]);
    expect(replies).toHaveBeenCalledTimes(2);
  });

  it('gửi JSON Patch đúng Content-Type, version đứng đầu', async () => {
    replies.mockReturnValue({ status: 200, data: {} });

    await patchEps('/materials/1', { name: 'Kho 1', note: null }, 3);

    const [config] = replies.mock.calls[0];
    expect(config.headers.get('Content-Type')).toBe(
      'application/json-patch+json',
    );
    expect(JSON.parse(config.data as string)).toEqual([
      { op: 'test', path: '/version', value: 3 },
      { op: 'replace', path: '/name', value: 'Kho 1' },
      { op: 'replace', path: '/note', value: null },
    ]);
    expect(toJsonPatch({ name: undefined })).toEqual([]);
  });

  it('ADMIN qua mọi kiểm tra quyền dù permissions rỗng', () => {
    useAuthStore.getState().setUser({ ...user, isAdmin: true });
    expect(useAuthStore.getState().hasPermission('materials:list:view')).toBe(
      true,
    );
  });

  it('xóa query cache và mốc refresh khi logout hoặc 401', () => {
    queryClient.setQueryData(['project', 'accounts', 'list'], ['u1']);
    localStorage.setItem('eps-session-refreshed-at', '123456');

    clearEpsSessionCache();

    expect(queryClient.getQueryData(['project', 'accounts', 'list'])).toBe(
      undefined,
    );
    expect(localStorage.getItem('eps-session-refreshed-at')).toBeNull();
  });
});
