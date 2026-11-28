import { TRPCError } from "@trpc/server";
import { router, publicProcedure } from "./_core/trpc";
import { mibanProtectedProcedure } from "./miban-execution-identity";
import { createD33ReviewService, type D33Dependencies } from "./miban-architecture-d33-review";
import * as C from "../shared/miban-architecture-d33-review";
export function createD33ReviewRouter(deps: D33Dependencies = {}) {
  const service = createD33ReviewService(deps);
  const available = async <T>(work: () => Promise<T>): Promise<T> => {
    try { return await work(); } catch (e) {
      if (e instanceof TRPCError) throw e;
      throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "评价服务暂不可用，请稍后重试；未显示为零或无评价", cause: e });
    }
  };
  return router({
    targets: mibanProtectedProcedure.input(C.d33OrderInput).query(({ctx,input})=>available(()=>service.targets(ctx.user,input))),
    myReview: mibanProtectedProcedure.input(C.d33OrderInput).query(({ctx,input})=>available(()=>service.targets(ctx.user,input))),
    submit: mibanProtectedProcedure.input(C.d33SubmitInput).mutation(({ctx,input})=>available(()=>service.submit(ctx.user,input))),
    buyerFollowup: mibanProtectedProcedure.input(C.d33AppendInput).mutation(({ctx,input})=>available(()=>service.append(ctx.user,input,"buyer_followup"))),
    merchantReply: mibanProtectedProcedure.input(C.d33AppendInput).mutation(({ctx,input})=>available(()=>service.append(ctx.user,input,"merchant_reply"))),
    result: mibanProtectedProcedure.input(C.d33ResultInput).query(({ctx,input})=>available(()=>service.result(ctx.user,input))),
    supplierInbox: mibanProtectedProcedure.input(C.d33SupplierInput).query(({ctx,input})=>available(()=>service.supplierInbox(ctx.user,input))),
    list: publicProcedure.input(C.d33ListInput).query(({input})=>available(()=>service.list(input))),
    historical: publicProcedure.input(C.d33HistoryInput).query(({input})=>available(()=>service.historical(input))),
  });
}
