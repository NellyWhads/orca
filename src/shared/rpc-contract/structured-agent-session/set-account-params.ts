import { z } from 'zod'
import { lazyZodSchema } from '../../schema/lazy-zod-schema'

export const SetAccountParams = lazyZodSchema(() =>
  z
    .object({
      sessionId: z.string().min(1),
      /** A saved Claude account this chat alone runs on from its next launch; null follows the
       *  selection again. Never changes the global selection. */
      accountId: z
        .string()
        .regex(/^[a-zA-Z0-9_-]{1,512}$/)
        .nullable()
    })
    .strict()
)
