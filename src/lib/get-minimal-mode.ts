import { getApiUrl } from "./api-fetch";

/**
 * 服务端读取全局侧栏模式。
 * 没有配置或接口不可用时默认开启简约模式。
 */
export async function getMinimalMode(): Promise<boolean> {
  try {
    const res = await fetch(`${getApiUrl()}/settings`, {
      next: { revalidate: 10 },
    });
    if (!res.ok) return true;
    const data = await res.json();
    return data.minimalMode !== false;
  } catch {
    return true;
  }
}
