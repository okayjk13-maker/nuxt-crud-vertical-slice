import { productWriteSchema } from '#shared/schemas/product'
import { createProduct } from '../../../utils/productService'
import { getDemoSession } from '../../../utils/session'
import { readBodyOr400, rethrowHttp } from '../../../utils/validate'
import { store } from '../../../utils/store'

export default defineEventHandler(async (event) => {
  const body = await readBodyOr400(event, productWriteSchema)
  try {
    return createProduct(store, getDemoSession(event), body)
  } catch (err) {
    rethrowHttp(err)
  }
})
