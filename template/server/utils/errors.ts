/**
 * Framework-free HTTP error so the service layer is unit-testable
 * without Nitro. Handlers translate it to `createError(...)`.
 */
export class HttpError extends Error {
  statusCode: number
  fieldErrors?: Record<string, string>

  constructor(
    statusCode: number,
    message: string,
    fieldErrors?: Record<string, string>,
  ) {
    super(message)
    this.statusCode = statusCode
    this.fieldErrors = fieldErrors
  }
}
