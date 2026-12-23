import { productListQuerySchema } from '#shared/schemas/product'
import { listProducts } from '../../../utils/productService'
import { getDemoSession } from '../../../utils/session'
import { getQueryOr400, rethrowHttp } from '../../../utils/validate'
import { store } from '../../../utils/store'

export default defineEventHandler((event) => {
  // validate -> authorize -> tenant-scope -> act (authorize/scope in service)
  const query = getQueryOr400(event, productListQuerySchema)
  try {
    return listProducts(store, getDemoSession(event), query)
  } catch (err) {
    rethrowHttp(err)
  }
})
