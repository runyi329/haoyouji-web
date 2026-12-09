import { z } from "zod";
import { protectedProcedure, router } from "./_core/trpc";
import { reverseAmapLocation, searchAmapPlaces } from "./amap-location";

export const locationRouter = router({
  search: protectedProcedure
    .input(
      z.object({
        keyword: z.string().trim().min(2).max(60),
        city: z.string().trim().max(30).optional(),
        lat: z.number().finite().optional(),
        lon: z.number().finite().optional(),
      })
    )
    .query(async ({ input }) => searchAmapPlaces(input)),

  reverse: protectedProcedure
    .input(
      z.object({
        lat: z.number().finite().min(-90).max(90),
        lon: z.number().finite().min(-180).max(180),
      })
    )
    .query(async ({ input }) => reverseAmapLocation(input)),
});
