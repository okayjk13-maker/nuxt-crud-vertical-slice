import { productWriteSchema } from '#shared/schemas/product'
import { updateProduct } from '../../../utils/productService'
import { getDemoSession } from '../../../utils/session'
import { readBodyOr400, rethrowHttp } from '../../../utils/validate'
import { store } from '../../../utils/store'

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')!
  const body = await readBodyOr400(event, productWriteSchema)
  try {
    return updateProduct(store, getDemoSession(event), id, body)
  } catch (err) {
    rethrowHttp(err)
  }
})
