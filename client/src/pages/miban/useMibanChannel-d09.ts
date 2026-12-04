import { trpc } from "@/lib/trpc";
import { MIBAN_D09_OPERATING_SPACE_ID } from "@shared/miban-architecture-d09-channels";

/** No second mall, fallback registry or extra auth polling. Server validates stable
 * channel/space binding; this public selection must never confer member permissions. */
export function useMibanChannelD09(channelId = MIBAN_D09_OPERATING_SPACE_ID as string) {
  const query = trpc.mibanChannelsD09.channel.useQuery({ channelId }, {
    retry: false, refetchOnWindowFocus: true,
  });
  // 已有数据时后台刷新不应把整页退回“校验中”，否则商品列表会周期性闪空。
  return { ...query, ready: Boolean(query.data && !query.isPending && !query.isError),
    message: query.isError ? "展示频道未登记或校验失败，暂不可按此频道购买"
      : query.isPending && !query.data ? "展示频道校验中" : "" };
}
