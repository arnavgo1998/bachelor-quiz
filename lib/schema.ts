import { z } from 'zod';

/** What setters paste into /setup. Their Claude can write these from the instructions on that page. */
export const R1Schema = z.object({
  prompts: z.array(z.object({ prompt: z.string().min(3).max(160), answers: z.array(z.string().min(1).max(40)).length(6).optional(), spare: z.boolean().optional() })).min(1).max(15),
});
export const R2Schema = z.object({
  questions: z
    .array(z.object({ question: z.string().min(3).max(220), prefix: z.string().max(4).optional(), unit: z.string().max(16).optional(), answer: z.number().min(0).optional(), spare: z.boolean().optional(), decimal: z.boolean().optional(), max: z.number().positive().optional() }))
    .min(1)
    .max(15),
});
export const R3Schema = z.object({
  questions: z
    .array(
      z.object({
        question: z.string().min(3).max(220),
        options: z.array(z.string().min(1).max(70)).length(4),
        answer: z.enum(['A', 'B', 'C', 'D']),
      }),
    )
    .min(3)
    .max(15),
});
export const R4Schema = z.object({
  photos: z
    .array(
      z.object({
        id: z.string().regex(/^[a-z0-9]{6,24}$/),
        age: z.number().int().min(1980).max(2030), // the YEAR the photo was taken
        caption: z.string().max(60).optional(),
        cutout: z.boolean().optional(),
      }),
    )
    .max(20),
});
export const SCHEMAS = { 1: R1Schema, 2: R2Schema, 3: R3Schema, 4: R4Schema } as const;
