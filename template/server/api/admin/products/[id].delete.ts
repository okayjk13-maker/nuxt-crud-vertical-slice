import { deleteProduct } from '../../../utils/productService'
import { getDemoSession } from '../../../utils/session'
import { rethrowHttp } from '../../../utils/validate'
import { store } from '../../../utils/store'

export default defineEventHandler((event) => {
  const id = getRouterParam(event, 'id')!
  try {
    return deleteProduct(store, getDemoSession(event), id)
  } catch (err) {
    rethrowHttp(err)
  }
})
