/**
 * 减肥账本路由
 * 支持多学员：教练可为任意学员设置档案，学员看自己的数据
 */
import { z } from "zod";
import { router, protectedProcedure } from "./_core/trpc";
import * as dbDiet from "./db-diet";
import { invokeLLM } from "./_core/llm";
import { uploadImageToCOS } from "./cos-upload";
import * as dbLedger from "./db-ledger";
import { evaluateDietRewards, getDietDailyState, getDietPointsLog } from "./db-diet-points";
import { TRPCError } from "@trpc/server";

async function resolvePlanId(ledgerId: number, userId: number, planId?: number | null) {
  if (planId) return planId;
  const active = await dbDiet.getActivePlan(ledgerId, userId);
  return active ? Number(active.id) : null;
}

export const dietRouter = router({

  // ========== 减重计划 ==========

  listPlans: protectedProcedure
    .input(z.object({ ledgerId: z.number() }))
    .query(async ({ ctx, input }) => {
      return await dbDiet.listDietPlans(input.ledgerId, ctx.user.id);
    }),

  getPlanDetail: protectedProcedure
    .input(z.object({ ledgerId: z.number(), planId: z.number() }))
    .query(async ({ ctx, input }) => {
      return await dbDiet.getDietPlanDetail(input.ledgerId, input.planId, ctx.user.id);
    }),

  createPlan: protectedProcedure
    .input(z.object({
      ledgerId: z.number(),
      startWeight: z.number().positive(),   // 斤
      goalLoss: z.number().positive(),      // 想减几斤
      height: z.number().min(100).max(250),
      age: z.number().int().min(5).max(120),
      startDate: z.string(),
      title: z.string().max(60).optional(),
      gender: z.enum(['male', 'female']).optional(),
      bodyFat: z.number().positive().max(80).optional(),
      chest: z.number().positive().optional(),
      waist: z.number().positive().optional(),
      hip: z.number().positive().optional(),
      note: z.string().max(255).optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      const target = Math.max(1, Number((input.startWeight - input.goalLoss).toFixed(1)));
      if (input.goalLoss >= input.startWeight) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: '想减的体重不能大于等于当前体重' });
      }
      const created = await dbDiet.createDietPlan(input.ledgerId, ctx.user.id, {
        startWeight: input.startWeight,
        targetWeight: target,
        startDate: input.startDate,
        title: input.title || null,
        gender: input.gender ?? null,
        height: input.height,
        age: input.age,
        bodyFat: input.bodyFat ?? null,
        chest: input.chest ?? null,
        waist: input.waist ?? null,
        hip: input.hip ?? null,
        note: input.note || null,
      });
      try { await evaluateDietRewards(input.ledgerId, ctx.user.id, created.id, input.startDate, 'plan'); } catch (e) { console.error('[diet rewards]', e); }
      return created;
    }),

  getDailyState: protectedProcedure
    .input(z.object({ ledgerId: z.number(), planId: z.number().optional() }))
    .query(async ({ ctx, input }) => getDietDailyState(input.ledgerId, ctx.user.id, input.planId)),

  getPointsLog: protectedProcedure
    .input(z.object({ ledgerId: z.number() }))
    .query(async ({ ctx, input }) => getDietPointsLog(input.ledgerId, ctx.user.id)),

  getPkSettings: protectedProcedure
    .input(z.object({ ledgerId: z.number() }))
    .query(async ({ ctx, input }) => dbDiet.getPkSettings(input.ledgerId, ctx.user.id)),

  savePkSettings: protectedProcedure
    .input(z.object({
      ledgerId: z.number(),
      enabled: z.boolean(),
      nameMode: z.enum(['full', 'partial', 'anonymous']),
      dataMode: z.enum(['percent', 'actual']),
      avatarVisible: z.boolean(),
    }))
    .mutation(async ({ ctx, input }) => {
      const { ledgerId, ...rest } = input;
      return dbDiet.savePkSettings(ledgerId, ctx.user.id, rest);
    }),

  getLeaderboard: protectedProcedure
    .input(z.object({ ledgerId: z.number() }))
    .query(async ({ input }) => dbDiet.getDietLeaderboard(input.ledgerId)),

  endPlan: protectedProcedure
    .input(z.object({ ledgerId: z.number(), planId: z.number() }))
    .mutation(async ({ ctx, input }) => {
      await dbDiet.endDietPlan(input.ledgerId, input.planId, ctx.user.id);
      return { success: true };
    }),

  // ========== 学员档案（教练管理） ==========

  // 获取当前用户自己的减肥档案
  getMyConfig: protectedProcedure
    .input(z.object({ ledgerId: z.number() }))
    .query(async ({ ctx, input }) => {
      return await dbDiet.getMemberConfig(input.ledgerId, ctx.user.id);
    }),

  // 获取指定学员的减肥档案（教练用）
  getMemberConfig: protectedProcedure
    .input(z.object({ ledgerId: z.number(), userId: z.number() }))
    .query(async ({ input }) => {
      return await dbDiet.getMemberConfig(input.ledgerId, input.userId);
    }),

  // 保存/更新指定学员的减肥档案（教练为学员设置）
  saveMemberConfig: protectedProcedure
    .input(z.object({
      ledgerId: z.number(),
      userId: z.number(),   // 要设置档案的学员userId
      nickname: z.string().optional(),
      initialWeight: z.number().positive().optional(),
      targetWeight: z.number().positive().optional(),
      currentWeight: z.number().positive().optional(),
      height: z.number().positive().optional(),
      gender: z.enum(['male', 'female']).optional(),
    }))
    .mutation(async ({ input }) => {
      await dbDiet.saveMemberConfig(input.ledgerId, input.userId, {
        nickname: input.nickname,
        initialWeight: input.initialWeight,
        targetWeight: input.targetWeight,
        currentWeight: input.currentWeight,
        height: input.height,
        gender: input.gender,
      });
      return { success: true };
    }),

  // 获取账本内所有学员的档案列表（教练用）
  getAllMemberConfigs: protectedProcedure
    .input(z.object({ ledgerId: z.number() }))
    .query(async ({ input }) => {
      return await dbDiet.getAllMemberConfigs(input.ledgerId);
    }),

  // 设置成员档案（完整版）- 用于成员信息设置页
  setMemberConfig: protectedProcedure
    .input(z.object({
      ledgerId: z.number(),
      userId: z.number(),
      studentName: z.string().optional(),
      gender: z.enum(['male', 'female']).optional(),
      height: z.number().positive().nullable().optional(),
      initialWeight: z.number().positive(),
      targetWeight: z.number().positive(),
      startDate: z.string().optional(),
      chest: z.number().positive().nullable().optional(),
      waist: z.number().positive().nullable().optional(),
      hip: z.number().positive().nullable().optional(),
      notes: z.string().optional(),
    }))
    .mutation(async ({ input }) => {
      await dbDiet.setMemberConfig(input.ledgerId, input.userId, {
        studentName: input.studentName,
        gender: input.gender,
        height: input.height,
        initialWeight: input.initialWeight,
        targetWeight: input.targetWeight,
        startDate: input.startDate,
        chest: input.chest,
        waist: input.waist,
        hip: input.hip,
        notes: input.notes,
      });
      return { success: true };
    }),

  // 获取指定学员的完整档案（教练用）
  getMemberFullConfig: protectedProcedure
    .input(z.object({ ledgerId: z.number(), userId: z.number() }))
    .query(async ({ input }) => {
      return await dbDiet.getMemberFullConfig(input.ledgerId, input.userId);
    }),

  // 获取账本成员列表（含用户信息，用于学员管理页）
  getLedgerMembers: protectedProcedure
    .input(z.object({ ledgerId: z.number() }))
    .query(async ({ ctx, input }) => {
      return await dbLedger.getLedgerMembers(input.ledgerId, ctx.user.id);
    }),

  // ========== 体重记录 ==========

  addWeight: protectedProcedure
    .input(z.object({
      ledgerId: z.number(),
      weight: z.number().positive(),
      weightUnit: z.enum(['jin', 'kg']).optional().default('jin'),
      imageUrl: z.string().optional(),
      note: z.string().optional(),
      recordDate: z.string(),
      planId: z.number().optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      const planId = await resolvePlanId(input.ledgerId, ctx.user.id, input.planId);
      const result = await dbDiet.addWeightRecord({
        ledgerId: input.ledgerId,
        userId: ctx.user.id,
        planId,
        weight: input.weight,
        weightUnit: input.weightUnit,
        imageUrl: input.imageUrl,
        note: input.note,
        recordDate: input.recordDate,
      });
      // 同步写入账目条目（金额0，用于在账本列表中展示打卡记录）
      try {
        const unit = input.weightUnit === 'kg' ? 'kg' : '斤';
        const categoryId = await dbDiet.ensureDietCategory(input.ledgerId, ctx.user.id, `体重/${unit}`, '', '#E53935');
        // amount存体重数值*100（整数存储），description存单位标识，方便前端解析
        await dbLedger.addTransaction({
          ledgerId: input.ledgerId,
          userId: ctx.user.id,
          type: 'expense',
          amount: input.weight,
          categoryId,
          description: `[diet:weight:${unit}] ${input.note || ''}`.trim(),
          imageUrl: input.imageUrl,
          transactionDate: input.recordDate,
        });
      } catch (e) {
        console.error('[diet.addWeight] 同步账目条目失败:', e);
      }
      let earned: any[] = [];
      try { earned = await evaluateDietRewards(input.ledgerId, ctx.user.id, planId, input.recordDate, 'weight'); } catch (e) { console.error('[diet rewards]', e); }
      return { ...result, earned };
    }),

  addMeasurement: protectedProcedure
    .input(z.object({
      ledgerId: z.number(),
      measureType: z.enum(['measurement', 'bmi']),
      chest: z.number().positive().optional(),
      waist: z.number().positive().optional(),
      hip: z.number().positive().optional(),
      height: z.number().positive().optional(),
      weight: z.number().positive().optional(),
      bmi: z.number().optional(),
      imageUrl: z.string().optional(),
      note: z.string().optional(),
      recordDate: z.string(),
      planId: z.number().optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      const planId = await resolvePlanId(input.ledgerId, ctx.user.id, input.planId);
      const result = await dbDiet.addMeasurementRecord({
        ledgerId: input.ledgerId,
        userId: ctx.user.id,
        planId,
        measureType: input.measureType,
        chest: input.chest,
        waist: input.waist,
        hip: input.hip,
        height: input.height,
        weight: input.weight,
        bmi: input.bmi,
        imageUrl: input.imageUrl,
        note: input.note,
        recordDate: input.recordDate,
      });
      // 同步写入账目条目
      try {
        if (input.measureType === 'bmi') {
          const categoryId = await dbDiet.ensureDietCategory(input.ledgerId, ctx.user.id, 'BMI', '', '#1D4ED8');
          // amount存BMI数值，description存类型标识
          const bmiVal = input.bmi ?? 0;
          const desc = `[diet:bmi:BMI] 身高${input.height}cm 体重${input.weight}kg${input.note ? ' ' + input.note : ''}`.trim();
          await dbLedger.addTransaction({ ledgerId: input.ledgerId, userId: ctx.user.id, type: 'expense', amount: bmiVal, categoryId, description: desc, imageUrl: input.imageUrl, transactionDate: input.recordDate });
        } else {
          // 三围：每个填写的维度单独生成一条账目条目，带独立分类标签
          const measurements = [
            { key: '胸围', value: input.chest, tag: 'chest' },
            { key: '腰围', value: input.waist, tag: 'waist' },
            { key: '臀围', value: input.hip,   tag: 'hip'   },
          ].filter(m => m.value != null && m.value > 0);
          for (const m of measurements) {
            const categoryId = await dbDiet.ensureDietCategory(input.ledgerId, ctx.user.id, `${m.key}/cm`, '', '#7C3AED');
            const desc = `[diet:measurement:cm:${m.tag}] ${m.key}${input.note ? ' ' + input.note : ''}`.trim();
            await dbLedger.addTransaction({ ledgerId: input.ledgerId, userId: ctx.user.id, type: 'expense', amount: m.value!, categoryId, description: desc, imageUrl: input.imageUrl, transactionDate: input.recordDate });
          }
        }
      } catch (e) {
        console.error('[diet.addMeasurement] 同步账目条目失败:', e);
      }
      let earned: any[] = [];
      try { earned = await evaluateDietRewards(input.ledgerId, ctx.user.id, planId, input.recordDate, 'measurement'); } catch (e) { console.error('[diet rewards]', e); }
      return { ...result, earned };
    }),

  getMeasurementHistory: protectedProcedure
    .input(z.object({
      ledgerId: z.number(),
      days: z.number().optional().default(60),
    }))
    .query(async ({ ctx, input }) => {
      return await dbDiet.getMeasurementRecords(input.ledgerId, ctx.user.id, input.days);
    }),

  getWeightHistory: protectedProcedure
    .input(z.object({
      ledgerId: z.number(),
      days: z.number().optional().default(60),
    }))
    .query(async ({ ctx, input }) => {
      return await dbDiet.getWeightRecords(input.ledgerId, ctx.user.id, input.days);
    }),

  // ========== 卡路里记录 ==========

  addCalorie: protectedProcedure
    .input(z.object({
      ledgerId: z.number(),
      calories: z.number().positive(),
      activityType: z.string().optional(),
      note: z.string().optional(),
      recordDate: z.string(),
      planId: z.number().optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      const planId = await resolvePlanId(input.ledgerId, ctx.user.id, input.planId);
      const result = await dbDiet.addCalorieRecord({
        ledgerId: input.ledgerId,
        userId: ctx.user.id,
        planId,
        calories: input.calories,
        activityType: input.activityType,
        note: input.note,
        recordDate: input.recordDate,
      });
      // 同步写入账目条目
      try {
        const categoryId = await dbDiet.ensureDietCategory(input.ledgerId, ctx.user.id, '卡路里/kcal', '', '#EA580C');
        // amount存卡路里数值，description存类型标识
        const actStr = input.activityType ? input.activityType : '';
        const desc = `[diet:calorie:kcal] ${actStr}${input.note ? ' ' + input.note : ''}`.trim();
        await dbLedger.addTransaction({ ledgerId: input.ledgerId, userId: ctx.user.id, type: 'expense', amount: input.calories, categoryId, description: desc, transactionDate: input.recordDate });
      } catch (e) {
        console.error('[diet.addCalorie] 同步账目条目失败:', e);
      }
      let earned: any[] = [];
      try { earned = await evaluateDietRewards(input.ledgerId, ctx.user.id, planId, input.recordDate, 'calorie'); } catch (e) { console.error('[diet rewards]', e); }
      return { ...result, earned };
    }),

  getCalorieHistory: protectedProcedure
    .input(z.object({
      ledgerId: z.number(),
      days: z.number().optional().default(60),
    }))
    .query(async ({ ctx, input }) => {
      return await dbDiet.getCalorieSummaryByDate(input.ledgerId, ctx.user.id, input.days);
    }),

  // ========== 三餐AI分析 ==========

  analyzeMeal: protectedProcedure
    .input(z.object({
      ledgerId: z.number(),
      mealType: z.enum(['breakfast', 'lunch', 'dinner', 'snack']),
      imageBase64: z.string(),
      imageFilename: z.string().optional(),
      recordDate: z.string(),
      planId: z.number().optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      const planId = await resolvePlanId(input.ledgerId, ctx.user.id, input.planId);
      // 1. 上传图片到COS
      let imageUrl = '';
      try {
        const base64Data = input.imageBase64.replace(/^data:image\/\w+;base64,/, '');
        const buffer = Buffer.from(base64Data, 'base64');
        const filename = input.imageFilename || `meal_${Date.now()}.jpg`;
        imageUrl = await uploadImageToCOS(buffer, 'diet-meals', filename);
      } catch (e) {
        console.error('[diet.analyzeMeal] 图片上传失败:', e);
        throw new Error('图片上传失败，请重试');
      }

      // 2. 先保存记录
      const record = await dbDiet.addMealRecord({
        ledgerId: input.ledgerId,
        userId: ctx.user.id,
        mealType: input.mealType,
        imageUrl,
        recordDate: input.recordDate,
        planId,
      });

      // 3. AI分析
      const mealTypeLabel = { breakfast: '早餐', lunch: '午餐', dinner: '晚餐', snack: '加餐' }[input.mealType];
      try {
        const aiResult = await invokeLLM({
          featureKey: 'diet_analysis',
          messages: [
            {
              role: 'system',
              content: `你是一位专业的营养师AI，擅长通过食物照片分析营养成分和热量。请用中文回复，格式为JSON。`,
            },
            {
              role: 'user',
              content: [
                { type: 'image_url', image_url: { url: imageUrl, detail: 'auto' } },
                {
                  type: 'text',
                  text: `这是用户的${mealTypeLabel}照片。请分析这顿餐食，返回以下JSON格式：
{
  "foods": ["识别到的食物列表"],
  "totalCalories": 估算总热量数字(kcal),
  "nutrition": {
    "carbs": 碳水化合物百分比(0-100),
    "protein": 蛋白质百分比(0-100),
    "fat": 脂肪百分比(0-100)
  },
  "issues": ["存在的营养问题，如碳水偏高、蛋白质不足等"],
  "suggestions": ["具体改善建议，2-3条"],
  "score": 健康评分(0-100),
  "summary": "一句话总结这顿饭的营养状况"
}
只返回JSON，不要其他文字。`,
                },
              ],
            },
          ],
        });

        const aiText = typeof aiResult.content === 'string' ? aiResult.content : '';
        const jsonMatch = aiText.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          await dbDiet.updateMealAiAnalysis(record.id, jsonMatch[0]);
          let earned: any[] = [];
          try { earned = await evaluateDietRewards(input.ledgerId, ctx.user.id, planId, input.recordDate, 'meal'); } catch (e) { console.error('[diet rewards]', e); }
          return { id: record.id, imageUrl, aiAnalysis: JSON.parse(jsonMatch[0]), earned };
        }
      } catch (e) {
        console.error('[diet.analyzeMeal] AI分析失败:', e);
      }

      let earned2: any[] = [];
      try { earned2 = await evaluateDietRewards(input.ledgerId, ctx.user.id, planId, input.recordDate, 'meal'); } catch (e) { console.error('[diet rewards]', e); }
      return { id: record.id, imageUrl, aiAnalysis: null, earned: earned2 };
    }),

  getMeals: protectedProcedure
    .input(z.object({
      ledgerId: z.number(),
      date: z.string().optional(),
    }))
    .query(async ({ ctx, input }) => {
      const records = await dbDiet.getMealRecords(input.ledgerId, ctx.user.id, input.date);
      return records.map((r: any) => ({
        ...r,
        aiAnalysis: r.aiAnalysis ? (() => { try { return JSON.parse(r.aiAnalysis); } catch { return null; } })() : null,
      }));
    }),

  // ========== 食物识别 ==========

  analyzeFood: protectedProcedure
    .input(z.object({
      imageUrl: z.string(),
    }))
    .mutation(async ({ input }) => {
      try {
        const aiResult = await invokeLLM({
          featureKey: 'diet_analysis',
          messages: [
            {
              role: 'system',
              content: `你是一位专业的营养师AI，擅长通过食物照片分析营养成分和热量。请用中文回复，格式为JSON。`,
            },
            {
              role: 'user',
              content: [
                { type: 'image_url', image_url: { url: input.imageUrl, detail: 'auto' } },
                {
                  type: 'text',
                  text: `请分析这张食物照片，返回以下JSON格式（必须是有效的JSON）：
{
  "foodName": "食物名称或菜名",
  "calories": 热量数字(kcal),
  "caloriesRange": "热量范围，如'150-200kcal'",
  "recommendedAmount": "建议食用量，如'一碗（200g）'",
  "dietRating": "多吃|适量|少吃",
  "dietRatingReason": "对减肥的影响说明",
  "nutrition": {
    "protein": "蛋白质含量，如'15g'",
    "carbs": "碳水化合物含量，如'45g'",
    "fat": "脂肪含量，如'8g'"
  },
  "benefits": ["健康优势1", "健康优势2"],
  "warnings": ["注意事项1", "注意事项2"]
}
只返回JSON，不要其他文字。`,
                },
              ],
            },
          ],
        });

        const aiText = typeof aiResult.content === 'string' ? aiResult.content : '';
        const jsonMatch = aiText.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          const analysis = JSON.parse(jsonMatch[0]);
          return { success: true, analysis };
        }
      } catch (e) {
        console.error('[diet.analyzeFood] AI分析失败:', e);
      }

      return { success: false, analysis: null };
    }),

  // ========== 综合统计 ==========

  getStats: protectedProcedure
    .input(z.object({ ledgerId: z.number() }))
    .query(async ({ ctx, input }) => {
      return await dbDiet.getDietStats(input.ledgerId, ctx.user.id);
    }),
});
